export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

/**
 * Bounded in-memory sliding-window rate limiter keyed by user ID or client IP.
 */
export class SlidingWindowRateLimiter {
  private buckets = new Map<string, number[]>();
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly maxKeys: number;

  constructor(options: { maxRequests: number; windowMs: number; maxKeys?: number }) {
    this.maxRequests = Math.max(1, options.maxRequests);
    this.windowMs = Math.max(1_000, options.windowMs);
    this.maxKeys = options.maxKeys ?? 5_000;
  }

  check(key: string, nowMs = Date.now()): RateLimitResult {
    const cutoff = nowMs - this.windowMs;
    const existing = this.buckets.get(key);
    const active = existing ? existing.filter((ts) => ts > cutoff) : [];

    if (active.length >= this.maxRequests) {
      const oldest = active[0] ?? nowMs;
      const retryAfterMs = Math.max(1_000, oldest + this.windowMs - nowMs);
      this.buckets.set(key, active);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSec: Math.ceil(retryAfterMs / 1000),
      };
    }

    if (!existing && this.buckets.size >= this.maxKeys) {
      this.prune(nowMs);
      if (this.buckets.size >= this.maxKeys) {
        const firstKey = this.buckets.keys().next().value;
        if (firstKey) this.buckets.delete(firstKey);
      }
    }

    active.push(nowMs);
    this.buckets.set(key, active);
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - active.length),
      retryAfterSec: 0,
    };
  }

  prune(nowMs = Date.now()): void {
    const cutoff = nowMs - this.windowMs;
    for (const [key, timestamps] of this.buckets.entries()) {
      const active = timestamps.filter((ts) => ts > cutoff);
      if (active.length === 0) {
        this.buckets.delete(key);
      } else {
        this.buckets.set(key, active);
      }
    }
  }
}

/**
 * Tracks active concurrent WebSocket sessions per user and globally to cap Gemini Live usage.
 */
export class ConcurrentSessionTracker {
  private counts = new Map<string, number>();
  private totalActive = 0;
  private readonly maxPerUser: number;
  private readonly maxGlobal: number;

  constructor(options: { maxPerUser: number; maxGlobal: number }) {
    this.maxPerUser = Math.max(1, options.maxPerUser);
    this.maxGlobal = Math.max(1, options.maxGlobal);
  }

  acquire(uid: string): { allowed: boolean; reason?: string } {
    if (this.totalActive >= this.maxGlobal) {
      return { allowed: false, reason: 'Server live capacity reached. Please retry shortly.' };
    }
    const current = this.counts.get(uid) ?? 0;
    if (current >= this.maxPerUser) {
      return {
        allowed: false,
        reason: 'Too many simultaneous live sessions on this account. Stop another tab first.',
      };
    }
    this.counts.set(uid, current + 1);
    this.totalActive += 1;
    return { allowed: true };
  }

  release(uid: string): void {
    const current = this.counts.get(uid) ?? 0;
    if (current <= 1) {
      this.counts.delete(uid);
    } else {
      this.counts.set(uid, current - 1);
    }
    this.totalActive = Math.max(0, this.totalActive - 1);
  }

  getActiveCount(uid?: string): number {
    if (uid) return this.counts.get(uid) ?? 0;
    return this.totalActive;
  }
}
