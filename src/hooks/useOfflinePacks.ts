import { useCallback, useEffect, useState } from 'react';
import {
  downloadOfflinePack,
  fetchOfflinePackManifest,
  getStorageQuotaSummary,
  loadInstalledOfflinePacks,
  removeOfflinePack,
} from '../lib/offlinePackStore';
import type {
  OfflineLanguagePack,
  OfflinePackManifestItem,
} from '../utils/offlinePacks';

export function useOfflinePacks() {
  const [manifestPacks, setManifestPacks] = useState<OfflinePackManifestItem[]>([]);
  const [installedPacks, setInstalledPacks] = useState<Record<string, OfflineLanguagePack>>({});
  const [downloadProgress, setDownloadProgress] = useState<Record<string, number>>({});
  const [storageSummary, setStorageSummary] = useState<{
    usageBytes: number;
    quotaBytes: number;
  } | null>(null);
  const [packError, setPackError] = useState<string | null>(null);
  const [loadingManifest, setLoadingManifest] = useState(true);

  const refreshStorage = useCallback(async () => {
    const est = await getStorageQuotaSummary();
    setStorageSummary(est);
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [manifest, installed] = await Promise.all([
          fetchOfflinePackManifest(),
          loadInstalledOfflinePacks(),
        ]);
        if (!active) return;
        setManifestPacks(manifest.packs);
        setInstalledPacks(installed);
        await refreshStorage();
      } finally {
        if (active) setLoadingManifest(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshStorage]);

  const installPack = useCallback(
    async (item: OfflinePackManifestItem) => {
      setPackError(null);
      setDownloadProgress((prev) => ({ ...prev, [item.langCode]: 0.05 }));
      try {
        const downloaded = await downloadOfflinePack(item.url, (pct) => {
          setDownloadProgress((prev) => ({ ...prev, [item.langCode]: pct }));
        });
        setInstalledPacks((prev) => ({ ...prev, [downloaded.langCode]: downloaded }));
        await refreshStorage();
      } catch (err) {
        setPackError(
          err instanceof Error ? err.message : 'Unable to download offline language pack.',
        );
      } finally {
        setDownloadProgress((prev) => {
          const next = { ...prev };
          delete next[item.langCode];
          return next;
        });
      }
    },
    [refreshStorage],
  );

  const uninstallPack = useCallback(
    async (langCode: string) => {
      const manifestItem = manifestPacks.find((p) => p.langCode === langCode);
      await removeOfflinePack(langCode, manifestItem?.url);
      setInstalledPacks((prev) => {
        const next = { ...prev };
        delete next[langCode];
        return next;
      });
      await refreshStorage();
    },
    [manifestPacks, refreshStorage],
  );

  const downloadedCodes = Object.keys(installedPacks);

  return {
    manifestPacks,
    installedPacks,
    downloadedCodes,
    downloadProgress,
    storageSummary,
    loadingManifest,
    packError,
    clearPackError: () => setPackError(null),
    installPack,
    uninstallPack,
  };
}
