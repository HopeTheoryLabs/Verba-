import assert from 'node:assert/strict';
import test from 'node:test';
import { WsTicketStore } from './auth';
import { ConcurrentSessionTracker, SlidingWindowRateLimiter } from './rateLimit';

test('SlidingWindowRateLimiter enforces window cap and resets after window passes', () => {
  const limiter = new SlidingWindowRateLimiter({ maxRequests: 2, windowMs: 10_000 });

  const first = limiter.check('user_a', 1_000);
  assert.equal(first.allowed, true);
  assert.equal(first.remaining, 1);

  const second = limiter.check('user_a', 2_000);
  assert.equal(second.allowed, true);
  assert.equal(second.remaining, 0);

  const third = limiter.check('user_a', 3_000);
  assert.equal(third.allowed, false);
  assert.ok(third.retryAfterSec >= 8);

  // Separate user is unaffected
  const other = limiter.check('user_b', 3_000);
  assert.equal(other.allowed, true);

  // Original user recovers once first request expires out of window
  const recovered = limiter.check('user_a', 11_001);
  assert.equal(recovered.allowed, true);
});

test('ConcurrentSessionTracker caps per-user and global active live sockets', () => {
  const tracker = new ConcurrentSessionTracker({ maxPerUser: 2, maxGlobal: 3 });

  assert.equal(tracker.acquire('u1').allowed, true);
  assert.equal(tracker.acquire('u1').allowed, true);
  assert.equal(tracker.acquire('u1').allowed, false);

  assert.equal(tracker.acquire('u2').allowed, true);
  // Global limit 3 reached
  assert.equal(tracker.acquire('u3').allowed, false);

  tracker.release('u1');
  assert.equal(tracker.getActiveCount('u1'), 1);
  assert.equal(tracker.acquire('u3').allowed, true);
});

test('WsTicketStore issues single-use tickets that expire after TTL', () => {
  const store = new WsTicketStore({ ttlMs: 5_000 });
  const ticket = store.issue('uid_123', 1_000);

  assert.equal(store.consume(ticket, 2_000), 'uid_123');
  // Single-use: second consume fails
  assert.equal(store.consume(ticket, 2_500), null);

  const expired = store.issue('uid_456', 1_000);
  assert.equal(store.consume(expired, 7_000), null);
});
