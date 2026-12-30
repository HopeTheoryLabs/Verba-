import { useRegisterSW } from 'virtual:pwa-register/react';

/** Offers a new version instead of reloading by itself, which could cut off a live conversation. */
export function UpdateNotice() {
  const {
    needRefresh: [needsRefresh, setNeedsRefresh],
    updateServiceWorker,
  } = useRegisterSW({ immediate: true });
  if (!needsRefresh) return null;

  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-20 z-40 flex items-center justify-between gap-3 rounded-[2px] border border-[#2A2A27] bg-[#111110] px-4 py-2 text-xs text-[#F3F2EE] shadow-lg sm:left-auto sm:right-5 sm:max-w-sm md:bottom-5"
    >
      <span>A new version of Verba is available.</span>
      <span className="flex shrink-0 gap-1">
        <button
          type="button"
          onClick={() => setNeedsRefresh(false)}
          className="min-h-[40px] cursor-pointer px-2 text-[#A3A19A] hover:text-white"
        >
          Later
        </button>
        <button
          type="button"
          onClick={() => void updateServiceWorker(true)}
          className="min-h-[40px] cursor-pointer px-2 font-semibold text-[#F04E32] hover:underline"
        >
          Update
        </button>
      </span>
    </div>
  );
}
