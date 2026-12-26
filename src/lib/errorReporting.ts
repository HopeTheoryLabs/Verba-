import { version } from '../../package.json';

export interface ScrubbedErrorReport {
  name: string;
  message: string;
  route: string;
  release: string;
  context?: string;
}

const MAX_MESSAGE_CHARS = 240;

/**
 * Strips emails, JWTs, bearer tokens, and Google API keys from client error messages
 * so neither user PII nor transcript snippets ever leave the browser in telemetry.
 */
export function scrubErrorMessage(raw: string): string {
  return raw
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted-email]')
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [redacted-token]')
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, '[redacted-jwt]')
    .replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, '[redacted-key]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_MESSAGE_CHARS);
}

export function buildErrorReport(
  error: unknown,
  context?: string,
  route = typeof window !== 'undefined' ? window.location.pathname : '/',
): ScrubbedErrorReport {
  const errObj = error instanceof Error ? error : new Error(String(error ?? 'Unknown error'));
  return {
    name: scrubErrorMessage(errObj.name || 'Error').slice(0, 64) || 'Error',
    message: scrubErrorMessage(errObj.message || 'Unknown error'),
    route: route.split('?')[0].slice(0, 120) || '/',
    release: version,
    ...(context ? { context: context.slice(0, 64) } : {}),
  };
}

/**
 * Sends a PII-scrubbed frontend error report only when `VITE_ERROR_REPORTING_URL` is configured.
 * By default (unset), this is a silent no-op with zero third-party requests.
 */
export function reportClientError(error: unknown, context?: string): void {
  const endpoint =
    typeof import.meta !== 'undefined'
      ? (import.meta.env?.VITE_ERROR_REPORTING_URL as string | undefined)?.trim()
      : undefined;
  if (!endpoint) return;

  try {
    const payload = JSON.stringify(buildErrorReport(error, context));
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'application/json' });
      if (navigator.sendBeacon(endpoint, blob)) return;
    }
    if (typeof fetch === 'function') {
      void fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true,
      }).catch(() => undefined);
    }
  } catch {
    // Error reporting must never crash the app.
  }
}

let installed = false;

export function installGlobalErrorReporting(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  window.addEventListener('error', (event) => {
    reportClientError(event.error ?? event.message, 'window.error');
  });
  window.addEventListener('unhandledrejection', (event) => {
    reportClientError(event.reason, 'window.unhandledrejection');
  });
}
