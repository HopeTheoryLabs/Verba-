import type { Request, Response, NextFunction } from 'express';
import Redis from 'ioredis';
import { logger } from './logger.ts';
import { metrics } from './metrics.ts';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAtMs: number;
}

export interface RateLimitStore {
  consume(key: string, limit: number, windowMs: number): Promise<RateLimitResult>;
  isHealthy(): Promise<boolean>;
  close(): Promise<void>;
}

interface MemoryBucket {
  count: number;
  resetAtMs: number;
}

export class MemoryRateLimitStore implements RateLimitStore {
  private readonly buckets = new Map<string, MemoryBucket>();
  private readonly maxEntries: number;
  private readonly pruneTimer: NodeJS.Timeout;

  constructor(maxEntries = 20_000) {
    this.maxEntries = maxEntries;
    this.pruneTimer = setInterval(() => this.pruneExpired(), 60_000);
    this.pruneTimer.unref();
  }

  async consume(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
    const now = Date.now();
    const existing = this.buckets.get(key);

    if (!existing || existing.resetAtMs <= now) {
      if (this.buckets.size >= this.maxEntries) {
        this.pruneExpired();
        if (this.buckets.size >= this.maxEntries) {
          const oldestKey = this.buckets.keys().next().value;
          if (oldestKey !== undefined) this.buckets.delete(oldestKey);
        }
      }
      const next: MemoryBucket = { count: 1, resetAtMs: now + windowMs };
      this.buckets.set(key, next);
      return { allowed: true, remaining: Math.max(0, limit - 1), resetAtMs: next.resetAtMs };
    }

    existing.count += 1;
    const allowed = existing.count <= limit;
    return {
      allowed,
      remaining: Math.max(0, limit - existing.count),
      resetAtMs: existing.resetAtMs,
    };
  }

  private pruneExpired(): void {
    const now = Date.now();
    for (const [k, bucket] of this.buckets) {
      if (bucket.resetAtMs <= now) {
        this.buckets.delete(k);
      }
    }
  }

  async isHealthy(): Promise<boolean> {
    return true;
  }

  async close(): Promise<void> {
    clearInterval(this.pruneTimer);
    this.buckets.clear();
  }
}

export class RedisRateLimitStore implements RateLimitStore {
  private readonly redis: Redis;
  private readonly fallback = new MemoryRateLimitStore();

  constructor(redisUrl: string) {
    this.redis = new Redis(redisUrl, {
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
      lazyConnect: true,
      enableOfflineQueue: false,
    });
    this.redis.on('error', (err) => {
      logger.warn({ err: err.message }, 'Redis rate-limit store error; falling back to memory');
    });
  }

  async consume(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
    try {
      if (this.redis.status === 'wait') {
        await this.redis.connect();
      }
      const now = Date.now();
      const count = await this.redis.incr(key);
      if (count === 1) {
        await this.redis.pexpire(key, windowMs);
      }
      const ttl = await this.redis.pttl(key);
      const resetAtMs = now + (ttl > 0 ? ttl : windowMs);
      return {
        allowed: count <= limit,
        remaining: Math.max(0, limit - count),
        resetAtMs,
      };
    } catch {
      return this.fallback.consume(key, limit, windowMs);
    }
  }

  async isHealthy(): Promise<boolean> {
    try {
      if (this.redis.status === 'wait') {
        await this.redis.connect();
      }
      const pong = await this.redis.ping();
      return pong === 'PONG';
    } catch {
      return false;
    }
  }

  async close(): Promise<void> {
    await this.fallback.close();
    try {
      await this.redis.quit();
    } catch {
      this.redis.disconnect();
    }
  }
}

export function createRateLimitStore(redisUrl?: string): RateLimitStore {
  if (redisUrl && redisUrl.trim()) {
    return new RedisRateLimitStore(redisUrl.trim());
  }
  return new MemoryRateLimitStore();
}

export function getClientIp(req: { ip?: string; socket?: { remoteAddress?: string } }): string {
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

export function createHttpRateLimiter(options: {
  store: RateLimitStore;
  prefix: string;
  limit: number;
  windowMs: number;
}) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const ip = getClientIp(req);
    const key = `verba:rl:${options.prefix}:${ip}`;
    const result = await options.store.consume(key, options.limit, options.windowMs);

    const retryAfterSec = Math.max(1, Math.ceil((result.resetAtMs - Date.now()) / 1000));
    res.setHeader('RateLimit-Limit', String(options.limit));
    res.setHeader('RateLimit-Remaining', String(result.remaining));
    res.setHeader('RateLimit-Reset', String(retryAfterSec));

    if (!result.allowed) {
      metrics.incHttpRateLimited();
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        code: 'RATE_LIMITED',
        error: 'Too many requests. Please wait a moment and try again.',
      });
      return;
    }

    next();
  };
}

export interface SessionQuotaOptions {
  maxPerIp: number;
  maxGlobal: number;
  dailyMaxAudioMinutes: number;
}

export class SessionQuotaGuard {
  private readonly perIpCounts = new Map<string, number>();
  private globalCount = 0;
  private audioDayKey = new Date().toISOString().slice(0, 10);
  private dailyAudioSeconds = 0;
  private readonly opts: SessionQuotaOptions;

  constructor(opts?: Partial<SessionQuotaOptions>) {
    this.opts = {
      maxPerIp: opts?.maxPerIp ?? Number(process.env.MAX_WS_PER_IP || 2),
      maxGlobal: opts?.maxGlobal ?? Number(process.env.MAX_CONCURRENT_SESSIONS || 100),
      dailyMaxAudioMinutes:
        opts?.dailyMaxAudioMinutes ?? Number(process.env.DAILY_MAX_AUDIO_MINUTES || 6000),
    };
  }

  private rollDayIfNeeded(): void {
    const today = new Date().toISOString().slice(0, 10);
    if (today !== this.audioDayKey) {
      this.audioDayKey = today;
      this.dailyAudioSeconds = 0;
    }
  }

  tryAcquire(ip: string): { ok: true } | { ok: false; reason: string; code: string } {
    this.rollDayIfNeeded();
    if (this.dailyAudioSeconds >= this.opts.dailyMaxAudioMinutes * 60) {
      return {
        ok: false,
        code: 'DAILY_BUDGET_REACHED',
        reason: 'Verba has reached its daily live audio capacity. Please try again tomorrow or use offline packs.',
      };
    }
    if (this.globalCount >= this.opts.maxGlobal) {
      return {
        ok: false,
        code: 'SERVER_AT_CAPACITY',
        reason: 'Live interpreter is temporarily at capacity. Please retry shortly.',
      };
    }
    const ipCount = this.perIpCounts.get(ip) ?? 0;
    if (ipCount >= this.opts.maxPerIp) {
      return {
        ok: false,
        code: 'TOO_MANY_SESSIONS',
        reason: 'Too many simultaneous live sessions from this device. Close another tab and try again.',
      };
    }
    this.globalCount += 1;
    this.perIpCounts.set(ip, ipCount + 1);
    return { ok: true };
  }

  release(ip: string): void {
    this.globalCount = Math.max(0, this.globalCount - 1);
    const current = this.perIpCounts.get(ip) ?? 0;
    if (current <= 1) {
      this.perIpCounts.delete(ip);
    } else {
      this.perIpCounts.set(ip, current - 1);
    }
  }

  recordAudioBytes(decodedBytes: number): boolean {
    this.rollDayIfNeeded();
    this.dailyAudioSeconds += decodedBytes / 32_000;
    return this.dailyAudioSeconds < this.opts.dailyMaxAudioMinutes * 60;
  }

  getActiveGlobalCount(): number {
    return this.globalCount;
  }
}
