import crypto from 'node:crypto';
import type { ParsedReceiptDraft } from './types';
import { getAdminFirestore } from './firebase-admin';
import type { FirestoreClientLike } from './kitchen-store';

export const DEFAULT_DAILY_SCAN_LIMIT = 5;
export const FRIDGE_SCAN_QUOTAS_COLLECTION = 'fridge_scan_quotas';
export const FRIDGE_SCAN_CACHE_COLLECTION = 'fridge_scan_cache';

export interface ScanQuotaStatus {
  allowed: boolean;
  limit: number;
  used: number;
  remaining: number;
  resetSeconds: number;
}

export interface ReceiptScanQuotaInfo {
  limit: number;
  used: number;
  remaining: number;
  resetAtUtc: string;
}

export interface RecordedScanResult extends ScanQuotaStatus {
  deduplicated: boolean;
}

interface CachedDraftEntry {
  dateKey: string;
  draft: ParsedReceiptDraft;
}

const inMemoryReceiptSets = new Map<string, Set<string>>();
const inMemoryDraftCache = new Map<string, CachedDraftEntry>();
const MAX_IN_MEMORY_DRAFTS = 200;

export function parseDailyScanLimit(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === '') {
    return DEFAULT_DAILY_SCAN_LIMIT;
  }
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return DEFAULT_DAILY_SCAN_LIMIT;
  }
  return parsed;
}

export function getUtcDateKey(nowMs: number = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function secondsUntilNextUtcDay(nowMs: number = Date.now()): number {
  const now = new Date(nowMs);
  const nextMidnightMs = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0
  );
  return Math.max(60, Math.ceil((nextMidnightMs - nowMs) / 1000));
}

export function getNextUtcMidnightIso(nowMs: number = Date.now()): string {
  const now = new Date(nowMs);
  const nextMidnightMs = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0
  );
  return new Date(nextMidnightMs).toISOString();
}

export function hashReceiptImage(rawBase64: string): string {
  return crypto.createHash('sha256').update(rawBase64).digest('hex');
}

function normalizeKeyPart(value: string): string {
  return value.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Builds a deterministic fingerprint for a parsed receipt so scanning the same bill
 * multiple times (even from a slightly different photo) only counts as 1 daily scan.
 */
export function buildReceiptFingerprint(draft: ParsedReceiptDraft): string {
  const store = normalizeKeyPart(draft.storeName || '');
  const date = (draft.purchaseDate || '').trim();
  const currency = (draft.currency || 'MYR').trim().toUpperCase();
  const total = Number.isFinite(draft.receiptTotal) ? draft.receiptTotal : 0;

  let canonical: string;
  if (store && total > 0) {
    canonical = `receipt|${store}|${date}|${currency}|${total.toFixed(2)}`;
  } else {
    const itemSig = draft.items
      .map(
        (item) =>
          `${normalizeKeyPart(item.originalName || item.englishName)}:${item.quantity}:${item.unit}:${item.lineTotal.toFixed(2)}`
      )
      .sort()
      .join(';');
    canonical = `items|${store}|${date}|${currency}|${total.toFixed(2)}|${itemSig}`;
  }

  return crypto.createHash('sha256').update(canonical).digest('hex');
}

function getUpstashRestConfig(
  env: Record<string, string | undefined>
): { url: string; token: string } | null {
  const url =
    env.KV_REST_API_URL?.trim() || env.UPSTASH_REDIS_REST_URL?.trim() || '';
  const token =
    env.KV_REST_API_TOKEN?.trim() || env.UPSTASH_REDIS_REST_TOKEN?.trim() || '';
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ''), token };
}

function resolveFirestoreClient(opts?: {
  env?: Record<string, string | undefined>;
  firestore?: FirestoreClientLike | null;
}): FirestoreClientLike | null {
  if (opts?.firestore !== undefined) {
    return opts.firestore;
  }
  const env = opts?.env ?? process.env;
  return getAdminFirestore(env) as unknown as FirestoreClientLike | null;
}

function hashUserKeyForDocId(userKey: string): string {
  const normalizedUser = userKey.trim().toLowerCase() || 'anonymous';
  return crypto.createHash('sha256').update(normalizedUser).digest('hex').slice(0, 32);
}

function makeFirestoreQuotaDocId(dateKey: string, userKey: string): string {
  return `${dateKey}_${hashUserKeyForDocId(userKey)}`;
}

function makeFirestoreCacheDocId(dateKey: string, userKey: string, imageHash: string): string {
  return `${dateKey}_${hashUserKeyForDocId(userKey)}_${imageHash.slice(0, 32)}`;
}

function isNotExpired(expiresAt: unknown, nowMs: number): boolean {
  if (expiresAt === undefined || expiresAt === null) return true;
  if (expiresAt instanceof Date) return expiresAt.getTime() > nowMs;
  if (
    typeof expiresAt === 'object' &&
    'toMillis' in expiresAt &&
    typeof (expiresAt as { toMillis?: unknown }).toMillis === 'function'
  ) {
    return (expiresAt as { toMillis: () => number }).toMillis() > nowMs;
  }
  if (typeof expiresAt === 'string') {
    const parsed = Date.parse(expiresAt);
    return Number.isFinite(parsed) ? parsed > nowMs : true;
  }
  return true;
}

async function runUpstashPipeline(
  config: { url: string; token: string },
  commands: Array<Array<string | number>>,
  fetchFn: typeof fetch
): Promise<Array<{ result?: unknown }> | null> {
  try {
    const res = await fetchFn(`${config.url}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.token}`,
        'Content-Type': 'application/json',
      },
      cache: 'no-store',
      body: JSON.stringify(commands),
    });
    if (!res.ok) return null;
    return (await res.json()) as Array<{ result?: unknown }>;
  } catch {
    return null;
  }
}

function makeSetKey(dateKey: string, userKey: string): string {
  const normalizedUser = userKey.trim().toLowerCase() || 'anonymous';
  return `fk:scan:fps:${dateKey}:${normalizedUser}`;
}

function makeImageCacheKey(dateKey: string, userKey: string, imageHash: string): string {
  const normalizedUser = userKey.trim().toLowerCase() || 'anonymous';
  return `fk:scan:img:${dateKey}:${normalizedUser}:${imageHash}`;
}

function pruneInMemoryCaches(dateKey: string): void {
  if (inMemoryReceiptSets.size > 2000) {
    const prefix = `fk:scan:fps:${dateKey}:`;
    for (const key of inMemoryReceiptSets.keys()) {
      if (!key.startsWith(prefix)) {
        inMemoryReceiptSets.delete(key);
      }
    }
  }
  if (inMemoryDraftCache.size > MAX_IN_MEMORY_DRAFTS) {
    for (const [key, entry] of inMemoryDraftCache.entries()) {
      if (entry.dateKey !== dateKey || inMemoryDraftCache.size > MAX_IN_MEMORY_DRAFTS) {
        inMemoryDraftCache.delete(key);
      }
    }
  }
}

export async function getCachedReceiptDraft(
  userKey: string,
  imageHash: string,
  opts?: {
    nowMs?: number;
    env?: Record<string, string | undefined>;
    fetchFn?: typeof fetch;
    firestore?: FirestoreClientLike | null;
  }
): Promise<ParsedReceiptDraft | null> {
  const env = opts?.env ?? process.env;
  const nowMs = opts?.nowMs ?? Date.now();
  const dateKey = getUtcDateKey(nowMs);
  const cacheKey = makeImageCacheKey(dateKey, userKey, imageHash);

  const firestore = resolveFirestoreClient(opts);
  if (firestore) {
    try {
      const docId = makeFirestoreCacheDocId(dateKey, userKey, imageHash);
      const snap = await firestore.collection(FRIDGE_SCAN_CACHE_COLLECTION).doc(docId).get();
      if (snap.exists) {
        const data = snap.data();
        if (
          data &&
          data.dateKey === dateKey &&
          isNotExpired(data.expiresAt, nowMs) &&
          typeof data.draftJson === 'string' &&
          data.draftJson
        ) {
          return JSON.parse(data.draftJson) as ParsedReceiptDraft;
        }
      }
    } catch {
      // Fall through to local in-memory cache on transient Firestore error
    }
  } else {
    const upstash = getUpstashRestConfig(env);
    if (upstash) {
      const res = await runUpstashPipeline(upstash, [['GET', cacheKey]], opts?.fetchFn ?? fetch);
      const raw = res?.[0]?.result;
      if (typeof raw === 'string' && raw) {
        try {
          return JSON.parse(raw) as ParsedReceiptDraft;
        } catch {
          // Ignore malformed cache entry
        }
      }
    }
  }

  const local = inMemoryDraftCache.get(cacheKey);
  if (local && local.dateKey === dateKey) {
    return local.draft;
  }
  return null;
}

/**
 * Checks how many unique receipts a user has scanned today without consuming a slot yet.
 */
export async function checkDailyReceiptScanQuota(
  userKey: string,
  opts?: {
    nowMs?: number;
    limit?: number;
    env?: Record<string, string | undefined>;
    fetchFn?: typeof fetch;
    firestore?: FirestoreClientLike | null;
  }
): Promise<ScanQuotaStatus> {
  const env = opts?.env ?? process.env;
  const limit = opts?.limit ?? parseDailyScanLimit(env.DAILY_RECEIPT_SCAN_LIMIT);
  const nowMs = opts?.nowMs ?? Date.now();
  const dateKey = getUtcDateKey(nowMs);
  const resetSeconds = secondsUntilNextUtcDay(nowMs);

  if (limit === 0) {
    return { allowed: true, limit: 0, used: 0, remaining: 0, resetSeconds: 0 };
  }

  const setKey = makeSetKey(dateKey, userKey);
  let used: number | null = null;

  const firestore = resolveFirestoreClient(opts);
  if (firestore) {
    try {
      const docId = makeFirestoreQuotaDocId(dateKey, userKey);
      const snap = await firestore.collection(FRIDGE_SCAN_QUOTAS_COLLECTION).doc(docId).get();
      if (!snap.exists) {
        used = 0;
      } else {
        const data = snap.data();
        if (
          data &&
          data.dateKey === dateKey &&
          isNotExpired(data.expiresAt, nowMs) &&
          Array.isArray(data.fingerprints)
        ) {
          used = data.fingerprints.length;
        } else {
          used = 0;
        }
      }
    } catch {
      used = null;
    }
  } else {
    const upstash = getUpstashRestConfig(env);
    if (upstash) {
      const res = await runUpstashPipeline(upstash, [['SCARD', setKey]], opts?.fetchFn ?? fetch);
      const parsed = Number(res?.[0]?.result);
      if (Number.isFinite(parsed) && parsed >= 0) {
        used = parsed;
      }
    }
  }

  if (used === null) {
    used = inMemoryReceiptSets.get(setKey)?.size ?? 0;
  }

  return {
    allowed: used < limit,
    limit,
    used,
    remaining: Math.max(0, limit - used),
    resetSeconds,
  };
}

/**
 * Read-only snapshot of a user's daily receipt scan quota and next UTC midnight reset time.
 * Never consumes a scan slot.
 */
export async function getReceiptScanQuotaStatus(
  uid: string,
  opts?: {
    nowMs?: number;
    limit?: number;
    env?: Record<string, string | undefined>;
    fetchFn?: typeof fetch;
    firestore?: FirestoreClientLike | null;
  }
): Promise<ReceiptScanQuotaInfo> {
  const nowMs = opts?.nowMs ?? Date.now();
  const status = await checkDailyReceiptScanQuota(uid, { ...opts, nowMs });
  return {
    limit: status.limit,
    used: status.used,
    remaining: status.remaining,
    resetAtUtc: getNextUtcMidnightIso(nowMs),
  };
}

/**
 * Records a successfully parsed receipt in the user's daily unique-receipt set and caches
 * the parsed draft under the image hash. Re-scanning the same receipt is idempotent
 * (deduplicated: true) and does not consume an additional daily scan slot.
 */
export async function recordParsedReceiptScan(
  userKey: string,
  imageHash: string,
  draft: ParsedReceiptDraft,
  opts?: {
    nowMs?: number;
    limit?: number;
    env?: Record<string, string | undefined>;
    fetchFn?: typeof fetch;
    firestore?: FirestoreClientLike | null;
  }
): Promise<RecordedScanResult> {
  const env = opts?.env ?? process.env;
  const limit = opts?.limit ?? parseDailyScanLimit(env.DAILY_RECEIPT_SCAN_LIMIT);
  const nowMs = opts?.nowMs ?? Date.now();
  const dateKey = getUtcDateKey(nowMs);
  const resetSeconds = secondsUntilNextUtcDay(nowMs);
  const ttlSeconds = resetSeconds + 60;
  const expiresAt = new Date(nowMs + ttlSeconds * 1000);

  const setKey = makeSetKey(dateKey, userKey);
  const cacheKey = makeImageCacheKey(dateKey, userKey, imageHash);
  const fingerprint = buildReceiptFingerprint(draft);

  pruneInMemoryCaches(dateKey);
  inMemoryDraftCache.set(cacheKey, { dateKey, draft });

  let added: number | null = null;
  let used: number | null = null;

  const firestore = resolveFirestoreClient(opts);
  if (firestore) {
    try {
      if (limit > 0) {
        const quotaDocId = makeFirestoreQuotaDocId(dateKey, userKey);
        const quotaRef = firestore.collection(FRIDGE_SCAN_QUOTAS_COLLECTION).doc(quotaDocId);

        const txResult = await firestore.runTransaction(async (tx) => {
          const snap = await tx.get(quotaRef);
          const existingData = snap.exists ? snap.data() : undefined;
          const existingFps: string[] =
            existingData &&
            existingData.dateKey === dateKey &&
            isNotExpired(existingData.expiresAt, nowMs) &&
            Array.isArray(existingData.fingerprints)
              ? existingData.fingerprints.filter((fp): fp is string => typeof fp === 'string')
              : [];

          const alreadyRecorded = existingFps.includes(fingerprint);
          const nextFps = alreadyRecorded ? existingFps : [...existingFps, fingerprint];

          tx.set(quotaRef, {
            dateKey,
            fingerprints: nextFps,
            expiresAt,
          });

          return {
            added: alreadyRecorded ? 0 : 1,
            used: nextFps.length,
          };
        });

        added = txResult.added;
        used = txResult.used;
      }

      const cacheDocId = makeFirestoreCacheDocId(dateKey, userKey, imageHash);
      await firestore
        .collection(FRIDGE_SCAN_CACHE_COLLECTION)
        .doc(cacheDocId)
        .set({
          dateKey,
          draftJson: JSON.stringify(draft),
          expiresAt,
        })
        .catch(() => {
          // Best-effort draft caching; quota write already succeeded
        });
    } catch {
      added = null;
      used = null;
    }
  } else {
    const upstash = getUpstashRestConfig(env);
    if (upstash) {
      const commands: Array<Array<string | number>> =
        limit > 0
          ? [
              ['SADD', setKey, fingerprint],
              ['EXPIRE', setKey, ttlSeconds],
              ['SCARD', setKey],
              ['SET', cacheKey, JSON.stringify(draft), 'EX', ttlSeconds],
            ]
          : [['SET', cacheKey, JSON.stringify(draft), 'EX', ttlSeconds]];
      const res = await runUpstashPipeline(upstash, commands, opts?.fetchFn ?? fetch);
      if (limit > 0) {
        const saddRes = Number(res?.[0]?.result);
        const scardRes = Number(res?.[2]?.result);
        if (Number.isFinite(saddRes) && Number.isFinite(scardRes)) {
          added = saddRes;
          used = scardRes;
        }
      }
    }
  }

  if (limit === 0) {
    return {
      allowed: true,
      limit: 0,
      used: 0,
      remaining: 0,
      resetSeconds: 0,
      deduplicated: false,
    };
  }

  // Always keep local set in sync as fallback
  let localSet = inMemoryReceiptSets.get(setKey);
  if (!localSet) {
    localSet = new Set<string>();
    inMemoryReceiptSets.set(setKey, localSet);
  }
  const existedLocally = localSet.has(fingerprint);
  localSet.add(fingerprint);

  if (added === null || used === null) {
    added = existedLocally ? 0 : 1;
    used = localSet.size;
  }

  return {
    allowed: used <= limit,
    limit,
    used,
    remaining: Math.max(0, limit - used),
    resetSeconds,
    deduplicated: added === 0,
  };
}

export function resetInMemoryQuotaForTests(): void {
  inMemoryReceiptSets.clear();
  inMemoryDraftCache.clear();
}
