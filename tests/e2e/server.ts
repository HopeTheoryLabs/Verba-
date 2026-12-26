import http from 'node:http';
import path from 'node:path';
import { createVerbaServer } from '../../src/server/app.ts';
import { AuthError } from '../../src/server/auth.ts';
import type { LiveCallbacks, LiveSession, TranslationProvider } from '../../src/server/gemini.ts';

const PORT = Number(process.env.E2E_PORT || 4173);
const DIST_DIR = path.resolve(process.cwd(), 'dist-e2e');

// 240 samples of quiet PCM16 audio at 24 kHz (10 ms)
const TINY_PCM_24K_BASE64 = Buffer.alloc(480).toString('base64');

interface ActiveMockSession {
  callbacks: LiveCallbacks;
  turnCount: number;
  session: LiveSession;
}

let activeSessions: ActiveMockSession[] = [];
let sessionCounter = 0;

const provider: TranslationProvider = {
  async translate({ text, targetLang }) {
    return {
      translatedText: `[${targetLang}] ${text}`,
      pronunciation: '',
      briefNote: 'Deterministic E2E translation',
    };
  },
  async speak() {
    return {
      audioBase64: TINY_PCM_24K_BASE64,
      mimeType: 'audio/wav',
    };
  },
  async connectLive(_request, callbacks) {
    sessionCounter += 1;
    const id = sessionCounter;
    let responded = false;

    const session: LiveSession = {
      sendRealtimeInput(input) {
        if (input.audioStreamEnd || (input.audio?.data && !responded)) {
          if (!input.audioStreamEnd) return;
          responded = true;
          const turnIndex = entry.turnCount + 1;
          entry.turnCount = turnIndex;
          setTimeout(() => {
            callbacks.onmessage({
              sessionResumptionUpdate: { newHandle: `e2e-handle-${id}` },
              serverContent: {
                inputTranscription: { text: `নমস্কার, টার্ন ${turnIndex}` },
                outputTranscription: { text: `Hello, turn ${turnIndex} translated` },
                modelTurn: {
                  parts: [{ inlineData: { data: TINY_PCM_24K_BASE64 } }],
                },
                turnComplete: true,
              },
            } as never);
            responded = false;
          }, 40);
        }
      },
      close() {
        activeSessions = activeSessions.filter((s) => s !== entry);
      },
    };

    const entry: ActiveMockSession = { callbacks, turnCount: 0, session };
    activeSessions.push(entry);
    return session;
  },
};

const verba = createVerbaServer({
  version: '1.3.0-e2e',
  isProduction: true,
  firebaseAuthDomain: 'e2e.firebaseapp.com',
  verifyToken: async (token) => {
    if (token !== 'e2e.test.token') throw new AuthError('Invalid E2E token.');
    return { uid: 'e2e-user-1', email: 'tester@verba.test', emailVerified: true };
  },
  provider,
});

// Test-only control endpoints registered before static fallback
verba.app.post('/__e2e/trigger-goaway', (_req, res) => {
  for (const entry of activeSessions) {
    entry.callbacks.onmessage({ goAway: { timeLeft: '5s' } } as never);
  }
  res.json({ ok: true, sessions: activeSessions.length });
});

verba.app.get('/__e2e/stats', (_req, res) => {
  res.json({ sessionCounter, activeSessions: activeSessions.length });
});

verba.serveClient(DIST_DIR);
verba.handleErrors();

const server = http.createServer(verba.app);
const closeWebSockets = verba.attachWebSockets(server);

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Verba E2E server listening on http://127.0.0.1:${PORT}`);
});

const shutdown = () => {
  verba.dispose();
  closeWebSockets();
  server.close(() => process.exit(0));
};
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
