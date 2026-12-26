import { RefreshCw, ShieldCheck } from 'lucide-react';
import { Dialog } from './Dialog';

interface InterpreterBannersProps {
  confirmingClear: boolean;
  isClearing: boolean;
  isAuthenticated: boolean;
  authReady: boolean;
  signingIn: boolean;
  effectiveOffline: boolean;
  remainingMinutes: number | null;
  statusNotice: string | null;
  errorMessage: string | null;
  missingOfflinePackPrompt: boolean;
  onSignIn: () => void;
  onCloseClearDialog: () => void;
  onConfirmClear: () => void;
  onOpenOfflinePacks: () => void;
  onDismissError: () => void;
}

export function InterpreterBanners({
  confirmingClear,
  isClearing,
  isAuthenticated,
  authReady,
  signingIn,
  effectiveOffline,
  remainingMinutes,
  statusNotice,
  errorMessage,
  missingOfflinePackPrompt,
  onSignIn,
  onCloseClearDialog,
  onConfirmClear,
  onOpenOfflinePacks,
  onDismissError,
}: InterpreterBannersProps) {
  return (
    <>
      {confirmingClear && (
        <Dialog
          title={isAuthenticated ? 'Delete all saved conversations?' : 'Clear this conversation?'}
          onClose={onCloseClearDialog}
        >
          <p>
            {isAuthenticated
              ? 'This removes every conversation saved to your account, on all your devices. It cannot be undone.'
              : 'This removes the conversation from this device. It cannot be undone.'}
          </p>
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={onCloseClearDialog}
              className="min-h-[44px] cursor-pointer rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Keep it
            </button>
            <button
              type="button"
              disabled={isClearing}
              onClick={onConfirmClear}
              className="min-h-[44px] cursor-pointer rounded-xl bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60"
            >
              {isClearing ? 'Deleting…' : isAuthenticated ? 'Delete all' : 'Clear conversation'}
            </button>
          </div>
        </Dialog>
      )}

      {!isAuthenticated && authReady && !effectiveOffline && (
        <div
          role="region"
          aria-label="Sign in required for live translation"
          className="rounded-2xl border border-[#c59633]/40 dark:border-[#d9ac48]/35 bg-[#c59633]/[0.07] dark:bg-[#d9ac48]/[0.08] px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start sm:items-center gap-3">
            <ShieldCheck className="w-5 h-5 text-[#8f6814] dark:text-[#d9ac48] shrink-0 mt-0.5 sm:mt-0" />
            <div className="text-xs sm:text-sm">
              <p className="font-semibold text-[#0b1220] dark:text-white">
                Sign in with Google for live voice &amp; text translation
              </p>
              <p className="text-slate-600 dark:text-slate-300 text-xs mt-0.5">
                Audio is translated by Google Gemini. Verba saves the text to your account, not the
                audio. Saved phrases work without signing in.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={signingIn}
            onClick={onSignIn}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#c59633] hover:bg-[#b58626] dark:bg-[#d9ac48] dark:hover:bg-[#e5bc5e] text-[#0b1220] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {signingIn ? 'Signing in…' : 'Sign in with Google'}
          </button>
        </div>
      )}

      {remainingMinutes !== null && remainingMinutes > 0 && remainingMinutes < 5 && (
        <div
          role="status"
          className="px-4 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 text-xs sm:text-sm text-amber-900 dark:text-amber-200"
        >
          {remainingMinutes === 1
            ? 'About 1 minute of live voice left today. Typed translation and offline packs stay available.'
            : `About ${remainingMinutes} minutes of live voice left today. Typed translation and offline packs stay available.`}
        </div>
      )}

      {statusNotice && (
        <div
          role="status"
          className="px-4 py-3 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 text-sm text-amber-900 dark:text-amber-200 flex items-center gap-2.5"
        >
          <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
          <span>{statusNotice}</span>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="px-4 py-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/70 text-sm text-red-800 dark:text-red-200 flex flex-wrap items-center justify-between gap-3"
        >
          <span>{errorMessage}</span>
          <div className="flex items-center gap-3 shrink-0">
            {missingOfflinePackPrompt && (
              <button
                type="button"
                onClick={onOpenOfflinePacks}
                className="text-xs font-semibold text-[#0b1220] dark:text-[#d9ac48] underline"
              >
                Open Offline Packs
              </button>
            )}
            <button type="button" onClick={onDismissError} className="text-xs font-semibold underline">
              Dismiss
            </button>
          </div>
        </div>
      )}
    </>
  );
}
