import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { LiveAudioBridge, type LiveBridgeCallbacks } from './liveAudioBridge';

class FakeSocket {
  static readonly OPEN = 1;
  static all: FakeSocket[] = [];
  readyState = 1;
  sent: string[] = [];
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  readonly url: string;
  constructor(url: string) {
    this.url = url;
    FakeSocket.all.push(this);
  }
  send(data: string) {
    this.sent.push(data);
  }
  close() {
    this.readyState = 3;
  }
  receive(message: Record<string, unknown>) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
  drop(code = 1006) {
    this.readyState = 3;
    this.onclose?.({ code });
  }
}

class FakeAudioContext {
  sampleRate = 16000;
  currentTime = 0;
  destination = {};
  createMediaStreamSource() {
    return { connect() {}, disconnect() {} };
  }
  createScriptProcessor() {
    return { connect() {}, disconnect() {}, onaudioprocess: null };
  }
  async close() {}
}

function setup(t: TestContext, options: { getTicket?: () => Promise<string> } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  FakeSocket.all = [];
  const track = { live: true, stop: () => (track.live = false) };
  let grantMicrophone!: () => void;
  const permission = new Promise<void>((resolve) => (grantMicrophone = resolve));
  const globals: Record<string, unknown> = {
    WebSocket: FakeSocket,
    AudioContext: FakeAudioContext,
    window: { location: { protocol: 'https:', host: 'verba.test' } },
    navigator: {
      mediaDevices: {
        getUserMedia: async () => {
          await permission;
          return { getTracks: () => [track] };
        },
      },
    },
  };
  for (const [name, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original);
      else Reflect.deleteProperty(globalThis, name);
    });
  }

  const events: string[] = [];
  const callbacks: LiveBridgeCallbacks = {
    onReady: () => events.push('ready'),
    onReconnecting: () => events.push('reconnecting'),
    onReconnected: () => events.push('reconnected'),
    onError: (message) => events.push(`error: ${message}`),
    onClose: () => events.push('closed'),
    onTurnComplete: () => events.push('turn'),
    onIdleTimeout: () => events.push('idle'),
  };
  const bridge = new LiveAudioBridge({ getTicket: options.getTicket ?? (async () => 'ticket') });
  const flush = async () => {
    for (let i = 0; i < 10; i += 1) await Promise.resolve();
  };
  const start = () => bridge.start({ sourceLang: 'bn', targetLang: 'en' }, callbacks);
  const startReady = async () => {
    grantMicrophone();
    await start();
    FakeSocket.all[0].receive({ type: 'ready' });
  };
  return { bridge, events, track, grantMicrophone, start, startReady, flush, tick: async (ms: number) => {
    t.mock.timers.tick(ms);
    await flush();
  } };
}

test('stopping during the permission prompt never leaves the microphone on', async (t) => {
  const { bridge, track, grantMicrophone, start } = setup(t);
  const starting = start();
  bridge.stop();
  grantMicrophone();
  await starting;
  assert.equal(track.live, false);
  assert.equal(FakeSocket.all.length, 0);
});

test('a dropped connection reconnects and resumes', async (t) => {
  const { events, track, startReady, tick } = setup(t);
  await startReady();
  FakeSocket.all[0].receive({ type: 'sessionResumption', handle: 'resume-me' });
  FakeSocket.all[0].drop();
  await tick(600);
  assert.equal(FakeSocket.all.length, 2);
  assert.match(FakeSocket.all[1].url, /resumptionHandle=resume-me/);
  FakeSocket.all[1].receive({ type: 'ready' });
  assert.deepEqual(events, ['ready', 'reconnecting', 'reconnected']);
  assert.equal(track.live, true);
});

test('a reconnect that keeps failing ends in an error with the microphone off', async (t) => {
  const { events, track, startReady, tick } = setup(t);
  await startReady();
  for (let i = 0; i < 4; i += 1) {
    FakeSocket.all.at(-1)!.drop(); // each new socket dies before it is ready
    await tick(5_000);
  }
  assert.equal(FakeSocket.all.length, 4);
  assert.match(events.at(-1)!, /^error: Connection lost/);
  assert.equal(track.live, false);
});

test('losing the network while fetching a ticket retries; losing the sign-in does not', async (t) => {
  let failure: Error | null = null;
  const { events, track, startReady, tick } = setup(t, {
    getTicket: async () => {
      if (failure) throw failure;
      return 'ticket';
    },
  });
  await startReady();
  failure = new TypeError('Failed to fetch');
  FakeSocket.all[0].drop();
  await tick(600);
  assert.equal(track.live, true);

  failure = Object.assign(new Error('Please sign in again.'), { name: 'ApiAuthError' });
  await tick(1_200);
  assert.equal(events.at(-1), 'error: Please sign in again.');
  assert.equal(track.live, false);
});

test('a server refusal is reported once and releases the microphone', async (t) => {
  const { events, track, grantMicrophone, start, tick } = setup(t);
  grantMicrophone();
  await start();
  FakeSocket.all[0].receive({ type: 'error', message: 'Too many sessions.', fatal: true });
  FakeSocket.all[0].drop(1013);
  await tick(10_000);
  assert.deepEqual(events, ['error: Too many sessions.']);
  assert.equal(FakeSocket.all.length, 1);
  assert.equal(track.live, false);
});

test('late events from a replaced socket are ignored', async (t) => {
  const { events, startReady, tick } = setup(t);
  await startReady();
  const old = FakeSocket.all[0];
  old.receive({ type: 'goAway' });
  await tick(600);
  FakeSocket.all[1].receive({ type: 'ready' });
  old.receive({ type: 'turnComplete' });
  old.drop();
  await tick(5_000);
  assert.deepEqual(events, ['ready', 'reconnecting', 'reconnected']);
  assert.equal(FakeSocket.all.length, 2);
});

test('a normal upstream close releases the microphone', async (t) => {
  const closed = setup(t);
  await closed.startReady();
  FakeSocket.all[0].drop(1000);
  assert.deepEqual(closed.events, ['ready', 'closed']);
  assert.equal(closed.track.live, false);
});

test('ninety seconds of silence releases the microphone', async (t) => {
  const { events, track, startReady, tick } = setup(t);
  await startReady();
  await tick(90_000);
  assert.deepEqual(events, ['ready', 'idle']);
  assert.equal(track.live, false);
});

test('forwards ticket and server quota updates and honors server-initiated idleTimeout', async (t) => {
  const quotas: number[] = [];
  const { bridge, events, track, grantMicrophone } = setup(t, {
    getTicket: async () => ({ ticket: 'ticket-q', remainingMinutes: 4 }) as unknown as string,
  });
  grantMicrophone();
  await bridge.start(
    { sourceLang: 'bn', targetLang: 'en' },
    {
      onReady: () => events.push('ready'),
      onQuotaUpdate: (mins) => quotas.push(mins),
      onIdleTimeout: () => events.push('idle'),
    },
  );
  FakeSocket.all[0].receive({ type: 'ready', remainingMinutes: 4 });
  FakeSocket.all[0].receive({ type: 'quota', remainingMinutes: 3 });
  assert.deepEqual(quotas, [4, 4, 3]);
  FakeSocket.all[0].receive({ type: 'idleTimeout', message: 'Paused after 90s.' });
  assert.deepEqual(events, ['ready', 'idle']);
  assert.equal(track.live, false);
});

