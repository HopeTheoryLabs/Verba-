import { describeError, log } from './logger.ts';

export type PilotPlanId = 'starter_pack' | 'hospitality_pilot' | 'custom_pack';

export interface PilotPackEntitlement {
  planId: PilotPlanId;
  totalSeconds: number;
  usedSeconds: number;
  expiresAtMs: number;
  grantedAtMs: number;
  note?: string;
}

export interface GrantPackInput {
  planId: PilotPlanId;
  totalSeconds: number;
  expiresAtMs: number;
  grantedAtMs: number;
  resetUsed?: boolean;
  note?: string;
}

export interface UsageQuotaStore {
  getUsedSeconds(uid: string, dayKey: string): Promise<number>;
  addSeconds(uid: string, dayKey: string, deltaSeconds: number): Promise<number>;
  getPack?(uid: string): Promise<PilotPackEntitlement | null>;
  addPackSeconds?(uid: string, deltaSeconds: number): Promise<PilotPackEntitlement | null>;
  grantPack?(uid: string, grant: GrantPackInput): Promise<PilotPackEntitlement>;
}

export interface UsageStatus {
  allowed: boolean;
  quotaMode: 'daily' | 'pack';
  planId: 'free' | PilotPlanId;
  usedSeconds: number;
  limitSeconds: number;
  limitMinutes: number;
  remainingSeconds: number;
  remainingMinutes: number;
  retryAfterSec: number;
  packExpiresAt?: string | null;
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

function buildPackExhaustedMessage(expired: boolean): string {
  if (expired) {
    return 'Your Verba Starter Pack has expired. Contact Hope Theory Labs to renew your live-voice pack; typed translation and offline packs remain available.';
  }
  return 'Your Verba Starter Pack live-voice minutes are used up. Contact Hope Theory Labs to top up your pack; typed translation and offline packs remain available.';
}

function buildPackRequiredMessage(): string {
  return 'An active Verba Starter Pack is required for live voice interpretation on this workspace. Contact Hope Theory Labs to activate a pack; typed translation and offline packs remain available.';
}

function normalizePlanId(raw: unknown): PilotPlanId {
  if (raw === 'hospitality_pilot' || raw === 'custom_pack' || raw === 'starter_pack') {
    return raw;
  }
  return 'starter_pack';
}

/** In-memory daily usage & pilot-pack store for development, unit tests, and local runs. */
export class MemoryUsageQuotaStore implements UsageQuotaStore {
  private readonly usage = new Map<string, number>();
  private readonly packs = new Map<string, PilotPackEntitlement>();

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

  async getPack(uid: string): Promise<PilotPackEntitlement | null> {
    const existing = this.packs.get(uid);
    return existing ? { ...existing } : null;
  }

  async addPackSeconds(uid: string, deltaSeconds: number): Promise<PilotPackEntitlement | null> {
    const existing = this.packs.get(uid);
    if (!existing) return null;
    const safeDelta = Math.max(0, Math.round(deltaSeconds));
    const next: PilotPackEntitlement = {
      ...existing,
      usedSeconds: existing.usedSeconds + safeDelta,
    };
    this.packs.set(uid, next);
    return { ...next };
  }

  async grantPack(uid: string, grant: GrantPackInput): Promise<PilotPackEntitlement> {
    const existing = this.packs.get(uid);
    const keepUnexpiredRemaining =
      existing && !grant.resetUsed && existing.expiresAtMs > grant.grantedAtMs;
    const nextTotalSeconds = keepUnexpiredRemaining
      ? existing.totalSeconds + Math.max(0, Math.round(grant.totalSeconds))
      : Math.max(0, Math.round(grant.totalSeconds));
    const nextUsedSeconds = keepUnexpiredRemaining ? existing.usedSeconds : 0;
    const nextExpiresAtMs = keepUnexpiredRemaining
      ? Math.max(existing.expiresAtMs, grant.expiresAtMs)
      : grant.expiresAtMs;

    const record: PilotPackEntitlement = {
      planId: grant.planId,
      totalSeconds: nextTotalSeconds,
      usedSeconds: nextUsedSeconds,
      expiresAtMs: nextExpiresAtMs,
      grantedAtMs: grant.grantedAtMs,
      ...(grant.note ? { note: grant.note } : {}),
    };
    this.packs.set(uid, record);
    return { ...record };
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

interface FirestoreValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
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

function readIntField(fields: Record<string, FirestoreValue> | undefined, name: string): number {
  const raw = fields?.[name]?.integerValue ?? fields?.[name]?.doubleValue ?? 0;
  return Math.max(0, Math.round(Number(raw) || 0));
}

function parseFirestorePack(fields: Record<string, FirestoreValue> | undefined): PilotPackEntitlement | null {
  if (!fields) return null;
  const totalSeconds = readIntField(fields, 'totalSeconds');
  const expiresAtMs = readIntField(fields, 'expiresAtMs');
  if (totalSeconds <= 0 || expiresAtMs <= 0) return null;
  const usedSeconds = readIntField(fields, 'usedSeconds');
  const grantedAtMs = readIntField(fields, 'grantedAtMs');
  const planId = normalizePlanId(fields.planId?.stringValue);
  const note = fields.note?.stringValue?.trim();
  return {
    planId,
    totalSeconds,
    usedSeconds,
    expiresAtMs,
    grantedAtMs,
    ...(note ? { note } : {}),
  };
}

/**
 * Persists per-user daily live seconds (`usage/{uid}/days/{YYYY-MM-DD}`) and active commercial
 * pilot minute packs (`usage/{uid}/entitlements/active`) in Firestore using the Firestore REST
 * API + GCP metadata/ADC token, with an in-memory fallback cache so transient metadata or network
 * issues never crash an active voice session.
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

  private packDocumentPath(uid: string): string {
    const safeUid = encodeDocSegment(uid);
    return `projects/${encodeURIComponent(this.projectId)}/databases/${encodeURIComponent(this.databaseId)}/documents/usage/${safeUid}/entitlements/active`;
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
        fields?: Record<string, FirestoreValue>;
      };
      return readIntField(doc.fields, 'secondsUsed');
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

  async getPack(uid: string): Promise<PilotPackEntitlement | null> {
    const token = await this.resolveToken();
    if (!token) {
      return this.fallback.getPack(uid);
    }

    const url = `https://firestore.googleapis.com/v1/${this.packDocumentPath(uid)}`;
    try {
      const res = await this.fetchFn(url, {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`Firestore pack GET failed (${res.status})`);
      const doc = (await res.json()) as { fields?: Record<string, FirestoreValue> };
      return parseFirestorePack(doc.fields);
    } catch (err) {
      this.warnFallback(err);
      return this.fallback.getPack(uid);
    }
  }

  async addPackSeconds(uid: string, deltaSeconds: number): Promise<PilotPackEntitlement | null> {
    const safeDelta = Math.max(0, Math.round(deltaSeconds));
    const token = await this.resolveToken();
    if (!token) {
      return this.fallback.addPackSeconds(uid, safeDelta);
    }

    const existing = await this.getPack(uid);
    if (!existing) return null;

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
                document: this.packDocumentPath(uid),
                fieldTransforms: [
                  {
                    fieldPath: 'usedSeconds',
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
      if (!res.ok) throw new Error(`Firestore pack commit failed (${res.status})`);
      const body = (await res.json()) as {
        writeResults?: Array<{
          transformResults?: Array<{ integerValue?: string; doubleValue?: number }>;
        }>;
      };
      const updatedRaw =
        body.writeResults?.[0]?.transformResults?.[0]?.integerValue ??
        body.writeResults?.[0]?.transformResults?.[0]?.doubleValue;
      const usedSeconds =
        updatedRaw !== undefined
          ? Math.max(0, Math.round(Number(updatedRaw) || 0))
          : existing.usedSeconds + safeDelta;
      return { ...existing, usedSeconds };
    } catch (err) {
      this.warnFallback(err);
      return this.fallback.addPackSeconds(uid, safeDelta);
    }
  }

  async grantPack(uid: string, grant: GrantPackInput): Promise<PilotPackEntitlement> {
    const token = await this.resolveToken();
    if (!token) {
      return this.fallback.grantPack(uid, grant);
    }

    const existing = await this.getPack(uid);
    const keepUnexpiredRemaining =
      existing && !grant.resetUsed && existing.expiresAtMs > grant.grantedAtMs;
    const nextTotalSeconds = keepUnexpiredRemaining
      ? existing.totalSeconds + Math.max(0, Math.round(grant.totalSeconds))
      : Math.max(0, Math.round(grant.totalSeconds));
    const nextUsedSeconds = keepUnexpiredRemaining ? existing.usedSeconds : 0;
    const nextExpiresAtMs = keepUnexpiredRemaining
      ? Math.max(existing.expiresAtMs, grant.expiresAtMs)
      : grant.expiresAtMs;

    const record: PilotPackEntitlement = {
      planId: grant.planId,
      totalSeconds: nextTotalSeconds,
      usedSeconds: nextUsedSeconds,
      expiresAtMs: nextExpiresAtMs,
      grantedAtMs: grant.grantedAtMs,
      ...(grant.note ? { note: grant.note } : {}),
    };

    const url = `https://firestore.googleapis.com/v1/${this.packDocumentPath(uid)}`;
    const fields: Record<string, FirestoreValue> = {
      planId: { stringValue: record.planId },
      totalSeconds: { integerValue: String(record.totalSeconds) },
      usedSeconds: { integerValue: String(record.usedSeconds) },
      expiresAtMs: { integerValue: String(record.expiresAtMs) },
      grantedAtMs: { integerValue: String(record.grantedAtMs) },
    };
    if (record.note) {
      fields.note = { stringValue: record.note };
    }

    try {
      const res = await this.fetchFn(url, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ fields }),
      });
      if (!res.ok) throw new Error(`Firestore pack PATCH failed (${res.status})`);
      return record;
    } catch (err) {
      this.warnFallback(err);
      return this.fallback.grantPack(uid, grant);
    }
  }
}

export interface DailyUsageLimiterOptions {
  store: UsageQuotaStore;
  /** Daily live voice allowance per user in minutes when no active pilot pack exists. Set to 0 to disable daily caps. */
  dailyLimitMinutes: number;
  /** When true, live voice requires an active, unexpired pilot pack (no free daily fallback). */
  requireActivePack?: boolean;
  now?: () => number;
}

export interface GrantMinutesRequest {
  planId?: PilotPlanId;
  minutes: number;
  validDays?: number;
  resetUsed?: boolean;
  note?: string;
}

export class DailyUsageLimiter {
  private readonly store: UsageQuotaStore;
  private readonly limitSeconds: number;
  private readonly limitMinutes: number;
  private readonly requireActivePack: boolean;
  private readonly now: () => number;

  constructor(options: DailyUsageLimiterOptions) {
    this.store = options.store;
    this.limitMinutes = Math.max(0, Math.round(options.dailyLimitMinutes));
    this.limitSeconds = this.limitMinutes * 60;
    this.requireActivePack = Boolean(options.requireActivePack);
    this.now = options.now ?? (() => Date.now());
  }

  private buildDailyStatus(usedSeconds: number, nowMs: number): UsageStatus {
    const retryAfterSec = secondsUntilNextUtcMidnight(nowMs);
    if (this.limitSeconds === 0) {
      return {
        allowed: true,
        quotaMode: 'daily',
        planId: 'free',
        usedSeconds,
        limitSeconds: 0,
        limitMinutes: 0,
        remainingSeconds: Number.MAX_SAFE_INTEGER,
        remainingMinutes: 999,
        retryAfterSec,
        packExpiresAt: null,
      };
    }
    const remainingSeconds = Math.max(0, this.limitSeconds - usedSeconds);
    const remainingMinutes = Math.ceil(remainingSeconds / 60);
    const allowed = remainingSeconds > 0;
    return {
      allowed,
      quotaMode: 'daily',
      planId: 'free',
      usedSeconds,
      limitSeconds: this.limitSeconds,
      limitMinutes: this.limitMinutes,
      remainingSeconds,
      remainingMinutes,
      retryAfterSec,
      packExpiresAt: null,
      ...(allowed ? {} : { message: buildQuotaExhaustedMessage(this.limitMinutes, retryAfterSec) }),
    };
  }

  private buildPackStatus(pack: PilotPackEntitlement, nowMs: number): UsageStatus {
    const expired = pack.expiresAtMs <= nowMs;
    const remainingSeconds = expired ? 0 : Math.max(0, pack.totalSeconds - pack.usedSeconds);
    const remainingMinutes = Math.ceil(remainingSeconds / 60);
    const limitMinutes = Math.ceil(pack.totalSeconds / 60);
    const allowed = !expired && remainingSeconds > 0;
    return {
      allowed,
      quotaMode: 'pack',
      planId: pack.planId,
      usedSeconds: pack.usedSeconds,
      limitSeconds: pack.totalSeconds,
      limitMinutes,
      remainingSeconds,
      remainingMinutes,
      retryAfterSec: 3600,
      packExpiresAt: new Date(pack.expiresAtMs).toISOString(),
      ...(allowed ? {} : { message: buildPackExhaustedMessage(expired) }),
    };
  }

  private buildPackRequiredStatus(): UsageStatus {
    return {
      allowed: false,
      quotaMode: 'pack',
      planId: 'free',
      usedSeconds: 0,
      limitSeconds: 0,
      limitMinutes: 0,
      remainingSeconds: 0,
      remainingMinutes: 0,
      retryAfterSec: 3600,
      packExpiresAt: null,
      message: buildPackRequiredMessage(),
    };
  }

  async check(uid: string): Promise<UsageStatus> {
    const nowMs = this.now();
    const pack = this.store.getPack ? await this.store.getPack(uid) : null;
    if (pack) {
      if (pack.expiresAtMs > nowMs || this.requireActivePack) {
        return this.buildPackStatus(pack, nowMs);
      }
    } else if (this.requireActivePack) {
      return this.buildPackRequiredStatus();
    }

    const usedSeconds = await this.store.getUsedSeconds(uid, utcDayKey(nowMs));
    return this.buildDailyStatus(usedSeconds, nowMs);
  }

  async record(uid: string, deltaSeconds: number): Promise<UsageRecordResult> {
    const nowMs = this.now();
    const pack = this.store.getPack ? await this.store.getPack(uid) : null;
    if (pack && (pack.expiresAtMs > nowMs || this.requireActivePack)) {
      const updated = this.store.addPackSeconds
        ? await this.store.addPackSeconds(uid, deltaSeconds)
        : { ...pack, usedSeconds: pack.usedSeconds + Math.max(0, Math.round(deltaSeconds)) };
      const status = this.buildPackStatus(updated ?? pack, nowMs);
      return {
        ...status,
        exceeded: !status.allowed,
      };
    }

    if (this.requireActivePack) {
      const status = this.buildPackRequiredStatus();
      return { ...status, exceeded: true };
    }

    const usedSeconds = await this.store.addSeconds(uid, utcDayKey(nowMs), deltaSeconds);
    const status = this.buildDailyStatus(usedSeconds, nowMs);
    return {
      ...status,
      exceeded: !status.allowed,
    };
  }

  async grantPack(uid: string, request: GrantMinutesRequest): Promise<UsageStatus> {
    if (!this.store.grantPack) {
      throw new Error('Configured quota store does not support pilot packs.');
    }
    const nowMs = this.now();
    const safeMinutes = Math.max(1, Math.min(6000, Math.round(request.minutes)));
    const safeValidDays = Math.max(1, Math.min(365, Math.round(request.validDays ?? 60)));
    const entitlement = await this.store.grantPack(uid, {
      planId: normalizePlanId(request.planId),
      totalSeconds: safeMinutes * 60,
      expiresAtMs: nowMs + safeValidDays * 24 * 60 * 60 * 1000,
      grantedAtMs: nowMs,
      resetUsed: request.resetUsed,
      note: request.note?.trim().slice(0, 160),
    });
    return this.buildPackStatus(entitlement, nowMs);
  }
}
