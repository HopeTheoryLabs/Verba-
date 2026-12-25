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

export interface ServerConfig {
  port: number;
  isProduction: boolean;
  firebaseProjectId: string;
  firebaseAuthDomain: string;
  allowedOrigins: string[];
  frameAncestors: string[];
  hasGeminiKey: boolean;
}

export function loadServerConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  return {
    port: parsePort(env.PORT),
    // Written out in full so scripts/build-server.mjs can fix it to "production" in the bundle.
    isProduction: process.env.NODE_ENV === 'production',
    firebaseProjectId: env.FIREBASE_PROJECT_ID?.trim() || firebaseConfig.projectId,
    firebaseAuthDomain: env.FIREBASE_AUTH_DOMAIN?.trim() || firebaseConfig.authDomain,
    allowedOrigins: parseList(env.ALLOWED_ORIGINS),
    frameAncestors: parseList(env.FRAME_ANCESTORS),
    hasGeminiKey: Boolean(env.GEMINI_API_KEY?.trim()),
  };
}
