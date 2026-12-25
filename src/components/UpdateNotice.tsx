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
      className="fixed inset-x-4 bottom-20 z-40 flex items-center justify-between gap-3 rounded-xl border border-slate-700 bg-[#0b1220] px-4 py-2 text-sm text-white shadow-lg sm:left-auto sm:right-5 sm:max-w-sm md:bottom-5"
    >
      <span>A new version of Verba is ready.</span>
      <span className="flex shrink-0 gap-1">
        <button
          type="button"
          onClick={() => setNeedsRefresh(false)}
          className="min-h-[44px] cursor-pointer px-2 text-slate-300 hover:text-white"
        >
          Later
        </button>
        <button
          type="button"
          onClick={() => void updateServiceWorker(true)}
          className="min-h-[44px] cursor-pointer px-2 font-semibold text-[#d9ac48] hover:underline"
        >
          Update
        </button>
      </span>
    </div>
  );
}
