import { RefreshCw, ShieldCheck } from 'lucide-react';
import { useUiLocale } from '../contexts/UiLocaleContext';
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
  const { t } = useUiLocale();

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
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onCloseClearDialog}
              className="min-h-[42px] cursor-pointer rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#191917] px-4 py-2 text-xs font-semibold uppercase tracking-[0.06em] text-[#111110] dark:text-[#F3F2EE] hover:bg-[#ECEAE3] dark:hover:bg-[#22221F]"
            >
              Keep it
            </button>
            <button
              type="button"
              disabled={isClearing}
              onClick={onConfirmClear}
              className="min-h-[42px] cursor-pointer rounded-[2px] bg-[#B91C1C] px-4 py-2 text-xs font-semibold uppercase tracking-[0.06em] text-white hover:bg-[#991B1B] disabled:opacity-60"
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
          className="rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] border-l-[3px] border-l-[#D9381E] dark:border-l-[#F04E32] bg-[#FAFAF7] dark:bg-[#141413] px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start sm:items-center gap-3">
            <ShieldCheck className="w-4 h-4 text-[#D9381E] dark:text-[#F04E32] shrink-0 mt-0.5 sm:mt-0" />
            <div className="text-xs sm:text-sm">
              <p className="font-semibold text-[#111110] dark:text-[#F3F2EE]">
                Sign in with Google for live voice &amp; text translation
              </p>
              <p className="text-[#595751] dark:text-[#A3A19A] text-xs mt-0.5">
                {t.speak.signInNotice}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={signingIn}
            onClick={onSignIn}
            className="min-h-[40px] px-4 py-2 rounded-[2px] bg-[#111110] hover:bg-[#262624] dark:bg-[#F3F2EE] dark:hover:bg-white text-[#FAFAF7] dark:text-[#111110] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 transition-colors"
          >
            {signingIn ? t.nav.signingIn : 'Sign in with Google'}
          </button>
        </div>
      )}

      {remainingMinutes !== null && remainingMinutes > 0 && remainingMinutes < 5 && (
        <div
          role="status"
          className="px-4 py-2.5 rounded-[2px] bg-[#FEF3C7] dark:bg-[#2A2210] border border-[#D97706]/40 text-xs sm:text-sm text-[#92400E] dark:text-[#FDE68A]"
        >
          {remainingMinutes === 1
            ? 'Approximately 1 minute of live voice remains today. Typed translation and offline packs remain available.'
            : `Approximately ${remainingMinutes} minutes of live voice remain today. Typed translation and offline packs remain available.`}
        </div>
      )}

      {statusNotice && (
        <div
          role="status"
          className="px-4 py-3 rounded-[2px] bg-[#FAFAF7] dark:bg-[#141413] border border-[#D1CEC6] dark:border-[#2A2A27] border-l-[3px] border-l-[#D9381E] text-sm text-[#111110] dark:text-[#F3F2EE] flex items-center gap-2.5"
        >
          <RefreshCw className="w-4 h-4 animate-spin shrink-0 text-[#D9381E] dark:text-[#F04E32]" />
          <span>{statusNotice}</span>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="px-4 py-3 rounded-[2px] bg-[#FEF2F2] dark:bg-[#251212] border border-[#DC2626]/40 text-sm text-[#991B1B] dark:text-[#FCA5A5] flex flex-wrap items-center justify-between gap-3"
        >
          <span>{errorMessage}</span>
          <div className="flex items-center gap-3 shrink-0">
            {missingOfflinePackPrompt && (
              <button
                type="button"
                onClick={onOpenOfflinePacks}
                className="text-xs font-semibold text-[#111110] dark:text-[#F3F2EE] underline cursor-pointer"
              >
                {t.nav.offline}
              </button>
            )}
            <button
              type="button"
              onClick={onDismissError}
              className="text-xs font-semibold uppercase tracking-[0.06em] underline cursor-pointer"
            >
              {t.nav.dismiss}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
