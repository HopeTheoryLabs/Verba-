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
