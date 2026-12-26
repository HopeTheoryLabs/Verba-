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
      ? 'px-3 py-2 min-h-[44px] text-xs font-semibold text-slate-200 bg-slate-800/90 hover:bg-slate-700 border border-slate-700 rounded-xl inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c59633]'
      : 'min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141f35] hover:bg-slate-50 dark:hover:bg-[#1c2a42] text-[#0b1220] dark:text-slate-100 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#c59633]';

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        data-testid="pwa-install-button"
        className={buttonClasses}
      >
        <Download className="w-4 h-4 text-[#c59633]" />
        <span>{variant === 'header' ? 'Install' : 'Install Verba'}</span>
      </button>

      {showGuideModal && (
        <Dialog title="Install Verba" onClose={() => setShowGuideModal(false)}>
          <p>Verba opens like any other app and keeps your saved language packs offline.</p>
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
