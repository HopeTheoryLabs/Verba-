import {
  getLanguageByCode,
  isSupportedLanguageCode,
  sanitizeConversationTone,
  type ConversationTone,
} from '../utils/languages.ts';

export const MAX_TRANSLATE_CHARS = 1500;
export const MAX_TTS_CHARS = 800;

export interface LiveSessionRequest {
  sourceLang: string;
  targetLang: string;
  sourceLangName: string;
  targetLangName: string;
  autoDetect: boolean;
  voicePreset: string;
  tone?: ConversationTone;
  resumptionHandle?: string;
  silenceDurationMs?: number;
}

export function parseConversationTone(value: unknown): ConversationTone {
  return sanitizeConversationTone(value);
}

/** Returns the canonical two-letter code, or null when Verba does not support the language. */
export function parseLanguageCode(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const code = value.trim();
  if (!code || code.length > 10 || !isSupportedLanguageCode(code)) return null;
  return getLanguageByCode(code).code;
}

/**
 * Parses the live-session query string. Language names are always looked up on the server:
 * they end up inside the model's system instruction, so client-supplied names are ignored.
 */
export function parseLiveSessionParams(params: URLSearchParams): LiveSessionRequest | null {
  const sourceLang = parseLanguageCode(params.get('sourceLang'));
  const targetLang = parseLanguageCode(params.get('targetLang'));
  if (!sourceLang || !targetLang || sourceLang === targetLang) return null;

  const silenceMs = Number(params.get('silenceMs'));
  const handle = params.get('resumptionHandle')?.trim();

  return {
    sourceLang,
    targetLang,
    sourceLangName: getLanguageByCode(sourceLang).name,
    targetLangName: getLanguageByCode(targetLang).name,
    autoDetect: params.get('autoDetect') === '1',
    voicePreset: params.get('voicePreset')?.trim().slice(0, 24) || 'mirror',
    tone: parseConversationTone(params.get('tone')),
    resumptionHandle: handle && handle.length <= 2048 ? handle : undefined,
    silenceDurationMs: Number.isFinite(silenceMs) && silenceMs > 0 ? silenceMs : undefined,
  };
}

/** Parses an HTTP upgrade target without throwing on malformed input. */
export function parseUpgradeUrl(rawUrl: string | undefined): URL | null {
  if (!rawUrl || !rawUrl.startsWith('/') || rawUrl.startsWith('//')) return null;
  try {
    // A fixed base keeps the attacker-controlled Host header out of URL parsing.
    return new URL(rawUrl, 'http://verba.internal');
  } catch {
    return null;
  }
}

/** Browsers always send Origin on WebSocket upgrades; it must match the host being served. */
export function isAllowedOrigin(
  origin: string | undefined,
  hosts: ReadonlyArray<string | undefined>,
  extraOrigins: readonly string[] = [],
): boolean {
  if (!origin) return true; // Non-browser client: the single-use ticket is still required.
  if (extraOrigins.includes(origin)) return true;
  try {
    const originHost = new URL(origin).host;
    return hosts.some((host) => host === originHost);
  } catch {
    return false;
  }
}
