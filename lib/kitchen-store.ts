import crypto from 'node:crypto';
import type { FridgeKeeperState } from './types';
import { getAdminFirestore, isFirebaseAdminConfigured } from './firebase-admin';

export type KitchenState = FridgeKeeperState;
export type CloudStorageBackend = 'firestore' | 'redis' | 'memory';

export const FRIDGE_USERS_COLLECTION = 'fridge_users';

export interface FirestoreDocSnapshotLike {
  exists: boolean;
  data(): Record<string, unknown> | undefined;
}

export interface FirestoreDocRefLike {
  get(): Promise<FirestoreDocSnapshotLike>;
  set(data: Record<string, unknown>): Promise<unknown>;
}

export interface FirestoreTransactionLike {
  get(ref: FirestoreDocRefLike): Promise<FirestoreDocSnapshotLike>;
  set(ref: FirestoreDocRefLike, data: Record<string, unknown>): unknown;
}

export interface FirestoreCollectionLike {
  doc(id: string): FirestoreDocRefLike;
}

export interface FirestoreClientLike {
  collection(name: string): FirestoreCollectionLike;
  runTransaction<T>(fn: (tx: FirestoreTransactionLike) => Promise<T>): Promise<T>;
}

export interface KitchenStateSnapshot {
  version: number;
  state: FridgeKeeperState | null;
  updatedAt: string | null;
}

export type WriteKitchenStateResult =
  | {
      ok: true;
      version: number;
      state: FridgeKeeperState;
      updatedAt: string;
    }
  | {
      ok: false;
      conflict: true;
      version: number;
      state: FridgeKeeperState | null;
      updatedAt: string | null;
    };

export interface KitchenStoreOptions {
  env?: Record<string, string | undefined>;
  fetchFn?: typeof fetch;
  firestore?: FirestoreClientLike | null;
  nowIso?: string;
}

interface StoredKitchenRecord {
  version: number;
  state: FridgeKeeperState;
  updatedAt: string;
}

interface UpstashRestConfig {
  url: string;
  token: string;
}

interface UpstashCommandResponse {
  result?: unknown;
  error?: string;
}

const inMemoryKitchenStore = new Map<string, StoredKitchenRecord>();

/**
 * Atomic compare-and-swap Lua script for Upstash Redis.
 * Stores version, state JSON, and updatedAt in a single hash at KEYS[1] (`fk:user:<uid>:state`),
 * allowing O(1) version-only checks via HGET while keeping version verification and writes atomic.
 *
 * Returns:
 * - On success:  {1, nextVersion, updatedAt}
 * - On conflict: {0, currentVersion, existingStateJsonOrEmpty, existingUpdatedAtOrEmpty}
 */
export const CAS_WRITE_LUA_SCRIPT = `
local currentVersion = tonumber(redis.call('HGET', KEYS[1], 'version')) or 0
local expectedVersion = tonumber(ARGV[1])
if currentVersion ~= expectedVersion then
  local existingState = redis.call('HGET', KEYS[1], 'state') or ''
  local existingUpdatedAt = redis.call('HGET', KEYS[1], 'updatedAt') or ''
  return {0, currentVersion, existingState, existingUpdatedAt}
end
local nextVersion = currentVersion + 1
redis.call('HSET', KEYS[1], 'version', tostring(nextVersion), 'state', ARGV[2], 'updatedAt', ARGV[3])
return {1, nextVersion, ARGV[3]}
`.trim();

function getUpstashRestConfig(
  env: Record<string, string | undefined> = process.env
): UpstashRestConfig | null {
  const url =
    env.KV_REST_API_URL?.trim() || env.UPSTASH_REDIS_REST_URL?.trim() || '';
  const token =
    env.KV_REST_API_TOKEN?.trim() || env.UPSTASH_REDIS_REST_TOKEN?.trim() || '';
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ''), token };
}

export function isCloudStoreConfigured(
  env: Record<string, string | undefined> = process.env
): boolean {
  return isFirebaseAdminConfigured(env) || getUpstashRestConfig(env) !== null;
}

export function getCloudStorageBackend(
  env: Record<string, string | undefined> = process.env
): CloudStorageBackend {
  if (isFirebaseAdminConfigured(env)) return 'firestore';
  if (getUpstashRestConfig(env) !== null) return 'redis';
  return 'memory';
}

function normalizeUid(uid: string): string {
  const trimmed = uid.trim();
  if (!trimmed) {
    throw new Error('User UID is required for cloud kitchen storage.');
  }
  return trimmed;
}

export function buildUserStateKey(uid: string): string {
  return `fk:user:${normalizeUid(uid)}:state`;
}

export function buildFirestoreUserDocId(uid: string): string {
  const normalized = normalizeUid(uid);
  if (/^[a-zA-Z0-9_-]{1,128}$/.test(normalized)) {
    return normalized;
  }
  return `u_${crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 40)}`;
}

function resolveFirestoreClient(
  opts?: KitchenStoreOptions
): FirestoreClientLike | null {
  if (opts?.firestore !== undefined) {
    return opts.firestore;
  }
  const env = opts?.env ?? process.env;
  if (!isFirebaseAdminConfigured(env)) {
    return null;
  }
  const client = getAdminFirestore(env) as unknown as FirestoreClientLike | null;
  if (!client) {
    throw new Error('Firebase Admin Firestore client failed to initialize.');
  }
  return client;
}

function cloneState(state: FridgeKeeperState): FridgeKeeperState {
  return JSON.parse(JSON.stringify(state)) as FridgeKeeperState;
}

function parseVersionNumber(raw: unknown): number {
  if (raw === null || raw === undefined || raw === '') return 0;
  const parsed = typeof raw === 'number' ? raw : Number.parseInt(String(raw), 10);
  if (!Number.isSafeInteger(parsed) || parsed < 0) return 0;
  return parsed;
}

function parseStoredStateJson(raw: unknown): FridgeKeeperState | null {
  if (typeof raw !== 'string' || raw.length === 0) return null;
  try {
    const parsed = JSON.parse(raw) as FridgeKeeperState;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

async function runUpstashCommand(
  config: UpstashRestConfig,
  command: Array<string | number>,
  fetchFn: typeof fetch
): Promise<unknown> {
  const res = await fetchFn(config.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.token}`,
      'Content-Type': 'application/json',
    },
    cache: 'no-store',
    body: JSON.stringify(command),
  });

  if (!res.ok) {
    throw new Error(`Upstash Redis REST request failed with HTTP ${res.status}.`);
  }

  const data = (await res.json()) as UpstashCommandResponse;
  if (typeof data?.error === 'string' && data.error.length > 0) {
    throw new Error(`Upstash Redis error: ${data.error}`);
  }
  return data?.result;
}

function parseFirestoreSnapshot(
  snap: FirestoreDocSnapshotLike
): KitchenStateSnapshot {
  if (!snap.exists) {
    return { version: 0, state: null, updatedAt: null };
  }
  const data = snap.data();
  if (!data) {
    return { version: 0, state: null, updatedAt: null };
  }
  const version = parseVersionNumber(data.version);
  const state = parseStoredStateJson(data.stateJson);
  const updatedAt =
    typeof data.updatedAt === 'string' && data.updatedAt.length > 0
      ? data.updatedAt
      : null;

  if (version === 0 || state === null) {
    return { version: 0, state: null, updatedAt: null };
  }
  return { version, state, updatedAt };
}

export async function readKitchenVersion(
  uid: string,
  opts?: KitchenStoreOptions
): Promise<number> {
  const normalizedUid = normalizeUid(uid);
  const firestore = resolveFirestoreClient(opts);

  if (firestore) {
    const docId = buildFirestoreUserDocId(normalizedUid);
    const snap = await firestore.collection(FRIDGE_USERS_COLLECTION).doc(docId).get();
    if (!snap.exists) return 0;
    return parseVersionNumber(snap.data()?.version);
  }

  const env = opts?.env ?? process.env;
  const upstash = getUpstashRestConfig(env);

  if (upstash) {
    const key = buildUserStateKey(normalizedUid);
    const result = await runUpstashCommand(
      upstash,
      ['HGET', key, 'version'],
      opts?.fetchFn ?? fetch
    );
    return parseVersionNumber(result);
  }

  return inMemoryKitchenStore.get(normalizedUid)?.version ?? 0;
}

export async function readKitchenState(
  uid: string,
  opts?: KitchenStoreOptions
): Promise<KitchenStateSnapshot> {
  const normalizedUid = normalizeUid(uid);
  const firestore = resolveFirestoreClient(opts);

  if (firestore) {
    const docId = buildFirestoreUserDocId(normalizedUid);
    const snap = await firestore.collection(FRIDGE_USERS_COLLECTION).doc(docId).get();
    return parseFirestoreSnapshot(snap);
  }

  const env = opts?.env ?? process.env;
  const upstash = getUpstashRestConfig(env);

  if (upstash) {
    const key = buildUserStateKey(normalizedUid);
    const result = await runUpstashCommand(
      upstash,
      ['HMGET', key, 'version', 'state', 'updatedAt'],
      opts?.fetchFn ?? fetch
    );

    if (!Array.isArray(result) || result.length < 3) {
      return { version: 0, state: null, updatedAt: null };
    }

    const version = parseVersionNumber(result[0]);
    const state = parseStoredStateJson(result[1]);
    const updatedAt =
      typeof result[2] === 'string' && result[2].length > 0 ? result[2] : null;

    if (version === 0 || state === null) {
      return { version: 0, state: null, updatedAt: null };
    }

    return { version, state, updatedAt };
  }

  const record = inMemoryKitchenStore.get(normalizedUid);
  if (!record) {
    return { version: 0, state: null, updatedAt: null };
  }

  return {
    version: record.version,
    state: cloneState(record.state),
    updatedAt: record.updatedAt,
  };
}

export async function writeKitchenState(
  uid: string,
  expectedVersion: number,
  state: FridgeKeeperState,
  opts?: KitchenStoreOptions
): Promise<WriteKitchenStateResult> {
  const normalizedUid = normalizeUid(uid);
  if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 0) {
    throw new Error('expectedVersion must be a non-negative integer.');
  }

  const env = opts?.env ?? process.env;
  const updatedAt = opts?.nowIso ?? new Date().toISOString();
  const firestore = resolveFirestoreClient(opts);

  if (firestore) {
    const docId = buildFirestoreUserDocId(normalizedUid);
    const docRef = firestore.collection(FRIDGE_USERS_COLLECTION).doc(docId);
    const serializedState = JSON.stringify(state);

    return firestore.runTransaction(async (tx) => {
      const snap = await tx.get(docRef);
      const current = parseFirestoreSnapshot(snap);

      if (current.version !== expectedVersion) {
        return {
          ok: false,
          conflict: true,
          version: current.version,
          state: current.state,
          updatedAt: current.updatedAt,
        };
      }

      const nextVersion = current.version + 1;
      tx.set(docRef, {
        version: nextVersion,
        stateJson: serializedState,
        updatedAt,
      });

      return {
        ok: true,
        version: nextVersion,
        state: cloneState(state),
        updatedAt,
      };
    });
  }

  const upstash = getUpstashRestConfig(env);

  if (upstash) {
    const key = buildUserStateKey(normalizedUid);
    const serializedState = JSON.stringify(state);
    const result = await runUpstashCommand(
      upstash,
      ['EVAL', CAS_WRITE_LUA_SCRIPT, 1, key, String(expectedVersion), serializedState, updatedAt],
      opts?.fetchFn ?? fetch
    );

    if (!Array.isArray(result) || result.length < 2) {
      throw new Error('Unexpected Upstash Redis EVAL response for kitchen state write.');
    }

    const okFlag = Number(result[0]);
    const version = parseVersionNumber(result[1]);

    if (okFlag === 1) {
      const persistedUpdatedAt =
        typeof result[2] === 'string' && result[2].length > 0 ? result[2] : updatedAt;
      return {
        ok: true,
        version,
        state: cloneState(state),
        updatedAt: persistedUpdatedAt,
      };
    }

    const conflictState = parseStoredStateJson(result[2]);
    const conflictUpdatedAt =
      typeof result[3] === 'string' && result[3].length > 0 ? result[3] : null;

    return {
      ok: false,
      conflict: true,
      version,
      state: conflictState,
      updatedAt: conflictUpdatedAt,
    };
  }

  const existing = inMemoryKitchenStore.get(normalizedUid);
  const currentVersion = existing?.version ?? 0;

  if (currentVersion !== expectedVersion) {
    return {
      ok: false,
      conflict: true,
      version: currentVersion,
      state: existing ? cloneState(existing.state) : null,
      updatedAt: existing?.updatedAt ?? null,
    };
  }

  const nextVersion = currentVersion + 1;
  const savedRecord: StoredKitchenRecord = {
    version: nextVersion,
    state: cloneState(state),
    updatedAt,
  };
  inMemoryKitchenStore.set(normalizedUid, savedRecord);

  return {
    ok: true,
    version: nextVersion,
    state: cloneState(savedRecord.state),
    updatedAt,
  };
}

export function resetMemoryKitchenStoreForTests(): void {
  inMemoryKitchenStore.clear();
}
