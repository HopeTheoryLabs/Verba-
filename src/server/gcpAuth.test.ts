import assert from 'node:assert/strict';
import { createPublicKey, generateKeyPairSync, verify } from 'node:crypto';
import test from 'node:test';
import {
  createGcpAccessTokenResolver,
  createServiceAccountJwt,
  parseServiceAccountCredentials,
} from './gcpAuth.ts';

function makeTestRsaPair() {
  return generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
}

test('parseServiceAccountCredentials parses escaped newlines and ignores invalid JSON', () => {
  const { privateKey } = makeTestRsaPair();
  const escapedKey = privateKey.replace(/\n/g, '\\n');
  const creds = parseServiceAccountCredentials({
    GOOGLE_SERVICE_ACCOUNT_JSON: JSON.stringify({
      client_email: 'verba@example.iam.gserviceaccount.com',
      private_key: escapedKey,
    }),
  });
  assert.ok(creds);
  assert.equal(creds.clientEmail, 'verba@example.iam.gserviceaccount.com');
  assert.ok(creds.privateKey.includes('\n'));
  assert.equal(creds.tokenUri, 'https://oauth2.googleapis.com/token');

  assert.equal(parseServiceAccountCredentials({ GOOGLE_SERVICE_ACCOUNT_JSON: '{bad json' }), null);
  assert.equal(parseServiceAccountCredentials({}), null);
});

test('createServiceAccountJwt signs a valid RS256 assertion for Firestore', () => {
  const { privateKey, publicKey } = makeTestRsaPair();
  const nowMs = Date.UTC(2026, 11, 31, 0, 0, 0);
  const jwt = createServiceAccountJwt(
    {
      clientEmail: 'verba@example.iam.gserviceaccount.com',
      privateKey,
      tokenUri: 'https://oauth2.googleapis.com/token',
    },
    nowMs,
  );
  const parts = jwt.split('.');
  assert.equal(parts.length, 3);
  const [headerB64, payloadB64, signatureB64] = parts;
  const ok = verify(
    'RSA-SHA256',
    Buffer.from(`${headerB64}.${payloadB64}`),
    createPublicKey(publicKey),
    Buffer.from(signatureB64, 'base64url'),
  );
  assert.equal(ok, true);

  const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
    iss: string;
    scope: string;
    aud: string;
    iat: number;
    exp: number;
  };
  assert.equal(payload.iss, 'verba@example.iam.gserviceaccount.com');
  assert.equal(payload.scope, 'https://www.googleapis.com/auth/datastore');
  assert.equal(payload.exp - payload.iat, 3600);
});

test('createGcpAccessTokenResolver exchanges service account JWT and caches until near expiry', async () => {
  const { privateKey } = makeTestRsaPair();
  let currentMs = Date.UTC(2026, 11, 31, 0, 0, 0);
  let calls = 0;

  const resolve = createGcpAccessTokenResolver({
    env: {
      FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({
        client_email: 'verba@example.iam.gserviceaccount.com',
        private_key: privateKey,
      }),
    },
    now: () => currentMs,
    fetchFn: (async () => {
      calls += 1;
      return new Response(
        JSON.stringify({ access_token: `token-${calls}`, expires_in: 300 }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch,
  });

  assert.equal(await resolve(), 'token-1');
  currentMs += 120_000;
  assert.equal(await resolve(), 'token-1');
  assert.equal(calls, 1);

  // Within the 60s skew window before expiry, mint a fresh token.
  currentMs += 130_000;
  assert.equal(await resolve(), 'token-2');
  assert.equal(calls, 2);
});

test('createGcpAccessTokenResolver prefers explicit GOOGLE_OAUTH_ACCESS_TOKEN without network calls', async () => {
  let called = false;
  const resolve = createGcpAccessTokenResolver({
    env: { GOOGLE_OAUTH_ACCESS_TOKEN: 'explicit-token' },
    fetchFn: (async () => {
      called = true;
      return new Response('{}', { status: 500 });
    }) as typeof fetch,
  });
  assert.equal(await resolve(), 'explicit-token');
  assert.equal(called, false);
});
