import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DailyUsageLimiter,
  FirestoreUsageQuotaStore,
  MemoryUsageQuotaStore,
  secondsUntilNextUtcMidnight,
  utcDayKey,
} from './usageQuota.ts';

test('utcDayKey and secondsUntilNextUtcMidnight compute clean UTC day boundaries', () => {
  const ts = Date.UTC(2026, 11, 26, 23, 30, 0);
  assert.equal(utcDayKey(ts), '2026-12-26');
  assert.equal(secondsUntilNextUtcMidnight(ts), 1800);
});

test('DailyUsageLimiter tracks remaining minutes and blocks once daily cap is hit', async () => {
  let nowMs = Date.UTC(2026, 11, 26, 10, 0, 0);
  const store = new MemoryUsageQuotaStore();
  const limiter = new DailyUsageLimiter({
    store,
    dailyLimitMinutes: 2,
    now: () => nowMs,
  });

  const initial = await limiter.check('user-a');
  assert.equal(initial.allowed, true);
  assert.equal(initial.remainingMinutes, 2);

  const afterOne = await limiter.record('user-a', 70);
  assert.equal(afterOne.exceeded, false);
  assert.equal(afterOne.remainingSeconds, 50);
  assert.equal(afterOne.remainingMinutes, 1);

  const afterTwo = await limiter.record('user-a', 55);
  assert.equal(afterTwo.exceeded, true);
  assert.equal(afterTwo.allowed, false);
  assert.equal(afterTwo.remainingMinutes, 0);
  assert.match(afterTwo.message ?? '', /2-minute live voice limit/);

  // Another user is unaffected
  const other = await limiter.check('user-b');
  assert.equal(other.allowed, true);
  assert.equal(other.remainingMinutes, 2);

  // Next UTC day resets cleanly
  nowMs = Date.UTC(2026, 11, 27, 0, 0, 5);
  const nextDay = await limiter.check('user-a');
  assert.equal(nextDay.allowed, true);
  assert.equal(nextDay.remainingMinutes, 2);
});

test('FirestoreUsageQuotaStore persists increments across separate instances (simulated restart)', async () => {
  const fakeDb = new Map<string, number>();

  const fakeFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    if (init?.method === 'GET') {
      const marker = '/documents/';
      const docKey = url.slice(url.indexOf(marker) + marker.length);
      if (!fakeDb.has(docKey)) {
        return new Response(JSON.stringify({ error: { code: 404 } }), { status: 404 });
      }
      return new Response(
        JSON.stringify({ fields: { secondsUsed: { integerValue: String(fakeDb.get(docKey)) } } }),
        { status: 200 },
      );
    }
    if (url.endsWith(':commit') && init?.method === 'POST') {
      const body = JSON.parse(String(init.body)) as {
        writes: Array<{
          transform: {
            document: string;
            fieldTransforms: Array<{ fieldPath: string; increment?: { integerValue: string } }>;
          };
        }>;
      };
      const write = body.writes[0].transform;
      const marker = '/documents/';
      const docKey = write.document.slice(write.document.indexOf(marker) + marker.length);
      const delta = Number(write.fieldTransforms[0].increment?.integerValue ?? 0);
      const next = (fakeDb.get(docKey) ?? 0) + delta;
      fakeDb.set(docKey, next);
      return new Response(
        JSON.stringify({
          writeResults: [{ transformResults: [{ integerValue: String(next) }] }],
        }),
        { status: 200 },
      );
    }
    return new Response('not found', { status: 404 });
  };

  const store1 = new FirestoreUsageQuotaStore({
    projectId: 'verba-test',
    databaseId: 'verba-db',
    getAccessToken: async () => 'fake-adc-token',
    fetchFn: fakeFetch,
  });
  const total1 = await store1.addSeconds('uid-1', '2026-12-26', 90);
  assert.equal(total1, 90);

  // Brand-new store instance simulates a Cloud Run cold restart
  const store2 = new FirestoreUsageQuotaStore({
    projectId: 'verba-test',
    databaseId: 'verba-db',
    getAccessToken: async () => 'fake-adc-token',
    fetchFn: fakeFetch,
  });
  assert.equal(await store2.getUsedSeconds('uid-1', '2026-12-26'), 90);
  assert.equal(await store2.addSeconds('uid-1', '2026-12-26', 45), 135);
});

test('DailyUsageLimiter supports $10 Starter Pack minute entitlements, stacking, exhaustion, and expiry', async () => {
  let nowMs = Date.UTC(2026, 11, 29, 12, 0, 0);
  const store = new MemoryUsageQuotaStore();
  const limiter = new DailyUsageLimiter({
    store,
    dailyLimitMinutes: 30,
    requireActivePack: true,
    now: () => nowMs,
  });

  // Strict pack mode blocks users without an active pack
  const noPack = await limiter.check('hotel-1');
  assert.equal(noPack.allowed, false);
  assert.equal(noPack.quotaMode, 'pack');
  assert.match(noPack.message ?? '', /Starter Pack is required/);

  // Grant 120-minute / 60-day Starter Pack
  const granted = await limiter.grantPack('hotel-1', {
    planId: 'starter_pack',
    minutes: 120,
    validDays: 60,
    note: 'Gulshan Boutique Hotel',
  });
  assert.equal(granted.allowed, true);
  assert.equal(granted.quotaMode, 'pack');
  assert.equal(granted.planId, 'starter_pack');
  assert.equal(granted.limitMinutes, 120);
  assert.equal(granted.remainingMinutes, 120);
  assert.ok(granted.packExpiresAt);

  // Consume 119 minutes (7140s) -> 1 minute remaining
  const mid = await limiter.record('hotel-1', 7140);
  assert.equal(mid.exceeded, false);
  assert.equal(mid.remainingMinutes, 1);

  // Stack another 60 minutes without resetting used seconds -> 61 minutes left
  const toppedUp = await limiter.grantPack('hotel-1', {
    planId: 'starter_pack',
    minutes: 60,
    validDays: 60,
  });
  assert.equal(toppedUp.limitMinutes, 180);
  assert.equal(toppedUp.remainingMinutes, 61);

  // Exhaust remaining 61 minutes
  const exhausted = await limiter.record('hotel-1', 3660);
  assert.equal(exhausted.exceeded, true);
  assert.equal(exhausted.allowed, false);
  assert.equal(exhausted.remainingMinutes, 0);
  assert.match(exhausted.message ?? '', /minutes are used up/);

  // Reset & test expiry after 60 days
  await limiter.grantPack('hotel-1', {
    planId: 'hospitality_pilot',
    minutes: 120,
    validDays: 60,
    resetUsed: true,
  });
  nowMs += 61 * 24 * 60 * 60 * 1000;
  const expired = await limiter.check('hotel-1');
  assert.equal(expired.allowed, false);
  assert.match(expired.message ?? '', /expired/);
});

test('FirestoreUsageQuotaStore persists pilot pack grants and increments across cold restarts', async () => {
  const docs = new Map<string, Record<string, { stringValue?: string; integerValue?: string }>>();

  const fakeFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    const marker = '/documents/';
    if (init?.method === 'GET') {
      const docKey = url.slice(url.indexOf(marker) + marker.length);
      const fields = docs.get(docKey);
      if (!fields) return new Response(JSON.stringify({ error: { code: 404 } }), { status: 404 });
      return new Response(JSON.stringify({ fields }), { status: 200 });
    }
    if (init?.method === 'PATCH') {
      const docKey = url.slice(url.indexOf(marker) + marker.length);
      const body = JSON.parse(String(init.body)) as {
        fields: Record<string, { stringValue?: string; integerValue?: string }>;
      };
      docs.set(docKey, body.fields);
      return new Response(JSON.stringify({ fields: body.fields }), { status: 200 });
    }
    if (url.endsWith(':commit') && init?.method === 'POST') {
      const body = JSON.parse(String(init.body)) as {
        writes: Array<{
          transform: {
            document: string;
            fieldTransforms: Array<{ fieldPath: string; increment?: { integerValue: string } }>;
          };
        }>;
      };
      const write = body.writes[0].transform;
      const docKey = write.document.slice(write.document.indexOf(marker) + marker.length);
      const fields = docs.get(docKey) ?? {};
      const fieldPath = write.fieldTransforms[0].fieldPath;
      const delta = Number(write.fieldTransforms[0].increment?.integerValue ?? 0);
      const next = Number(fields[fieldPath]?.integerValue ?? 0) + delta;
      fields[fieldPath] = { integerValue: String(next) };
      docs.set(docKey, fields);
      return new Response(
        JSON.stringify({ writeResults: [{ transformResults: [{ integerValue: String(next) }] }] }),
        { status: 200 },
      );
    }
    return new Response('not found', { status: 404 });
  };

  const nowMs = Date.UTC(2026, 11, 29, 12, 0, 0);
  const store1 = new FirestoreUsageQuotaStore({
    projectId: 'verba-test',
    databaseId: 'verba-db',
    getAccessToken: async () => 'fake-adc-token',
    fetchFn: fakeFetch,
  });
  await store1.grantPack('hotel-uid', {
    planId: 'starter_pack',
    totalSeconds: 7200,
    expiresAtMs: nowMs + 60 * 86_400_000,
    grantedAtMs: nowMs,
    note: 'Pilot #1',
  });
  const afterUse = await store1.addPackSeconds('hotel-uid', 180);
  assert.equal(afterUse?.usedSeconds, 180);

  // Fresh store simulates Cloud Run cold start
  const store2 = new FirestoreUsageQuotaStore({
    projectId: 'verba-test',
    databaseId: 'verba-db',
    getAccessToken: async () => 'fake-adc-token',
    fetchFn: fakeFetch,
  });
  const persisted = await store2.getPack('hotel-uid');
  assert.equal(persisted?.planId, 'starter_pack');
  assert.equal(persisted?.totalSeconds, 7200);
  assert.equal(persisted?.usedSeconds, 180);
});
