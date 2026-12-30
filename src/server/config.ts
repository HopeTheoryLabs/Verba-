import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };

function parseList(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function parsePort(value: string | undefined): number {
  if (!value?.trim()) return 3000;
  const port = Number(value);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`PORT must be an integer between 0 and 65535 (received "${value}").`);
  }
  return port;
}

function parseNonNegativeInt(
  value: string | undefined,
  fallback: number,
  name: string,
): number {
  if (!value?.trim()) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new Error(`${name} must be a non-negative integer (received "${value}").`);
  }
  return parsed;
}

export interface ServerConfig {
  port: number;
  isProduction: boolean;
  firebaseProjectId: string;
  firebaseProjectNumber: string;
  firebaseAuthDomain: string;
  firestoreDatabaseId: string;
  appCheckEnforced: boolean;
  allowedOrigins: string[];
  frameAncestors: string[];
  hasGeminiKey: boolean;
  dailyLiveMinutesLimit: number;
  requirePilotPack: boolean;
  adminPackApiKey?: string;
  liveIdleTimeoutMs: number;
  maxLiveSessionMs: number;
}

export function loadServerConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const appCheckFlag = (env.APP_CHECK_ENFORCED ?? '').trim().toLowerCase();
  const appCheckEnforced = appCheckFlag === 'true' || appCheckFlag === '1';
  const requirePackFlag = (env.REQUIRE_PILOT_PACK ?? '').trim().toLowerCase();
  const requirePilotPack = requirePackFlag === 'true' || requirePackFlag === '1';
  const firebaseProjectNumber =
    env.FIREBASE_PROJECT_NUMBER?.trim() ||
    (typeof firebaseConfig.messagingSenderId === 'string' ? firebaseConfig.messagingSenderId : '');

  return {
    port: parsePort(env.PORT),
    // Written out in full so scripts/build-server.mjs can fix it to "production" in the bundle.
    isProduction: process.env.NODE_ENV === 'production',
    firebaseProjectId: env.FIREBASE_PROJECT_ID?.trim() || firebaseConfig.projectId,
    firebaseProjectNumber,
    firebaseAuthDomain: env.FIREBASE_AUTH_DOMAIN?.trim() || firebaseConfig.authDomain,
    firestoreDatabaseId:
      env.FIRESTORE_DATABASE_ID?.trim() || firebaseConfig.firestoreDatabaseId || '(default)',
    appCheckEnforced,
    allowedOrigins: parseList(env.ALLOWED_ORIGINS),
    frameAncestors: parseList(env.FRAME_ANCESTORS),
    hasGeminiKey: Boolean(env.GEMINI_API_KEY?.trim()),
    dailyLiveMinutesLimit: parseNonNegativeInt(
      env.DAILY_LIVE_MINUTES_LIMIT,
      30,
      'DAILY_LIVE_MINUTES_LIMIT',
    ),
    requirePilotPack,
    adminPackApiKey: env.ADMIN_PACK_API_KEY?.trim() || undefined,
    liveIdleTimeoutMs: parseNonNegativeInt(env.LIVE_IDLE_TIMEOUT_MS, 90_000, 'LIVE_IDLE_TIMEOUT_MS'),
    maxLiveSessionMs: parseNonNegativeInt(
      env.MAX_LIVE_SESSION_MS,
      15 * 60_000,
      'MAX_LIVE_SESSION_MS',
    ),
  };
}
