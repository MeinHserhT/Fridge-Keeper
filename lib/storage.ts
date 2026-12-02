import type { FridgeKeeperState } from './types';
import { createEmptyState, parseImportedJsonState } from './inventory-logic';

const STORAGE_KEY = 'fridgekeeper_state_v1';
const CORRUPT_BACKUP_KEY = 'fridgekeeper_state_corrupt_backup_v1';

export interface LoadStateResult {
  state: FridgeKeeperState;
  corruptBackedUp: boolean;
}

export function loadFridgeKeeperState(): LoadStateResult {
  if (typeof window === 'undefined') {
    return { state: createEmptyState(), corruptBackedUp: false };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { state: createEmptyState(), corruptBackedUp: false };
    }
    const parsed = parseImportedJsonState(raw);
    if (parsed.ok) {
      return { state: parsed.state, corruptBackedUp: false };
    }
    // Preserve unreadable data under a backup key instead of silently overwriting it
    try {
      window.localStorage.setItem(CORRUPT_BACKUP_KEY, raw);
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
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
