import compression from 'compression';
import crypto from 'node:crypto';
import express, { type Express } from 'express';
import fs from 'node:fs';
import helmet from 'helmet';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import {
  buildLiveTranslateConfig,
  defaultGeminiGateway,
  type GeminiGateway,
  type LiveServerMessage,
  type LiveUpstreamSession,
} from './gemini.ts';
import { logger } from './logger.ts';
import { metrics } from './metrics.ts';
import {
  createHttpRateLimiter,
  createRateLimitStore,
  getClientIp,
  SessionQuotaGuard,
  type RateLimitStore,
} from './rateLimit.ts';
import {
  createSessionToken,
  extractBearerToken,
  isAllowedOrigin,
  quickTranslateRequestSchema,
  sessionRequestSchema,
  toPublicError,
  ttsRequestSchema,
  verifySessionToken,
  verifyTurnstileToken,
  wsClientMessageSchema,
  wsHelloSchema,
} from './security.ts';
import { captureServerException, initServerSentry } from './sentry.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function resolveDistDir(): string {
  const candidates = [
    __dirname,
    path.resolve(__dirname, '..', '..', 'dist'),
    path.resolve(process.cwd(), 'dist'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return path.resolve(process.cwd(), 'dist');
}

export function readAppVersion(): string {
  const candidates = [
    path.resolve(__dirname, 'package.json'),
    path.resolve(__dirname, '..', 'package.json'),
    path.resolve(__dirname, '..', '..', 'package.json'),
    path.resolve(process.cwd(), 'package.json'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(candidate, 'utf-8')) as { version?: string };
        if (parsed.version) return parsed.version;
      } catch {
        // try next
      }
    }
  }
  return '2.0.0';
}

const WS_HELLO_TIMEOUT_MS = 5_000;
const UPSTREAM_CONNECT_TIMEOUT_MS = 10_000;
const WS_MAX_BUFFERED_BYTES = 1_048_576; // 1 MB client backpressure cap
const WS_MAX_AUDIO_BYTES_PER_SECOND = 64_000; // 16kHz PCM16 base64 is ~43 KB/s

export interface CreateVerbaServerOptions {
  isProduction?: boolean;
  gateway?: GeminiGateway;
  rateLimitStore?: RateLimitStore;
  quotaGuard?: SessionQuotaGuard;
  sessionSecret?: string;
  turnstileSecretKey?: string;
  allowedOriginsEnv?: string;
  maxWsDurationMs?: number;
  enableViteDevMiddleware?: boolean;
}

export interface VerbaServerInstance {
  app: Express;
  server: http.Server;
  wss: WebSocketServer;
  version: string;
  close(): Promise<void>;
}

function sendWsJson(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  if (ws.bufferedAmount > WS_MAX_BUFFERED_BYTES) {
    return;
  }
  ws.send(JSON.stringify(payload));
}

export async function createVerbaServer(
  options: CreateVerbaServerOptions = {},
): Promise<VerbaServerInstance> {
  const isProduction = options.isProduction ?? process.env.NODE_ENV === 'production';
  const version = readAppVersion();
  const gateway = options.gateway ?? defaultGeminiGateway;
  const rateLimitStore = options.rateLimitStore ?? createRateLimitStore(process.env.REDIS_URL);
  const quotaGuard = options.quotaGuard ?? new SessionQuotaGuard();
  const maxWsDurationMs =
    options.maxWsDurationMs ?? Number(process.env.MAX_WS_DURATION_MS || 15 * 60_000);

  initServerSentry(version);

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: isProduction
        ? {
            directives: {
              defaultSrc: ["'self'"],
              scriptSrc: ["'self'", 'https://challenges.cloudflare.com'],
              styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
              fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
              imgSrc: ["'self'", 'data:', 'blob:'],
              mediaSrc: ["'self'", 'data:', 'blob:'],
              connectSrc: [
                "'self'",
                'ws:',
                'wss:',
                'https://challenges.cloudflare.com',
                'https://*.ingest.sentry.io',
              ],
              workerSrc: ["'self'", 'blob:'],
              frameSrc: ['https://challenges.cloudflare.com'],
              frameAncestors: ["'none'"],
              objectSrc: ["'none'"],
              baseUri: ["'self'"],
              formAction: ["'self'"],
            },
          }
        : false,
      crossOriginEmbedderPolicy: false,
      crossOriginOpenerPolicy: { policy: 'same-origin' },
      frameguard: { action: 'deny' },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      hsts: isProduction ? { maxAge: 31_536_000, includeSubDomains: true } : false,
    }),
  );

  app.use((_req, res, next) => {
    res.setHeader('Permissions-Policy', 'microphone=(self), camera=(), geolocation=()');
    next();
  });

  app.use(
    compression({
      filter(req, res) {
        if (req.headers.upgrade) return false;
        return compression.filter(req, res);
      },
    }),
  );

  app.use(express.json({ limit: '64kb' }));

  // Request correlation ID & structured access logging (strictly no PII)
  app.use((req, res, next) => {
    const reqId = (req.headers['x-request-id'] as string | undefined) || crypto.randomUUID();
    res.setHeader('X-Request-Id', reqId);
    const start = Date.now();
    metrics.incHttpRequest();
    res.on('finish', () => {
      if (req.path === '/healthz') return;
      logger.info({
        reqId,
        method: req.method,
        path: req.path,
        status: res.statusCode,
        durationMs: Date.now() - start,
      });
    });
    next();
  });

  // Strict CORS on /api/* — never wildcard
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      if (
        !isAllowedOrigin(origin, req.headers.host, {
          isProduction,
          allowedOriginsEnv: options.allowedOriginsEnv,
        })
      ) {
        metrics.incOriginRejected();
        res.status(403).json({ code: 'FORBIDDEN_ORIGIN', error: 'Origin is not permitted.' });
        return;
      }
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/healthz', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      status: 'ok',
      service: 'verba',
      vendor: 'Hope Theory Labs',
      edition: 'stable-core',
      version,
      uptimeSeconds: metrics.snapshot().uptimeSeconds,
    });
  });

  app.get('/readyz', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const distDir = resolveDistDir();
    const checks = {
      geminiKeyConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      clientBundlePresent: !isProduction || fs.existsSync(path.join(distDir, 'index.html')),
      rateLimitStoreHealthy: await rateLimitStore.isHealthy(),
    };
    const ready =
      checks.geminiKeyConfigured && checks.clientBundlePresent && checks.rateLimitStoreHealthy;
    res.status(ready ? 200 : 503).json({
      status: ready ? 'ready' : 'not_ready',
      service: 'verba',
      version,
      checks,
    });
  });

  app.get('/metrics', (req, res) => {
    const metricsToken = process.env.METRICS_TOKEN?.trim();
    if (isProduction) {
      const provided = extractBearerToken(req);
      if (!metricsToken || provided !== metricsToken) {
        res.status(403).json({ code: 'FORBIDDEN', error: 'Metrics endpoint is restricted.' });
        return;
      }
    }
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
    res.send(metrics.toPrometheusText());
  });

  app.get('/api/config', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      version,
      turnstileSiteKey: process.env.TURNSTILE_SITE_KEY?.trim() || null,
      maxSessionSeconds: Math.floor(maxWsDurationMs / 1000),
    });
  });

  const sessionRateLimiter = createHttpRateLimiter({
    store: rateLimitStore,
    prefix: 'session',
    limit: 30,
    windowMs: 60_000,
  });

  const translateRateLimiter = createHttpRateLimiter({
    store: rateLimitStore,
    prefix: 'translate',
    limit: 20,
    windowMs: 60_000,
  });

  const ttsRateLimiter = createHttpRateLimiter({
    store: rateLimitStore,
    prefix: 'tts',
    limit: 15,
    windowMs: 60_000,
  });

  app.post('/api/session', sessionRateLimiter, async (req, res) => {
    try {
      const parsed = sessionRequestSchema.parse(req.body ?? {});
      const ip = getClientIp(req);
      const userAgent = String(req.headers['user-agent'] || '');

      const turnstile = await verifyTurnstileToken({
        token: parsed.turnstileToken,
        remoteIp: ip,
        secretKey: options.turnstileSecretKey,
      });
      if (!turnstile.ok) {
        metrics.incTurnstileRejected();
        res.status(403).json({
          code: 'TURNSTILE_FAILED',
          error: turnstile.reason || 'Verification challenge failed.',
        });
        return;
      }

      const minted = createSessionToken({
        ip,
        userAgent,
        secret: options.sessionSecret,
      });
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        token: minted.token,
        expiresAtMs: minted.expiresAtMs,
      });
    } catch (err) {
      const pub = toPublicError(err);
      res.status(pub.code === 'VALIDATION_ERROR' ? 400 : 500).json(pub);
    }
  });

  const requireAuthMiddleware: express.RequestHandler = (req, res, next) => {
    const token = extractBearerToken(req);
    const verified = verifySessionToken({
      token,
      ip: getClientIp(req),
      userAgent: String(req.headers['user-agent'] || ''),
      secret: options.sessionSecret,
    });
    if (!verified.valid) {
      res.status(401).json({ code: 'UNAUTHORIZED', error: verified.reason });
      return;
    }
    next();
  };

  app.post('/api/translate/quick', requireAuthMiddleware, translateRateLimiter, async (req, res) => {
    try {
      const parsed = quickTranslateRequestSchema.parse(req.body ?? {});
      const result = await gateway.quickTranslateText(parsed);
      metrics.incQuickTranslation();
      res.json(result);
    } catch (err) {
      const pub = toPublicError(err);
      if (pub.code !== 'VALIDATION_ERROR') {
        logger.error({ err: err instanceof Error ? err.message : String(err) }, 'Quick translate error');
        captureServerException(err, { route: '/api/translate/quick' });
      }
      res.status(pub.code === 'VALIDATION_ERROR' ? 400 : 502).json(pub);
    }
  });

  app.post('/api/tts', requireAuthMiddleware, ttsRateLimiter, async (req, res) => {
    try {
      const parsed = ttsRequestSchema.parse(req.body ?? {});
      const result = await gateway.synthesizeTravelSpeech(parsed);
      metrics.incTtsRequest();
      res.json(result);
    } catch (err) {
      const pub = toPublicError(err);
      if (pub.code !== 'VALIDATION_ERROR') {
        logger.error({ err: err instanceof Error ? err.message : String(err) }, 'TTS synthesis error');
        captureServerException(err, { route: '/api/tts' });
      }
      res.status(pub.code === 'VALIDATION_ERROR' ? 400 : 502).json(pub);
    }
  });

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

  function handleLiveTranslateWs(clientWs: WebSocket, ip: string, userAgent: string): void {
    const connId = crypto.randomUUID().slice(0, 8);
    let closed = false;
    let quotaAcquired = false;
    let metricsStarted = false;
    let authenticated = false;
    let upstreamSession: LiveUpstreamSession | null = null;
    let maxDurationTimer: NodeJS.Timeout | null = null;
    let bytesWindowStart = Date.now();
    let bytesInWindow = 0;

    const cleanup = () => {
      if (closed) return;
      closed = true;
      if (helloTimer) {
        clearTimeout(helloTimer);
        helloTimer = null;
      }
      if (maxDurationTimer) {
        clearTimeout(maxDurationTimer);
        maxDurationTimer = null;
      }
      if (upstreamSession) {
        try {
          upstreamSession.close();
        } catch {
          // ignore upstream close error
        }
        upstreamSession = null;
      }
      if (quotaAcquired) {
        quotaGuard.release(ip);
        quotaAcquired = false;
      }
      if (metricsStarted) {
        metrics.wsSessionEnded();
        metricsStarted = false;
      }
    };

    // Attach close & error listeners SYNCHRONOUSLY before any async work (eliminates orphaned upstream sessions)
    clientWs.on('close', () => {
      cleanup();
    });
    clientWs.on('error', () => {
      metrics.incWsError();
      cleanup();
    });

    let helloTimer: NodeJS.Timeout | null = setTimeout(() => {
      if (!authenticated && !closed) {
        sendWsJson(clientWs, {
          type: 'error',
          code: 'HELLO_TIMEOUT',
          message: 'Session handshake timed out.',
        });
        clientWs.close(1008, 'Handshake timeout');
        cleanup();
      }
    }, WS_HELLO_TIMEOUT_MS);

    clientWs.on('message', (raw) => {
      if (closed) return;
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(raw.toString());
      } catch {
        return;
      }

      if (!authenticated) {
        const helloResult = wsHelloSchema.safeParse(parsedJson);
        if (!helloResult.success) {
          sendWsJson(clientWs, {
            type: 'error',
            code: 'VALIDATION_ERROR',
            message: helloResult.error.issues[0]?.message || 'Invalid session handshake.',
          });
          clientWs.close(1008, 'Invalid handshake');
          cleanup();
          return;
        }

        const hello = helloResult.data;
        const tokenCheck = verifySessionToken({
          token: hello.token,
          ip,
          userAgent,
          secret: options.sessionSecret,
        });
        if (!tokenCheck.valid) {
          sendWsJson(clientWs, {
            type: 'error',
            code: 'UNAUTHORIZED',
            message: tokenCheck.reason,
          });
          clientWs.close(4401, 'Unauthorized');
          cleanup();
          return;
        }

        const quota = quotaGuard.tryAcquire(ip);
        if (!quota.ok) {
          metrics.incWsRateLimited();
          sendWsJson(clientWs, {
            type: 'error',
            code: quota.code,
            message: quota.reason,
          });
          clientWs.close(4429, quota.code);
          cleanup();
          return;
        }

        authenticated = true;
        quotaAcquired = true;
        metricsStarted = true;
        metrics.wsSessionStarted();
        if (helloTimer) {
          clearTimeout(helloTimer);
          helloTimer = null;
        }

        maxDurationTimer = setTimeout(() => {
          if (!closed) {
            sendWsJson(clientWs, {
              type: 'error',
              code: 'MAX_DURATION',
              message: 'Live session reached maximum duration. Tap Start to continue.',
            });
            clientWs.close(1000, 'Max duration reached');
            cleanup();
          }
        }, maxWsDurationMs);

        const spec = buildLiveTranslateConfig({
          sourceLang: hello.sourceLang,
          targetLang: hello.targetLang,
          autoDetect: hello.autoDetect,
          voicePreset: hello.voicePreset,
          resumptionHandle: hello.resumptionHandle,
          silenceDurationMs: hello.silenceMs,
        });

        const connectStartedAt = Date.now();
        let connectTimeoutHandle: NodeJS.Timeout | null = null;
        const connectTimeout = new Promise<never>((_resolve, reject) => {
          connectTimeoutHandle = setTimeout(() => {
            reject(new Error('Upstream live connection timed out'));
          }, UPSTREAM_CONNECT_TIMEOUT_MS);
        });

        Promise.race([
          gateway.connectLiveSession({
            model: spec.model,
            config: spec.config,
            callbacks: {
              onopen: () => {
                if (closed) return;
                sendWsJson(clientWs, { type: 'ready', targetLang: hello.targetLang });
              },
              onmessage: (message: LiveServerMessage) => {
                if (closed) return;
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
                metrics.incWsError();
                logger.error(
                  { connId, err: err instanceof Error ? err.message : String(err) },
                  'Upstream Gemini Live error',
                );
                captureServerException(err, { route: '/ws/translate', connId });
                const pub = toPublicError(err);
                sendWsJson(clientWs, { type: 'error', code: pub.code, message: pub.error });
              },
              onclose: () => {
                if (!closed) {
                  sendWsJson(clientWs, { type: 'closed' });
                  clientWs.close(1000, 'Upstream closed');
                  cleanup();
                }
              },
            },
          }),
          connectTimeout,
        ])
          .then((session) => {
            if (connectTimeoutHandle) clearTimeout(connectTimeoutHandle);
            if (closed) {
              // Client disconnected while upstream handshake was in flight — close immediately!
              try {
                session.close();
              } catch {
                // ignore
              }
              return;
            }
            upstreamSession = session;
            metrics.recordUpstreamConnect(Date.now() - connectStartedAt);
            logger.info(
              { connId, autoDetect: hello.autoDetect, sourceLang: hello.sourceLang, targetLang: hello.targetLang },
              'Live WS session connected',
            );
          })
          .catch((err) => {
            if (connectTimeoutHandle) clearTimeout(connectTimeoutHandle);
            metrics.incWsError();
            logger.error(
              { connId, err: err instanceof Error ? err.message : String(err) },
              'Upstream live connect failed',
            );
            captureServerException(err, { route: '/ws/translate', connId });
            if (!closed) {
              const pub = toPublicError(err);
              sendWsJson(clientWs, { type: 'error', code: pub.code, message: pub.error });
              clientWs.close(1011, 'Upstream connect failed');
              cleanup();
            }
          });

        return;
      }

      if (!upstreamSession) return;

      const frameResult = wsClientMessageSchema.safeParse(parsedJson);
      if (!frameResult.success) return;

      const msg = frameResult.data;
      if ('audio' in msg) {
        const now = Date.now();
        if (now - bytesWindowStart >= 1_000) {
          bytesWindowStart = now;
          bytesInWindow = 0;
        }
        bytesInWindow += msg.audio.length;
        if (bytesInWindow > WS_MAX_AUDIO_BYTES_PER_SECOND * 2) {
          metrics.incWsRateLimited();
          sendWsJson(clientWs, {
            type: 'error',
            code: 'AUDIO_RATE_EXCEEDED',
            message: 'Audio stream rate exceeded safe limit.',
          });
          clientWs.close(1008, 'Audio rate exceeded');
          cleanup();
          return;
        }

        const decodedBytes = Math.floor((msg.audio.length * 3) / 4);
        metrics.addAudioBytes(decodedBytes);
        if (!quotaGuard.recordAudioBytes(decodedBytes)) {
          sendWsJson(clientWs, {
            type: 'error',
            code: 'DAILY_BUDGET_REACHED',
            message: 'Daily live audio capacity reached. Please switch to Offline Packs.',
          });
          clientWs.close(1008, 'Daily budget reached');
          cleanup();
          return;
        }

        try {
          upstreamSession.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } catch {
          metrics.incWsError();
        }
      } else if (msg.type === 'endOfTurn') {
        try {
          upstreamSession.sendRealtimeInput({ audioStreamEnd: true });
        } catch {
          metrics.incWsError();
        }
      }
    });
  }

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

    // Strict Origin validation to block Cross-Site WebSocket Hijacking (CSWSH)
    if (
      !isAllowedOrigin(request.headers.origin, request.headers.host, {
        isProduction,
        allowedOriginsEnv: options.allowedOriginsEnv,
      })
    ) {
      metrics.incOriginRejected();
      logger.warn({ origin: request.headers.origin ?? 'none' }, 'Rejected WebSocket upgrade from disallowed origin');
      socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    const forwardedFor = request.headers['x-forwarded-for'];
    const ip =
      (typeof forwardedFor === 'string' ? forwardedFor.split(',')[0]?.trim() : undefined) ||
      request.socket.remoteAddress ||
      'unknown';
    const userAgent = String(request.headers['user-agent'] || '');

    wss.handleUpgrade(request, socket, head, (ws) => {
      aliveSockets.add(ws);
      ws.on('pong', () => {
        aliveSockets.add(ws);
      });
      handleLiveTranslateWs(ws, ip, userAgent);
    });
  });

  const shouldMountVite = options.enableViteDevMiddleware ?? !isProduction;
  if (shouldMountVite) {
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
    const distDir = resolveDistDir();
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        maxAge: '1y',
        immutable: true,
      }),
    );
    app.use(
      '/packs',
      express.static(path.join(distDir, 'packs'), {
        maxAge: '1d',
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
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/ws/')) {
        res.status(404).json({ code: 'NOT_FOUND', error: 'Endpoint not found.' });
        return;
      }
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return {
    app,
    server,
    wss,
    version,
    async close() {
      clearInterval(heartbeat);
      for (const client of wss.clients) {
        try {
          client.close(1001, 'Server shutting down');
        } catch {
          // ignore
        }
      }
      await rateLimitStore.close();
      await new Promise<void>((resolve) => {
        if (!server.listening) {
          resolve();
          return;
        }
        server.close(() => resolve());
      });
    },
  };
}
