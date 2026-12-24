import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import {
  extractBearerToken,
  verifyFirebaseIdToken,
  WsTicketStore,
  type VerifiedFirebaseUser,
} from './src/server/auth.ts';
import {
  buildLiveTranslateConfig,
  liveAi,
  quickTranslateText,
  synthesizeTravelSpeech,
  type LiveServerMessage,
} from './src/server/gemini.ts';
import { ConcurrentSessionTracker, SlidingWindowRateLimiter } from './src/server/rateLimit.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const APP_VERSION = '1.2.0';
const STARTED_AT = Date.now();
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

interface AuthenticatedRequest extends Request {
  user?: VerifiedFirebaseUser;
}

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'microphone=(self)');
  next();
});

const translateLimiter = new SlidingWindowRateLimiter({ maxRequests: 30, windowMs: 60_000 });
const ttsLimiter = new SlidingWindowRateLimiter({ maxRequests: 40, windowMs: 60_000 });
const ticketLimiter = new SlidingWindowRateLimiter({ maxRequests: 15, windowMs: 60_000 });
const ipLimiter = new SlidingWindowRateLimiter({ maxRequests: 90, windowMs: 60_000 });
const wsTickets = new WsTicketStore({ ttlMs: 30_000, maxTickets: 500 });
const wsSessions = new ConcurrentSessionTracker({ maxPerUser: 2, maxGlobal: 50 });

const cleanupTimer = setInterval(() => {
  translateLimiter.prune();
  ttsLimiter.prune();
  ticketLimiter.prune();
  ipLimiter.prune();
  wsTickets.prune();
}, 60_000);
cleanupTimer.unref();

function getErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'Unexpected server error.';
}

function sendWsJson(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function getClientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const ipCheck = ipLimiter.check(`ip:${getClientIp(req)}`);
  if (!ipCheck.allowed) {
    res.setHeader('Retry-After', String(ipCheck.retryAfterSec));
    res.status(429).json({
      error: `Too many requests. Please wait ${ipCheck.retryAfterSec}s and try again.`,
      retryAfterSec: ipCheck.retryAfterSec,
    });
    return;
  }

  const token = extractBearerToken(req.headers.authorization);
  if (!token) {
    res.status(401).json({ error: 'Please sign in with Google to use live translation.' });
    return;
  }

  try {
    req.user = await verifyFirebaseIdToken(token);
    next();
  } catch (err) {
    res.status(401).json({ error: getErrorMessage(err) });
  }
}

function enforceUserRateLimit(limiter: SlidingWindowRateLimiter) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const uid = req.user?.uid;
    if (!uid) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const result = limiter.check(`uid:${uid}`);
    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSec));
      res.status(429).json({
        error: `Rate limit reached. Please wait ${result.retryAfterSec}s before trying again.`,
        retryAfterSec: result.retryAfterSec,
      });
      return;
    }
    res.setHeader('X-RateLimit-Remaining', String(result.remaining));
    next();
  };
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

app.post(
  '/api/ws-ticket',
  requireFirebaseAuth,
  enforceUserRateLimit(ticketLimiter),
  (req: AuthenticatedRequest, res: Response) => {
    const uid = req.user!.uid;
    const ticket = wsTickets.issue(uid);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ticket, expiresInSec: 30 });
  },
);

app.post(
  '/api/translate/quick',
  requireFirebaseAuth,
  enforceUserRateLimit(translateLimiter),
  async (req: AuthenticatedRequest, res: Response) => {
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
  },
);

app.post(
  '/api/tts',
  requireFirebaseAuth,
  enforceUserRateLimit(ttsLimiter),
  async (req: AuthenticatedRequest, res: Response) => {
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
  },
);

async function handleLiveTranslateWs(
  clientWs: WebSocket,
  searchParams: URLSearchParams,
  uid: string,
) {
  const sourceLang = searchParams.get('sourceLang')?.trim().slice(0, 10) || 'bn';
  const targetLang = searchParams.get('targetLang')?.trim().slice(0, 10) || 'en';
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
  let released = false;

  const releaseSessionSlot = () => {
    if (!released) {
      released = true;
      wsSessions.release(uid);
    }
  };

  const cleanup = () => {
    releaseSessionSlot();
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
          releaseSessionSlot();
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
    releaseSessionSlot();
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
    if (closed) {
      releaseSessionSlot();
      return;
    }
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

    const uid = wsTickets.consume(url.searchParams.get('ticket'));
    if (!uid) {
      socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    const slot = wsSessions.acquire(uid);
    if (!slot.allowed) {
      socket.write('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      aliveSockets.add(ws);
      ws.on('pong', () => {
        aliveSockets.add(ws);
      });
      void handleLiveTranslateWs(ws, url.searchParams, uid);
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
    clearInterval(cleanupTimer);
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
