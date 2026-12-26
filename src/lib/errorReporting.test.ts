import assert from 'node:assert/strict';
import test from 'node:test';
import { buildErrorReport, scrubErrorMessage } from './errorReporting.ts';

test('scrubErrorMessage strips emails, bearer tokens, JWTs, and API keys', () => {
  const input =
    'Failed for alice@example.com with Bearer secret_token_123 and key AIzaSyD1234567890abcdefghijk and jwt eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.sig1234567890';
  const cleaned = scrubErrorMessage(input);
  assert.doesNotMatch(cleaned, /alice@example\.com/);
  assert.doesNotMatch(cleaned, /secret_token_123/);
  assert.doesNotMatch(cleaned, /AIzaSyD/);
  assert.doesNotMatch(cleaned, /eyJhbGci/);
  assert.match(cleaned, /\[redacted-email\]/);
  assert.match(cleaned, /Bearer \[redacted-token\]/);
  assert.match(cleaned, /\[redacted-key\]/);
  assert.match(cleaned, /\[redacted-jwt\]/);
});

test('buildErrorReport caps message length and strips query strings from route', () => {
  const longMessage = 'x'.repeat(500);
  const report = buildErrorReport(
    new TypeError(longMessage),
    'ErrorBoundary',
    '/interpret?ticket=super-secret',
  );
  assert.equal(report.name, 'TypeError');
  assert.equal(report.message.length, 240);
  assert.equal(report.route, '/interpret');
  assert.equal(report.context, 'ErrorBoundary');
  assert.ok(report.release.length > 0);
});
