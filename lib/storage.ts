import type { FridgeKeeperState } from './types';
import { createSeedState } from './seed-data';
import { parseImportedJsonState } from './inventory-logic';

const STORAGE_KEY = 'fridgekeeper_state_v1';

export function loadFridgeKeeperState(): FridgeKeeperState {
  if (typeof window === 'undefined') {
    return createSeedState();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedState();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = parseImportedJsonState(raw);
    if (parsed.ok) {
      return parsed.state;
    }
    const seed = createSeedState();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
    return seed;
  } catch {
    return createSeedState();
  }
}

export function saveFridgeKeeperState(state: FridgeKeeperState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}
