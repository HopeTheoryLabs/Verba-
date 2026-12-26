import type {
  OfflineLanguagePack,
  OfflinePackManifest,
} from '../utils/offlinePacks';

const CACHE_NAME = 'verba-offline-packs-v2';
const IDB_NAME = 'verba_offline_db';
const IDB_STORE = 'packs';
const MANIFEST_URL = '/packs/manifest.json';

function openPackDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'langCode' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbPutPack(pack: OfflineLanguagePack): Promise<void> {
  const db = await openPackDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(pack);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

async function idbDeletePack(langCode: string): Promise<void> {
  const db = await openPackDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).delete(langCode);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

async function idbGetAllPacks(): Promise<Record<string, OfflineLanguagePack>> {
  const db = await openPackDb();
  if (!db) return {};
  return new Promise((resolve) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).getAll();
    req.onsuccess = () => {
      const result: Record<string, OfflineLanguagePack> = {};
      for (const item of (req.result as OfflineLanguagePack[]) ?? []) {
        if (item?.langCode) {
          result[item.langCode] = item;
        }
      }
      resolve(result);
    };
    req.onerror = () => resolve({});
  });
}

export async function fetchOfflinePackManifest(): Promise<OfflinePackManifest> {
  try {
    const res = await fetch(MANIFEST_URL, { cache: 'no-cache' });
    if (res.ok) {
      const clone = res.clone();
      if (typeof caches !== 'undefined') {
        void caches.open(CACHE_NAME).then((cache) => cache.put(MANIFEST_URL, clone)).catch(() => undefined);
      }
      return (await res.json()) as OfflinePackManifest;
    }
  } catch {
    // Fallback to Cache API when offline
  }

  if (typeof caches !== 'undefined') {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(MANIFEST_URL);
    if (cached) {
      return (await cached.json()) as OfflinePackManifest;
    }
  }

  return { schemaVersion: 1, updatedAt: '', packs: [] };
}

export async function loadInstalledOfflinePacks(): Promise<Record<string, OfflineLanguagePack>> {
  const fromIdb = await idbGetAllPacks();
  if (Object.keys(fromIdb).length > 0) {
    return fromIdb;
  }

  // Fallback recovery from Cache API if IndexedDB was cleared
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(CACHE_NAME);
      const keys = await cache.keys();
      const loaded: Record<string, OfflineLanguagePack> = {};
      for (const req of keys) {
        if (req.url.endsWith('manifest.json')) continue;
        const resp = await cache.match(req);
        if (!resp) continue;
        const pack = (await resp.json()) as OfflineLanguagePack;
        if (pack?.langCode) {
          loaded[pack.langCode] = pack;
        }
      }
      return loaded;
    } catch {
      return {};
    }
  }

  return {};
}

export async function downloadOfflinePack(
  url: string,
  onProgress?: (progress: number) => void,
): Promise<OfflineLanguagePack> {
  onProgress?.(0.05);
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) {
    throw new Error(`Could not download offline pack (HTTP ${res.status}).`);
  }

  const contentLengthHeader = res.headers.get('content-length');
  const totalBytes = contentLengthHeader ? Number(contentLengthHeader) : 0;

  let rawText: string;
  if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.byteLength;
        if (totalBytes > 0) {
          onProgress?.(Math.min(0.95, received / totalBytes));
        }
      }
    }
    const merged = new Uint8Array(received);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    rawText = new TextDecoder().decode(merged);
  } else {
    rawText = await res.text();
  }

  const pack = JSON.parse(rawText) as OfflineLanguagePack;
  if (!pack?.langCode || !Array.isArray(pack.entries)) {
    throw new Error('Downloaded language pack was malformed.');
  }

  // Persist in both IndexedDB and Cache API so it survives offline cold starts
  await idbPutPack(pack);
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(
        url,
        new Response(rawText, {
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        }),
      );
    } catch {
      // Non-fatal if Cache API quota restricted
    }
  }

  onProgress?.(1);
  return pack;
}

export async function removeOfflinePack(langCode: string, url?: string): Promise<void> {
  await idbDeletePack(langCode);
  if (typeof caches !== 'undefined' && url) {
    try {
      const cache = await caches.open(CACHE_NAME);
      await cache.delete(url);
    } catch {
      // ignore
    }
  }
}

export async function getStorageQuotaSummary(): Promise<{ usageBytes: number; quotaBytes: number } | null> {
  if (typeof navigator === 'undefined' || !navigator.storage?.estimate) {
    return null;
  }
  try {
    const est = await navigator.storage.estimate();
    return {
      usageBytes: est.usage ?? 0,
      quotaBytes: est.quota ?? 0,
    };
  } catch {
    return null;
  }
}
