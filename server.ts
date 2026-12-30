import 'dotenv/config';
import { rateLimit } from 'express-rate-limit';
import http from 'node:http';
import path from 'node:path';
import { version } from './package.json';
import { createVerbaServer } from './src/server/app.ts';
import { createAppCheckVerifier } from './src/server/appCheck.ts';
import { createFirebaseTokenVerifier } from './src/server/auth.ts';
import { loadServerConfig } from './src/server/config.ts';
import { createGeminiProvider } from './src/server/gemini.ts';
import { describeError, log } from './src/server/logger.ts';
import {
  DailyUsageLimiter,
  FirestoreUsageQuotaStore,
  MemoryUsageQuotaStore,
} from './src/server/usageQuota.ts';

const SHUTDOWN_GRACE_MS = 5_000;

async function main(): Promise<void> {
  const config = loadServerConfig();
  if (!config.hasGeminiKey) {
    log.warn('config.missing_gemini_key', {
      detail: 'GEMINI_API_KEY is not set. Only offline packs will work.',
    });
  }

  const quotaStore = config.isProduction
    ? new FirestoreUsageQuotaStore({
        projectId: config.firebaseProjectId,
        databaseId: config.firestoreDatabaseId,
      })
    : new MemoryUsageQuotaStore();
  const usageQuota = new DailyUsageLimiter({
    store: quotaStore,
    dailyLimitMinutes: config.dailyLiveMinutesLimit,
    requireActivePack: config.requirePilotPack,
  });

  const verifyAppCheck = config.appCheckEnforced
    ? createAppCheckVerifier({
        projectNumber: config.firebaseProjectNumber,
        projectId: config.firebaseProjectId,
      })
    : undefined;

  const verba = createVerbaServer({
    version,
    isProduction: config.isProduction,
    firebaseAuthDomain: config.firebaseAuthDomain,
    allowedOrigins: config.allowedOrigins,
    frameAncestors: config.frameAncestors,
    verifyToken: createFirebaseTokenVerifier({ projectId: config.firebaseProjectId }),
    verifyAppCheck,
    provider: createGeminiProvider(process.env.GEMINI_API_KEY),
    usageQuota,
    liveIdleTimeoutMs: config.liveIdleTimeoutMs,
    maxLiveSessionMs: config.maxLiveSessionMs,
    adminPackApiKey: config.adminPackApiKey,
  });
  const server = http.createServer(verba.app);

  if (config.isProduction) {
    verba.serveClient(path.resolve(process.cwd(), 'dist'));
  } else {
    const devPageLimiter = rateLimit({
      windowMs: 60_000,
      limit: 120,
      standardHeaders: false,
      legacyHeaders: false,
      validate: { xForwardedForHeader: false },
    });
    verba.app.get('/hospitality', devPageLimiter, (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.resolve(process.cwd(), 'public/hospitality.html'));
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, ws: { server } },
      appType: 'spa',
    });
    verba.app.use(vite.middlewares);
  }
  verba.handleErrors();

  const closeWebSockets = verba.attachWebSockets(
    server,
    (protocol) =>
      !config.isProduction && (protocol === 'vite-hmr' || protocol === 'vite-ping'),
  );

  server.listen(config.port, '0.0.0.0', () => {
    log.info('server.listening', { version, port: config.port, production: config.isProduction });
  });

  const shutdown = (signal: string) => {
    log.info('server.shutdown', { signal });
    verba.dispose();
    closeWebSockets();
    server.close(() => process.exit(0));
    server.closeIdleConnections();
    setTimeout(() => process.exit(1), SHUTDOWN_GRACE_MS).unref();
  };
  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  log.error('server.startup_failed', { error: describeError(err) });
  process.exit(1);
});
