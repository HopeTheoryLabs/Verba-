import type { User } from 'firebase/auth';
import { ShieldCheck, Trash2, UserX, X } from 'lucide-react';
import { useEffect, useState } from 'react';

interface AccountPrivacyModalProps {
  open: boolean;
  user: User | null;
  saveHistory: boolean;
  turnCount: number;
  onClose: () => void;
  onToggleSaveHistory: () => void;
  onClearHistory: () => Promise<void>;
  onDeleteAccount: () => Promise<boolean>;
}

export function AccountPrivacyModal({
  open,
  user,
  saveHistory,
  turnCount,
  onClose,
  onToggleSaveHistory,
  onClearHistory,
  onDeleteAccount,
}: AccountPrivacyModalProps) {
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [busyAction, setBusyAction] = useState<'clear' | 'delete' | null>(null);

  useEffect(() => {
    if (!open) {
      setConfirmDeleteAccount(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busyAction) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busyAction, onClose, open]);

  if (!open) return null;

  const handleClear = async () => {
    setBusyAction('clear');
    try {
      await onClearHistory();
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteAccount = async () => {
    setBusyAction('delete');
    try {
      const deleted = await onDeleteAccount();
      if (deleted) {
        setConfirmDeleteAccount(false);
        onClose();
      }
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-controls-title"
      data-testid="account-privacy-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <button
        type="button"
        disabled={Boolean(busyAction)}
        aria-label="Close data and privacy backdrop"
        onClick={onClose}
        className="fixed inset-0 bg-[#0b1220]/70 backdrop-blur-xs"
      />
      <div className="relative z-10 w-full max-w-lg bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#8f6814] dark:text-[#d9ac48]" />
            <h2
              id="privacy-controls-title"
              className="font-display text-base font-bold text-slate-900 dark:text-white"
            >
              Data &amp; Privacy Controls
            </h2>
          </div>
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={onClose}
            aria-label="Close data and privacy controls"
            className="min-h-[44px] min-w-[44px] rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#141f35] p-4 flex items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Save conversation history to cloud
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {saveHistory
                  ? 'Finished turns sync privately to your Google account and auto-expire after 365 days.'
                  : 'Off — new translations stay on this screen only and are not written to cloud history.'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={saveHistory}
              aria-label="Save conversation history to cloud"
              data-testid="save-history-switch"
              onClick={onToggleSaveHistory}
              className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors shrink-0 ${
                saveHistory
                  ? 'bg-[#0b1220] dark:bg-[#c59633] text-white dark:text-[#0b1220] border-[#0b1220] dark:border-[#c59633]'
                  : 'bg-white dark:bg-[#0f172a] text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
              }`}
            >
              {saveHistory ? 'Saving On' : 'Saving Off'}
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Clear conversation history
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Permanently removes {turnCount === 0 ? 'all saved turns' : `${turnCount} current turn${turnCount === 1 ? '' : 's'} and saved cloud turns`}.
              </p>
            </div>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleClear()}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-red-50 dark:hover:bg-red-950/40 text-xs font-semibold text-red-700 dark:text-red-300 inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{busyAction === 'clear' ? 'Clearing…' : 'Clear all'}</span>
            </button>
          </div>

          {user && (
            <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/50 dark:bg-red-950/20 p-4 space-y-3">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-red-800 dark:text-red-300">
                  Delete my account &amp; data
                </p>
                <p className="text-xs text-red-700/90 dark:text-red-300/90 leading-relaxed">
                  Permanently deletes your saved turns, cloud preferences, and Verba sign-in record
                  for <strong>{user.email || 'this account'}</strong>. This cannot be undone.
                </p>
              </div>

              {!confirmDeleteAccount ? (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => setConfirmDeleteAccount(true)}
                  data-testid="delete-account-start-btn"
                  className="min-h-[44px] px-3.5 py-2 rounded-xl border border-red-300 dark:border-red-800 bg-white dark:bg-[#0f172a] hover:bg-red-50 dark:hover:bg-red-950/50 text-xs font-semibold text-red-700 dark:text-red-300 inline-flex items-center gap-1.5"
                >
                  <UserX className="w-3.5 h-3.5" />
                  <span>Delete my account</span>
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleDeleteAccount()}
                    data-testid="delete-account-confirm-btn"
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-60"
                  >
                    {busyAction === 'delete' ? 'Deleting…' : 'Yes, permanently delete account'}
                  </button>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => setConfirmDeleteAccount(false)}
                    className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0f172a] text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
