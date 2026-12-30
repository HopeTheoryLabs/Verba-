import { useState } from 'react';
import { Download, Share } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Dialog } from './Dialog';

interface PWAInstallButtonProps {
  /** Compact style for the header; prominent style for Offline Packs. */
  variant?: 'header' | 'button';
  /** When true, shows a helpful manual browser install guide even if beforeinstallprompt has not fired yet */
  showGuideFallback?: boolean;
}

export function PWAInstallButton({
  variant = 'button',
  showGuideFallback = false,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) return null;

  const canTrigger = isInstallable || isIOS || showGuideFallback;
  if (!canTrigger) return null;

  const handleClick = () => {
    if (isInstallable) {
      void promptInstall();
    } else {
      setShowGuideModal(true);
    }
  };

  const buttonClasses =
    variant === 'header'
      ? 'px-3 py-2 min-h-[40px] text-xs font-medium text-[#111110] dark:text-[#F3F2EE] bg-[#FAFAF7] dark:bg-[#141413] hover:bg-[#ECEAE3] dark:hover:bg-[#1E1E1C] border border-[#D1CEC6] dark:border-[#2A2A27] rounded-[2px] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9381E]'
      : 'min-h-[44px] px-4 py-2.5 rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#141413] hover:bg-[#ECEAE3] dark:hover:bg-[#1E1E1C] text-[#111110] dark:text-[#F3F2EE] text-xs font-semibold uppercase tracking-[0.06em] inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D9381E]';

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        data-testid="pwa-install-button"
        className={buttonClasses}
      >
        <Download className="w-3.5 h-3.5 text-[#D9381E] dark:text-[#F04E32]" />
        <span>{variant === 'header' ? 'Install' : 'Install Verba'}</span>
      </button>

      {showGuideModal && (
        <Dialog title="Install Verba" onClose={() => setShowGuideModal(false)}>
          <p>Install Verba for quick access and keep your downloaded language packs available offline.</p>
          <ol className="list-decimal space-y-2 pl-5 text-slate-700 dark:text-slate-200">
            {isIOS ? (
              <>
                <li>
                  Tap <Share aria-hidden="true" className="mx-0.5 inline h-4 w-4" />{' '}
                  <strong>Share</strong> in Safari’s toolbar.
                </li>
                <li>
                  Choose <strong>Add to Home Screen</strong>, then <strong>Add</strong>.
                </li>
              </>
            ) : (
              <>
                <li>Open your browser’s menu.</li>
                <li>
                  Choose <strong>Install app</strong> or <strong>Add to Home Screen</strong>.
                </li>
              </>
            )}
          </ol>
        </Dialog>
      )}
    </>
  );
}
