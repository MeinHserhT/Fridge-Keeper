import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyState } from './inventory-logic';
import { MAX_USAGE_LOG_ENTRIES, mergeKitchenState } from './merge';
import type {
  FridgeKeeperState,
  InventoryItem,
  ManualShoppingItem,
  ReceiptRecord,
  UsageLogEntry,
} from './types';

function makeItem(overrides: Partial<InventoryItem> = {}): InventoryItem {
  return {
    id: 'item-1',
    originalName: 'FARM FRESH MILK',
    englishName: 'Fresh Milk',
    vietnameseName: 'Sữa tươi',
    detectedLanguage: 'en',
    quantity: 2,
    initialQuantity: 2,
    unit: 'L',
    unitPrice: 8.5,
    lineTotal: 17,
    currency: 'MYR',
    location: 'FRIDGE',
    shelfZone: 'fridge_top',
    category: 'dairy',
    iconKey: 'milk',
    emoji: '🥛',
    purchaseDate: '2026-12-01',
    shelfLifeDays: 7,
    storeName: 'Jaya Grocer',
    addedAt: '2026-12-01T08:00:00.000Z',
    ...overrides,
  };
}

function makeReceipt(overrides: Partial<ReceiptRecord> = {}): ReceiptRecord {
  return {
    id: 'rcp-1',
    storeName: 'Jaya Grocer',
    purchaseDate: '2026-12-01',
    currency: 'MYR',
    receiptTotal: 25.5,
    itemsSum: 25.5,
    detectedLanguage: 'en',
    itemCount: 1,
    items: [
      {
        originalName: 'FARM FRESH MILK',
        englishName: 'Fresh Milk',
        quantity: 2,
        unit: 'L',
        unitPrice: 8.5,
        lineTotal: 17,
        category: 'dairy',
        location: 'FRIDGE',
      },
    ],
    createdAt: '2026-12-01T08:00:00.000Z',
    ...overrides,
  };
}

function makeUsage(overrides: Partial<UsageLogEntry> = {}): UsageLogEntry {
  return {
    id: 'use-1',
    itemId: 'item-1',
    itemName: 'Fresh Milk',
    amountUsed: 0.25,
    unit: 'L',
    date: '2026-12-01',
    timestamp: '2026-12-01T09:00:00.000Z',
    ...overrides,
  };
}

function makeManual(overrides: Partial<ManualShoppingItem> = {}): ManualShoppingItem {
  return {
    id: 'man-1',
    name: 'Dish Soap',
    quantityLabel: '1 bottle',
    checked: false,
    ...overrides,
  };
}

function makeState(overrides: Partial<FridgeKeeperState> = {}): FridgeKeeperState {
  return {
    ...createEmptyState(),
    ...overrides,
  };
}

test('scenario 1: concurrent quantity deltas merge cleanly, avoid float drift, and clamp at 0', () => {
  const milkBase = makeItem({ id: 'milk', quantity: 3, initialQuantity: 3, unit: 'pcs' });
  const chickenBase = makeItem({
    id: 'chicken',
    englishName: 'Chicken Breast',
    quantity: 1,
    initialQuantity: 1,
    unit: 'kg',
    category: 'meat',
    shelfZone: 'fridge_mid',
  });
  const eggsBase = makeItem({
    id: 'eggs',
    englishName: 'Eggs',
    quantity: 2,
    initialQuantity: 6,
    unit: 'pcs',
    category: 'eggs',
    shelfZone: 'fridge_door',
  });
  const cheeseBase = makeItem({
    id: 'cheese',
    englishName: 'Cheddar',
    quantity: 1,
    initialQuantity: 1,
    unit: 'pack',
    location: 'FRIDGE',
    shelfZone: 'fridge_mid',
  });

  const base = makeState({ items: [milkBase, chickenBase, eggsBase, cheeseBase] });

  // Phone: milk -1, chicken -0.2kg, eggs -2, cheese shelfZone moved to fridge_door
  const local = makeState({
    items: [
      { ...milkBase, quantity: 2 },
      { ...chickenBase, quantity: 0.8 },
      { ...eggsBase, quantity: 0 },
      { ...cheeseBase, shelfZone: 'fridge_door' },
    ],
  });

  // Laptop: milk +2 (restocked to 5), chicken -0.1kg, eggs -2, cheese moved to FREEZER
  const remote = makeState({
    items: [
      { ...milkBase, quantity: 5, initialQuantity: 5 },
      { ...chickenBase, quantity: 0.9 },
      { ...eggsBase, quantity: 0 },
      { ...cheeseBase, location: 'FREEZER', shelfZone: 'freezer' },
    ],
  });

  const merged = mergeKitchenState(base, local, remote);

  const mergedMilk = merged.items.find((i) => i.id === 'milk')!;
  assert.equal(mergedMilk.quantity, 4);
  assert.equal(mergedMilk.initialQuantity, 5);

  const mergedChicken = merged.items.find((i) => i.id === 'chicken')!;
  assert.equal(mergedChicken.quantity, 0.7);

  const mergedEggs = merged.items.find((i) => i.id === 'eggs')!;
  assert.equal(mergedEggs.quantity, 0);

  const mergedCheese = merged.items.find((i) => i.id === 'cheese')!;
  assert.equal(mergedCheese.location, 'FREEZER');
  assert.equal(mergedCheese.shelfZone, 'freezer');

  // Verify floating point addition 0.1 + 0.2 rounds to 0.3 exactly
  const oilBase = makeItem({ id: 'oil', quantity: 0, initialQuantity: 1, unit: 'L' });
  const floatMerge = mergeKitchenState(
    makeState({ items: [oilBase] }),
    makeState({ items: [{ ...oilBase, quantity: 0.1 }] }),
    makeState({ items: [{ ...oilBase, quantity: 0.2 }] })
  );
  assert.equal(floatMerge.items[0].quantity, 0.3);
});

test('scenario 2: edit wins over delete in both directions while untouched deletes succeed', () => {
  const itemLocalEdited = makeItem({ id: 'i-local-edit', englishName: 'Milk', quantity: 2 });
  const itemRemoteEdited = makeItem({ id: 'i-remote-edit', englishName: 'Bread', quantity: 1 });
  const itemRemoteDeleted = makeItem({ id: 'i-del-remote', englishName: 'Old Yogurt', quantity: 1 });
  const itemLocalDeleted = makeItem({ id: 'i-del-local', englishName: 'Old Juice', quantity: 1 });

  const rcpLocalEdited = makeReceipt({ id: 'r-local-edit', storeName: 'AEON' });
  const rcpDeleted = makeReceipt({ id: 'r-del', storeName: 'Lotus' });

  const shopRemoteEdited = makeManual({ id: 'm-remote-edit', name: 'Soap', checked: false });
  const shopDeleted = makeManual({ id: 'm-del', name: 'Paper Towel', checked: false });

  const base = makeState({
    items: [itemLocalEdited, itemRemoteEdited, itemRemoteDeleted, itemLocalDeleted],
    receipts: [rcpLocalEdited, rcpDeleted],
    manualShoppingList: [shopRemoteEdited, shopDeleted],
    checkedAutoShoppingIds: ['auto-keep', 'auto-uncheck-local', 'auto-uncheck-remote'],
  });

  // Local edits i-local-edit and r-local-edit, deletes i-remote-edit, i-del-local, m-remote-edit, m-del
  const local = makeState({
    items: [
      { ...itemLocalEdited, englishName: 'Organic Milk' },
      { ...itemRemoteDeleted }, // untouched
    ],
    receipts: [
      { ...rcpLocalEdited, storeName: 'AEON Big' },
      { ...rcpDeleted }, // untouched
    ],
    manualShoppingList: [],
    checkedAutoShoppingIds: ['auto-keep', 'auto-uncheck-remote', 'auto-new-local'],
  });

  // Remote deletes i-local-edit, i-del-remote, r-local-edit, r-del; edits i-remote-edit and m-remote-edit
  const remote = makeState({
    items: [
      { ...itemRemoteEdited, quantity: 3 },
      { ...itemLocalDeleted }, // untouched
    ],
    receipts: [],
    manualShoppingList: [
      { ...shopRemoteEdited, checked: true },
      { ...shopDeleted }, // untouched
    ],
    checkedAutoShoppingIds: ['auto-keep', 'auto-uncheck-local', 'auto-new-remote'],
  });

  const merged = mergeKitchenState(base, local, remote);

  // Items: edited survive, untouched deletes honored
  assert.deepEqual(
    merged.items.map((i) => i.id),
    ['i-local-edit', 'i-remote-edit']
  );
  assert.equal(merged.items[0].englishName, 'Organic Milk');
  assert.equal(merged.items[1].quantity, 3);

  // Receipts: edited survives, untouched deleted
  assert.deepEqual(
    merged.receipts.map((r) => r.id),
    ['r-local-edit']
  );
  assert.equal(merged.receipts[0].storeName, 'AEON Big');

  // Manual shopping list: edited survives, untouched deleted
  assert.deepEqual(
    merged.manualShoppingList.map((m) => m.id),
    ['m-remote-edit']
  );
  assert.equal(merged.manualShoppingList[0].checked, true);

  // Checked auto shopping ids: removals on either side honored, additions from both kept
  assert.deepEqual(merged.checkedAutoShoppingIds, [
    'auto-keep',
    'auto-new-local',
    'auto-new-remote',
  ]);
});

test('scenario 3: offline additions on both devices merge without data loss', () => {
  const sharedItem = makeItem({ id: 'shared-1', quantity: 2 });
  const base = makeState({ items: [sharedItem] });

  const localItem = makeItem({ id: 'local-new', englishName: 'Bananas' });
  const remoteItem = makeItem({ id: 'remote-new', englishName: 'Apples' });

  const localReceipt = makeReceipt({
    id: 'rcp-local',
    storeName: 'Village Grocer',
    createdAt: '2026-12-02T10:00:00.000Z',
  });
  const remoteReceipt = makeReceipt({
    id: 'rcp-remote',
    storeName: 'NSK',
    createdAt: '2026-12-02T12:00:00.000Z',
  });

  const localShop = makeManual({ id: 'shop-local', name: 'Coffee Beans' });
  const remoteShop = makeManual({ id: 'shop-remote', name: 'Olive Oil' });

  const localUsage = makeUsage({
    id: 'use-local',
    timestamp: '2026-12-02T10:30:00.000Z',
  });
  const remoteUsage = makeUsage({
    id: 'use-remote',
    timestamp: '2026-12-02T11:30:00.000Z',
  });

  const local = makeState({
    items: [localItem, sharedItem],
    receipts: [localReceipt],
    manualShoppingList: [localShop],
    usageLog: [localUsage],
  });

  const remote = makeState({
    items: [remoteItem, sharedItem],
    receipts: [remoteReceipt],
    manualShoppingList: [remoteShop],
    usageLog: [remoteUsage],
  });

  const merged = mergeKitchenState(base, local, remote);

  assert.deepEqual(
    merged.items.map((i) => i.id),
    ['local-new', 'shared-1', 'remote-new']
  );
  // Newest receipt first
  assert.deepEqual(
    merged.receipts.map((r) => r.id),
    ['rcp-remote', 'rcp-local']
  );
  assert.deepEqual(
    merged.manualShoppingList.map((m) => m.id),
    ['shop-local', 'shop-remote']
  );
  // Newest usage log entry first
  assert.deepEqual(
    merged.usageLog.map((u) => u.id),
    ['use-remote', 'use-local']
  );
});

test('scenario 4: first-time sync (base === null) safely unions local and remote states', () => {
  const localOnly = makeItem({ id: 'only-local', englishName: 'Tofu' });
  const remoteOnly = makeItem({ id: 'only-remote', englishName: 'Salmon' });
  const clashLocalOlder = makeItem({
    id: 'clash-newer-remote',
    englishName: 'Old Local Name',
    addedAt: '2026-12-01T08:00:00.000Z',
  });
  const clashRemoteNewer = makeItem({
    id: 'clash-newer-remote',
    englishName: 'New Remote Name',
    addedAt: '2026-12-02T08:00:00.000Z',
  });
  const clashTieLocal = makeItem({
    id: 'clash-tie',
    englishName: 'Local Tie Winner',
    addedAt: '2026-12-01T08:00:00.000Z',
  });
  const clashTieRemote = makeItem({
    id: 'clash-tie',
    englishName: 'Remote Tie Loser',
    addedAt: '2026-12-01T08:00:00.000Z',
  });

  const local = makeState({
    items: [localOnly, clashLocalOlder, clashTieLocal],
    receipts: [makeReceipt({ id: 'r-1', createdAt: '2026-12-01T08:00:00.000Z' })],
    manualShoppingList: [makeManual({ id: 'm-1', name: 'Salt' })],
    checkedAutoShoppingIds: ['a-1'],
    usageLog: [makeUsage({ id: 'u-1', timestamp: '2026-12-01T09:00:00.000Z' })],
    settings: {
      iconStyle: 'emoji',
      defaultCurrency: 'VND',
      shelfLifeOverrides: { dairy: 5, meat: 4 },
    },
  });

  const remote = makeState({
    items: [remoteOnly, clashRemoteNewer, clashTieRemote],
    receipts: [makeReceipt({ id: 'r-2', createdAt: '2026-12-02T08:00:00.000Z' })],
    manualShoppingList: [makeManual({ id: 'm-2', name: 'Pepper' })],
    checkedAutoShoppingIds: ['a-1', 'a-2'],
    usageLog: [
      makeUsage({ id: 'u-1', timestamp: '2026-12-01T09:00:00.000Z' }),
      makeUsage({ id: 'u-2', timestamp: '2026-12-02T09:00:00.000Z' }),
    ],
    settings: {
      iconStyle: 'illustrated',
      defaultCurrency: 'MYR',
      shelfLifeOverrides: { dairy: 9, produce: 4 },
    },
  });

  const merged = mergeKitchenState(null, local, remote);

  assert.equal(merged.items.length, 4);
  assert.equal(
    merged.items.find((i) => i.id === 'clash-newer-remote')?.englishName,
    'New Remote Name'
  );
  assert.equal(
    merged.items.find((i) => i.id === 'clash-tie')?.englishName,
    'Local Tie Winner'
  );
  assert.ok(merged.items.some((i) => i.id === 'only-local'));
  assert.ok(merged.items.some((i) => i.id === 'only-remote'));

  assert.deepEqual(
    merged.receipts.map((r) => r.id),
    ['r-2', 'r-1']
  );
  assert.deepEqual(
    merged.manualShoppingList.map((m) => m.id),
    ['m-1', 'm-2']
  );
  assert.deepEqual(merged.checkedAutoShoppingIds, ['a-1', 'a-2']);
  assert.deepEqual(
    merged.usageLog.map((u) => u.id),
    ['u-2', 'u-1']
  );
  assert.deepEqual(merged.settings, {
    iconStyle: 'emoji',
    defaultCurrency: 'VND',
    shelfLifeOverrides: { dairy: 5, meat: 4, produce: 4 },
  });
});

test('scenario 5: usageLog deduplication, 1000-entry cap, settings 3-way merge, and immutability', () => {
  const localLogs: UsageLogEntry[] = [];
  const remoteLogs: UsageLogEntry[] = [];

  const startMs = Date.UTC(2026, 0, 1, 0, 0, 0);
  // Create 700 local entries (indices 0..699) and 600 remote entries (indices 500..1099), 200 overlap -> 1100 unique
  for (let i = 0; i < 700; i++) {
    const iso = new Date(startMs + i * 60_000).toISOString();
    localLogs.push(
      makeUsage({ id: `u-${i}`, date: iso.slice(0, 10), timestamp: iso })
    );
  }
  for (let i = 500; i < 1100; i++) {
    const iso = new Date(startMs + i * 60_000).toISOString();
    remoteLogs.push(
      makeUsage({ id: `u-${i}`, date: iso.slice(0, 10), timestamp: iso })
    );
  }

  const base = makeState({
    settings: {
      iconStyle: 'illustrated',
      defaultCurrency: 'MYR',
      shelfLifeOverrides: { dairy: 7, meat: 3, eggs: 21 },
    },
  });

  // Local changes iconStyle, updates dairy override, removes eggs override, changes defaultCurrency to SGD
  const local = makeState({
    usageLog: localLogs,
    settings: {
      iconStyle: 'emoji',
      defaultCurrency: 'SGD',
      shelfLifeOverrides: { dairy: 10, meat: 3 },
    },
  });

  // Remote changes defaultCurrency to USD (conflict -> local wins), adds produce override, updates meat override
  const remote = makeState({
    usageLog: remoteLogs,
    settings: {
      iconStyle: 'illustrated',
      defaultCurrency: 'USD',
      shelfLifeOverrides: { dairy: 7, meat: 5, eggs: 21, produce: 4 },
    },
  });

  const localBefore = JSON.stringify(local);
  const remoteBefore = JSON.stringify(remote);

  const merged = mergeKitchenState(base, local, remote);

  // Usage log deduplicated, sorted newest-first, capped at MAX_USAGE_LOG_ENTRIES (1000)
  assert.equal(MAX_USAGE_LOG_ENTRIES, 1000);
  assert.equal(merged.usageLog.length, 1000);
  assert.equal(merged.usageLog[0].id, 'u-1099');
  assert.equal(merged.usageLog[999].id, 'u-100');
  const uniqueIds = new Set(merged.usageLog.map((u) => u.id));
  assert.equal(uniqueIds.size, 1000);

  // Settings 3-way merge
  assert.deepEqual(merged.settings, {
    iconStyle: 'emoji',
    defaultCurrency: 'SGD',
    shelfLifeOverrides: {
      dairy: 10,
      meat: 5,
      produce: 4,
    },
  });

  // Pure function: inputs are not mutated
  assert.equal(JSON.stringify(local), localBefore);
  assert.equal(JSON.stringify(remote), remoteBefore);
});

test('scenario 6: 3-way usageLog merge respects Undo and Clear Kitchen deletions while keeping new logs', () => {
  const logKeep = makeUsage({ id: 'u-keep', timestamp: '2026-12-01T08:00:00.000Z' });
  const logUndoneLocal = makeUsage({ id: 'u-undo-local', timestamp: '2026-12-01T09:00:00.000Z' });
  const logUndoneRemote = makeUsage({ id: 'u-undo-remote', timestamp: '2026-12-01T10:00:00.000Z' });
  const logNewLocal = makeUsage({ id: 'u-new-local', timestamp: '2026-12-01T11:00:00.000Z' });
  const logNewRemote = makeUsage({ id: 'u-new-remote', timestamp: '2026-12-01T12:00:00.000Z' });

  const base = makeState({
    usageLog: [logUndoneRemote, logUndoneLocal, logKeep],
  });

  // Local undid u-undo-local and logged u-new-local
  const local = makeState({
    usageLog: [logNewLocal, logUndoneRemote, logKeep],
  });

  // Remote undid u-undo-remote and logged u-new-remote
  const remote = makeState({
    usageLog: [logNewRemote, logUndoneLocal, logKeep],
  });

  const merged = mergeKitchenState(base, local, remote);
  assert.deepEqual(
    merged.usageLog.map((u) => u.id),
    ['u-new-remote', 'u-new-local', 'u-keep']
  );

  // Clear Kitchen on local clears all base logs when remote hasn't added any
  const cleared = mergeKitchenState(base, makeState({ usageLog: [] }), base);
  assert.deepEqual(cleared.usageLog, []);
});

