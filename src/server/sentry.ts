import * as Sentry from '@sentry/node';
import { logger } from './logger.ts';

let initialized = false;

export function initServerSentry(version: string): void {
  const dsn = process.env.SENTRY_DSN?.trim();
  if (!dsn || initialized) return;

  Sentry.init({
    dsn,
    release: `verba@${version}`,
    environment: process.env.NODE_ENV || 'development',
    beforeSend(event) {
      if (event.request) {
        delete event.request.data;
        delete event.request.cookies;
        if (event.request.headers) {
          delete event.request.headers.authorization;
          delete event.request.headers.cookie;
        }
      }
      if (event.extra) {
        for (const key of ['text', 'sourceText', 'translatedText', 'audio', 'token', 'resumptionHandle']) {
          if (key in event.extra) {
            event.extra[key] = '[REDACTED]';
          }
        }
      }
      return event;
    },
  });

  initialized = true;
  logger.info('Server Sentry initialized with PII scrubbing enabled');
}

export function captureServerException(err: unknown, context?: Record<string, unknown>): void {
  if (!initialized) return;
  Sentry.withScope((scope) => {
    if (context) {
      scope.setContext('verba', context);
    }
    Sentry.captureException(err);
  });
}
