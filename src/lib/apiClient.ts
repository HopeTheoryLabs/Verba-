import { getAppCheckToken, getAuthIdToken } from './firebase';

export class ApiAuthError extends Error {
  constructor(message = 'Please sign in with Google to use live translation.') {
    super(message);
    this.name = 'ApiAuthError';
  }
}

export class ApiRateLimitError extends Error {
  retryAfterSec: number;
  constructor(message: string, retryAfterSec = 30) {
    super(message);
    this.name = 'ApiRateLimitError';
    this.retryAfterSec = retryAfterSec;
  }
}

async function performAuthedRequest(
  method: 'GET' | 'POST',
  url: string,
  token: string,
  appCheckToken: string | null,
  body?: Record<string, unknown>,
): Promise<Response> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };
  if (method === 'POST') {
    headers['Content-Type'] = 'application/json';
  }
  if (appCheckToken) {
    headers['X-Firebase-AppCheck'] = appCheckToken;
  }
  return fetch(url, {
    method,
    headers,
    ...(method === 'POST' ? { body: JSON.stringify(body ?? {}) } : {}),
  });
}

async function authRequestJson<T>(
  method: 'GET' | 'POST',
  url: string,
  body?: Record<string, unknown>,
): Promise<T> {
  let token = await getAuthIdToken(false);
  if (!token) {
    throw new ApiAuthError();
  }
  let appCheckToken = await getAppCheckToken(false);

  let response = await performAuthedRequest(method, url, token, appCheckToken, body);
  if (response.status === 401) {
    const [refreshedToken, refreshedAppCheck] = await Promise.all([
      getAuthIdToken(true),
      getAppCheckToken(true),
    ]);
    if (
      (refreshedToken && refreshedToken !== token) ||
      (refreshedAppCheck && refreshedAppCheck !== appCheckToken)
    ) {
      token = refreshedToken ?? token;
      appCheckToken = refreshedAppCheck ?? appCheckToken;
      response = await performAuthedRequest(method, url, token, appCheckToken, body);
    }
  }

  const parsed = (await response.json().catch(() => ({}))) as {
    error?: string;
    retryAfterSec?: number;
  };

  if (response.status === 401) {
    throw new ApiAuthError(parsed.error || 'Session expired. Please sign in with Google again.');
  }

  if (response.status === 429) {
    throw new ApiRateLimitError(
      parsed.error || 'Rate limit reached. Please pause briefly before trying again.',
      parsed.retryAfterSec ?? 30,
    );
  }

  if (!response.ok) {
    throw new Error(parsed.error || `Request failed (${response.status}).`);
  }

  return parsed as T;
}

/**
 * Sends a Firebase-authenticated JSON POST request to Verba's backend proxy routes.
 * Automatically refreshes the Firebase ID token once if the server returns 401.
 */
export async function authPostJson<T>(
  url: string,
  body: Record<string, unknown> = {},
): Promise<T> {
  return authRequestJson<T>('POST', url, body);
}

/**
 * Sends a Firebase-authenticated JSON GET request to Verba's backend routes.
 */
export async function authGetJson<T>(url: string): Promise<T> {
  return authRequestJson<T>('GET', url);
}

export type UsageQuotaMode = 'daily' | 'pack';
export type UsagePlanId = 'free' | 'starter_pack' | 'hospitality_pilot' | 'custom_pack';

export interface UsageBalance {
  allowed: boolean;
  quotaMode: UsageQuotaMode;
  planId: UsagePlanId;
  usedSeconds: number;
  limitSeconds: number;
  limitMinutes: number;
  remainingSeconds: number;
  remainingMinutes: number;
  retryAfterSec: number;
  packExpiresAt: string | null;
  message?: string;
}

/**
 * Fetches the authenticated user's live-voice quota or active pilot minute pack.
 * Returns null when offline or unreachable so UI chrome fails silently.
 */
export async function fetchUsageBalance(): Promise<UsageBalance | null> {
  try {
    const data = await authGetJson<Partial<UsageBalance>>('/api/usage');
    if (
      typeof data.allowed !== 'boolean' ||
      typeof data.remainingMinutes !== 'number' ||
      typeof data.limitMinutes !== 'number'
    ) {
      return null;
    }
    return {
      allowed: data.allowed,
      quotaMode: data.quotaMode === 'pack' ? 'pack' : 'daily',
      planId:
        data.planId === 'starter_pack' ||
        data.planId === 'hospitality_pilot' ||
        data.planId === 'custom_pack'
          ? data.planId
          : 'free',
      usedSeconds: typeof data.usedSeconds === 'number' ? data.usedSeconds : 0,
      limitSeconds: typeof data.limitSeconds === 'number' ? data.limitSeconds : data.limitMinutes * 60,
      limitMinutes: data.limitMinutes,
      remainingSeconds:
        typeof data.remainingSeconds === 'number'
          ? data.remainingSeconds
          : data.remainingMinutes * 60,
      remainingMinutes: data.remainingMinutes,
      retryAfterSec: typeof data.retryAfterSec === 'number' ? data.retryAfterSec : 0,
      packExpiresAt: typeof data.packExpiresAt === 'string' ? data.packExpiresAt : null,
      ...(typeof data.message === 'string' ? { message: data.message } : {}),
    };
  } catch {
    return null;
  }
}

const pronunciationCache = new Map<string, string>();

/**
 * Fetches a phonetic Latin pronunciation guide for non-Latin text via Verba's backend.
 * Returns an empty string on failure so caption rendering stays resilient.
 */
export async function fetchPronunciationGuide(params: {
  text: string;
  langName: string;
}): Promise<string> {
  const cleanText = params.text.trim();
  if (!cleanText) return '';
  const cacheKey = `${params.langName.toLowerCase()}|${cleanText}`;
  const cached = pronunciationCache.get(cacheKey);
  if (cached !== undefined) return cached;

  try {
    const res = await authPostJson<{ pronunciation?: string }>('/api/pronounce', {
      text: cleanText,
      langName: params.langName,
    });
    const result = (res.pronunciation ?? '').trim();
    if (pronunciationCache.size > 150) {
      const firstKey = pronunciationCache.keys().next().value;
      if (firstKey) pronunciationCache.delete(firstKey);
    }
    pronunciationCache.set(cacheKey, result);
    return result;
  } catch {
    return '';
  }
}

