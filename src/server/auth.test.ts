import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {
  AuthError,
  createFirebaseTokenVerifier,
  extractBearerToken,
  WsTicketStore,
} from './auth.ts';

const PROJECT = 'demo-project';
const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const pem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

function sign(
  payload: Record<string, unknown> = {},
  header: Record<string, unknown> = { alg: 'RS256', kid: 'key-1' },
): string {
  const now = Math.floor(Date.now() / 1000);
  const body = `${encode(header)}.${encode({
    aud: PROJECT,
    iss: `https://securetoken.google.com/${PROJECT}`,
    sub: 'user-1',
    iat: now - 10,
    exp: now + 600,
    email: 'a@example.com',
    email_verified: true,
    ...payload,
  })}`;
  return `${body}.${crypto.createSign('RSA-SHA256').update(body).sign(privateKey, 'base64url')}`;
}

function createVerifier(certs: Record<string, string> = { 'key-1': pem }) {
  let fetches = 0;
  const verify = createFirebaseTokenVerifier({
    projectId: PROJECT,
    fetchImpl: (async () => {
      fetches += 1;
      return new Response(JSON.stringify(certs), {
        headers: { 'cache-control': 'public, max-age=3600' },
      });
    }) as typeof fetch,
  });
  return { verify, fetchCount: () => fetches };
}

test('accepts a correctly signed token and caches certificates', async () => {
  const { verify, fetchCount } = createVerifier();
  const user = await verify(sign());
  assert.deepEqual(user, { uid: 'user-1', email: 'a@example.com', emailVerified: true });
  await verify(sign());
  assert.equal(fetchCount(), 1);
});

test('rejects tampered, expired, foreign and unsigned tokens', async () => {
  const { verify } = createVerifier();
  const [header, , signature] = sign().split('.');
  const forged = `${header}.${sign({ sub: 'someone-else' }).split('.')[1]}.${signature}`;
  const cases: Record<string, string> = {
    tampered: forged,
    expired: sign({ exp: 1 }),
    'other audience': sign({ aud: 'other' }),
    'other issuer': sign({ iss: 'https://evil.example' }),
    'no subject': sign({ sub: '' }),
    'alg none': sign({}, { alg: 'none', kid: 'key-1' }),
    'alg HS256': sign({}, { alg: 'HS256', kid: 'key-1' }),
    malformed: 'a.b.c',
    'too few segments': 'abc',
  };
  for (const [name, token] of Object.entries(cases)) {
    await assert.rejects(verify(token), AuthError, name);
  }
});

test('forged key IDs cannot make the server refetch certificates repeatedly', async () => {
  const { verify, fetchCount } = createVerifier();
  await verify(sign());
  for (let i = 0; i < 5; i += 1) {
    await assert.rejects(verify(sign({}, { alg: 'RS256', kid: `forged-${i}` })), AuthError);
  }
  assert.equal(fetchCount(), 1);
});

test('an unreachable certificate endpoint is not reported as a bad token', async () => {
  const verify = createFirebaseTokenVerifier({
    projectId: PROJECT,
    fetchImpl: (async () => new Response('', { status: 500 })) as typeof fetch,
  });
  await assert.rejects(verify(sign()), (err) => !(err instanceof AuthError));
});

test('extractBearerToken only accepts well-formed headers', () => {
  assert.equal(extractBearerToken('Bearer a.b.c'), 'a.b.c');
  assert.equal(extractBearerToken('bearer a.b.c'), null);
  assert.equal(extractBearerToken('Bearer a.b'), null);
  assert.equal(extractBearerToken(undefined), null);
});

test('WsTicketStore with signingSecret validates across instances and blocks replays/tampering', () => {
  const storeA = new WsTicketStore({ ttlMs: 30_000, signingSecret: 'shared-secret-key' });
  const storeB = new WsTicketStore({ ttlMs: 30_000, signingSecret: 'shared-secret-key' });
  const now = 1_700_000_000_000;

  const ticket = storeA.issue('uid-42', now);
  // Second instance accepts the valid signed ticket once
  assert.equal(storeB.consume(ticket, now + 5_000), 'uid-42');
  // Replay on same instance is rejected
  assert.equal(storeB.consume(ticket, now + 5_001), null);
  // Expired ticket is rejected
  const expired = storeA.issue('uid-42', now);
  assert.equal(storeB.consume(expired, now + 31_000), null);
  // Tampered ticket is rejected
  const valid2 = storeA.issue('uid-42', now);
  assert.equal(storeB.consume(`${valid2.slice(0, -3)}xxx`, now + 1_000), null);
});

