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
        className="fixed inset-0 bg-[#0B0B0A]/80 backdrop-blur-[2px]"
      />
      <div className="animate-modal-enter relative z-10 w-full max-w-lg bg-[#FAFAF7] dark:bg-[#141413] border border-[#D1CEC6] dark:border-[#2A2A27] rounded-[3px] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#D1CEC6] dark:border-[#2A2A27] flex items-center justify-between gap-3 bg-[#E5E2DB]/40 dark:bg-[#111110]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#D9381E] dark:text-[#F04E32]" />
            <h2
              id="privacy-controls-title"
              className="font-display text-base font-semibold text-[#111110] dark:text-[#F3F2EE]"
            >
              Data &amp; Privacy Controls
            </h2>
          </div>
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={onClose}
            aria-label="Close data and privacy controls"
            className="min-h-[40px] min-w-[40px] rounded-[2px] text-[#595751] dark:text-[#A3A19A] hover:bg-[#ECEAE3] dark:hover:bg-[#1E1E1C] inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#E5E2DB]/35 dark:bg-[#191917] p-4 flex items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#111110] dark:text-[#F3F2EE]">
                Save conversation history to cloud
              </p>
              <p className="text-xs text-[#595751] dark:text-[#A3A19A] leading-relaxed">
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
              className={`min-h-[40px] px-3.5 py-2 rounded-[2px] text-xs font-semibold border transition-colors shrink-0 cursor-pointer ${
                saveHistory
                  ? 'bg-[#111110] dark:bg-[#F3F2EE] text-[#FAFAF7] dark:text-[#111110] border-[#111110] dark:border-[#F3F2EE]'
                  : 'bg-[#FAFAF7] dark:bg-[#141413] text-[#111110] dark:text-[#F3F2EE] border-[#D1CEC6] dark:border-[#2A2A27]'
              }`}
            >
              {saveHistory ? 'Saving On' : 'Saving Off'}
            </button>
          </div>

          <div className="rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] p-4 flex items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#111110] dark:text-[#F3F2EE]">
                Clear conversation history
              </p>
              <p className="text-xs text-[#595751] dark:text-[#A3A19A]">
                Permanently removes{' '}
                {turnCount === 0
                  ? 'all saved turns'
                  : `${turnCount} current turn${turnCount === 1 ? '' : 's'} and saved cloud turns`}
                .
              </p>
            </div>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleClear()}
              className="min-h-[40px] px-3.5 py-2 rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] hover:bg-[#FEF2F2] dark:hover:bg-[#251212] text-xs font-semibold text-[#B91C1C] dark:text-[#FCA5A5] inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{busyAction === 'clear' ? 'Clearing…' : 'Clear all'}</span>
            </button>
          </div>

          {user && (
            <div className="rounded-[2px] border border-[#DC2626]/40 bg-[#FEF2F2] dark:bg-[#251212] p-4 space-y-3">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[#991B1B] dark:text-[#FCA5A5]">
                  Delete my account &amp; data
                </p>
                <p className="text-xs text-[#991B1B]/90 dark:text-[#FCA5A5]/90 leading-relaxed">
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
                  className="min-h-[40px] px-3.5 py-2 rounded-[2px] border border-[#DC2626]/50 bg-[#FAFAF7] dark:bg-[#141413] hover:bg-[#FEE2E2] dark:hover:bg-[#3A1818] text-xs font-semibold text-[#991B1B] dark:text-[#FCA5A5] inline-flex items-center gap-1.5 cursor-pointer"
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
                    className="min-h-[40px] px-4 py-2 rounded-[2px] bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
                  >
                    {busyAction === 'delete' ? 'Deleting…' : 'Yes, permanently delete account'}
                  </button>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => setConfirmDeleteAccount(false)}
                    className="min-h-[40px] px-3 py-2 rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#141413] text-xs font-semibold text-[#111110] dark:text-[#F3F2EE] cursor-pointer"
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
