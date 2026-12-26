import crypto from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { z } from 'zod';
import { isSupportedLanguageCode, VOICE_OPTIONS, type VoicePreset } from '../utils/languages.ts';
import { logger } from './logger.ts';

const VALID_VOICE_IDS = new Set<string>(VOICE_OPTIONS.map((v) => v.id));

let cachedEphemeralSecret: string | null = null;

export function resolveSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  if (!cachedEphemeralSecret) {
    cachedEphemeralSecret = crypto.randomBytes(32).toString('hex');
    if (process.env.NODE_ENV === 'production') {
      logger.warn(
        'SESSION_SECRET is not set; using process-local ephemeral secret. Set SESSION_SECRET (>=32 chars) for multi-instance Cloud Run deployments.',
      );
    }
  }
  return cachedEphemeralSecret;
}

function hashBinding(ip: string, userAgent: string): string {
  return crypto
    .createHash('sha256')
    .update(`${ip}|${userAgent.slice(0, 120)}`)
    .digest('base64url')
    .slice(0, 16);
}

export interface SessionTokenPayload {
  sid: string;
  bnd: string;
  iat: number;
  exp: number;
}

export function createSessionToken(params: {
  ip: string;
  userAgent: string;
  ttlMs?: number;
  secret?: string;
}): { token: string; expiresAtMs: number; sessionId: string } {
  const secret = params.secret ?? resolveSessionSecret();
  const now = Date.now();
  const ttlMs = params.ttlMs ?? 15 * 60_000;
  const sessionId = crypto.randomUUID();
  const payload: SessionTokenPayload = {
    sid: sessionId,
    bnd: hashBinding(params.ip, params.userAgent),
    iat: now,
    exp: now + ttlMs,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const signature = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return {
    token: `${encoded}.${signature}`,
    expiresAtMs: payload.exp,
    sessionId,
  };
}

export function verifySessionToken(params: {
  token: string | null | undefined;
  ip: string;
  userAgent: string;
  secret?: string;
}): { valid: true; payload: SessionTokenPayload } | { valid: false; reason: string } {
  const raw = params.token?.trim();
  if (!raw) return { valid: false, reason: 'Missing session token.' };

  const dotIdx = raw.indexOf('.');
  if (dotIdx <= 0 || dotIdx === raw.length - 1) {
    return { valid: false, reason: 'Malformed session token.' };
  }

  const encoded = raw.slice(0, dotIdx);
  const sig = raw.slice(dotIdx + 1);
  const secret = params.secret ?? resolveSessionSecret();
  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return { valid: false, reason: 'Invalid session token signature.' };
  }

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf-8'),
    ) as SessionTokenPayload;
    if (!payload.sid || !payload.exp || Date.now() > payload.exp) {
      return { valid: false, reason: 'Session token expired.' };
    }
    const expectedBinding = hashBinding(params.ip, params.userAgent);
    if (payload.bnd !== expectedBinding) {
      return { valid: false, reason: 'Session token binding mismatch.' };
    }
    return { valid: true, payload };
  } catch {
    return { valid: false, reason: 'Corrupt session token payload.' };
  }
}

export async function verifyTurnstileToken(params: {
  token: string | undefined;
  remoteIp: string;
  secretKey?: string;
}): Promise<{ ok: boolean; reason?: string }> {
  const secretKey = params.secretKey ?? process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secretKey) {
    return { ok: true };
  }
  if (!params.token || !params.token.trim()) {
    return { ok: false, reason: 'Verification challenge token is required.' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5_000);
  try {
    const body = new URLSearchParams({
      secret: secretKey,
      response: params.token.trim(),
      remoteip: params.remoteIp,
    });
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      signal: controller.signal,
    });
    if (!res.ok) {
      return { ok: false, reason: 'Verification service temporarily unavailable.' };
    }
    const data = (await res.json()) as { success?: boolean };
    return data.success
      ? { ok: true }
      : { ok: false, reason: 'Human verification challenge failed. Please retry.' };
  } catch {
    return { ok: false, reason: 'Verification check timed out. Please retry.' };
  } finally {
    clearTimeout(timer);
  }
}

export function isAllowedOrigin(
  originHeader: string | undefined,
  hostHeader: string | undefined,
  options?: { isProduction?: boolean; allowedOriginsEnv?: string },
): boolean {
  const isProd = options?.isProduction ?? process.env.NODE_ENV === 'production';
  const envRaw = options?.allowedOriginsEnv ?? process.env.ALLOWED_ORIGINS ?? '';
  const explicitOrigins = new Set(
    envRaw
      .split(',')
      .map((s) => s.trim().toLowerCase().replace(/\/+$/, ''))
      .filter(Boolean),
  );

  if (!originHeader) {
    // WebSocket upgrades from browsers always include Origin.
    // Non-browser curl/tests in non-production without Origin are permitted only when not strict.
    return !isProd;
  }

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(originHeader);
  } catch {
    return false;
  }

  const normalizedOrigin = `${parsedOrigin.protocol}//${parsedOrigin.host}`.toLowerCase();
  if (explicitOrigins.size > 0) {
    return explicitOrigins.has(normalizedOrigin);
  }

  if (hostHeader && parsedOrigin.host.toLowerCase() === hostHeader.toLowerCase()) {
    return true;
  }

  if (
    !isProd &&
    (parsedOrigin.hostname === 'localhost' || parsedOrigin.hostname === '127.0.0.1')
  ) {
    return true;
  }

  return false;
}

export function extractBearerToken(req: IncomingMessage): string | null {
  const auth = req.headers.authorization;
  if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
    const token = auth.slice('Bearer '.length).trim();
    return token || null;
  }
  return null;
}

const langCodeSchema = z
  .string()
  .trim()
  .min(2)
  .max(10)
  .transform((val) => val.toLowerCase().split('-')[0] ?? '')
  .refine((val) => isSupportedLanguageCode(val), 'Unsupported language code.');

const voicePresetSchema = z
  .string()
  .trim()
  .refine((val): val is VoicePreset => VALID_VOICE_IDS.has(val), 'Unsupported voice preset.');

export const sessionRequestSchema = z.object({
  turnstileToken: z.string().trim().max(4096).optional(),
});

export const quickTranslateRequestSchema = z.object({
  text: z.string().trim().min(1, 'Please enter text to translate.').max(1500, 'Text exceeds maximum length of 1,500 characters.'),
  sourceLang: langCodeSchema,
  targetLang: langCodeSchema,
});

export const ttsRequestSchema = z.object({
  text: z.string().trim().min(1, 'Text is required for speech playback.').max(800, 'Text exceeds maximum length of 800 characters.'),
  langCode: langCodeSchema,
  voice: voicePresetSchema.optional(),
});

export const wsHelloSchema = z.object({
  type: z.literal('hello'),
  token: z.string().trim().min(10).max(512),
  sourceLang: langCodeSchema,
  targetLang: langCodeSchema,
  autoDetect: z.boolean().optional().default(false),
  voicePreset: voicePresetSchema.optional().default('mirror'),
  silenceMs: z.number().finite().min(300).max(3000).optional(),
  resumptionHandle: z.string().trim().max(512).optional(),
});

export const wsClientMessageSchema = z.union([
  z.object({
    audio: z.string().min(4).max(200_000),
  }),
  z.object({
    type: z.literal('endOfTurn'),
  }),
]);

export function toPublicError(err: unknown): { code: string; error: string } {
  if (err instanceof z.ZodError) {
    return {
      code: 'VALIDATION_ERROR',
      error: err.issues[0]?.message || 'Invalid request parameters.',
    };
  }
  const msg = err instanceof Error ? err.message : '';
  if (msg.includes('GEMINI_API_KEY')) {
    return {
      code: 'SERVICE_UNCONFIGURED',
      error: 'Translation service is temporarily unavailable.',
    };
  }
  if (/quota|429|resource_exhausted/i.test(msg)) {
    return {
      code: 'UPSTREAM_RATE_LIMITED',
      error: 'Translation capacity is temporarily busy. Please retry in a few seconds.',
    };
  }
  if (/timeout|abort/i.test(msg)) {
    return {
      code: 'UPSTREAM_TIMEOUT',
      error: 'Translation request timed out. Please try again.',
    };
  }
  return {
    code: 'UPSTREAM_ERROR',
    error: 'Live translation service encountered a temporary error. Please retry.',
  };
}
