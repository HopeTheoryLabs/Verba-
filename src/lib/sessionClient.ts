interface AppRuntimeConfig {
  version: string;
  turnstileSiteKey: string | null;
  maxSessionSeconds: number;
}

interface TurnstileApi {
  render(
    container: HTMLElement,
    options: {
      sitekey: string;
      size?: 'invisible' | 'compact' | 'normal';
      execution?: 'render' | 'execute';
      callback: (token: string) => void;
      'error-callback': () => void;
      'expired-callback': () => void;
    },
  ): string;
  execute?(widgetId: string): void;
  remove?(widgetId: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let cachedConfig: AppRuntimeConfig | null = null;
let cachedToken: string | null = null;
let cachedExpiresAtMs = 0;
let inFlightTokenPromise: Promise<string> | null = null;

async function fetchRuntimeConfig(): Promise<AppRuntimeConfig> {
  if (cachedConfig) return cachedConfig;
  const res = await fetch('/api/config', { cache: 'no-store' });
  if (!res.ok) {
    return { version: '2.0.0', turnstileSiteKey: null, maxSessionSeconds: 900 };
  }
  const data = (await res.json()) as AppRuntimeConfig;
  cachedConfig = data;
  return data;
}

function loadTurnstileScript(): Promise<TurnstileApi> {
  return new Promise((resolve, reject) => {
    if (window.turnstile) {
      resolve(window.turnstile);
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-verba-turnstile="1"]',
    );
    if (existing) {
      existing.addEventListener('load', () => {
        if (window.turnstile) resolve(window.turnstile);
        else reject(new Error('Verification widget failed to initialize.'));
      });
      existing.addEventListener('error', () =>
        reject(new Error('Could not load verification script.')),
      );
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.defer = true;
    script.dataset.verbaTurnstile = '1';
    script.onload = () => {
      if (window.turnstile) resolve(window.turnstile);
      else reject(new Error('Verification widget failed to load.'));
    };
    script.onerror = () => reject(new Error('Could not load human verification challenge.'));
    document.head.appendChild(script);
  });
}

async function acquireTurnstileToken(siteKey: string): Promise<string> {
  const api = await loadTurnstileScript();
  return new Promise<string>((resolve, reject) => {
    const host = document.createElement('div');
    host.style.position = 'fixed';
    host.style.left = '-9999px';
    host.style.top = '-9999px';
    document.body.appendChild(host);

    let widgetId = '';
    const cleanup = () => {
      try {
        if (widgetId && api.remove) api.remove(widgetId);
      } catch {
        // ignore
      }
      host.remove();
    };

    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error('Human verification timed out. Please retry.'));
    }, 10_000);

    try {
      widgetId = api.render(host, {
        sitekey: siteKey,
        size: 'invisible',
        callback: (token) => {
          window.clearTimeout(timer);
          cleanup();
          resolve(token);
        },
        'error-callback': () => {
          window.clearTimeout(timer);
          cleanup();
          reject(new Error('Human verification challenge failed. Please retry.'));
        },
        'expired-callback': () => {
          window.clearTimeout(timer);
          cleanup();
          reject(new Error('Human verification expired. Please retry.'));
        },
      });
    } catch (err) {
      window.clearTimeout(timer);
      cleanup();
      reject(err instanceof Error ? err : new Error('Failed to start human verification.'));
    }
  });
}

export function clearCachedSessionToken(): void {
  cachedToken = null;
  cachedExpiresAtMs = 0;
}

export async function getSessionToken(forceRefresh = false): Promise<string> {
  const now = Date.now();
  if (!forceRefresh && cachedToken && now < cachedExpiresAtMs - 60_000) {
    return cachedToken;
  }

  if (!forceRefresh && inFlightTokenPromise) {
    return inFlightTokenPromise;
  }

  const task = (async () => {
    const config = await fetchRuntimeConfig();
    let turnstileToken: string | undefined;
    if (config.turnstileSiteKey) {
      turnstileToken = await acquireTurnstileToken(config.turnstileSiteKey);
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 10_000);
    try {
      const res = await fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(turnstileToken ? { turnstileToken } : {}),
        signal: controller.signal,
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'Could not establish a secure session.');
      }
      const data = (await res.json()) as { token: string; expiresAtMs: number };
      cachedToken = data.token;
      cachedExpiresAtMs = data.expiresAtMs;
      return data.token;
    } finally {
      window.clearTimeout(timer);
    }
  })();

  inFlightTokenPromise = task;
  try {
    return await task;
  } finally {
    if (inFlightTokenPromise === task) {
      inFlightTokenPromise = null;
    }
  }
}

export async function fetchWithSession(
  url: string,
  init: RequestInit = {},
  timeoutMs = 12_000,
): Promise<Response> {
  const attempt = async (forceRefresh: boolean): Promise<Response> => {
    const token = await getSessionToken(forceRefresh);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const headers = new Headers(init.headers);
      headers.set('Authorization', `Bearer ${token}`);
      if (init.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      return await fetch(url, {
        ...init,
        headers,
        signal: controller.signal,
      });
    } finally {
      window.clearTimeout(timer);
    }
  };

  const first = await attempt(false);
  if (first.status === 401) {
    clearCachedSessionToken();
    return attempt(true);
  }
  return first;
}
