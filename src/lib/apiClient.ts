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

async function performAuthedPost(
  url: string,
  body: Record<string, unknown>,
  token: string,
  appCheckToken: string | null,
): Promise<Response> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
  if (appCheckToken) {
    headers['X-Firebase-AppCheck'] = appCheckToken;
  }
  return fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

/**
 * Sends a Firebase-authenticated JSON POST request to Verba's backend proxy routes.
 * Automatically refreshes the Firebase ID token once if the server returns 401.
 */
export async function authPostJson<T>(
  url: string,
  body: Record<string, unknown> = {},
): Promise<T> {
  let token = await getAuthIdToken(false);
  if (!token) {
    throw new ApiAuthError();
  }
  let appCheckToken = await getAppCheckToken(false);

  let response = await performAuthedPost(url, body, token, appCheckToken);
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
      response = await performAuthedPost(url, body, token, appCheckToken);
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
