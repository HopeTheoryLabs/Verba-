import express, { type NextFunction, type Request, type Response } from 'express';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import path from 'node:path';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer } from 'ws';
import { AppCheckError } from './appCheck.ts';
import { AuthError, extractBearerToken, WsTicketStore, type VerifiedFirebaseUser } from './auth.ts';
import type { TranslationProvider } from './gemini.ts';
import { runLiveSession } from './liveSession.ts';
import { describeError, log } from './logger.ts';
import { ConcurrentSessionTracker, SlidingWindowRateLimiter } from './rateLimit.ts';
import { securityHeaders } from './securityHeaders.ts';
import { DailyUsageLimiter, MemoryUsageQuotaStore } from './usageQuota.ts';
import {
  isAllowedOrigin,
  MAX_TRANSLATE_CHARS,
  MAX_TTS_CHARS,
  parseConversationTone,
  parseLanguageCode,
  parseLiveSessionParams,
  parseUpgradeUrl,
} from './validation.ts';

const HEARTBEAT_MS = 25_000;
const TICKET_TTL_MS = 30_000;
const SAFE_REQUEST_ID_RE = /^[a-zA-Z0-9._-]{4,64}$/;

export interface VerbaServerOptions {
  version: string;
  isProduction: boolean;
  firebaseAuthDomain: string;
  verifyToken: (token: string) => Promise<VerifiedFirebaseUser>;
  verifyAppCheck?: (token: string) => Promise<{ appId: string }>;
  enableRecaptchaCsp?: boolean;
  provider: TranslationProvider;
  allowedOrigins?: string[];
  frameAncestors?: string[];
  usageQuota?: DailyUsageLimiter;
  liveIdleTimeoutMs?: number;
  maxLiveSessionMs?: number;
  usageTickMs?: number;
  ticketSigningSecret?: string;
}

interface AuthenticatedRequest extends Request {
  user?: VerifiedFirebaseUser;
  requestId?: string;
}

function rejectUpgrade(socket: Duplex, status: string): void {
  socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
}

/** Builds the HTTP API and WebSocket bridge. Dependencies are injected so tests need no network. */
export function createVerbaServer(options: VerbaServerOptions) {
  const startedAt = Date.now();
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const incoming = typeof req.headers['x-request-id'] === 'string' ? req.headers['x-request-id'].trim() : '';
    const requestId = SAFE_REQUEST_ID_RE.test(incoming) ? incoming : randomUUID();
    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);
    next();
  });
  app.use(
    securityHeaders({
      isProduction: options.isProduction,
      firebaseAuthDomain: options.firebaseAuthDomain,
      frameAncestors: options.frameAncestors,
      enableRecaptchaCsp: options.enableRecaptchaCsp ?? Boolean(options.verifyAppCheck),
    }),
  );

  const translateLimiter = new SlidingWindowRateLimiter({ maxRequests: 30, windowMs: 60_000 });
  const ttsLimiter = new SlidingWindowRateLimiter({ maxRequests: 40, windowMs: 60_000 });
  const ticketLimiter = new SlidingWindowRateLimiter({ maxRequests: 15, windowMs: 60_000 });
  const ipLimiter = new SlidingWindowRateLimiter({ maxRequests: 90, windowMs: 60_000 });
  const tickets = new WsTicketStore({
    ttlMs: TICKET_TTL_MS,
    maxTickets: 500,
    signingSecret: options.ticketSigningSecret,
  });
  const sessions = new ConcurrentSessionTracker({ maxPerUser: 2, maxGlobal: 50 });
  const defaultMemoryQuota = new MemoryUsageQuotaStore();
  const usageQuota =
    options.usageQuota ??
    new DailyUsageLimiter({ store: defaultMemoryQuota, dailyLimitMinutes: 30 });

  const pruneTimer = setInterval(() => {
    for (const store of [translateLimiter, ttsLimiter, ticketLimiter, ipLimiter, tickets]) {
      store.prune();
    }
    defaultMemoryQuota.prune();
  }, 60_000);
  pruneTimer.unref();

  const sendRateLimited = (res: Response, retryAfterSec: number) => {
    res.setHeader('Retry-After', String(retryAfterSec));
    res.status(429).json({
      error: `Too many requests. Please wait ${retryAfterSec}s and try again.`,
      retryAfterSec,
    });
  };

  const limitByIp = (req: Request, res: Response, next: NextFunction): void => {
    const result = ipLimiter.check(`ip:${req.ip || req.socket.remoteAddress || 'unknown'}`);
    if (!result.allowed) {
      sendRateLimited(res, result.retryAfterSec);
      return;
    }
    next();
  };

  const requireAppCheck = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    if (!options.verifyAppCheck) {
      next();
      return;
    }
    const raw = req.headers['x-firebase-appcheck'];
    const token = typeof raw === 'string' ? raw.trim() : '';
    if (!token) {
      res.status(401).json({ error: 'App verification failed. Please reload Verba and try again.' });
      return;
    }
    try {
      await options.verifyAppCheck(token);
      next();
    } catch (err) {
      if (err instanceof AppCheckError) {
        res
          .status(401)
          .json({ error: 'App verification failed. Please reload Verba and try again.' });
        return;
      }
      log.error('appcheck.verify_unavailable', { error: describeError(err) });
      res.status(503).json({ error: 'App verification is temporarily unavailable.' });
    }
  };

  const requireAuth = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      res.status(401).json({ error: 'Please sign in with Google to use live translation.' });
      return;
    }
    try {
      req.user = await options.verifyToken(token);
    } catch (err) {
      if (err instanceof AuthError) {
        res.status(401).json({ error: err.message });
        return;
      }
      // Google's certificate endpoint being unreachable is our outage, not a bad token.
      log.error('auth.verify_unavailable', { error: describeError(err) });
      res.status(503).json({ error: 'Sign-in could not be verified. Please try again shortly.' });
      return;
    }
    next();
  };

  const limitByUser = (limiter: SlidingWindowRateLimiter) => {
    return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
      const result = limiter.check(`uid:${req.user!.uid}`);
      if (!result.allowed) {
        sendRateLimited(res, result.retryAfterSec);
        return;
      }
      res.setHeader('X-RateLimit-Remaining', String(result.remaining));
      next();
    };
  };

  app.get('/healthz', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      status: 'ok',
      service: 'verba',
      version: options.version,
      uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
    });
  });

  // Rate limiting runs before the body is parsed, so rejected requests stay cheap.
  app.use('/api', limitByIp, (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use('/api', requireAppCheck);
  const parseBody = express.json({ limit: '32kb' });

  app.post(
    '/api/ws-ticket',
    requireAuth,
    limitByUser(ticketLimiter),
    async (req: AuthenticatedRequest, res: Response) => {
      const uid = req.user!.uid;
      const quota = await usageQuota.check(uid);
      if (!quota.allowed) {
        res.setHeader('Retry-After', String(quota.retryAfterSec));
        res.status(429).json({
          error: quota.message,
          retryAfterSec: quota.retryAfterSec,
          remainingMinutes: 0,
          dailyLimitMinutes: quota.limitMinutes,
          quotaExceeded: true,
        });
        return;
      }
      res.json({
        ticket: tickets.issue(uid),
        expiresInSec: TICKET_TTL_MS / 1000,
        remainingMinutes: quota.remainingMinutes,
        dailyLimitMinutes: quota.limitMinutes,
      });
    },
  );

  app.post(
    '/api/translate/quick',
    requireAuth,
    limitByUser(translateLimiter),
    parseBody,
    async (req: Request, res: Response) => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const text = typeof body.text === 'string' ? body.text.trim() : '';
      const sourceLang = parseLanguageCode(body.sourceLang);
      const targetLang = parseLanguageCode(body.targetLang);
      if (!text) {
        res.status(400).json({ error: 'Please enter text to translate.' });
        return;
      }
      if (text.length > MAX_TRANSLATE_CHARS) {
        res.status(400).json({
          error: `Text is longer than ${MAX_TRANSLATE_CHARS.toLocaleString('en-US')} characters.`,
        });
        return;
      }
      if (!sourceLang || !targetLang) {
        res.status(400).json({ error: 'Choose two supported languages.' });
        return;
      }
      try {
        const tone = parseConversationTone(body.tone);
        const started = performance.now();
        const result = await options.provider.translate({ text, sourceLang, targetLang, tone });
        res.setHeader('Server-Timing', `gen;dur=${(performance.now() - started).toFixed(1)}`);
        res.json(result);
      } catch (err) {
        log.error('translate.failed', {
          requestId: (req as AuthenticatedRequest).requestId,
          error: describeError(err),
        });
        res.status(502).json({ error: 'Translation is unavailable right now. Please try again.' });
      }
    },
  );

  app.post(
    '/api/pronounce',
    requireAuth,
    limitByUser(translateLimiter),
    parseBody,
    async (req: Request, res: Response) => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const text = typeof body.text === 'string' ? body.text.trim() : '';
      const rawLangName = typeof body.langName === 'string' ? body.langName.trim().slice(0, 40) : '';
      if (!text) {
        res.status(400).json({ error: 'Text is required for pronunciation guide.' });
        return;
      }
      if (text.length > MAX_TTS_CHARS) {
        res.status(400).json({ error: 'Text is too long for pronunciation guide.' });
        return;
      }
      if (!rawLangName || !/^[a-zA-Z\s-]{2,40}$/.test(rawLangName)) {
        res.status(400).json({ error: 'Specify a valid language name.' });
        return;
      }
      if (!options.provider.pronounce) {
        res.json({ pronunciation: '' });
        return;
      }
      try {
        const started = performance.now();
        const result = await options.provider.pronounce({ text, langName: rawLangName });
        res.setHeader('Server-Timing', `gen;dur=${(performance.now() - started).toFixed(1)}`);
        res.json(result);
      } catch (err) {
        log.error('pronounce.failed', {
          requestId: (req as AuthenticatedRequest).requestId,
          error: describeError(err),
        });
        res.status(502).json({ error: 'Pronunciation guide is unavailable right now.' });
      }
    },
  );

  app.post(
    '/api/tts',
    requireAuth,
    limitByUser(ttsLimiter),
    parseBody,
    async (req: Request, res: Response) => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const text = typeof body.text === 'string' ? body.text.trim() : '';
      const lang = parseLanguageCode(body.bcp47);
      if (!text) {
        res.status(400).json({ error: 'Text is required for speech playback.' });
        return;
      }
      if (text.length > MAX_TTS_CHARS) {
        // Rejecting beats truncating: half a sentence read aloud can change its meaning.
        res.status(400).json({ error: 'This translation is too long to play aloud.' });
        return;
      }
      if (!lang) {
        res.status(400).json({ error: 'Choose a supported language.' });
        return;
      }
      try {
        const voice = typeof body.voice === 'string' ? body.voice.trim() : undefined;
        const started = performance.now();
        const result = await options.provider.speak({ text, lang, voice });
        res.setHeader('Server-Timing', `gen;dur=${(performance.now() - started).toFixed(1)}`);
        res.json(result);
      } catch (err) {
        log.error('tts.failed', {
          requestId: (req as AuthenticatedRequest).requestId,
          error: describeError(err),
        });
        res.status(502).json({ error: 'Voice playback is unavailable right now.' });
      }
    },
  );

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found.' });
  });

  /** Serves the built client, falling back to index.html for client-side routes. */
  const serveClient = (distDir: string): void => {
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), { maxAge: '1y', immutable: true }),
      // A missing hashed asset must be a 404, not HTML the browser would try to run.
      (_req: Request, res: Response) => {
        res.status(404).type('text/plain').send('Not found');
      },
    );
    app.use(
      express.static(distDir, {
        maxAge: '1h',
        index: false,
        setHeaders(res, filePath) {
          if (/(?:sw\.js|manifest\.webmanifest|index\.html)$/.test(filePath)) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );
    app.get('/{*splat}', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  };

  /** Register last: turns body-parser and unexpected errors into JSON without leaking internals. */
  const handleErrors = (): void => {
    app.use(
      (err: Error & { status?: number }, _req: Request, res: Response, next: NextFunction) => {
        if (res.headersSent) {
          next(err);
          return;
        }
        const status = err.status && err.status >= 400 && err.status < 500 ? err.status : 500;
        if (status === 500) log.error('http.unhandled', { error: describeError(err) });
        const message =
          status === 413
            ? 'Request is too large.'
            : status === 500
              ? 'Unexpected server error.'
              : 'Invalid request.';
        res.status(status).json({ error: message });
      },
    );
  };

  /** Accepts live-translation upgrades on `server`; returns a function that stops them. */
  const attachWebSockets = (
    server: Server,
    isDevSocket: (protocol: string | undefined) => boolean = () => false,
  ): (() => void) => {
    const wss = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 });
    const alive = new WeakSet<WebSocket>();

    const heartbeat = setInterval(() => {
      for (const client of wss.clients) {
        if (!alive.has(client)) {
          client.terminate();
          continue;
        }
        alive.delete(client);
        client.ping();
      }
    }, HEARTBEAT_MS);
    heartbeat.unref();

    server.on('upgrade', (request, socket, head) => {
      if (isDevSocket(request.headers['sec-websocket-protocol'])) return;
      socket.on('error', () => socket.destroy());

      const url = parseUpgradeUrl(request.url);
      if (!url) return rejectUpgrade(socket, '400 Bad Request');
      if (url.pathname !== '/ws/translate') return rejectUpgrade(socket, '404 Not Found');

      const forwardedHost = request.headers['x-forwarded-host'];
      const hosts = [request.headers.host, String(forwardedHost ?? '').split(',')[0].trim()];
      if (!isAllowedOrigin(request.headers.origin, hosts, options.allowedOrigins)) {
        return rejectUpgrade(socket, '403 Forbidden');
      }

      const uid = tickets.consume(url.searchParams.get('ticket'));
      if (!uid) return rejectUpgrade(socket, '401 Unauthorized');
      const session = parseLiveSessionParams(url.searchParams);
      if (!session) return rejectUpgrade(socket, '400 Bad Request');

      wss.handleUpgrade(request, socket, head, (ws) => {
        alive.add(ws);
        ws.on('pong', () => alive.add(ws));

        // Acquired after the handshake so a failed handshake can never leak a slot, and so the
        // browser can read the reason (it cannot see the status of a rejected upgrade).
        const slot = sessions.acquire(uid);
        if (!slot.allowed) {
          ws.on('error', () => ws.terminate());
          ws.send(JSON.stringify({ type: 'error', message: slot.reason, fatal: true }));
          ws.close(1013, 'Session limit reached');
          return;
        }
        void (async () => {
          const quota = await usageQuota.check(uid);
          if (!quota.allowed) {
            ws.on('error', () => ws.terminate());
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'error', message: quota.message, fatal: true }));
              ws.close(4003, 'Daily limit reached');
            }
            sessions.release(uid);
            return;
          }
          await runLiveSession({
            clientWs: ws,
            request: session,
            connect: options.provider.connectLive,
            onReleased: () => sessions.release(uid),
            idleTimeoutMs: options.liveIdleTimeoutMs,
            maxSessionMs: options.maxLiveSessionMs,
            usageTickMs: options.usageTickMs,
            initialRemainingMinutes: quota.remainingMinutes,
            onUsageTick: async (elapsedSeconds) => {
              const updated = await usageQuota.record(uid, elapsedSeconds);
              return {
                exceeded: updated.exceeded,
                remainingMinutes: updated.remainingMinutes,
                message: updated.message,
              };
            },
          });
        })();
      });
    });

    return () => {
      clearInterval(heartbeat);
      for (const client of wss.clients) client.close(1001, 'Server shutting down');
      wss.close();
    };
  };

  return {
    app,
    serveClient,
    handleErrors,
    attachWebSockets,
    issueTicket: (uid: string) => tickets.issue(uid),
    activeSessions: () => sessions.getActiveCount(),
    dispose: () => clearInterval(pruneTimer),
  };
}
