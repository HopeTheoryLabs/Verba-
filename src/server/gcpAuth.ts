import { createSign } from 'node:crypto';

const METADATA_TOKEN_URL =
  'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token';
const OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const FIRESTORE_SCOPE = 'https://www.googleapis.com/auth/datastore';
const EXPIRY_SKEW_MS = 60_000;
const METADATA_CACHE_MS = 4 * 60_000;
const DEFAULT_TOKEN_TTL_SEC = 3_600;

export interface ServiceAccountCredentials {
  clientEmail: string;
  privateKey: string;
  tokenUri: string;
}

export interface GcpAccessTokenResult {
  token: string;
  expiresAtMs: number;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

/**
 * Parses a JSON service-account credential blob from GOOGLE_SERVICE_ACCOUNT_JSON or
 * FIREBASE_SERVICE_ACCOUNT_JSON. Returns null when unset or invalid.
 */
export function parseServiceAccountCredentials(
  env: NodeJS.ProcessEnv = process.env,
): ServiceAccountCredentials | null {
  const raw =
    env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim() || env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as {
      client_email?: unknown;
      private_key?: unknown;
      token_uri?: unknown;
    };
    const clientEmail = typeof parsed.client_email === 'string' ? parsed.client_email.trim() : '';
    const privateKeyRaw = typeof parsed.private_key === 'string' ? parsed.private_key : '';
    const privateKey = privateKeyRaw.replace(/\\n/g, '\n').trim();
    if (!clientEmail || !privateKey) return null;
    const tokenUri =
      typeof parsed.token_uri === 'string' && parsed.token_uri.startsWith('https://')
        ? parsed.token_uri
        : OAUTH_TOKEN_URL;
    return { clientEmail, privateKey, tokenUri };
  } catch {
    return null;
  }
}

/**
 * Builds an RS256-signed JWT assertion for the Google OAuth2 jwt-bearer grant.
 */
export function createServiceAccountJwt(
  credentials: ServiceAccountCredentials,
  nowMs: number = Date.now(),
  scope: string = FIRESTORE_SCOPE,
): string {
  const iat = Math.floor(nowMs / 1000);
  const exp = iat + DEFAULT_TOKEN_TTL_SEC;
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: credentials.clientEmail,
      scope,
      aud: credentials.tokenUri,
      iat,
      exp,
    }),
  );
  const unsigned = `${header}.${payload}`;
  const signer = createSign('RSA-SHA256');
  signer.update(unsigned);
  signer.end();
  const signature = base64UrlEncode(signer.sign(credentials.privateKey));
  return `${unsigned}.${signature}`;
}

async function exchangeServiceAccountToken(
  credentials: ServiceAccountCredentials,
  fetchFn: typeof fetch,
  nowMs: number,
): Promise<GcpAccessTokenResult | null> {
  const assertion = createServiceAccountJwt(credentials, nowMs);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3_000);
  timeout.unref();
  try {
    const res = await fetchFn(credentials.tokenUri, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }).toString(),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { access_token?: unknown; expires_in?: unknown };
    if (typeof data.access_token !== 'string' || !data.access_token) return null;
    const expiresInSec =
      typeof data.expires_in === 'number' && Number.isFinite(data.expires_in) && data.expires_in > 0
        ? data.expires_in
        : DEFAULT_TOKEN_TTL_SEC;
    return {
      token: data.access_token,
      expiresAtMs: nowMs + expiresInSec * 1000,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchMetadataToken(
  fetchFn: typeof fetch,
  nowMs: number,
): Promise<GcpAccessTokenResult | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1_500);
  timeout.unref();
  try {
    const res = await fetchFn(METADATA_TOKEN_URL, {
      headers: { 'Metadata-Flavor': 'Google' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { access_token?: unknown };
    if (typeof data.access_token !== 'string' || !data.access_token) return null;
    return {
      token: data.access_token,
      expiresAtMs: nowMs + METADATA_CACHE_MS,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Resolves a Firestore OAuth2 access token with in-memory expiry caching:
 * 1. GOOGLE_OAUTH_ACCESS_TOKEN (explicit static/injected token)
 * 2. GOOGLE_SERVICE_ACCOUNT_JSON / FIREBASE_SERVICE_ACCOUNT_JSON (RS256 JWT exchange for Vercel/external hosts)
 * 3. GCP Compute Metadata server (Cloud Run / GCE)
 */
export function createGcpAccessTokenResolver(options: {
  fetchFn?: typeof fetch;
  env?: NodeJS.ProcessEnv;
  now?: () => number;
} = {}): () => Promise<string | null> {
  const fetchFn = options.fetchFn ?? fetch;
  const env = options.env ?? process.env;
  const now = options.now ?? (() => Date.now());
  let cached: GcpAccessTokenResult | null = null;

  return async () => {
    const explicit = env.GOOGLE_OAUTH_ACCESS_TOKEN?.trim();
    if (explicit) return explicit;

    const nowMs = now();
    if (cached && nowMs < cached.expiresAtMs - EXPIRY_SKEW_MS) {
      return cached.token;
    }

    const credentials = parseServiceAccountCredentials(env);
    if (credentials) {
      const minted = await exchangeServiceAccountToken(credentials, fetchFn, nowMs);
      if (minted) {
        cached = minted;
        return minted.token;
      }
      return null;
    }

    const metadata = await fetchMetadataToken(fetchFn, nowMs);
    if (metadata) {
      cached = metadata;
      return metadata.token;
    }
    return null;
  };
}
