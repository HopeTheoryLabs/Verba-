import { describeError, log } from './logger.ts';

export interface UsageQuotaStore {
  getUsedSeconds(uid: string, dayKey: string): Promise<number>;
  addSeconds(uid: string, dayKey: string, deltaSeconds: number): Promise<number>;
}

export interface UsageStatus {
  allowed: boolean;
  usedSeconds: number;
  limitSeconds: number;
  limitMinutes: number;
  remainingSeconds: number;
  remainingMinutes: number;
  retryAfterSec: number;
  message?: string;
}

export interface UsageRecordResult extends UsageStatus {
  exceeded: boolean;
}

export function utcDayKey(nowMs: number = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function secondsUntilNextUtcMidnight(nowMs: number = Date.now()): number {
  const nextMidnight = Date.UTC(
    new Date(nowMs).getUTCFullYear(),
    new Date(nowMs).getUTCMonth(),
    new Date(nowMs).getUTCDate() + 1,
    0,
    0,
    0,
    0,
  );
  return Math.max(1, Math.ceil((nextMidnight - nowMs) / 1000));
}

function formatResetCountdown(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.max(1, Math.ceil((seconds % 3600) / 60));
  if (hours > 0) {
    return `${hours}h ${minutes}m (00:00 UTC)`;
  }
  return `${minutes}m (00:00 UTC)`;
}

function buildQuotaExhaustedMessage(limitMinutes: number, retryAfterSec: number): string {
  return `You have reached today’s ${limitMinutes}-minute live voice limit. Your quota resets in ${formatResetCountdown(retryAfterSec)}. Typed translation and offline packs remain available.`;
}

/** In-memory daily usage store for development, unit tests, and local runs. */
export class MemoryUsageQuotaStore implements UsageQuotaStore {
  private readonly usage = new Map<string, number>();

  async getUsedSeconds(uid: string, dayKey: string): Promise<number> {
    return this.usage.get(`${uid}:${dayKey}`) ?? 0;
  }

  async addSeconds(uid: string, dayKey: string, deltaSeconds: number): Promise<number> {
    const key = `${uid}:${dayKey}`;
    const safeDelta = Math.max(0, Math.round(deltaSeconds));
    const next = (this.usage.get(key) ?? 0) + safeDelta;
    this.usage.set(key, next);
    return next;
  }

  prune(keepDayKey: string = utcDayKey()): void {
    const suffix = `:${keepDayKey}`;
    for (const key of this.usage.keys()) {
      if (!key.endsWith(suffix)) {
        this.usage.delete(key);
      }
    }
  }
}

interface FirestoreUsageStoreOptions {
  projectId: string;
  databaseId?: string;
  getAccessToken?: () => Promise<string | null>;
  fetchFn?: typeof fetch;
}

const METADATA_TOKEN_URL =
  'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token';

async function fetchMetadataAccessToken(fetchFn: typeof fetch): Promise<string | null> {
  if (process.env.GOOGLE_OAUTH_ACCESS_TOKEN?.trim()) {
    return process.env.GOOGLE_OAUTH_ACCESS_TOKEN.trim();
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1500);
  timeout.unref();
  try {
    const res = await fetchFn(METADATA_TOKEN_URL, {
      headers: { 'Metadata-Flavor': 'Google' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { access_token?: string };
    return typeof data.access_token === 'string' && data.access_token ? data.access_token : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function encodeDocSegment(value: string): string {
  return encodeURIComponent(value.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) || 'unknown');
}

/**
 * Persists per-user daily live seconds in Firestore under `usage/{uid}/days/{YYYY-MM-DD}`
 * using the Firestore REST API + GCP metadata/ADC token, with an in-memory fallback cache so
 * temporary metadata or network issues never crash an active voice session.
 */
export class FirestoreUsageQuotaStore implements UsageQuotaStore {
  private readonly projectId: string;
  private readonly databaseId: string;
  private readonly fetchFn: typeof fetch;
  private readonly customTokenProvider?: () => Promise<string | null>;
  private readonly fallback = new MemoryUsageQuotaStore();
  private cachedToken: { token: string; expiresAt: number } | null = null;
  private warnedUnavailable = false;

  constructor(options: FirestoreUsageStoreOptions) {
    this.projectId = options.projectId;
    this.databaseId = options.databaseId?.trim() || '(default)';
    this.fetchFn = options.fetchFn ?? fetch;
    this.customTokenProvider = options.getAccessToken;
  }

  private documentPath(uid: string, dayKey: string): string {
    const safeUid = encodeDocSegment(uid);
    const safeDay = encodeDocSegment(dayKey);
    return `projects/${encodeURIComponent(this.projectId)}/databases/${encodeURIComponent(this.databaseId)}/documents/usage/${safeUid}/days/${safeDay}`;
  }

  private async resolveToken(): Promise<string | null> {
    if (this.customTokenProvider) {
      return this.customTokenProvider();
    }
    if (this.cachedToken && Date.now() < this.cachedToken.expiresAt) {
      return this.cachedToken.token;
    }
    const token = await fetchMetadataAccessToken(this.fetchFn);
    if (token) {
      this.cachedToken = { token, expiresAt: Date.now() + 4 * 60_000 };
    }
    return token;
  }

  private warnFallback(err: unknown): void {
    if (this.warnedUnavailable) return;
    this.warnedUnavailable = true;
    log.warn('usage.firestore_fallback', { error: describeError(err) });
  }

  async getUsedSeconds(uid: string, dayKey: string): Promise<number> {
    const token = await this.resolveToken();
    if (!token) {
      return this.fallback.getUsedSeconds(uid, dayKey);
    }

    const url = `https://firestore.googleapis.com/v1/${this.documentPath(uid, dayKey)}`;
    try {
      const res = await this.fetchFn(url, {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 404) return 0;
      if (!res.ok) throw new Error(`Firestore GET failed (${res.status})`);
      const doc = (await res.json()) as {
        fields?: { secondsUsed?: { integerValue?: string; doubleValue?: number } };
      };
      const raw =
        doc.fields?.secondsUsed?.integerValue ?? doc.fields?.secondsUsed?.doubleValue ?? 0;
      const parsed = Math.max(0, Math.round(Number(raw) || 0));
      return parsed;
    } catch (err) {
      this.warnFallback(err);
      return this.fallback.getUsedSeconds(uid, dayKey);
    }
  }

  async addSeconds(uid: string, dayKey: string, deltaSeconds: number): Promise<number> {
    const safeDelta = Math.max(0, Math.round(deltaSeconds));
    const token = await this.resolveToken();
    if (!token) {
      return this.fallback.addSeconds(uid, dayKey, safeDelta);
    }

    const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(this.projectId)}/databases/${encodeURIComponent(this.databaseId)}/documents:commit`;
    try {
      const res = await this.fetchFn(commitUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          writes: [
            {
              transform: {
                document: this.documentPath(uid, dayKey),
                fieldTransforms: [
                  {
                    fieldPath: 'secondsUsed',
                    increment: { integerValue: String(safeDelta) },
                  },
                  {
                    fieldPath: 'updatedAt',
                    setToServerValue: 'REQUEST_TIME',
                  },
                ],
              },
            },
          ],
        }),
      });
      if (!res.ok) throw new Error(`Firestore commit failed (${res.status})`);
      const body = (await res.json()) as {
        writeResults?: Array<{
          transformResults?: Array<{ integerValue?: string; doubleValue?: number }>;
        }>;
      };
      const updatedRaw =
        body.writeResults?.[0]?.transformResults?.[0]?.integerValue ??
        body.writeResults?.[0]?.transformResults?.[0]?.doubleValue;
      if (updatedRaw !== undefined) {
        return Math.max(0, Math.round(Number(updatedRaw) || 0));
      }
      return this.getUsedSeconds(uid, dayKey);
    } catch (err) {
      this.warnFallback(err);
      return this.fallback.addSeconds(uid, dayKey, safeDelta);
    }
  }
}

export interface DailyUsageLimiterOptions {
  store: UsageQuotaStore;
  /** Daily live voice allowance per user in minutes. Set to 0 to disable daily caps. */
  dailyLimitMinutes: number;
  now?: () => number;
}

export class DailyUsageLimiter {
  private readonly store: UsageQuotaStore;
  private readonly limitSeconds: number;
  private readonly limitMinutes: number;
  private readonly now: () => number;

  constructor(options: DailyUsageLimiterOptions) {
    this.store = options.store;
    this.limitMinutes = Math.max(0, Math.round(options.dailyLimitMinutes));
    this.limitSeconds = this.limitMinutes * 60;
    this.now = options.now ?? (() => Date.now());
  }

  private buildStatus(usedSeconds: number, nowMs: number): UsageStatus {
    const retryAfterSec = secondsUntilNextUtcMidnight(nowMs);
    if (this.limitSeconds === 0) {
      return {
        allowed: true,
        usedSeconds,
        limitSeconds: 0,
        limitMinutes: 0,
        remainingSeconds: Number.MAX_SAFE_INTEGER,
        remainingMinutes: 999,
        retryAfterSec,
      };
    }
    const remainingSeconds = Math.max(0, this.limitSeconds - usedSeconds);
    const remainingMinutes = Math.ceil(remainingSeconds / 60);
    const allowed = remainingSeconds > 0;
    return {
      allowed,
      usedSeconds,
      limitSeconds: this.limitSeconds,
      limitMinutes: this.limitMinutes,
      remainingSeconds,
      remainingMinutes,
      retryAfterSec,
      ...(allowed ? {} : { message: buildQuotaExhaustedMessage(this.limitMinutes, retryAfterSec) }),
    };
  }

  async check(uid: string): Promise<UsageStatus> {
    const nowMs = this.now();
    const usedSeconds = await this.store.getUsedSeconds(uid, utcDayKey(nowMs));
    return this.buildStatus(usedSeconds, nowMs);
  }

  async record(uid: string, deltaSeconds: number): Promise<UsageRecordResult> {
    const nowMs = this.now();
    const usedSeconds = await this.store.addSeconds(uid, utcDayKey(nowMs), deltaSeconds);
    const status = this.buildStatus(usedSeconds, nowMs);
    return {
      ...status,
      exceeded: !status.allowed,
    };
  }
}
