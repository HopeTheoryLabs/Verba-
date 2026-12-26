import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { AppCheckError, createAppCheckVerifier } from './appCheck.ts';

function toBase64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function makeKeyPair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = publicKey.export({ format: 'jwk' }) as { kty: string; n: string; e: string };
  return { jwk: { ...jwk, kid: 'key-1', alg: 'RS256', use: 'sig' }, privateKey };
}

function signToken(
  privateKey: crypto.KeyObject,
  header: Record<string, unknown>,
  payload: Record<string, unknown>,
): string {
  const h = toBase64Url(JSON.stringify(header));
  const p = toBase64Url(JSON.stringify(payload));
  const sig = crypto.createSign('RSA-SHA256').update(`${h}.${p}`).sign(privateKey);
  return `${h}.${p}.${toBase64Url(sig)}`;
}

test('createAppCheckVerifier accepts a valid RS256 App Check token', async () => {
  const { jwk, privateKey } = makeKeyPair();
  let fetches = 0;
  const verify = createAppCheckVerifier({
    projectNumber: '1234567890',
    projectId: 'verba-prod',
    fetchImpl: async () => {
      fetches += 1;
      return new Response(JSON.stringify({ keys: [jwk] }), {
        status: 200,
        headers: { 'cache-control': 'public, max-age=3600' },
      });
    },
  });

  const now = Math.floor(Date.now() / 1000);
  const token = signToken(
    privateKey,
    { alg: 'RS256', typ: 'JWT', kid: 'key-1' },
    {
      iss: 'https://firebaseappcheck.googleapis.com/1234567890',
      aud: ['projects/1234567890', 'projects/verba-prod'],
      sub: '1:1234567890:web:abcdef',
      iat: now - 5,
      exp: now + 300,
    },
  );

  const verified = await verify(token);
  assert.equal(verified.appId, '1:1234567890:web:abcdef');
  // Second call uses cached JWKS
  await verify(token);
  assert.equal(fetches, 1);
});

test('createAppCheckVerifier rejects wrong issuer, expired tokens, and tampered signatures', async () => {
  const { jwk, privateKey } = makeKeyPair();
  const verify = createAppCheckVerifier({
    projectNumber: '1234567890',
    fetchImpl: async () => new Response(JSON.stringify({ keys: [jwk] }), { status: 200 }),
  });

  const now = Math.floor(Date.now() / 1000);
  const wrongIssuer = signToken(
    privateKey,
    { alg: 'RS256', kid: 'key-1' },
    {
      iss: 'https://firebaseappcheck.googleapis.com/999999',
      aud: ['projects/1234567890'],
      sub: 'app-1',
      iat: now - 5,
      exp: now + 300,
    },
  );
  await assert.rejects(() => verify(wrongIssuer), AppCheckError);

  const expired = signToken(
    privateKey,
    { alg: 'RS256', kid: 'key-1' },
    {
      iss: 'https://firebaseappcheck.googleapis.com/1234567890',
      aud: ['projects/1234567890'],
      sub: 'app-1',
      iat: now - 600,
      exp: now - 10,
    },
  );
  await assert.rejects(() => verify(expired), AppCheckError);

  const valid = signToken(
    privateKey,
    { alg: 'RS256', kid: 'key-1' },
    {
      iss: 'https://firebaseappcheck.googleapis.com/1234567890',
      aud: ['projects/1234567890'],
      sub: 'app-1',
      iat: now - 5,
      exp: now + 300,
    },
  );
  const tampered = `${valid.slice(0, -4)}AAAA`;
  await assert.rejects(() => verify(tampered), AppCheckError);
});
