import test from 'node:test';
import assert from 'node:assert/strict';
import type { ParsedReceiptDraft } from './types';
import {
  buildReceiptFingerprint,
  checkDailyReceiptScanQuota,
  DEFAULT_DAILY_SCAN_LIMIT,
  getCachedReceiptDraft,
  getReceiptScanQuotaStatus,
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

test('getReceiptScanQuotaStatus reads quota without consuming slots and returns next UTC midnight', async () => {
  resetInMemoryQuotaForTests();
  const day1 = Date.UTC(2026, 11, 2, 15, 30, 0);

  const before1 = await getReceiptScanQuotaStatus('uid-quota-read', { nowMs: day1, env: {} });
  const before2 = await getReceiptScanQuotaStatus('uid-quota-read', { nowMs: day1, env: {} });
  assert.deepEqual(before1, {
    limit: DEFAULT_DAILY_SCAN_LIMIT,
    used: 0,
    remaining: DEFAULT_DAILY_SCAN_LIMIT,
    resetAtUtc: '2026-12-03T00:00:00.000Z',
  });
  // Calling repeatedly does not consume quota
  assert.deepEqual(before2, before1);

  await recordParsedReceiptScan(
    'uid-quota-read',
    hashReceiptImage('bill-a'),
    makeDraft({ storeName: 'AEON', receiptTotal: 28.4 }),
    { nowMs: day1, env: {} }
  );

  const after = await getReceiptScanQuotaStatus('uid-quota-read', { nowMs: day1, env: {} });
  assert.deepEqual(after, {
    limit: 5,
    used: 1,
    remaining: 4,
    resetAtUtc: '2026-12-03T00:00:00.000Z',
  });

  // Unlimited mode (DAILY_RECEIPT_SCAN_LIMIT=0)
  const unlimited = await getReceiptScanQuotaStatus('uid-quota-read', {
    nowMs: day1,
    env: { DAILY_RECEIPT_SCAN_LIMIT: '0' },
  });
  assert.deepEqual(unlimited, {
    limit: 0,
    used: 0,
    remaining: 0,
    resetAtUtc: '2026-12-03T00:00:00.000Z',
  });
});

test('getReceiptScanQuotaStatus reads Upstash REST SCARD without writing', async () => {
  resetInMemoryQuotaForTests();
  const commandsSent: unknown[] = [];
  const mockFetch = (async (_input: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? '[]')) as Array<Array<unknown>>;
    commandsSent.push(body);
    return new Response(JSON.stringify([{ result: 3 }]), { status: 200 });
  }) as typeof fetch;

  const info = await getReceiptScanQuotaStatus('uid-upstash-read', {
    nowMs: Date.UTC(2026, 11, 2, 23, 59, 0),
    env: {
      UPSTASH_REDIS_REST_URL: 'https://quota.upstash.io/',
      UPSTASH_REDIS_REST_TOKEN: 'quota-token',
    },
    fetchFn: mockFetch,
  });

  assert.deepEqual(info, {
    limit: 5,
    used: 3,
    remaining: 2,
    resetAtUtc: '2026-12-03T00:00:00.000Z',
  });
  assert.deepEqual(commandsSent, [[['SCARD', 'fk:scan:fps:2026-12-02:uid-upstash-read']]]);
});

test('Firestore backend tracks daily scan quota, deduplicates receipts, and caches parsed drafts', async () => {
  resetInMemoryQuotaForTests();
  const store = new Map<string, Record<string, unknown>>();
  const keyMap = new WeakMap<object, string>();

  const makeRef = (path: string) => {
    const ref = {
      async get() {
        const data = store.get(path);
        return {
          exists: data !== undefined,
          data: () => (data ? { ...data } : undefined),
        };
      },
      async set(data: Record<string, unknown>) {
        store.set(path, { ...data });
      },
    };
    keyMap.set(ref, path);
    return ref;
  };

  const firestore = {
    collection(name: string) {
      return {
        doc(id: string) {
          return makeRef(`${name}/${id}`);
        },
      };
    },
    async runTransaction<T>(
      fn: (tx: {
        get(ref: ReturnType<typeof makeRef>): ReturnType<ReturnType<typeof makeRef>['get']>;
        set(ref: ReturnType<typeof makeRef>, data: Record<string, unknown>): void;
      }) => Promise<T>
    ): Promise<T> {
      const staged = new Map<string, Record<string, unknown>>();
      const result = await fn({
        async get(ref) {
          const path = keyMap.get(ref)!;
          const data = staged.get(path) ?? store.get(path);
          return {
            exists: data !== undefined,
            data: () => (data ? { ...data } : undefined),
          };
        },
        set(ref, data) {
          const path = keyMap.get(ref)!;
          staged.set(path, { ...data });
        },
      });
      for (const [path, data] of staged.entries()) {
        store.set(path, data);
      }
      return result;
    },
  };

  const day1 = Date.UTC(2026, 11, 3, 9, 0, 0);
  const draft1 = makeDraft({ storeName: 'Village Grocer', receiptTotal: 55.0 });
  const hashA = hashReceiptImage('firestore-photo-a');
  const hashB = hashReceiptImage('firestore-photo-b');

  // Empty before first scan
  const before = await checkDailyReceiptScanQuota('uid-fs-1', {
    nowMs: day1,
    firestore,
    env: {},
  });
  assert.equal(before.used, 0);
  assert.equal(before.remaining, 5);

  // First scan records 1/5 and caches image
  const rec1 = await recordParsedReceiptScan('uid-fs-1', hashA, draft1, {
    nowMs: day1,
    firestore,
    env: {},
  });
  assert.equal(rec1.used, 1);
  assert.equal(rec1.remaining, 4);
  assert.equal(rec1.deduplicated, false);

  // Clear local in-memory cache to prove cache hit comes from Firestore
  resetInMemoryQuotaForTests();
  const cachedFromFs = await getCachedReceiptDraft('uid-fs-1', hashA, {
    nowMs: day1,
    firestore,
    env: {},
  });
  assert.deepEqual(cachedFromFs, draft1);

  // Rescanning same receipt from another angle deduplicates in Firestore transaction
  const rec2 = await recordParsedReceiptScan('uid-fs-1', hashB, draft1, {
    nowMs: day1,
    firestore,
    env: {},
  });
  assert.equal(rec2.deduplicated, true);
  assert.equal(rec2.used, 1);
  assert.equal(rec2.remaining, 4);

  // Next day resets cleanly
  const day2 = Date.UTC(2026, 11, 4, 0, 10, 0);
  const nextDay = await checkDailyReceiptScanQuota('uid-fs-1', {
    nowMs: day2,
    firestore,
    env: {},
  });
  assert.equal(nextDay.used, 0);
  assert.equal(nextDay.allowed, true);
});

test('unlimited mode (DAILY_RECEIPT_SCAN_LIMIT=0) skips Firestore quota transaction while still caching draft', async () => {
  resetInMemoryQuotaForTests();
  const store = new Map<string, Record<string, unknown>>();
  let transactionCalls = 0;

  const firestore = {
    collection(name: string) {
      return {
        doc(id: string) {
          const path = `${name}/${id}`;
          return {
            async get() {
              const data = store.get(path);
              return {
                exists: data !== undefined,
                data: () => (data ? { ...data } : undefined),
              };
            },
            async set(data: Record<string, unknown>) {
              store.set(path, { ...data });
            },
          };
        },
      };
    },
    async runTransaction<T>(): Promise<T> {
      transactionCalls += 1;
      throw new Error('runTransaction should not be called when daily limit is 0');
    },
  };

  const day1 = Date.UTC(2026, 11, 5, 10, 0, 0);
  const draft = makeDraft({ storeName: 'Unlimited Market', receiptTotal: 18.0 });
  const hash = hashReceiptImage('unlimited-photo');

  const rec = await recordParsedReceiptScan('uid-unlimited', hash, draft, {
    nowMs: day1,
    firestore,
    env: { DAILY_RECEIPT_SCAN_LIMIT: '0' },
  });
  assert.equal(transactionCalls, 0);
  assert.equal(rec.limit, 0);
  assert.equal(rec.used, 0);
  assert.equal(rec.remaining, 0);

  resetInMemoryQuotaForTests();
  const cached = await getCachedReceiptDraft('uid-unlimited', hash, {
    nowMs: day1,
    firestore,
    env: { DAILY_RECEIPT_SCAN_LIMIT: '0' },
  });
  assert.deepEqual(cached, draft);
});


