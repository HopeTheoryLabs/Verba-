import { createVerbaServer } from './app.ts';
import { createAppCheckVerifier } from './appCheck.ts';
import { createFirebaseTokenVerifier } from './auth.ts';
import { loadServerConfig, type ServerConfig } from './config.ts';
import { createGeminiProvider } from './gemini.ts';
import {
  DailyUsageLimiter,
  FirestoreUsageQuotaStore,
  MemoryUsageQuotaStore,
  type UsageQuotaStore,
} from './usageQuota.ts';

export const MIN_TICKET_SECRET_LENGTH = 32;

/**
 * Resolves the HMAC secret used to sign WebSocket tickets.
 * Never falls back to GEMINI_API_KEY or non-secret platform IDs (e.g. VERCEL_PROJECT_ID).
 */
export function resolveTicketSigningSecret(
  env: NodeJS.ProcessEnv = process.env,
  options: { requireStatelessSecret?: boolean } = {},
): string | undefined {
  const secret = env.WS_TICKET_SECRET?.trim();
  if (!secret) {
    if (options.requireStatelessSecret) {
      throw new Error(
        `WS_TICKET_SECRET is required in serverless/Vercel mode (minimum ${MIN_TICKET_SECRET_LENGTH} characters).`,
      );
    }
    return undefined;
  }

  if (secret.length < MIN_TICKET_SECRET_LENGTH) {
    throw new Error(
      `WS_TICKET_SECRET must be at least ${MIN_TICKET_SECRET_LENGTH} characters (received ${secret.length}).`,
    );
  }
  return secret;
}

/**
 * Selects the runtime quota store consistently across Cloud Run and Vercel:
 * Firestore in production, in-memory only for local development/tests.
 */
export function createRuntimeUsageQuota(
  config: ServerConfig,
  env: NodeJS.ProcessEnv = process.env,
): { quotaStore: UsageQuotaStore; usageQuota: DailyUsageLimiter } {
  const quotaStore: UsageQuotaStore = config.isProduction
    ? new FirestoreUsageQuotaStore({
        projectId: config.firebaseProjectId,
        databaseId: config.firestoreDatabaseId,
        env,
      })
    : new MemoryUsageQuotaStore();

  const usageQuota = new DailyUsageLimiter({
    store: quotaStore,
    dailyLimitMinutes: config.dailyLiveMinutesLimit,
    requireActivePack: config.requirePilotPack,
  });

  return { quotaStore, usageQuota };
}

export interface CreateVerbaRuntimeOptions {
  version: string;
  forceProduction?: boolean;
  requireStatelessTicketSecret?: boolean;
  env?: NodeJS.ProcessEnv;
}

/**
 * Shared runtime bootstrap for both `server.ts` (Cloud Run/Docker) and `api/server.ts` (Vercel)
 * so security and quota settings cannot drift between deployment targets.
 */
export function createVerbaRuntime(options: CreateVerbaRuntimeOptions) {
  const env = options.env ?? process.env;
  const loaded = loadServerConfig(env);
  const config: ServerConfig = options.forceProduction ? { ...loaded, isProduction: true } : loaded;

  const ticketSigningSecret = resolveTicketSigningSecret(env, {
    requireStatelessSecret: options.requireStatelessTicketSecret,
  });

  const { quotaStore, usageQuota } = createRuntimeUsageQuota(config, env);

  const verifyAppCheck = config.appCheckEnforced
    ? createAppCheckVerifier({
        projectNumber: config.firebaseProjectNumber,
        projectId: config.firebaseProjectId,
      })
    : undefined;

  const verba = createVerbaServer({
    version: options.version,
    isProduction: config.isProduction,
    firebaseAuthDomain: config.firebaseAuthDomain,
    allowedOrigins: config.allowedOrigins,
    frameAncestors: config.frameAncestors,
    verifyToken: createFirebaseTokenVerifier({ projectId: config.firebaseProjectId }),
    verifyAppCheck,
    provider: createGeminiProvider(env.GEMINI_API_KEY),
    usageQuota,
    liveIdleTimeoutMs: config.liveIdleTimeoutMs,
    maxLiveSessionMs: config.maxLiveSessionMs,
    ticketSigningSecret,
    adminPackApiKey: config.adminPackApiKey,
  });

  return { config, quotaStore, usageQuota, verba };
}
