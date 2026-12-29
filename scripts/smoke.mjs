// Boots the production build and checks what unit tests cannot: that the shipped artifact works.
// Usage: node scripts/smoke.mjs [baseUrl]   (without baseUrl it starts dist-server itself)
import { spawn } from 'node:child_process';
import net from 'node:net';
import tls from 'node:tls';

const externalUrl = process.argv[2];
const isHttps = externalUrl?.startsWith('https:') ?? false;
const port = externalUrl ? Number(new URL(externalUrl).port || (isHttps ? 443 : 80)) : 4173;
const base = externalUrl?.replace(/\/$/, '') ?? `http://127.0.0.1:${port}`;
const child = externalUrl
  ? null
  : spawn(process.execPath, ['dist-server/server.js'], {
      env: { ...process.env, PORT: String(port), GEMINI_API_KEY: 'smoke-test' },
      stdio: ['ignore', 'ignore', 'inherit'],
    });

const failures = [];
const check = (name, ok) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
  if (!ok) failures.push(name);
};
const get = (path) => fetch(base + path);

async function waitUntilReady() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      if ((await get('/healthz')).ok) return;
    } catch {
      // Not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('Server did not become ready.');
}

function sendRaw(text) {
  return new Promise((resolve) => {
    const host = new URL(base).hostname;
    const send = () => socket.write(text);
    const socket = isHttps
      ? tls.connect({ port, host, servername: host }, send)
      : net.connect(port, host, send);
    let data = '';
    socket.on('data', (chunk) => (data += chunk));
    socket.on('close', () => resolve(data));
    socket.on('error', () => resolve(data));
    setTimeout(() => socket.destroy(), 1500);
  });
}

try {
  await waitUntilReady();
  const home = await get('/');
  const html = await home.text();
  check('GET / serves the app', home.status === 200 && html.includes('<div id="root">'));
  check('client routes fall back to the app', (await get('/interpret')).status === 200);
  check('Content-Security-Policy is set', home.headers.has('content-security-policy'));

  const script = /src="(\/assets\/[^"]+\.js)"/.exec(html)?.[1];
  const asset = script ? await get(script) : null;
  check(
    'hashed assets are cached immutably',
    asset?.status === 200 && /immutable/.test(asset.headers.get('cache-control') ?? ''),
  );
  check('missing assets return 404', (await get('/assets/missing.js')).status === 404);
  const api = await get('/api/missing');
  check(
    'unknown API routes return JSON 404',
    api.status === 404 && /json/.test(api.headers.get('content-type') ?? ''),
  );
  const unauthenticated = await fetch(`${base}/api/ws-ticket`, { method: 'POST' });
  check('API requires sign-in', unauthenticated.status === 401);

  const wsHost = new URL(base).host;
  const wsUpgrade = await sendRaw(
    `GET /ws/translate HTTP/1.1\r\nHost: ${wsHost}\r\nOrigin: ${base}\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n` +
      'Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n',
  );
  check('WebSocket endpoint requires a ticket', /^HTTP\/1\.1 401\b/.test(wsUpgrade));

  await sendRaw(
    'GET // HTTP/1.1\r\nHost: localhost\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n' +
      'Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n',
  );
  check('server survives a malformed upgrade', (await get('/healthz')).ok);
} catch (err) {
  check(err.message, false);
} finally {
  child?.kill('SIGTERM');
}
process.exitCode = failures.length ? 1 : 0;
