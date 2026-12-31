import 'dotenv/config';
import { rateLimit } from 'express-rate-limit';
import http from 'node:http';
import path from 'node:path';
import { version } from './package.json';
import { createVerbaRuntime } from './src/server/bootstrap.ts';
import { describeError, log } from './src/server/logger.ts';

const SHUTDOWN_GRACE_MS = 5_000;

async function main(): Promise<void> {
  const { config, verba } = createVerbaRuntime({ version });
  if (!config.hasGeminiKey) {
    log.warn('config.missing_gemini_key', {
      detail: 'GEMINI_API_KEY is not set. Only offline packs will work.',
    });
  }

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
