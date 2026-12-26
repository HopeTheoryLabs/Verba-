import { useEffect, useRef, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { registerSW } from 'virtual:pwa-register';

interface PWAUpdatePromptProps {
  /** Suppresses intrusive update banners while a live voice interpretation session is active. */
  isLiveSessionActive: boolean;
}

export function PWAUpdatePrompt({ isLiveSessionActive }: PWAUpdatePromptProps) {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const updateSwRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    try {
      const updateSW = registerSW({
        immediate: false,
        onNeedRefresh() {
          setUpdateAvailable(true);
        },
        onRegisterError() {
          // Ignore registration errors in restricted sandboxes
        },
      });
      updateSwRef.current = updateSW;
    } catch {
      // Non-fatal fallback
    }
  }, []);

  if (!updateAvailable || isLiveSessionActive) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-16 md:top-20 right-4 z-50 max-w-sm bg-[#0b1220] text-white border border-[#c59633]/50 rounded-xl px-4 py-3 shadow-xl flex items-center justify-between gap-3 text-xs"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <RefreshCw className="w-4 h-4 text-[#d9ac48] shrink-0" />
        <span className="leading-snug">A newer version of Verba is ready.</span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => void updateSwRef.current?.(true)}
          className="px-2.5 py-1.5 rounded-lg bg-[#c59633] hover:bg-[#d9ac48] text-[#0b1220] font-semibold"
        >
          Reload
        </button>
        <button
          type="button"
          onClick={() => setUpdateAvailable(false)}
          aria-label="Dismiss update notification"
          className="p-1 rounded-lg text-slate-400 hover:text-white"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
