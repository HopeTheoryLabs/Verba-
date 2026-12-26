import { version } from '../../package.json';

export const HOPE_THEORY_BRAND = {
  companyName: 'Hope Theory Labs',
  shortMark: 'HTL',
  productName: 'Verba',
  version,
  contactEmail: 'hopetheorylabs@gmail.com',
  tagline: 'Your data. Connected. Your business. Smarter.',
} as const;

/**
 * Geometric Hope Theory Labs "HTL" monogram with signature burnished gold accent.
 */
export function HtlMonogram({
  size = 28,
  variant = 'dark',
}: {
  size?: number;
  variant?: 'dark' | 'light';
}) {
  const strokeFill = variant === 'light' ? '#FFFFFF' : '#0B1220';
  const goldFill = '#C59633';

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
      <rect x="32.2" y="30.5" width="4.5" height="4.5" fill={goldFill} />
    </svg>
  );
}

/**
 * Editorial Hope Theory Labs footer.
 */
export function HopeTheoryFooter({
  onOpenPrivacy,
  onOpenTerms,
  onOpenDataControls,
}: {
  onOpenPrivacy?: () => void;
  onOpenTerms?: () => void;
  onOpenDataControls?: () => void;
} = {}) {
  return (
    <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b1220] mt-auto mb-[calc(3.5rem+env(safe-area-inset-bottom))] md:mb-0 transition-colors">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-2.5 gap-y-1">
          <span className="dark:hidden inline-flex">
            <HtlMonogram size={18} variant="dark" />
          </span>
          <span className="hidden dark:inline-flex">
            <HtlMonogram size={18} variant="light" />
          </span>
          <span className="font-display font-semibold text-slate-900 dark:text-slate-100">
            © 2026 {HOPE_THEORY_BRAND.companyName}
          </span>
          <span aria-hidden="true">·</span>
          <span>{HOPE_THEORY_BRAND.tagline}</span>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
          {onOpenPrivacy && (
            <button
              type="button"
              onClick={onOpenPrivacy}
              data-testid="footer-privacy-btn"
              className="hover:underline text-slate-700 dark:text-slate-300 font-medium cursor-pointer"
            >
              Privacy
            </button>
          )}
          {onOpenTerms && (
            <button
              type="button"
              onClick={onOpenTerms}
              data-testid="footer-terms-btn"
              className="hover:underline text-slate-700 dark:text-slate-300 font-medium cursor-pointer"
            >
              Terms
            </button>
          )}
          {onOpenDataControls && (
            <button
              type="button"
              onClick={onOpenDataControls}
              data-testid="footer-data-controls-btn"
              className="hover:underline text-slate-700 dark:text-slate-300 font-medium cursor-pointer"
            >
              Data &amp; Privacy
            </button>
          )}
          <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
            {HOPE_THEORY_BRAND.productName} v{HOPE_THEORY_BRAND.version}
          </span>
        </div>
      </div>
    </footer>
  );
}
