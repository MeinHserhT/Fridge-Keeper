export const DEFAULT_DAILY_SCAN_LIMIT = 10;

export interface ScanQuotaResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetSeconds: number;
}

const inMemoryDailyCounts = new Map<string, number>();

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

async function incrementUpstashCounter(
  config: { url: string; token: string },
  key: string,
  ttlSeconds: number,
  fetchFn: typeof fetch
): Promise<number | null> {
  try {
    const res = await fetchFn(`${config.url}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.token}`,
        'Content-Type': 'application/json',
      },
      cache: 'no-store',
      body: JSON.stringify([
        ['INCR', key],
        ['EXPIRE', key, ttlSeconds],
      ]),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Array<{ result?: unknown }>;
    const count = Number(data?.[0]?.result);
    return Number.isFinite(count) ? count : null;
  } catch {
    return null;
  }
}

function incrementInMemoryCounter(key: string, dateKey: string): number {
  if (inMemoryDailyCounts.size > 2000) {
    const prefix = `fk:scan:${dateKey}:`;
    for (const existingKey of inMemoryDailyCounts.keys()) {
      if (!existingKey.startsWith(prefix)) {
        inMemoryDailyCounts.delete(existingKey);
      }
    }
  }
  const next = (inMemoryDailyCounts.get(key) ?? 0) + 1;
  inMemoryDailyCounts.set(key, next);
  return next;
}

/**
 * Consumes one daily receipt scan slot for a signed-in user.
 * Uses Upstash Redis REST when configured, otherwise falls back to an in-memory per-instance counter.
 */
export async function consumeDailyReceiptScanQuota(
  userKey: string,
  opts?: {
    nowMs?: number;
    limit?: number;
    env?: Record<string, string | undefined>;
    fetchFn?: typeof fetch;
  }
): Promise<ScanQuotaResult> {
  const env = opts?.env ?? process.env;
  const limit = opts?.limit ?? parseDailyScanLimit(env.DAILY_RECEIPT_SCAN_LIMIT);
  if (limit === 0) {
    return { allowed: true, limit: 0, remaining: 0, resetSeconds: 0 };
  }

  const nowMs = opts?.nowMs ?? Date.now();
  const dateKey = getUtcDateKey(nowMs);
  const resetSeconds = secondsUntilNextUtcDay(nowMs);
  const normalizedUser = userKey.trim().toLowerCase() || 'anonymous';
  const counterKey = `fk:scan:${dateKey}:${normalizedUser}`;

  let count: number | null = null;
  const upstash = getUpstashRestConfig(env);
  if (upstash) {
    count = await incrementUpstashCounter(
      upstash,
      counterKey,
      resetSeconds + 60,
      opts?.fetchFn ?? fetch
    );
  }
  if (count === null) {
    count = incrementInMemoryCounter(counterKey, dateKey);
  }

  return {
    allowed: count <= limit,
    limit,
    remaining: Math.max(0, limit - count),
    resetSeconds,
  };
}

export function resetInMemoryQuotaForTests(): void {
  inMemoryDailyCounts.clear();
}
