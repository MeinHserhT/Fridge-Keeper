import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyState } from './inventory-logic';
import type { FridgeKeeperState, InventoryItem } from './types';
import {
  buildFirestoreUserDocId,
  buildUserStateKey,
  CAS_WRITE_LUA_SCRIPT,
  FRIDGE_USERS_COLLECTION,
  type FirestoreClientLike,
  type FirestoreDocRefLike,
  getCloudStorageBackend,
  isCloudStoreConfigured,
  readKitchenState,
  readKitchenVersion,
  resetMemoryKitchenStoreForTests,
  writeKitchenState,
} from './kitchen-store';

function makeItem(id: string, name: string, quantity: number): InventoryItem {
  return {
    id,
    originalName: name,
    englishName: name,
    detectedLanguage: 'en',
    quantity,
    initialQuantity: quantity,
    unit: 'pcs',
    unitPrice: 5.5,
    lineTotal: 5.5 * quantity,
    currency: 'MYR',
    location: 'FRIDGE',
    shelfZone: 'fridge_top',
    category: 'dairy',
    iconKey: 'milk',
    emoji: '🥛',
    purchaseDate: '2026-12-03',
    shelfLifeDays: 7,
    addedAt: '2026-12-03T06:00:00.000Z',
  };
}

function makeState(items: InventoryItem[] = []): FridgeKeeperState {
  return {
    ...createEmptyState('MYR'),
    items,
  };
}

test('isCloudStoreConfigured supports both KV_REST_API_* and UPSTASH_REDIS_REST_*', () => {
  assert.equal(isCloudStoreConfigured({}), false);
  assert.equal(getCloudStorageBackend({}), 'memory');

  assert.equal(
    isCloudStoreConfigured({ KV_REST_API_URL: 'https://kv.upstash.io' }),
    false
  );
  assert.equal(
    isCloudStoreConfigured({
      KV_REST_API_URL: '  ',
      KV_REST_API_TOKEN: 'secret',
    }),
    false
  );

  assert.equal(
    isCloudStoreConfigured({
      KV_REST_API_URL: 'https://kv.upstash.io',
      KV_REST_API_TOKEN: 'kv-token',
    }),
    true
  );
  assert.equal(
    getCloudStorageBackend({
      KV_REST_API_URL: 'https://kv.upstash.io',
      KV_REST_API_TOKEN: 'kv-token',
    }),
    'redis'
  );

  assert.equal(
    isCloudStoreConfigured({
      UPSTASH_REDIS_REST_URL: 'https://redis.upstash.io',
      UPSTASH_REDIS_REST_TOKEN: 'upstash-token',
    }),
    true
  );
  assert.equal(
    getCloudStorageBackend({
      UPSTASH_REDIS_REST_URL: 'https://redis.upstash.io',
      UPSTASH_REDIS_REST_TOKEN: 'upstash-token',
    }),
    'redis'
  );
});

test('buildUserStateKey isolates keys under fk:user:<uid>:state and rejects blank uid', () => {
  assert.equal(buildUserStateKey('uid-alice-123'), 'fk:user:uid-alice-123:state');
  assert.equal(buildUserStateKey('  uid-bob  '), 'fk:user:uid-bob:state');
  assert.throws(() => buildUserStateKey(''));
  assert.throws(() => buildUserStateKey('   '));
});

test('initial empty read returns version 0 and null state', async () => {
  resetMemoryKitchenStoreForTests();

  const snapshot = await readKitchenState('uid-new-user', { env: {} });
  assert.deepEqual(snapshot, {
    version: 0,
    state: null,
    updatedAt: null,
  });

  const version = await readKitchenVersion('uid-new-user', { env: {} });
  assert.equal(version, 0);
});

test('writeKitchenState increments version from 0 -> 1 -> 2 and clones stored state', async () => {
  resetMemoryKitchenStoreForTests();
  const stateV1 = makeState([makeItem('item-1', 'Fresh Milk', 2)]);

  const write1 = await writeKitchenState('uid-alice', 0, stateV1, {
    env: {},
    nowIso: '2026-12-03T07:00:00.000Z',
  });
  assert.equal(write1.ok, true);
  if (write1.ok) {
    assert.equal(write1.version, 1);
    assert.equal(write1.updatedAt, '2026-12-03T07:00:00.000Z');
    assert.deepEqual(write1.state, stateV1);
    // Mutating returned object must not corrupt stored record
    write1.state.items[0].quantity = 999;
  }

  const read1 = await readKitchenState('uid-alice', { env: {} });
  assert.equal(read1.version, 1);
  assert.equal(read1.updatedAt, '2026-12-03T07:00:00.000Z');
  assert.equal(read1.state?.items[0].quantity, 2);
  assert.equal(await readKitchenVersion('uid-alice', { env: {} }), 1);

  const stateV2 = makeState([makeItem('item-1', 'Fresh Milk', 1)]);
  const write2 = await writeKitchenState('uid-alice', 1, stateV2, {
    env: {},
    nowIso: '2026-12-03T07:05:00.000Z',
  });
  assert.equal(write2.ok, true);
  if (write2.ok) {
    assert.equal(write2.version, 2);
    assert.equal(write2.updatedAt, '2026-12-03T07:05:00.000Z');
    assert.equal(write2.state.items[0].quantity, 1);
  }
});

test('version conflict returns latest server state without overwriting', async () => {
  resetMemoryKitchenStoreForTests();

  // Conflict when writing expectedVersion=1 on an empty store (version 0)
  const premature = await writeKitchenState('uid-alice', 1, makeState(), {
    env: {},
    nowIso: '2026-12-03T07:00:00.000Z',
  });
  assert.equal(premature.ok, false);
  if (!premature.ok) {
    assert.equal(premature.conflict, true);
    assert.equal(premature.version, 0);
    assert.equal(premature.state, null);
    assert.equal(premature.updatedAt, null);
  }

  // Write valid version 0 -> 1
  const serverState = makeState([makeItem('item-1', 'Eggs', 12)]);
  const initialWrite = await writeKitchenState('uid-alice', 0, serverState, {
    env: {},
    nowIso: '2026-12-03T07:01:00.000Z',
  });
  assert.equal(initialWrite.ok, true);

  // Stale client still at version 0 attempts to overwrite -> 409 conflict
  const staleState = makeState([makeItem('item-stale', 'Stale Bread', 1)]);
  const conflict = await writeKitchenState('uid-alice', 0, staleState, {
    env: {},
    nowIso: '2026-12-03T07:02:00.000Z',
  });
  assert.equal(conflict.ok, false);
  if (!conflict.ok) {
    assert.equal(conflict.conflict, true);
    assert.equal(conflict.version, 1);
    assert.equal(conflict.updatedAt, '2026-12-03T07:01:00.000Z');
    assert.deepEqual(conflict.state, serverState);
  }

  // Server state remains untouched
  const afterConflict = await readKitchenState('uid-alice', { env: {} });
  assert.equal(afterConflict.version, 1);
  assert.deepEqual(afterConflict.state, serverState);
});

test('per-uid isolation prevents users from reading or affecting each other', async () => {
  resetMemoryKitchenStoreForTests();

  const aliceState = makeState([makeItem('a-1', 'Alice Milk', 2)]);
  const bobState = makeState([makeItem('b-1', 'Bob Tofu', 3)]);

  const wAlice = await writeKitchenState('uid-alice', 0, aliceState, {
    env: {},
    nowIso: '2026-12-03T08:00:00.000Z',
  });
  assert.equal(wAlice.ok, true);

  // Bob still starts at version 0 with null state
  const bobInitial = await readKitchenState('uid-bob', { env: {} });
  assert.equal(bobInitial.version, 0);
  assert.equal(bobInitial.state, null);

  // Bob writes at version 0 -> 1 without conflicting with Alice
  const wBob = await writeKitchenState('uid-bob', 0, bobState, {
    env: {},
    nowIso: '2026-12-03T08:01:00.000Z',
  });
  assert.equal(wBob.ok, true);

  // Alice and Bob read only their own fridges
  const rAlice = await readKitchenState('uid-alice', { env: {} });
  const rBob = await readKitchenState('uid-bob', { env: {} });
  assert.deepEqual(rAlice.state, aliceState);
  assert.deepEqual(rBob.state, bobState);
  assert.equal(rAlice.version, 1);
  assert.equal(rBob.version, 1);
});

test('writeKitchenState rejects invalid expectedVersion values', async () => {
  resetMemoryKitchenStoreForTests();
  await assert.rejects(() => writeKitchenState('uid-alice', -1, makeState(), { env: {} }));
  await assert.rejects(() => writeKitchenState('uid-alice', 1.5, makeState(), { env: {} }));
  await assert.rejects(() => writeKitchenState('uid-alice', Number.NaN, makeState(), { env: {} }));
});

test('Upstash REST fetch mocking handles HGET, HMGET, and atomic Lua EVAL with KV_REST_API_*', async () => {
  resetMemoryKitchenStoreForTests();
  const requests: Array<{ url: string; auth: string | null; body: unknown[] }> = [];
  const stateV1 = makeState([makeItem('milk-1', 'Farm Fresh Milk', 1)]);
  const stateV2 = makeState([makeItem('milk-1', 'Farm Fresh Milk', 3)]);

  // Simulate Redis hash storage in mock Upstash endpoint
  const fakeRedisHashes = new Map<string, Record<string, string>>();

  const mockFetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const headers = new Headers(init?.headers);
    const body = JSON.parse(String(init?.body ?? '[]')) as unknown[];
    requests.push({ url, auth: headers.get('authorization'), body });

    const cmd = String(body[0]);
    if (cmd === 'HGET') {
      const key = String(body[1]);
      const field = String(body[2]);
      const val = fakeRedisHashes.get(key)?.[field] ?? null;
      return new Response(JSON.stringify({ result: val }), { status: 200 });
    }
    if (cmd === 'HMGET') {
      const key = String(body[1]);
      const fields = body.slice(2).map(String);
      const hash = fakeRedisHashes.get(key);
      const vals = fields.map((f) => hash?.[f] ?? null);
      return new Response(JSON.stringify({ result: vals }), { status: 200 });
    }
    if (cmd === 'EVAL') {
      assert.equal(body[1], CAS_WRITE_LUA_SCRIPT);
      assert.equal(body[2], 1);
      const key = String(body[3]);
      const expected = Number.parseInt(String(body[4]), 10);
      const stateJson = String(body[5]);
      const updatedAt = String(body[6]);

      const hash = fakeRedisHashes.get(key);
      const current = hash?.version ? Number.parseInt(hash.version, 10) : 0;
      if (current !== expected) {
        return new Response(
          JSON.stringify({
            result: [0, current, hash?.state ?? '', hash?.updatedAt ?? ''],
          }),
          { status: 200 }
        );
      }
      const next = current + 1;
      fakeRedisHashes.set(key, {
        version: String(next),
        state: stateJson,
        updatedAt,
      });
      return new Response(JSON.stringify({ result: [1, next, updatedAt] }), { status: 200 });
    }

    return new Response(JSON.stringify({ error: `Unsupported command ${cmd}` }), { status: 400 });
  }) as typeof fetch;

  const kvEnv = {
    KV_REST_API_URL: 'https://kv-test.upstash.io///',
    KV_REST_API_TOKEN: 'kv-secret-token',
  };

  // Initial empty checks
  assert.equal(await readKitchenVersion('uid-redis-1', { env: kvEnv, fetchFn: mockFetch }), 0);
  assert.deepEqual(await readKitchenState('uid-redis-1', { env: kvEnv, fetchFn: mockFetch }), {
    version: 0,
    state: null,
    updatedAt: null,
  });

  // First CAS write: 0 -> 1
  const w1 = await writeKitchenState('uid-redis-1', 0, stateV1, {
    env: kvEnv,
    fetchFn: mockFetch,
    nowIso: '2026-12-03T09:00:00.000Z',
  });
  assert.equal(w1.ok, true);
  if (w1.ok) {
    assert.equal(w1.version, 1);
    assert.equal(w1.updatedAt, '2026-12-03T09:00:00.000Z');
    assert.deepEqual(w1.state, stateV1);
  }

  // Version & full state reads hit the exact key `fk:user:uid-redis-1:state`
  assert.equal(await readKitchenVersion('uid-redis-1', { env: kvEnv, fetchFn: mockFetch }), 1);
  const r1 = await readKitchenState('uid-redis-1', { env: kvEnv, fetchFn: mockFetch });
  assert.equal(r1.version, 1);
  assert.equal(r1.updatedAt, '2026-12-03T09:00:00.000Z');
  assert.deepEqual(r1.state, stateV1);

  // Conflict write with stale expectedVersion=0 returns server state v1
  const conflict = await writeKitchenState('uid-redis-1', 0, stateV2, {
    env: kvEnv,
    fetchFn: mockFetch,
    nowIso: '2026-12-03T09:05:00.000Z',
  });
  assert.equal(conflict.ok, false);
  if (!conflict.ok) {
    assert.equal(conflict.conflict, true);
    assert.equal(conflict.version, 1);
    assert.equal(conflict.updatedAt, '2026-12-03T09:00:00.000Z');
    assert.deepEqual(conflict.state, stateV1);
  }

  // Verify trailing slashes stripped & Bearer auth header sent
  for (const req of requests) {
    assert.equal(req.url, 'https://kv-test.upstash.io');
    assert.equal(req.auth, 'Bearer kv-secret-token');
  }
  assert.equal(requests[0].body[1], 'fk:user:uid-redis-1:state');
  assert.equal(requests[2].body[0], 'EVAL');
  assert.equal(requests[2].body[3], 'fk:user:uid-redis-1:state');
});

test('Upstash REST works with UPSTASH_REDIS_REST_* env vars and surfaces Redis errors', async () => {
  let lastUrl = '';
  let lastAuth: string | null = null;

  const okFetch = (async (input: string | URL | Request, init?: RequestInit) => {
    lastUrl = String(input);
    lastAuth = new Headers(init?.headers).get('authorization');
    return new Response(JSON.stringify({ result: '4' }), { status: 200 });
  }) as typeof fetch;

  const upstashEnv = {
    UPSTASH_REDIS_REST_URL: 'https://direct-upstash.example.com/',
    UPSTASH_REDIS_REST_TOKEN: 'direct-token',
  };

  const version = await readKitchenVersion('uid-upstash', {
    env: upstashEnv,
    fetchFn: okFetch,
  });
  assert.equal(version, 4);
  assert.equal(lastUrl, 'https://direct-upstash.example.com');
  assert.equal(lastAuth, 'Bearer direct-token');

  // Non-OK HTTP status throws instead of silently returning empty state
  const httpErrFetch = (async () =>
    new Response('Internal Error', { status: 500 })) as typeof fetch;
  await assert.rejects(
    () => readKitchenState('uid-upstash', { env: upstashEnv, fetchFn: httpErrFetch }),
    /HTTP 500/
  );

  // Redis error payload throws cleanly
  const redisErrFetch = (async () =>
    new Response(JSON.stringify({ error: 'WRONGTYPE Operation against a key' }), {
      status: 200,
    })) as typeof fetch;
  await assert.rejects(
    () =>
      writeKitchenState('uid-upstash', 0, makeState(), {
        env: upstashEnv,
        fetchFn: redisErrFetch,
      }),
    /WRONGTYPE/
  );
});

function createFakeFirestore(): {
  client: FirestoreClientLike;
  store: Map<string, Record<string, unknown>>;
} {
  const store = new Map<string, Record<string, unknown>>();
  const keyMap = new WeakMap<FirestoreDocRefLike, string>();

  const makeRef = (path: string): FirestoreDocRefLike => {
    const ref: FirestoreDocRefLike = {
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

  const client: FirestoreClientLike = {
    collection(name: string) {
      return {
        doc(id: string) {
          return makeRef(`${name}/${id}`);
        },
      };
    },
    async runTransaction<T>(
      fn: (tx: {
        get(ref: FirestoreDocRefLike): Promise<{
          exists: boolean;
          data(): Record<string, unknown> | undefined;
        }>;
        set(ref: FirestoreDocRefLike, data: Record<string, unknown>): unknown;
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

  return { client, store };
}

test('Firestore backend takes priority over Redis when Firebase Admin env is configured', () => {
  const validServiceAccount = JSON.stringify({
    project_id: 'tabflow-shared',
    client_email: 'admin@tabflow-shared.iam.gserviceaccount.com',
    private_key: '-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----\\n',
  });

  assert.equal(
    getCloudStorageBackend({
      FIREBASE_SERVICE_ACCOUNT_JSON: validServiceAccount,
      KV_REST_API_URL: 'https://kv.upstash.io',
      KV_REST_API_TOKEN: 'kv-token',
    }),
    'firestore'
  );
  assert.equal(
    isCloudStoreConfigured({ FIREBASE_SERVICE_ACCOUNT_JSON: validServiceAccount }),
    true
  );
  assert.equal(
    getCloudStorageBackend({ GOOGLE_APPLICATION_CREDENTIALS: '/tmp/sa.json' }),
    'firestore'
  );
  // Malformed service account falls back cleanly
  assert.equal(
    getCloudStorageBackend({ FIREBASE_SERVICE_ACCOUNT_JSON: 'not-json' }),
    'memory'
  );
});

test('Firestore backend supports CAS version writes, conflict detection, and safe doc IDs', async () => {
  const { client, store } = createFakeFirestore();
  const uid = 'firebaseUid_123-abc';

  assert.equal(buildFirestoreUserDocId(uid), uid);
  assert.match(buildFirestoreUserDocId('dev:alice@example.com/nested'), /^u_[0-9a-f]{40}$/);

  assert.equal(await readKitchenVersion(uid, { firestore: client }), 0);
  const empty = await readKitchenState(uid, { firestore: client });
  assert.deepEqual(empty, { version: 0, state: null, updatedAt: null });

  const stateV1 = makeState([makeItem('milk-1', 'Farm Fresh Milk', 2)]);
  const w1 = await writeKitchenState(uid, 0, stateV1, {
    firestore: client,
    nowIso: '2026-12-03T01:00:00.000Z',
  });
  assert.equal(w1.ok, true);
  if (w1.ok) {
    assert.equal(w1.version, 1);
    assert.equal(w1.updatedAt, '2026-12-03T01:00:00.000Z');
  }
  assert.equal(store.has(`${FRIDGE_USERS_COLLECTION}/${uid}`), true);

  // Stale expectedVersion (0 instead of 1) returns conflict with latest snapshot
  const conflict = await writeKitchenState(uid, 0, makeState([]), {
    firestore: client,
    nowIso: '2026-12-03T02:00:00.000Z',
  });
  assert.equal(conflict.ok, false);
  if (!conflict.ok) {
    assert.equal(conflict.conflict, true);
    assert.equal(conflict.version, 1);
    assert.equal(conflict.state?.items.length, 1);
  }

  // Matching expectedVersion (1) succeeds and increments to 2
  const stateV2 = makeState([makeItem('milk-1', 'Farm Fresh Milk', 1)]);
  const w2 = await writeKitchenState(uid, 1, stateV2, {
    firestore: client,
    nowIso: '2026-12-03T03:00:00.000Z',
  });
  assert.equal(w2.ok, true);
  if (w2.ok) {
    assert.equal(w2.version, 2);
  }
  assert.equal(await readKitchenVersion(uid, { firestore: client }), 2);
});

test('Firestore backend throws instead of falling back to RAM when Admin env is configured but fails to initialize', async () => {
  const badAdminEnv = {
    FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({
      project_id: 'broken-project',
      client_email: 'broken@broken-project.iam.gserviceaccount.com',
      private_key: 'not-a-valid-pem-key',
    }),
  };

  await assert.rejects(
    () => readKitchenState('uid-broken-admin', { env: badAdminEnv }),
    /Firebase Admin Firestore client failed to initialize/
  );
  await assert.rejects(
    () => writeKitchenState('uid-broken-admin', 0, makeState(), { env: badAdminEnv }),
    /Firebase Admin Firestore client failed to initialize/
  );
});


