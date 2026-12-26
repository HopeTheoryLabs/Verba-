import { useEffect, useRef, useState } from 'react';
import { Check, Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { HtlMonogram } from './BrandMark';

interface PWAInstallButtonProps {
  variant?: 'header' | 'button' | 'onboarding';
  showGuideFallback?: boolean;
}

export function PWAInstallButton({
  variant = 'button',
  showGuideFallback = false,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  // Full WCAG 2.2 AA dialog behavior: focus entry, Tab/Shift+Tab trap, Escape close, focus restore
  useEffect(() => {
    if (!showGuideModal) return;
    const prevFocused = document.activeElement as HTMLElement | null;
    const triggerEl = triggerRef.current;
    closeBtnRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowGuideModal(false);
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      (triggerEl ?? prevFocused)?.focus();
    };
  }, [showGuideModal]);

  if (isInstalled) {
    if (variant === 'onboarding') {
      return (
        <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200">
          <Check className="w-4 h-4" />
          <span>Verba App Installed</span>
        </div>
      );
    }
    return null;
  }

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
      ? 'px-3 py-2 min-h-[40px] text-xs font-semibold text-slate-200 bg-slate-800/90 hover:bg-slate-700 border border-slate-700 rounded-xl inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c59633]'
      : variant === 'onboarding'
        ? 'min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0b1220] dark:bg-[#c59633] hover:bg-[#162238] dark:hover:bg-[#d9ac48] text-white dark:text-[#0b1220] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#c59633]'
        : 'min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141f35] hover:bg-slate-50 dark:hover:bg-[#1c2a42] text-[#0b1220] dark:text-slate-100 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#c59633]';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={handleClick}
        data-testid="pwa-install-button"
        className={buttonClasses}
      >
        <Download className="w-4 h-4 text-[#c59633]" />
        <span>{variant === 'header' ? 'Install App' : 'Install Verba App'}</span>
      </button>

      {showGuideModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Dismiss install dialog backdrop"
            onClick={() => setShowGuideModal(false)}
            className="fixed inset-0 bg-[#0b1220]/60 backdrop-blur-xs border-0 p-0 cursor-default"
          />
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-guide-title"
            aria-describedby="pwa-install-guide-desc"
            className="relative z-10 bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 rounded-2xl w-full max-w-md overflow-hidden shadow-xl"
          >
            <div className="bg-[#0b1220] px-6 py-4 flex items-center justify-between gap-3 border-b border-slate-800">
              <div className="flex items-center gap-2.5 text-white">
                <HtlMonogram size={22} variant="light" />
                <span className="font-display text-sm font-bold tracking-wide">
                  Install Verba Offline App
                </span>
              </div>
              <button
                ref={closeBtnRef}
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label="Close install instructions"
                className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-[#c59633]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="space-y-1">
                <h2
                  id="pwa-install-guide-title"
                  className="font-display text-lg font-bold text-[#0b1220] dark:text-white"
                >
                  {isIOS ? 'Add Verba to Your Home Screen' : 'Install Verba on Your Device'}
                </h2>
                <p
                  id="pwa-install-guide-desc"
                  className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed"
                >
                  Install Verba as a standalone app for instant airplane-mode access, cached
                  offline language packs, and full-screen Dual-View interpreting.
                </p>
              </div>

              {isIOS ? (
                <ol className="space-y-3 text-sm text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-[#141f35] border border-slate-200 dark:border-slate-700/80 rounded-xl p-4">
                  <li className="flex items-start gap-2.5">
                    <span className="font-mono text-xs font-bold text-[#8f6814] dark:text-[#d9ac48] mt-0.5">01</span>
                    <span>
                      Tap the <Share className="inline w-4 h-4 mx-0.5 text-slate-900 dark:text-white" />{' '}
                      <strong>Share</strong> button in Safari’s bottom toolbar.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="font-mono text-xs font-bold text-[#8f6814] dark:text-[#d9ac48] mt-0.5">02</span>
                    <span>
                      Scroll down and select <strong>Add to Home Screen</strong>.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="font-mono text-xs font-bold text-[#8f6814] dark:text-[#d9ac48] mt-0.5">03</span>
                    <span>
                      Tap <strong>Add</strong> in the top-right corner to launch Verba offline.
                    </span>
                  </li>
                </ol>
              ) : (
                <ol className="space-y-3 text-sm text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-[#141f35] border border-slate-200 dark:border-slate-700/80 rounded-xl p-4">
                  <li className="flex items-start gap-2.5">
                    <span className="font-mono text-xs font-bold text-[#8f6814] dark:text-[#d9ac48] mt-0.5">01</span>
                    <span>
                      Open your browser’s address bar or menu (<Smartphone className="inline w-3.5 h-3.5 mx-0.5" /> Chrome, Edge, or Safari).
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="font-mono text-xs font-bold text-[#8f6814] dark:text-[#d9ac48] mt-0.5">02</span>
                    <span>
                      Select <strong>Install Verba</strong> or <strong>Add to Home Screen</strong>.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="font-mono text-xs font-bold text-[#8f6814] dark:text-[#d9ac48] mt-0.5">03</span>
                    <span>
                      Download your destination language packs in Offline Packs so they work with
                      zero signal.
                    </span>
                  </li>
                </ol>
              )}

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setShowGuideModal(false)}
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-[#0b1220] dark:bg-[#c59633] hover:bg-[#162238] dark:hover:bg-[#d9ac48] text-white dark:text-[#0b1220] text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c59633]"
                >
                  Got it
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
