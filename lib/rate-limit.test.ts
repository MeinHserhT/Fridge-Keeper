import test from 'node:test';
import assert from 'node:assert/strict';
import {
  consumeDailyReceiptScanQuota,
  DEFAULT_DAILY_SCAN_LIMIT,
  parseDailyScanLimit,
  resetInMemoryQuotaForTests,
} from './rate-limit';

test('parseDailyScanLimit handles defaults, 0 unlimited, and invalid input', () => {
  assert.equal(parseDailyScanLimit(undefined), DEFAULT_DAILY_SCAN_LIMIT);
  assert.equal(parseDailyScanLimit(''), DEFAULT_DAILY_SCAN_LIMIT);
  assert.equal(parseDailyScanLimit('abc'), DEFAULT_DAILY_SCAN_LIMIT);
  assert.equal(parseDailyScanLimit('-5'), DEFAULT_DAILY_SCAN_LIMIT);
  assert.equal(parseDailyScanLimit('0'), 0);
  assert.equal(parseDailyScanLimit('25'), 25);
});

test('in-memory daily quota enforces per-user limit and resets on next UTC day', async () => {
  resetInMemoryQuotaForTests();
  const day1 = Date.UTC(2026, 11, 2, 10, 0, 0);
  const day2 = Date.UTC(2026, 11, 3, 0, 5, 0);

  const r1 = await consumeDailyReceiptScanQuota('uid-alice', { nowMs: day1, limit: 2, env: {} });
  assert.equal(r1.allowed, true);
  assert.equal(r1.remaining, 1);

  const r2 = await consumeDailyReceiptScanQuota('uid-alice', { nowMs: day1, limit: 2, env: {} });
  assert.equal(r2.allowed, true);
  assert.equal(r2.remaining, 0);

  const r3 = await consumeDailyReceiptScanQuota('uid-alice', { nowMs: day1, limit: 2, env: {} });
  assert.equal(r3.allowed, false);
  assert.equal(r3.remaining, 0);
  assert.ok(r3.resetSeconds >= 60);

  // Different user still has their own quota
  const bob = await consumeDailyReceiptScanQuota('uid-bob', { nowMs: day1, limit: 2, env: {} });
  assert.equal(bob.allowed, true);
  assert.equal(bob.remaining, 1);

  // Next UTC day resets quota
  const nextDay = await consumeDailyReceiptScanQuota('uid-alice', { nowMs: day2, limit: 2, env: {} });
  assert.equal(nextDay.allowed, true);
  assert.equal(nextDay.remaining, 1);

  // Limit 0 disables quota
  const unlimited = await consumeDailyReceiptScanQuota('uid-alice', { nowMs: day1, limit: 0, env: {} });
  assert.equal(unlimited.allowed, true);
});

test('Upstash REST pipeline is used when KV_REST_API env vars are present', async () => {
  resetInMemoryQuotaForTests();
  let capturedUrl = '';
  const mockFetch = (async (input: string | URL | Request) => {
    capturedUrl = String(input);
    return new Response(JSON.stringify([{ result: 3 }, { result: 1 }]), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  const res = await consumeDailyReceiptScanQuota('uid-redis', {
    nowMs: Date.UTC(2026, 11, 2, 12, 0, 0),
    limit: 5,
    env: {
      KV_REST_API_URL: 'https://example.upstash.io/',
      KV_REST_API_TOKEN: 'secret-token',
    },
    fetchFn: mockFetch,
  });

  assert.equal(capturedUrl, 'https://example.upstash.io/pipeline');
  assert.equal(res.allowed, true);
  assert.equal(res.remaining, 2);
});
