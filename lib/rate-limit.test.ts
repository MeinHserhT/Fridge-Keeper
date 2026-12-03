import test from 'node:test';
import assert from 'node:assert/strict';
import type { ParsedReceiptDraft } from './types';
import {
  buildReceiptFingerprint,
  checkDailyReceiptScanQuota,
  DEFAULT_DAILY_SCAN_LIMIT,
  getCachedReceiptDraft,
  hashReceiptImage,
  parseDailyScanLimit,
  recordParsedReceiptScan,
  resetInMemoryQuotaForTests,
} from './rate-limit';

function makeDraft(overrides: Partial<ParsedReceiptDraft> = {}): ParsedReceiptDraft {
  return {
    storeName: 'Jaya Grocer',
    purchaseDate: '2026-12-02',
    currency: 'MYR',
    receiptTotal: 42.5,
    detectedLanguage: 'en',
    items: [
      {
        id: 'line-1',
        originalName: 'FARM FRESH MILK 1L',
        englishName: 'Fresh Milk 1L',
        vietnameseName: 'Sữa tươi 1L',
        category: 'dairy',
        location: 'FRIDGE',
        quantity: 1,
        unit: 'L',
        unitPrice: 8.9,
        lineTotal: 8.9,
        shelfLifeDays: 7,
        emoji: '🥛',
        iconKey: 'milk',
      },
    ],
    ...overrides,
  };
}

test('default daily scan limit is 5 and parses 0 or custom limits safely', () => {
  assert.equal(DEFAULT_DAILY_SCAN_LIMIT, 5);
  assert.equal(parseDailyScanLimit(undefined), 5);
  assert.equal(parseDailyScanLimit(''), 5);
  assert.equal(parseDailyScanLimit('abc'), 5);
  assert.equal(parseDailyScanLimit('-5'), 5);
  assert.equal(parseDailyScanLimit('0'), 0);
  assert.equal(parseDailyScanLimit('12'), 12);
});

test('scanning the same receipt multiple times counts only once and caches exact images', async () => {
  resetInMemoryQuotaForTests();
  const day1 = Date.UTC(2026, 11, 2, 10, 0, 0);
  const draft1 = makeDraft({ storeName: 'Jaya Grocer', receiptTotal: 42.5 });
  const imgHashA = hashReceiptImage('photo-bytes-A');
  const imgHashB = hashReceiptImage('photo-bytes-B-different-angle');

  // First scan of receipt 1 -> counts as 1/5
  const first = await recordParsedReceiptScan('uid-alice', imgHashA, draft1, {
    nowMs: day1,
    env: {},
  });
  assert.equal(first.used, 1);
  assert.equal(first.remaining, 4);
  assert.equal(first.deduplicated, false);

  // Exact same image is cached immediately
  const cached = await getCachedReceiptDraft('uid-alice', imgHashA, {
    nowMs: day1,
    env: {},
  });
  assert.deepEqual(cached, draft1);

  // Slightly different photo of the SAME physical receipt (different casing/spaces) -> still 1/5!
  const draft1Rescan = makeDraft({ storeName: '  jaya   grocer ', receiptTotal: 42.5 });
  assert.equal(buildReceiptFingerprint(draft1), buildReceiptFingerprint(draft1Rescan));

  const second = await recordParsedReceiptScan('uid-alice', imgHashB, draft1Rescan, {
    nowMs: day1,
    env: {},
  });
  assert.equal(second.deduplicated, true);
  assert.equal(second.used, 1);
  assert.equal(second.remaining, 4);

  // Second photo is now also cached
  const cachedB = await getCachedReceiptDraft('uid-alice', imgHashB, {
    nowMs: day1,
    env: {},
  });
  assert.deepEqual(cachedB, draft1Rescan);
});

test('5 distinct receipts hit the daily limit and reset on the next UTC day', async () => {
  resetInMemoryQuotaForTests();
  const day1 = Date.UTC(2026, 11, 2, 10, 0, 0);
  const day2 = Date.UTC(2026, 11, 3, 0, 5, 0);

  for (let i = 1; i <= 5; i += 1) {
    const before = await checkDailyReceiptScanQuota('uid-alice', { nowMs: day1, env: {} });
    assert.equal(before.allowed, true);
    const rec = await recordParsedReceiptScan(
      'uid-alice',
      hashReceiptImage(`bill-${i}`),
      makeDraft({ storeName: `Store ${i}`, receiptTotal: 10 * i }),
      { nowMs: day1, env: {} }
    );
    assert.equal(rec.used, i);
    assert.equal(rec.remaining, 5 - i);
  }

  // 6th new bill is blocked
  const blocked = await checkDailyReceiptScanQuota('uid-alice', { nowMs: day1, env: {} });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.used, 5);
  assert.equal(blocked.remaining, 0);

  // Different user still has full 5/5 quota
  const bob = await checkDailyReceiptScanQuota('uid-bob', { nowMs: day1, env: {} });
  assert.equal(bob.allowed, true);
  assert.equal(bob.remaining, 5);

  // Next UTC day resets Alice's quota
  const nextDay = await checkDailyReceiptScanQuota('uid-alice', { nowMs: day2, env: {} });
  assert.equal(nextDay.allowed, true);
  assert.equal(nextDay.used, 0);
  assert.equal(nextDay.remaining, 5);
});

test('Upstash REST pipeline uses SCARD and SADD for globally deduplicated counting', async () => {
  resetInMemoryQuotaForTests();
  const commandsSent: unknown[] = [];
  const mockFetch = (async (_input: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? '[]')) as Array<Array<unknown>>;
    commandsSent.push(body);
    if (body[0]?.[0] === 'SCARD') {
      return new Response(JSON.stringify([{ result: 2 }]), { status: 200 });
    }
    // SADD returned 0 (duplicate receipt!), SCARD stayed 2
    return new Response(
      JSON.stringify([{ result: 0 }, { result: 1 }, { result: 2 }, { result: 'OK' }]),
      { status: 200 }
    );
  }) as typeof fetch;

  const env = {
    KV_REST_API_URL: 'https://example.upstash.io/',
    KV_REST_API_TOKEN: 'secret-token',
  };
  const status = await checkDailyReceiptScanQuota('uid-redis', {
    nowMs: Date.UTC(2026, 11, 2, 12, 0, 0),
    env,
    fetchFn: mockFetch,
  });
  assert.equal(status.allowed, true);
  assert.equal(status.used, 2);
  assert.equal(status.remaining, 3);

  const rec = await recordParsedReceiptScan('uid-redis', 'img-hash', makeDraft(), {
    nowMs: Date.UTC(2026, 11, 2, 12, 0, 0),
    env,
    fetchFn: mockFetch,
  });
  assert.equal(rec.deduplicated, true);
  assert.equal(rec.used, 2);
  assert.equal(rec.remaining, 3);
  assert.equal(commandsSent.length, 2);
});
