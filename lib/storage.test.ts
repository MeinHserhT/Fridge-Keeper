import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyState } from './inventory-logic';
import { MAX_USAGE_LOG_ENTRIES } from './merge';
import {
  clearLegacyLocalState,
  clearUserSyncEnvelope,
  getUserSyncStorageKey,
  loadFridgeKeeperState,
  loadLegacyLocalState,
  loadUserSyncEnvelope,
  parseImportedJsonState,
  saveFridgeKeeperState,
  saveUserSyncEnvelope,
  type StoredSyncEnvelope,
} from './storage';
import type { FridgeKeeperState, InventoryItem, UsageLogEntry } from './types';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function withMockWindow(fn: (storage: Storage) => void): void {
  const g = globalThis as unknown as { window?: unknown };
  const hadWindow = 'window' in g;
  const previousWindow = g.window;
  const storage = createMemoryStorage();
  g.window = { localStorage: storage };
  try {
    fn(storage);
  } finally {
    if (hadWindow) {
      g.window = previousWindow;
    } else {
      delete g.window;
    }
  }
}

function makeSampleItem(id: string, name: string): InventoryItem {
  return {
    id,
    originalName: name,
    englishName: name,
    detectedLanguage: 'en',
    quantity: 2,
    initialQuantity: 2,
    unit: 'pcs',
    unitPrice: 5,
    lineTotal: 10,
    currency: 'MYR',
    location: 'FRIDGE',
    shelfZone: 'fridge_top',
    category: 'dairy',
    iconKey: 'milk',
    emoji: '🥛',
    purchaseDate: '2026-12-01',
    shelfLifeDays: 7,
    addedAt: '2026-12-01T08:00:00.000Z',
  };
}

function makeStateWithItem(id: string, name: string): FridgeKeeperState {
  const state = createEmptyState();
  state.items = [makeSampleItem(id, name)];
  return state;
}

test('per-uid sync envelopes are strictly isolated and cleared cleanly on sign-out', () => {
  withMockWindow((storage) => {
    const envAlice: StoredSyncEnvelope = {
      current: makeStateWithItem('a-1', 'Alice Milk'),
      syncedBase: makeStateWithItem('a-1', 'Alice Milk'),
      version: 3,
    };
    const envBob: StoredSyncEnvelope = {
      current: makeStateWithItem('b-1', 'Bob Eggs'),
      syncedBase: null,
      version: 1,
    };

    assert.equal(saveUserSyncEnvelope('uid-alice', envAlice), true);
    assert.equal(saveUserSyncEnvelope('uid-bob', envBob), true);
    assert.equal(getUserSyncStorageKey('uid-alice'), 'fridgekeeper_state_v2:uid-alice');
    assert.ok(storage.getItem('fridgekeeper_state_v2:uid-alice'));
    assert.ok(storage.getItem('fridgekeeper_state_v2:uid-bob'));

    const loadedAlice = loadUserSyncEnvelope('uid-alice');
    assert.equal(loadedAlice.hadCorruptData, false);
    assert.equal(loadedAlice.envelope?.version, 3);
    assert.equal(loadedAlice.envelope?.current.items[0].englishName, 'Alice Milk');
    assert.equal(loadedAlice.envelope?.syncedBase?.items[0].englishName, 'Alice Milk');

    const loadedBob = loadUserSyncEnvelope('uid-bob');
    assert.equal(loadedBob.hadCorruptData, false);
    assert.equal(loadedBob.envelope?.version, 1);
    assert.equal(loadedBob.envelope?.current.items[0].englishName, 'Bob Eggs');
    assert.equal(loadedBob.envelope?.syncedBase, null);

    // Unknown user sees nothing
    const loadedCharlie = loadUserSyncEnvelope('uid-charlie');
    assert.equal(loadedCharlie.hadCorruptData, false);
    assert.equal(loadedCharlie.envelope, null);

    // Clearing Alice removes only Alice's envelope (Bob remains untouched)
    clearUserSyncEnvelope('uid-alice');
    assert.equal(loadUserSyncEnvelope('uid-alice').envelope, null);
    assert.equal(
      loadUserSyncEnvelope('uid-bob').envelope?.current.items[0].englishName,
      'Bob Eggs'
    );
  });
});

test('corrupt user sync envelope is backed up per uid and cleared on sign-out', () => {
  withMockWindow((storage) => {
    storage.setItem('fridgekeeper_state_v2:uid-alice', '{broken-json');

    const loaded = loadUserSyncEnvelope('uid-alice');
    assert.equal(loaded.envelope, null);
    assert.equal(loaded.hadCorruptData, true);
    assert.equal(
      storage.getItem('fridgekeeper_state_corrupt_backup_v2:uid-alice'),
      '{broken-json'
    );

    // Invalid version shape is also flagged as corrupt
    storage.setItem(
      'fridgekeeper_state_v2:uid-bob',
      JSON.stringify({ current: createEmptyState(), syncedBase: null, version: -1 })
    );
    const loadedBob = loadUserSyncEnvelope('uid-bob');
    assert.equal(loadedBob.envelope, null);
    assert.equal(loadedBob.hadCorruptData, true);
    assert.ok(storage.getItem('fridgekeeper_state_corrupt_backup_v2:uid-bob'));

    // Sign-out clears both primary key and corrupt backup for that uid
    clearUserSyncEnvelope('uid-alice');
    assert.equal(storage.getItem('fridgekeeper_state_v2:uid-alice'), null);
    assert.equal(storage.getItem('fridgekeeper_state_corrupt_backup_v2:uid-alice'), null);
    assert.ok(storage.getItem('fridgekeeper_state_corrupt_backup_v2:uid-bob'));
  });
});

test('legacy unscoped state detection ignores empty state, reads non-empty data, and clears cleanly', () => {
  withMockWindow((storage) => {
    // Missing legacy key
    assert.equal(loadLegacyLocalState(), null);

    // Empty legacy state (no items/receipts/shopping/usageLog) returns null
    saveFridgeKeeperState(createEmptyState());
    assert.equal(loadLegacyLocalState(), null);

    // Non-empty legacy state is detected
    const legacyState = makeStateWithItem('legacy-1', 'Legacy Butter');
    saveFridgeKeeperState(legacyState);

    const detected = loadLegacyLocalState();
    assert.ok(detected);
    assert.equal(detected.items[0].englishName, 'Legacy Butter');

    // Legacy loadFridgeKeeperState still works and backs up corrupt v1 payloads
    const directLoad = loadFridgeKeeperState();
    assert.equal(directLoad.corruptBackedUp, false);
    assert.equal(directLoad.state.items[0].englishName, 'Legacy Butter');

    // Save a v2 envelope too and make sure clearing legacy leaves v2 untouched
    saveUserSyncEnvelope('uid-alice', {
      current: makeStateWithItem('a-1', 'Alice Item'),
      syncedBase: null,
      version: 1,
    });
    clearLegacyLocalState();
    assert.equal(loadLegacyLocalState(), null);
    assert.equal(storage.getItem('fridgekeeper_state_v1'), null);
    assert.equal(
      loadUserSyncEnvelope('uid-alice').envelope?.current.items[0].englishName,
      'Alice Item'
    );

    // Corrupt v1 backup behavior remains intact
    storage.setItem('fridgekeeper_state_v1', 'not valid json');
    const corruptResult = loadFridgeKeeperState();
    assert.equal(corruptResult.corruptBackedUp, true);
    assert.equal(
      storage.getItem('fridgekeeper_state_corrupt_backup_v1'),
      'not valid json'
    );
  });
});

test('parseImportedJsonState and saveUserSyncEnvelope cap usageLog at 1000 newest entries', () => {
  const startMs = Date.UTC(2026, 0, 1, 0, 0, 0);
  const usageLog: UsageLogEntry[] = [];
  // Newest-first order matching FridgeKeeper's usageLog convention
  for (let i = 1199; i >= 0; i--) {
    const iso = new Date(startMs + i * 60_000).toISOString();
    usageLog.push({
      id: `log-${i}`,
      itemId: 'item-1',
      itemName: 'Milk',
      amountUsed: 1,
      unit: 'pcs',
      date: iso.slice(0, 10),
      timestamp: iso,
    });
  }

  const rawState: FridgeKeeperState = {
    ...createEmptyState(),
    usageLog,
  };

  const parsed = parseImportedJsonState(JSON.stringify(rawState));
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.state.usageLog.length, MAX_USAGE_LOG_ENTRIES);
    assert.equal(parsed.state.usageLog[0].id, 'log-1199');
    assert.equal(parsed.state.usageLog[999].id, 'log-200');
  }

  withMockWindow(() => {
    assert.equal(
      saveUserSyncEnvelope('uid-alice', {
        current: rawState,
        syncedBase: rawState,
        version: 2,
      }),
      true
    );
    const loaded = loadUserSyncEnvelope('uid-alice');
    assert.equal(loaded.hadCorruptData, false);
    assert.equal(loaded.envelope?.current.usageLog.length, MAX_USAGE_LOG_ENTRIES);
    assert.equal(loaded.envelope?.syncedBase?.usageLog.length, MAX_USAGE_LOG_ENTRIES);
    assert.equal(loaded.envelope?.current.usageLog[0].id, 'log-1199');
  });
});
