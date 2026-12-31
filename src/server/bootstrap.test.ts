import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createRuntimeUsageQuota,
  MIN_TICKET_SECRET_LENGTH,
  resolveTicketSigningSecret,
} from './bootstrap.ts';
import { loadServerConfig } from './config.ts';
import { FirestoreUsageQuotaStore, MemoryUsageQuotaStore } from './usageQuota.ts';

test('resolveTicketSigningSecret never falls back to GEMINI_API_KEY or VERCEL_PROJECT_ID', () => {
  const env = {
    GEMINI_API_KEY: 'a-very-long-gemini-api-key-that-must-never-sign-tickets',
    VERCEL_PROJECT_ID: 'prj_1234567890_not_a_secret_1234567890',
  };

  assert.equal(resolveTicketSigningSecret(env, { requireStatelessSecret: false }), undefined);
  assert.throws(
    () => resolveTicketSigningSecret(env, { requireStatelessSecret: true }),
    /WS_TICKET_SECRET is required/,
  );
});

test('resolveTicketSigningSecret rejects short secrets and accepts valid 32+ char secret', () => {
  assert.throws(
    () => resolveTicketSigningSecret({ WS_TICKET_SECRET: 'too-short' }),
    /at least 32 characters/,
  );

  const valid = 'x'.repeat(MIN_TICKET_SECRET_LENGTH);
  assert.equal(
    resolveTicketSigningSecret({ WS_TICKET_SECRET: `  ${valid}  ` }, { requireStatelessSecret: true }),
    valid,
  );
});

test('createRuntimeUsageQuota chooses Firestore in production and Memory in dev', () => {
  const devConfig = { ...loadServerConfig({}), isProduction: false };
  const prodConfig = { ...loadServerConfig({}), isProduction: true };

  assert.ok(createRuntimeUsageQuota(devConfig, {}).quotaStore instanceof MemoryUsageQuotaStore);
  assert.ok(createRuntimeUsageQuota(prodConfig, {}).quotaStore instanceof FirestoreUsageQuotaStore);
});
