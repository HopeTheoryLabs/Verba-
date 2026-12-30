import { RefreshCw } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useUiLocale } from '../contexts/UiLocaleContext';
import type { UsageBalance } from '../lib/apiClient';
import { buildUsageBadgeViewModel, type UsageBadgeSeverity } from '../utils/usageBadge';

interface UsageBalanceBadgeProps {
  balance: UsageBalance | null;
  refreshing: boolean;
  onRefresh: () => void;
}

const PILL_TONES: Record<UsageBadgeSeverity, string> = {
  ok: 'border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#191917] text-[#111110] dark:text-[#F3F2EE] hover:bg-[#E5E2DB] dark:hover:bg-[#242421]',
  low: 'border-[#D97706]/60 dark:border-[#D97706]/50 bg-[#FEF3C7] dark:bg-[#2A2210] text-[#78350F] dark:text-[#FDE68A] hover:bg-[#FDE68A]/70 dark:hover:bg-[#3A2F16]',
  exhausted:
    'border-[#DC2626]/60 dark:border-[#DC2626]/50 bg-[#FEF2F2] dark:bg-[#251212] text-[#991B1B] dark:text-[#FCA5A5] hover:bg-[#FEE2E2] dark:hover:bg-[#331818]',
};

const DOT_TONES: Record<UsageBadgeSeverity, string> = {
  ok: 'bg-[#15803D] dark:bg-emerald-400',
  low: 'bg-[#B45309] dark:bg-[#F59E0B]',
  exhausted: 'bg-[#B91C1C] dark:bg-[#F87171]',
};

const BAR_TONES: Record<UsageBadgeSeverity, string> = {
  ok: 'bg-[#15803D] dark:bg-emerald-400',
  low: 'bg-[#B45309] dark:bg-[#F59E0B]',
  exhausted: 'bg-[#B91C1C] dark:bg-[#F87171]',
};

export function UsageBalanceBadge({ balance, refreshing, onRefresh }: UsageBalanceBadgeProps) {
  const { locale, t } = useUiLocale();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const popoverId = useId();

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  if (!balance) return null;

  const vm = buildUsageBadgeViewModel(balance, t.usage, locale);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={popoverId}
        title={vm.tooltipText}
        data-testid="usage-balance-badge"
        data-severity={vm.severity}
        onClick={() => setOpen((prev) => !prev)}
        className={`min-h-[38px] px-2.5 py-1.5 rounded-[2px] border font-mono text-[11px] font-semibold tracking-[0.02em] tabular-nums inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9381E] ${PILL_TONES[vm.severity]}`}
      >
        <span
          aria-hidden="true"
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${DOT_TONES[vm.severity]}`}
        />
        <span className="hidden md:inline uppercase">{vm.planLabel}</span>
        <span aria-hidden="true" className="hidden md:inline opacity-45">
          ·
        </span>
        <span>{vm.shortValue}</span>
      </button>

      {open && (
        <div
          id={popoverId}
          role="region"
          aria-label={vm.planLabel}
          data-testid="usage-balance-popover"
          className="absolute end-0 mt-2 w-64 rounded-[2px] border border-[#D1CEC6] dark:border-[#2A2A27] bg-[#FAFAF7] dark:bg-[#141413] shadow-lg p-3.5 text-[#111110] dark:text-[#F3F2EE] z-40"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-[#595751] dark:text-[#A3A19A]">
              {vm.planLabel}
            </span>
            <button
              type="button"
              disabled={refreshing}
              onClick={onRefresh}
              className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-[#595751] dark:text-[#A3A19A] hover:text-[#111110] dark:hover:text-[#F3F2EE] cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9381E]"
            >
              <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{t.usage.refreshUsage}</span>
            </button>
          </div>

          <p className="mt-2 font-mono text-sm font-semibold tabular-nums text-[#111110] dark:text-[#F3F2EE]">
            {vm.detailLine}
          </p>

          <div
            aria-hidden="true"
            className="mt-2 h-1.5 w-full rounded-[1px] bg-[#E5E2DB] dark:bg-[#262623] overflow-hidden"
          >
            <div
              className={`h-full transition-all duration-300 ${BAR_TONES[vm.severity]}`}
              style={{ width: `${vm.progressPct}%` }}
            />
          </div>

          <p className="mt-2 text-[11px] text-[#595751] dark:text-[#A3A19A]">
            {vm.expiryText
              ? `${t.usage.expiresOn} ${vm.expiryText}`
              : t.usage.resetsDailyUtc}
          </p>

          {vm.severity === 'exhausted' && balance.message && (
            <p className="mt-2 pt-2 border-t border-[#D1CEC6] dark:border-[#2A2A27] text-[11px] leading-snug text-[#991B1B] dark:text-[#FCA5A5]">
              {balance.message}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
