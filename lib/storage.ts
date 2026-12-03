import type { FridgeKeeperState } from './types';
import {
  createEmptyState,
  exportInventoryToCsv,
  exportStateToJson,
  parseImportedCsvItems,
  parseImportedJsonState as parseRawImportedJsonState,
} from './inventory-logic';
import { MAX_USAGE_LOG_ENTRIES, normalizeUsageLog } from './merge';

const LEGACY_STORAGE_KEY = 'fridgekeeper_state_v1';
const LEGACY_CORRUPT_BACKUP_KEY = 'fridgekeeper_state_corrupt_backup_v1';
const USER_STORAGE_PREFIX = 'fridgekeeper_state_v2:';
const USER_CORRUPT_BACKUP_PREFIX = 'fridgekeeper_state_corrupt_backup_v2:';

export { exportInventoryToCsv, exportStateToJson, parseImportedCsvItems };

export interface LoadStateResult {
  state: FridgeKeeperState;
  corruptBackedUp: boolean;
}

export interface StoredSyncEnvelope {
  current: FridgeKeeperState;
  syncedBase: FridgeKeeperState | null;
  version: number;
}

export interface LoadUserSyncEnvelopeResult {
  envelope: StoredSyncEnvelope | null;
  hadCorruptData: boolean;
}

export function getUserSyncStorageKey(uid: string): string {
  return `${USER_STORAGE_PREFIX}${uid.trim()}`;
}

function getUserCorruptBackupKey(uid: string): string {
  return `${USER_CORRUPT_BACKUP_PREFIX}${uid.trim()}`;
}

export function hasKitchenUserData(state: FridgeKeeperState): boolean {
  return (
    state.items.length > 0 ||
    state.receipts.length > 0 ||
    state.manualShoppingList.length > 0 ||
    state.usageLog.length > 0
  );
}

function normalizeStateForStorage(state: FridgeKeeperState): FridgeKeeperState {
  if (state.usageLog.length <= MAX_USAGE_LOG_ENTRIES) {
    return state;
  }
  return {
    ...state,
    usageLog: normalizeUsageLog(state.usageLog, MAX_USAGE_LOG_ENTRIES),
  };
}

export function parseImportedJsonState(
  raw: string
):
  | { ok: true; state: FridgeKeeperState }
  | { ok: false; error: string; errorCode: 'INVALID_JSON' | 'INVALID_JSON_SHAPE' } {
  const parsed = parseRawImportedJsonState(raw);
  if (!parsed.ok) return parsed;
  if (parsed.state.usageLog.length > MAX_USAGE_LOG_ENTRIES) {
    return {
      ok: true,
      state: {
        ...parsed.state,
        usageLog: normalizeUsageLog(parsed.state.usageLog, MAX_USAGE_LOG_ENTRIES),
      },
    };
  }
  return parsed;
}

function parseStateObject(value: unknown): FridgeKeeperState | null {
  if (!value || typeof value !== 'object') return null;
  const parsed = parseImportedJsonState(JSON.stringify(value));
  return parsed.ok ? parsed.state : null;
}

export function loadFridgeKeeperState(): LoadStateResult {
  if (typeof window === 'undefined') {
    return { state: createEmptyState(), corruptBackedUp: false };
  }
  try {
    const raw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) {
      return { state: createEmptyState(), corruptBackedUp: false };
    }
    const parsed = parseImportedJsonState(raw);
    if (parsed.ok) {
      return { state: parsed.state, corruptBackedUp: false };
    }
    // Preserve unreadable data under a backup key instead of silently overwriting it
    try {
      window.localStorage.setItem(LEGACY_CORRUPT_BACKUP_KEY, raw);
    } catch {
      // Best-effort backup if quota is full
    }
    return { state: createEmptyState(), corruptBackedUp: true };
  } catch {
    return { state: createEmptyState(), corruptBackedUp: false };
  }
}

export function saveFridgeKeeperState(state: FridgeKeeperState): boolean {
  if (typeof window === 'undefined') return true;
  try {
    window.localStorage.setItem(
      LEGACY_STORAGE_KEY,
      JSON.stringify(normalizeStateForStorage(state))
    );
    return true;
  } catch {
    return false;
  }
}

export function loadUserSyncEnvelope(uid: string): LoadUserSyncEnvelopeResult {
  const cleanUid = uid.trim();
  if (typeof window === 'undefined' || !cleanUid) {
    return { envelope: null, hadCorruptData: false };
  }
  try {
    const raw = window.localStorage.getItem(getUserSyncStorageKey(cleanUid));
    if (!raw) {
      return { envelope: null, hadCorruptData: false };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      backupCorruptUserEnvelope(cleanUid, raw);
      return { envelope: null, hadCorruptData: true };
    }

    if (!parsed || typeof parsed !== 'object') {
      backupCorruptUserEnvelope(cleanUid, raw);
      return { envelope: null, hadCorruptData: true };
    }

    const record = parsed as Record<string, unknown>;
    const version = record.version;
    if (typeof version !== 'number' || !Number.isInteger(version) || version < 0) {
      backupCorruptUserEnvelope(cleanUid, raw);
      return { envelope: null, hadCorruptData: true };
    }

    const current = parseStateObject(record.current);
    if (!current) {
      backupCorruptUserEnvelope(cleanUid, raw);
      return { envelope: null, hadCorruptData: true };
    }

    let syncedBase: FridgeKeeperState | null = null;
    if (record.syncedBase !== null && record.syncedBase !== undefined) {
      const parsedBase = parseStateObject(record.syncedBase);
      if (!parsedBase) {
        backupCorruptUserEnvelope(cleanUid, raw);
        return { envelope: null, hadCorruptData: true };
      }
      syncedBase = parsedBase;
    }

    return {
      envelope: {
        current,
        syncedBase,
        version,
      },
      hadCorruptData: false,
    };
  } catch {
    return { envelope: null, hadCorruptData: false };
  }
}

function backupCorruptUserEnvelope(cleanUid: string, raw: string): void {
  try {
    window.localStorage.setItem(getUserCorruptBackupKey(cleanUid), raw);
  } catch {
    // Best-effort backup if quota is full
  }
}

export function saveUserSyncEnvelope(uid: string, envelope: StoredSyncEnvelope): boolean {
  const cleanUid = uid.trim();
  if (!cleanUid) return false;
  if (typeof window === 'undefined') return true;
  try {
    const safeVersion =
      typeof envelope.version === 'number' &&
      Number.isInteger(envelope.version) &&
      envelope.version >= 0
        ? envelope.version
        : 0;
    const payload: StoredSyncEnvelope = {
      current: normalizeStateForStorage(envelope.current),
      syncedBase: envelope.syncedBase ? normalizeStateForStorage(envelope.syncedBase) : null,
      version: safeVersion,
    };
    window.localStorage.setItem(getUserSyncStorageKey(cleanUid), JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function clearUserSyncEnvelope(uid: string): void {
  const cleanUid = uid.trim();
  if (typeof window === 'undefined' || !cleanUid) return;
  try {
    window.localStorage.removeItem(getUserSyncStorageKey(cleanUid));
    window.localStorage.removeItem(getUserCorruptBackupKey(cleanUid));
  } catch {
    // Best-effort cleanup
  }
}

export function loadLegacyLocalState(): FridgeKeeperState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = parseImportedJsonState(raw);
    if (!parsed.ok) return null;
    return hasKitchenUserData(parsed.state) ? parsed.state : null;
  } catch {
    return null;
  }
}

export function clearLegacyLocalState(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // Best-effort cleanup
  }
}
