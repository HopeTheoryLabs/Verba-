import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import {
  buildLiveTranslateConfig,
  liveAi,
  quickTranslateText,
  synthesizeTravelSpeech,
  type LiveServerMessage,
} from './src/server/gemini.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const APP_VERSION = '1.1.0';
const STARTED_AT = Date.now();
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'microphone=(self)');
  next();
});

function getErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'Unexpected server error.';
}

function sendWsJson(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

app.get('/healthz', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    status: 'ok',
    service: 'verba',
    vendor: 'Hope Theory Labs',
    edition: 'stable-core',
    version: APP_VERSION,
    uptimeSeconds: Math.floor((Date.now() - STARTED_AT) / 1000),
  });
});

app.post('/api/translate/quick', async (req, res) => {
  try {
    const { text, sourceLangName, targetLangName } = (req.body ?? {}) as {
      text?: unknown;
      sourceLangName?: unknown;
      targetLangName?: unknown;
    };
    if (typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ error: 'Please enter text to translate.' });
      return;
    }
    if (text.length > 1500) {
      res.status(400).json({ error: 'Text exceeds maximum length of 1,500 characters.' });
      return;
    }

    const result = await quickTranslateText({
      text: text.trim(),
      sourceLangName:
        typeof sourceLangName === 'string' && sourceLangName.trim()
          ? sourceLangName.trim().slice(0, 40)
          : 'Auto-detect',
      targetLangName:
        typeof targetLangName === 'string' && targetLangName.trim()
          ? targetLangName.trim().slice(0, 40)
          : 'English',
    });
    res.json(result);
  } catch (err) {
    res.status(502).json({ error: getErrorMessage(err) });
  }
});

app.post('/api/tts', async (req, res) => {
  try {
    const { text, bcp47, voice } = (req.body ?? {}) as {
      text?: unknown;
      bcp47?: unknown;
      voice?: unknown;
    };
    if (typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ error: 'Text is required for speech playback.' });
      return;
    }
    const result = await synthesizeTravelSpeech({
      text: text.trim().slice(0, 800),
      bcp47: typeof bcp47 === 'string' && bcp47.trim() ? bcp47.trim() : 'en-US',
      voice: typeof voice === 'string' ? voice.trim() : undefined,
    });
    res.json(result);
  } catch (err) {
    res.status(502).json({ error: getErrorMessage(err) });
  }
});

async function handleLiveTranslateWs(clientWs: WebSocket, searchParams: URLSearchParams) {
  const sourceLang = searchParams.get('sourceLang')?.trim().slice(0, 10) || 'en';
  const targetLang = searchParams.get('targetLang')?.trim().slice(0, 10) || 'ja';
  const sourceLangName = searchParams.get('sourceLangName')?.trim().slice(0, 40) || undefined;
  const targetLangName = searchParams.get('targetLangName')?.trim().slice(0, 40) || undefined;
  const autoDetect = searchParams.get('autoDetect') === '1';
  const voicePreset = searchParams.get('voicePreset')?.trim().slice(0, 24) || 'mirror';
  const resumptionHandle = searchParams.get('resumptionHandle')?.trim() || undefined;
  const rawSilenceMs = Number(searchParams.get('silenceMs'));
  const silenceDurationMs =
    Number.isFinite(rawSilenceMs) && rawSilenceMs > 0 ? rawSilenceMs : undefined;

  const spec = buildLiveTranslateConfig({
    sourceLang,
    targetLang,
    sourceLangName,
    targetLangName,
    autoDetect,
    voicePreset,
    resumptionHandle,
    silenceDurationMs,
  });

  let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
  let closed = false;

  const cleanup = () => {
    try {
      session?.close();
    } catch {
      // ignore close errors
    }
  };

  try {
    session = await liveAi.live.connect({
      model: spec.model,
      config: spec.config as never,
      callbacks: {
        onopen: () => {
          sendWsJson(clientWs, { type: 'ready', targetLang });
        },
        onmessage: (message: LiveServerMessage) => {
          if (message.goAway) {
            sendWsJson(clientWs, {
              type: 'goAway',
              timeLeft: message.goAway.timeLeft || '30s',
            });
          }
          if (message.sessionResumptionUpdate?.newHandle) {
            sendWsJson(clientWs, {
              type: 'sessionResumption',
              handle: message.sessionResumptionUpdate.newHandle,
            });
          }

          const content = message.serverContent;
          if (content?.inputTranscription?.text) {
            sendWsJson(clientWs, {
              type: 'inputTranscript',
              text: content.inputTranscription.text,
            });
          }
          if (content?.outputTranscription?.text) {
            sendWsJson(clientWs, {
              type: 'outputTranscript',
              text: content.outputTranscription.text,
            });
          }
          for (const part of content?.modelTurn?.parts ?? []) {
            if (part.inlineData?.data) {
              sendWsJson(clientWs, { type: 'audio', data: part.inlineData.data });
            }
          }
          if (content?.interrupted) {
            sendWsJson(clientWs, { type: 'interrupted' });
          }
          if (content?.turnComplete) {
            sendWsJson(clientWs, { type: 'turnComplete' });
          }
        },
        onerror: (err: unknown) => {
          sendWsJson(clientWs, { type: 'error', message: getErrorMessage(err) });
        },
        onclose: () => {
          if (!closed && clientWs.readyState === WebSocket.OPEN) {
            closed = true;
            sendWsJson(clientWs, { type: 'closed' });
            clientWs.close(1000, 'Upstream closed');
          }
        },
      },
    });
  } catch (err) {
    closed = true;
    sendWsJson(clientWs, { type: 'error', message: getErrorMessage(err) });
    clientWs.close(1011, 'Upstream connect failed');
    return;
  }

  clientWs.on('message', (raw) => {
    if (!session || closed) return;
    try {
      const msg = JSON.parse(raw.toString()) as { type?: string; audio?: string };
      if (msg.audio) {
        session.sendRealtimeInput({
          audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
        });
      }
      if (msg.type === 'endOfTurn') {
        session.sendRealtimeInput({ audioStreamEnd: true });
      }
    } catch {
      // Ignore malformed frames
    }
  });

  clientWs.on('close', () => {
    if (closed) return;
    closed = true;
    cleanup();
  });
}

async function startServer() {
  const server = http.createServer(app);
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 256 * 1024,
  });

  const aliveSockets = new WeakSet<WebSocket>();
  const heartbeat = setInterval(() => {
    for (const client of wss.clients) {
      if (!aliveSockets.has(client)) {
        client.terminate();
        continue;
      }
      aliveSockets.delete(client);
      try {
        client.ping();
      } catch {
        client.terminate();
      }
    }
  }, 25_000);
  heartbeat.unref();

  server.on('upgrade', (request, socket, head) => {
    const wsProtocol = request.headers['sec-websocket-protocol'];
    if (!isProduction && (wsProtocol === 'vite-hmr' || wsProtocol === 'vite-ping')) {
      return;
    }

    const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    if (url.pathname !== '/ws/translate') {
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      aliveSockets.add(ws);
      ws.on('pong', () => {
        aliveSockets.add(ws);
      });
      void handleLiveTranslateWs(ws, url.searchParams);
    });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        maxAge: '1y',
        immutable: true,
      }),
    );
    app.use(
      express.static(distDir, {
        maxAge: '1h',
        index: false,
        setHeaders(res, filePath) {
          if (
            filePath.endsWith('sw.js') ||
            filePath.endsWith('manifest.webmanifest') ||
            filePath.endsWith('index.html')
          ) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );
    app.get('/{*splat}', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Verba v${APP_VERSION} (Hope Theory Labs · Stable Core) listening on port ${PORT}`,
    );
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down Verba server cleanly...`);
    clearInterval(heartbeat);
    for (const client of wss.clients) {
      client.close(1001, 'Server shutting down');
    }
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 5_000).unref();
  };

  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});
