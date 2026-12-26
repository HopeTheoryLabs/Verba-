import 'dotenv/config';
import { createVerbaServer } from './src/server/app.ts';
import { logger } from './src/server/logger.ts';

const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  const instance = await createVerbaServer();

  instance.server.listen(PORT, '0.0.0.0', () => {
    logger.info(
      { port: PORT, version: instance.version, env: process.env.NODE_ENV || 'development' },
      `Verba v${instance.version} (Hope Theory Labs · Stable Core) listening`,
    );
  });

  const shutdown = (signal: string) => {
    logger.info({ signal }, 'Received shutdown signal; draining connections cleanly');
    const forceExit = setTimeout(() => process.exit(1), 5_000);
    forceExit.unref();
    void instance.close().then(() => process.exit(0));
  };

  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  logger.fatal({ err: err instanceof Error ? err.message : String(err) }, 'Server startup failed');
  process.exit(1);
});
