import assert from 'node:assert/strict';
import test from 'node:test';
import type { UsageBalance } from '../lib/apiClient.ts';
import { UI_STRINGS } from './i18n.ts';
import {
  buildUsageBadgeViewModel,
  formatUsageExpiryDate,
  getUsageBadgeSeverity,
  getUsagePlanLabel,
} from './usageBadge.ts';

function makeBalance(overrides: Partial<UsageBalance> = {}): UsageBalance {
  return {
    allowed: true,
    quotaMode: 'daily',
    planId: 'free',
    usedSeconds: 0,
    limitSeconds: 1800,
    limitMinutes: 30,
    remainingSeconds: 1800,
    remainingMinutes: 30,
    retryAfterSec: 0,
    packExpiresAt: null,
    ...overrides,
  };
}

test('getUsageBadgeSeverity classifies healthy, low, and exhausted states accurately', () => {
  assert.equal(getUsageBadgeSeverity(makeBalance({ remainingMinutes: 30, limitMinutes: 30 })), 'ok');
  assert.equal(
    getUsageBadgeSeverity(
      makeBalance({ quotaMode: 'pack', planId: 'starter_pack', remainingMinutes: 120, limitMinutes: 120 }),
    ),
    'ok',
  );
  // 15% of 120 is 18, capped at 10 minutes
  assert.equal(
    getUsageBadgeSeverity(
      makeBalance({ quotaMode: 'pack', planId: 'starter_pack', remainingMinutes: 11, limitMinutes: 120 }),
    ),
    'ok',
  );
  assert.equal(
    getUsageBadgeSeverity(
      makeBalance({ quotaMode: 'pack', planId: 'starter_pack', remainingMinutes: 10, limitMinutes: 120 }),
    ),
    'low',
  );
  // 15% of 30 is 5 minutes
  assert.equal(getUsageBadgeSeverity(makeBalance({ remainingMinutes: 5, limitMinutes: 30 })), 'low');
  assert.equal(getUsageBadgeSeverity(makeBalance({ remainingMinutes: 6, limitMinutes: 30 })), 'ok');
  assert.equal(getUsageBadgeSeverity(makeBalance({ remainingMinutes: 0, allowed: false })), 'exhausted');
  assert.equal(getUsageBadgeSeverity(makeBalance({ remainingMinutes: 15, allowed: false })), 'exhausted');
});

test('getUsagePlanLabel maps every planId to localized label across EN and BN', () => {
  assert.equal(
    getUsagePlanLabel(makeBalance({ quotaMode: 'pack', planId: 'starter_pack' }), UI_STRINGS.en.usage),
    'Starter Pack',
  );
  assert.equal(
    getUsagePlanLabel(makeBalance({ quotaMode: 'pack', planId: 'hospitality_pilot' }), UI_STRINGS.en.usage),
    'Pilot Pack',
  );
  assert.equal(
    getUsagePlanLabel(makeBalance({ quotaMode: 'pack', planId: 'custom_pack' }), UI_STRINGS.en.usage),
    'Minute Pack',
  );
  assert.equal(getUsagePlanLabel(makeBalance(), UI_STRINGS.en.usage), 'Daily');
  assert.match(
    getUsagePlanLabel(makeBalance({ quotaMode: 'pack', planId: 'starter_pack' }), UI_STRINGS.bn.usage),
    /[\u0980-\u09FF]/,
  );
});

test('formatUsageExpiryDate safely handles valid ISO dates and invalid inputs', () => {
  assert.equal(formatUsageExpiryDate(null, 'en'), null);
  assert.equal(formatUsageExpiryDate('not-a-date', 'en'), null);
  const formatted = formatUsageExpiryDate('2027-02-28T00:00:00.000Z', 'en');
  assert.ok(formatted && formatted.includes('2027'));
});

test('buildUsageBadgeViewModel produces starter pack summary with expiry and clamped progress', () => {
  const vm = buildUsageBadgeViewModel(
    makeBalance({
      quotaMode: 'pack',
      planId: 'starter_pack',
      limitMinutes: 120,
      remainingMinutes: 90,
      packExpiresAt: '2027-02-28T00:00:00.000Z',
    }),
    UI_STRINGS.en.usage,
    'en',
  );
  assert.equal(vm.severity, 'ok');
  assert.equal(vm.visibleLabel, 'Starter Pack · 90m');
  assert.equal(vm.progressPct, 75);
  assert.ok(vm.expiryText);
  assert.ok(vm.tooltipText.includes('90/120'));
  assert.ok(vm.tooltipText.includes('Expires'));
});

test('buildUsageBadgeViewModel produces exhausted daily state with fallback server message', () => {
  const vm = buildUsageBadgeViewModel(
    makeBalance({
      allowed: false,
      remainingMinutes: 0,
      limitMinutes: 30,
      message: 'Daily quota reached.',
    }),
    UI_STRINGS.en.usage,
    'en',
  );
  assert.equal(vm.severity, 'exhausted');
  assert.equal(vm.shortValue, '0m');
  assert.equal(vm.progressPct, 0);
  assert.ok(vm.tooltipText.includes('Daily quota reached.'));
});
