import http from 'node:http';
import pkg from '../package.json' with { type: 'json' };
import { createVerbaServer } from '../src/server/app.ts';
import { createAppCheckVerifier } from '../src/server/appCheck.ts';
import { createFirebaseTokenVerifier } from '../src/server/auth.ts';
import { loadServerConfig } from '../src/server/config.ts';
import { createGeminiProvider } from '../src/server/gemini.ts';
import {
  DailyUsageLimiter,
  FirestoreUsageQuotaStore,
  MemoryUsageQuotaStore,
} from '../src/server/usageQuota.ts';

const config = loadServerConfig();

const quotaStore = process.env.GOOGLE_OAUTH_ACCESS_TOKEN?.trim()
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

const ticketSigningSecret =
  process.env.WS_TICKET_SECRET?.trim() ||
  process.env.GEMINI_API_KEY?.trim() ||
  process.env.VERCEL_PROJECT_ID?.trim() ||
  undefined;

const verba = createVerbaServer({
  version: pkg.version,
  isProduction: true,
  firebaseAuthDomain: config.firebaseAuthDomain,
  allowedOrigins: config.allowedOrigins,
  frameAncestors: config.frameAncestors,
  verifyToken: createFirebaseTokenVerifier({ projectId: config.firebaseProjectId }),
  verifyAppCheck,
  provider: createGeminiProvider(process.env.GEMINI_API_KEY),
  usageQuota,
  liveIdleTimeoutMs: config.liveIdleTimeoutMs,
  maxLiveSessionMs: config.maxLiveSessionMs,
  ticketSigningSecret,
  adminPackApiKey: config.adminPackApiKey,
});

verba.handleErrors();

const server = http.createServer(verba.app);
verba.attachWebSockets(server);

export default server;
