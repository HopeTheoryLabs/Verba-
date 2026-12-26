import crypto from 'node:crypto';

const APP_CHECK_JWKS_URL = 'https://firebaseappcheck.googleapis.com/v1/jwks';
const MIN_FORCED_REFRESH_MS = 60_000;

interface JsonWebKeyWithKid {
  kid?: string;
  kty?: string;
  alg?: string;
  n?: string;
  e?: string;
}

interface JwksResponse {
  keys?: JsonWebKeyWithKid[];
}

interface AppCheckPayload {
  aud?: string[] | string;
  iss?: string;
  sub?: string;
  exp?: number;
  iat?: number;
}

export class AppCheckError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AppCheckError';
  }
}

function decodeBase64UrlToBuffer(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64');
}

function decodeJwtJson<T>(segment: string): T {
  return JSON.parse(decodeBase64UrlToBuffer(segment).toString('utf8')) as T;
}

function createJwksStore(fetchImpl: typeof fetch) {
  let cached: {
    keys: Map<string, crypto.KeyObject>;
    expiresAtMs: number;
    fetchedAtMs: number;
  } | null = null;

  const refresh = async (): Promise<Map<string, crypto.KeyObject>> => {
    const response = await fetchImpl(APP_CHECK_JWKS_URL, { signal: AbortSignal.timeout(5_000) });
    if (!response.ok) {
      throw new Error(`Unable to fetch Firebase App Check JWKS (${response.status}).`);
    }
    const body = (await response.json()) as JwksResponse;
    const keys = new Map<string, crypto.KeyObject>();
    for (const jwk of body.keys ?? []) {
      if (jwk.kid && jwk.kty === 'RSA' && jwk.n && jwk.e) {
        keys.set(
          jwk.kid,
          crypto.createPublicKey({
            key: { kty: 'RSA', n: jwk.n, e: jwk.e },
            format: 'jwk',
          }),
        );
      }
    }
    const maxAge = /max-age=(\d+)/i.exec(response.headers.get('cache-control') ?? '');
    const maxAgeSec = maxAge ? Math.max(60, Math.min(86_400, Number(maxAge[1]))) : 3600;
    const now = Date.now();
    cached = { keys, expiresAtMs: now + maxAgeSec * 1000, fetchedAtMs: now };
    return keys;
  };

  return async (kid: string): Promise<crypto.KeyObject | undefined> => {
    if (!cached || Date.now() >= cached.expiresAtMs) return (await refresh()).get(kid);
    const hit = cached.keys.get(kid);
    if (hit) return hit;
    if (Date.now() - cached.fetchedAtMs < MIN_FORCED_REFRESH_MS) return undefined;
    return (await refresh()).get(kid);
  };
}

/**
 * Verifies Firebase App Check RS256 JWTs against Google's published JWKS without requiring
 * a service account. Expects the numeric Firebase project number for issuer/audience checks.
 */
export function createAppCheckVerifier(options: {
  projectNumber: string;
  projectId?: string;
  fetchImpl?: typeof fetch;
}): (token: string) => Promise<{ appId: string }> {
  const projectNumber = options.projectNumber.trim();
  if (!/^\d+$/.test(projectNumber)) {
    throw new Error('FIREBASE_PROJECT_NUMBER must be a numeric project number when App Check is enabled.');
  }
  const expectedIssuer = `https://firebaseappcheck.googleapis.com/${projectNumber}`;
  const validAudiences = new Set([`projects/${projectNumber}`]);
  if (options.projectId?.trim()) {
    validAudiences.add(`projects/${options.projectId.trim()}`);
  }
  const getKey = createJwksStore(options.fetchImpl ?? fetch);

  return async (token) => {
    const segments = token.trim().split('.');
    if (segments.length !== 3) throw new AppCheckError('Invalid App Check token format.');
    const [headerB64, payloadB64, signatureB64] = segments;

    let header: { alg?: string; kid?: string; typ?: string };
    let payload: AppCheckPayload;
    try {
      header = decodeJwtJson(headerB64);
      payload = decodeJwtJson(payloadB64);
    } catch {
      throw new AppCheckError('Malformed App Check token.');
    }

    if (header?.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
      throw new AppCheckError('Unsupported App Check token algorithm.');
    }
    if (payload?.iss !== expectedIssuer) {
      throw new AppCheckError('App Check token issuer mismatch.');
    }
    const audList = Array.isArray(payload.aud)
      ? payload.aud
      : typeof payload.aud === 'string'
        ? [payload.aud]
        : [];
    if (!audList.some((aud) => validAudiences.has(aud))) {
      throw new AppCheckError('App Check token audience mismatch.');
    }
    if (typeof payload.sub !== 'string' || !payload.sub) {
      throw new AppCheckError('App Check token missing subject.');
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
      throw new AppCheckError('App Check token expired.');
    }
    if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
      throw new AppCheckError('App Check token issued-at time is invalid.');
    }

    const key = await getKey(header.kid);
    if (!key) throw new AppCheckError('Unknown App Check signing key.');

    const valid = crypto
      .createVerify('RSA-SHA256')
      .update(`${headerB64}.${payloadB64}`)
      .verify(key, decodeBase64UrlToBuffer(signatureB64));
    if (!valid) throw new AppCheckError('Invalid App Check token signature.');

    return { appId: payload.sub };
  };
}
