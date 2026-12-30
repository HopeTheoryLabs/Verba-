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
      className="fixed bottom-16 md:bottom-5 left-4 right-4 sm:left-auto sm:right-5 z-40 sm:max-w-sm bg-[#111110] text-[#F3F2EE] border border-[#2A2A27] rounded-[2px] px-4 py-3 shadow-lg flex items-center justify-between gap-3 text-xs"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <WifiOff className="w-4 h-4 text-[#F04E32] shrink-0" />
        <span className="leading-snug">
          {downloadedCount === 0
            ? 'You are offline. Download a language pack to access saved phrases.'
            : `You are offline. ${downloadedCount} language ${downloadedCount === 1 ? 'pack is' : 'packs are'} ready.`}
        </span>
      </div>
      <button
        type="button"
        onClick={onOpenOfflinePacks}
        className="min-h-[44px] text-[#F04E32] hover:text-white font-semibold whitespace-nowrap shrink-0 underline cursor-pointer"
      >
        Open packs
      </button>
    </div>
  );
}
