import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator({
  downloadedCount,
  onOpenOfflinePacks,
}: {
  downloadedCount: number;
  onOpenOfflinePacks: () => void;
}) {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="offline-status-banner"
      className="fixed bottom-[calc(4rem+env(safe-area-inset-bottom))] md:bottom-5 left-4 right-4 sm:left-auto sm:right-5 z-40 sm:max-w-sm bg-[#0b1220] text-white border border-slate-700 rounded-xl px-4 py-3 shadow-lg flex items-center justify-between gap-3 text-xs"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <WifiOff className="w-4 h-4 text-[#d9ac48] shrink-0" />
        <span className="leading-snug">
          Offline — using {downloadedCount} saved language{' '}
          {downloadedCount === 1 ? 'pack' : 'packs'}.
        </span>
      </div>
      <button
        type="button"
        onClick={onOpenOfflinePacks}
        className="text-[#d9ac48] hover:text-amber-300 font-semibold whitespace-nowrap shrink-0 underline"
      >
        Packs
      </button>
    </div>
  );
}
