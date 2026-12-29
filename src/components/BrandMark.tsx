import { version } from '../../package.json';
import { useUiLocale } from '../contexts/UiLocaleContext';

export const HOPE_THEORY_BRAND = {
  companyName: 'Hope Theory Labs',
  shortMark: 'HTL',
  productName: 'Verba',
  version,
  contactEmail: 'hopetheorylabs@gmail.com',
  tagline: 'Your data. Connected. Your business. Smarter.',
} as const;

/**
 * Geometric Hope Theory Labs "HTL" monogram with signature vermilion signal accent.
 */
export function HtlMonogram({
  size = 28,
  variant = 'dark',
}: {
  size?: number;
  variant?: 'dark' | 'light';
}) {
  const strokeFill = variant === 'light' ? '#F3F2EE' : '#111110';
  const signalFill = '#D9381E';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect x="4" y="8" width="4.5" height="24" fill={strokeFill} />
      <rect x="8.5" y="17.75" width="9" height="4.5" fill={strokeFill} />
      <rect x="11.5" y="5" width="14.5" height="4.5" fill={strokeFill} />
      <rect x="16.5" y="9.5" width="4.5" height="25.5" fill={strokeFill} />
      <rect x="25.5" y="13.5" width="4.5" height="21.5" fill={strokeFill} />
      <rect x="30" y="30.5" width="2.2" height="4.5" fill={strokeFill} />
      <rect x="32.2" y="30.5" width="4.5" height="4.5" fill={signalFill} />
    </svg>
  );
}

/**
 * Architectural Hope Theory Labs studio footer.
 */
export function HopeTheoryFooter({
  onOpenPrivacy,
  onOpenTerms,
  onOpenDataControls,
  onOpenCredits,
}: {
  onOpenPrivacy?: () => void;
  onOpenTerms?: () => void;
  onOpenDataControls?: () => void;
  onOpenCredits?: () => void;
} = {}) {
  const { t } = useUiLocale();

  return (
    <footer className="border-t border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#111110] mt-auto mb-[calc(3.5rem+env(safe-area-inset-bottom))] md:mb-0 transition-colors">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs text-[#595751] dark:text-[#A3A19A]">
        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-2.5 gap-y-1">
          <span className="dark:hidden inline-flex">
            <HtlMonogram size={18} variant="dark" />
          </span>
          <span className="hidden dark:inline-flex">
            <HtlMonogram size={18} variant="light" />
          </span>
          <span className="font-display font-semibold text-[#111110] dark:text-[#F3F2EE]">
            © 2026 {HOPE_THEORY_BRAND.companyName}
          </span>
          <span aria-hidden="true" className="text-[#B8B5AC] dark:text-[#3A3A36]">
            /
          </span>
          <span>{HOPE_THEORY_BRAND.tagline}</span>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
          {onOpenPrivacy && (
            <button
              type="button"
              onClick={onOpenPrivacy}
              data-testid="footer-privacy-btn"
              className="hover:text-[#111110] dark:hover:text-[#F3F2EE] hover:underline text-[#595751] dark:text-[#A3A19A] font-medium cursor-pointer transition-colors"
            >
              {t.footer.privacy}
            </button>
          )}
          {onOpenTerms && (
            <button
              type="button"
              onClick={onOpenTerms}
              data-testid="footer-terms-btn"
              className="hover:text-[#111110] dark:hover:text-[#F3F2EE] hover:underline text-[#595751] dark:text-[#A3A19A] font-medium cursor-pointer transition-colors"
            >
              {t.footer.terms}
            </button>
          )}
          {onOpenDataControls && (
            <button
              type="button"
              onClick={onOpenDataControls}
              data-testid="footer-data-controls-btn"
              className="hover:text-[#111110] dark:hover:text-[#F3F2EE] hover:underline text-[#595751] dark:text-[#A3A19A] font-medium cursor-pointer transition-colors"
            >
              {t.footer.dataControls}
            </button>
          )}
          {onOpenCredits && (
            <button
              type="button"
              onClick={onOpenCredits}
              data-testid="open-source-credits-btn"
              className="hover:text-[#D9381E] dark:hover:text-[#F04E32] hover:underline text-[#595751] dark:text-[#A3A19A] font-medium cursor-pointer transition-colors"
            >
              {t.footer.credits}
            </button>
          )}
          <span className="font-mono text-[11px] text-[#595751] dark:text-[#9A9891]">
            {HOPE_THEORY_BRAND.productName} {HOPE_THEORY_BRAND.version}
          </span>
        </div>
      </div>
    </footer>
  );
}
