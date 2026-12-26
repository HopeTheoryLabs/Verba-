import * as Sentry from '@sentry/react';

let initialized = false;

export function initClientSentry(): void {
  const dsn = import.meta.env.VITE_SENTRY_DSN?.trim();
  if (!dsn || initialized) return;

  Sentry.init({
    dsn,
    release: `verba@${typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '2.0.0'}`,
    environment: import.meta.env.MODE,
    beforeSend(event) {
      // Never leak spoken transcripts, audio, or session tokens to telemetry
      if (event.breadcrumbs) {
        event.breadcrumbs = event.breadcrumbs.filter((b) => b.category !== 'console');
      }
      if (event.extra) {
        for (const key of ['sourceText', 'translatedText', 'text', 'audio', 'token']) {
          if (key in event.extra) event.extra[key] = '[REDACTED]';
        }
      }
      return event;
    },
  });

  initialized = true;
}

export function captureClientException(err: unknown, context?: Record<string, string>): void {
  if (!initialized) return;
  Sentry.withScope((scope) => {
    if (context) {
      for (const [k, v] of Object.entries(context)) {
        scope.setTag(k, v);
      }
    }
    Sentry.captureException(err);
  });
}
