import pino from 'pino';

const isTest = process.env.NODE_ENV === 'test' || Boolean(process.env.VITEST);

export const logger = pino({
  level: isTest ? 'silent' : process.env.LOG_LEVEL || 'info',
  base: {
    service: 'verba',
  },
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'headers.authorization',
      'headers.cookie',
      'token',
      'turnstileToken',
      'resumptionHandle',
      'apiKey',
      'text',
      'sourceText',
      'translatedText',
      'audio',
      '*.token',
      '*.resumptionHandle',
      '*.text',
      '*.translatedText',
      '*.audio',
    ],
    censor: '[REDACTED]',
  },
  timestamp: pino.stdTimeFunctions.isoTime,
});
