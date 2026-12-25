import crypto from 'node:crypto';

const GOOGLE_CERT_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

export interface VerifiedFirebaseUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
}

/** The token itself is unacceptable. Other errors mean verification could not be performed. */
export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthError';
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

type Certificates = Record<string, string>;

const MIN_FORCED_REFRESH_MS = 60_000;

function createCertificateStore(fetchImpl: typeof fetch) {
  let cached: { certs: Certificates; expiresAtMs: number; fetchedAtMs: number } | null = null;

  const refresh = async (): Promise<Certificates> => {
    const response = await fetchImpl(GOOGLE_CERT_URL, { signal: AbortSignal.timeout(5_000) });
    if (!response.ok) {
      throw new Error(`Unable to fetch Firebase verification certificates (${response.status}).`);
    }
    const certs = (await response.json()) as Certificates;
    const maxAge = /max-age=(\d+)/i.exec(response.headers.get('cache-control') ?? '');
    const maxAgeSec = maxAge ? Math.max(60, Math.min(86_400, Number(maxAge[1]))) : 3600;
    const now = Date.now();
    cached = { certs, expiresAtMs: now + maxAgeSec * 1000, fetchedAtMs: now };
    return certs;
  };

  return async (kid: string): Promise<string | undefined> => {
    if (!cached || Date.now() >= cached.expiresAtMs) return (await refresh())[kid];
    if (cached.certs[kid]) return cached.certs[kid];
    // Unknown key: Google may have rotated early. Forged key IDs must not trigger endless fetches.
    if (Date.now() - cached.fetchedAtMs < MIN_FORCED_REFRESH_MS) return undefined;
    return (await refresh())[kid];
  };
}

interface FirebaseTokenPayload {
  aud?: string;
  iss?: string;
  sub?: string;
  exp?: number;
  iat?: number;
  auth_time?: number;
  email?: string;
  email_verified?: boolean;
}

/**
 * Verifies Firebase Auth RS256 ID tokens against Google's published X.509 certificates using
 * Node's crypto module, so no service account is needed.
 */
export function createFirebaseTokenVerifier(options: {
  projectId: string;
  fetchImpl?: typeof fetch;
}): (idToken: string) => Promise<VerifiedFirebaseUser> {
  const { projectId } = options;
  const getCertificate = createCertificateStore(options.fetchImpl ?? fetch);

  return async (idToken) => {
    const segments = idToken.trim().split('.');
    if (segments.length !== 3) throw new AuthError('Invalid authentication token format.');
    const [headerB64, payloadB64, signatureB64] = segments;

    let header: { alg?: string; kid?: string };
    let payload: FirebaseTokenPayload;
    try {
      header = decodeJwtJson(headerB64);
      payload = decodeJwtJson(payloadB64);
    } catch {
      throw new AuthError('Malformed authentication token.');
    }

    if (header?.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
      throw new AuthError('Unsupported authentication token algorithm.');
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (payload?.aud !== projectId) {
      throw new AuthError('Authentication token audience mismatch.');
    }
    if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
      throw new AuthError('Authentication token issuer mismatch.');
    }
    if (typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 128) {
      throw new AuthError('Authentication token missing valid subject.');
    }
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
      throw new AuthError('Session expired. Please sign in again.');
    }
    if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
      throw new AuthError('Authentication token issued-at time is invalid.');
    }
    if (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + 300) {
      throw new AuthError('Authentication token auth time is invalid.');
    }

    const pem = await getCertificate(header.kid);
    if (!pem) throw new AuthError('Unknown authentication signing key.');

    const valid = crypto
      .createVerify('RSA-SHA256')
      .update(`${headerB64}.${payloadB64}`)
      .verify(pem, decodeBase64UrlToBuffer(signatureB64));
    if (!valid) throw new AuthError('Invalid authentication token signature.');

    return {
      uid: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : null,
      emailVerified: Boolean(payload.email_verified),
    };
  };
}

export function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader) return null;
  const match = /^Bearer\s+([A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+)$/.exec(
    authHeader.trim(),
  );
  return match ? match[1] : null;
}

interface WsTicketRecord {
  uid: string;
  expiresAtMs: number;
}

/**
 * Single-use, short-lived opaque ticket store for WebSocket authentication so Firebase JWTs
 * never appear in WebSocket URLs or proxy access logs.
 */
export class WsTicketStore {
  private tickets = new Map<string, WsTicketRecord>();
  private ttlMs: number;
  private maxTickets: number;

  constructor(options?: { ttlMs?: number; maxTickets?: number }) {
    this.ttlMs = options?.ttlMs ?? 30_000;
    this.maxTickets = options?.maxTickets ?? 500;
  }

  issue(uid: string, nowMs = Date.now()): string {
    this.prune(nowMs);
    if (this.tickets.size >= this.maxTickets) {
      const oldestKey = this.tickets.keys().next().value;
      if (oldestKey) this.tickets.delete(oldestKey);
    }
    const ticket = crypto.randomBytes(24).toString('base64url');
    this.tickets.set(ticket, { uid, expiresAtMs: nowMs + this.ttlMs });
    return ticket;
  }

  consume(ticket: string | null | undefined, nowMs = Date.now()): string | null {
    if (!ticket) return null;
    const record = this.tickets.get(ticket);
    if (!record) return null;
    this.tickets.delete(ticket);
    if (nowMs > record.expiresAtMs) return null;
    return record.uid;
  }

  prune(nowMs = Date.now()): void {
    for (const [key, rec] of this.tickets.entries()) {
      if (nowMs > rec.expiresAtMs) {
        this.tickets.delete(key);
      }
    }
  }
}
