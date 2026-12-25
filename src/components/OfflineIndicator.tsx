import { WifiOff } from 'lucide-react';

export function OfflineIndicator({
  isOnline,
  downloadedCount,
  onOpenOfflinePacks,
}: {
  isOnline: boolean;
  downloadedCount: number;
  onOpenOfflinePacks: () => void;
}) {
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="offline-status-banner"
      className="fixed bottom-16 md:bottom-5 left-4 right-4 sm:left-auto sm:right-5 z-40 sm:max-w-sm bg-[#0b1220] text-white border border-slate-700 rounded-xl px-4 py-3 shadow-lg flex items-center justify-between gap-3 text-xs"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <WifiOff className="w-4 h-4 text-[#d9ac48] shrink-0" />
        <span className="leading-snug">
          {downloadedCount === 0
            ? 'You are offline. Add a language pack to keep translating.'
            : `You are offline. ${downloadedCount} language ${downloadedCount === 1 ? 'pack is' : 'packs are'} ready.`}
        </span>
      </div>
      <button
        type="button"
        onClick={onOpenOfflinePacks}
        className="min-h-[44px] text-[#d9ac48] hover:text-amber-300 font-semibold whitespace-nowrap shrink-0 underline"
      >
        Open packs
      </button>
    </div>
  );
}
