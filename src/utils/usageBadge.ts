import type { UsageBalance } from '../lib/apiClient';
import type { UiLocale, UiStrings } from './i18n';

export type UsageBadgeSeverity = 'ok' | 'low' | 'exhausted';

export interface UsageBadgeViewModel {
  severity: UsageBadgeSeverity;
  planLabel: string;
  shortValue: string;
  visibleLabel: string;
  progressPct: number;
  expiryText: string | null;
  detailLine: string;
  tooltipText: string;
}

const LOW_MINUTES_THRESHOLD = 10;

export function getUsageBadgeSeverity(balance: UsageBalance): UsageBadgeSeverity {
  if (!balance.allowed || balance.remainingMinutes <= 0) {
    return 'exhausted';
  }
  const relativeThreshold =
    balance.limitMinutes > 0
      ? Math.min(LOW_MINUTES_THRESHOLD, Math.max(1, Math.ceil(balance.limitMinutes * 0.15)))
      : LOW_MINUTES_THRESHOLD;
  if (balance.remainingMinutes <= relativeThreshold) {
    return 'low';
  }
  return 'ok';
}

export function getUsagePlanLabel(balance: UsageBalance, labels: UiStrings['usage']): string {
  if (balance.planId === 'starter_pack') return labels.starterPack;
  if (balance.planId === 'hospitality_pilot') return labels.pilotPack;
  if (balance.planId === 'custom_pack') return labels.minutePack;
  return labels.dailyQuota;
}

export function formatUsageExpiryDate(packExpiresAt: string | null, locale: UiLocale): string | null {
  if (!packExpiresAt) return null;
  const parsed = Date.parse(packExpiresAt);
  if (Number.isNaN(parsed)) return null;
  try {
    return new Intl.DateTimeFormat(locale, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(parsed));
  } catch {
    return new Date(parsed).toISOString().slice(0, 10);
  }
}

export function buildUsageBadgeViewModel(
  balance: UsageBalance,
  labels: UiStrings['usage'],
  locale: UiLocale,
): UsageBadgeViewModel {
  const severity = getUsageBadgeSeverity(balance);
  const planLabel = getUsagePlanLabel(balance, labels);
  const safeRemaining = Math.max(0, Math.round(balance.remainingMinutes));
  const safeLimit = Math.max(0, Math.round(balance.limitMinutes));
  const shortValue = `${safeRemaining}${labels.minutesShort}`;
  const visibleLabel = `${planLabel} · ${shortValue}`;
  const progressPct =
    safeLimit > 0 ? Math.max(0, Math.min(100, Math.round((safeRemaining / safeLimit) * 100))) : 0;
  const expiryText =
    balance.quotaMode === 'pack' ? formatUsageExpiryDate(balance.packExpiresAt, locale) : null;

  const detailLine =
    severity === 'exhausted'
      ? labels.exhaustedLabel
      : `${safeRemaining}/${safeLimit} ${labels.minutesLeft}`;

  const suffix = expiryText
    ? `${labels.expiresOn} ${expiryText}`
    : balance.quotaMode === 'daily'
      ? labels.resetsDailyUtc
      : '';

  const tooltipText = [
    `${planLabel}: ${detailLine}`,
    suffix,
    severity === 'exhausted' && balance.message ? balance.message : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return {
    severity,
    planLabel,
    shortValue,
    visibleLabel,
    progressPct,
    expiryText,
    detailLine,
    tooltipText,
  };
}
