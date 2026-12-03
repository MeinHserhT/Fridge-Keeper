import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyQuantityChange,
  assignShelfZone,
  buildAutoShoppingList,
  classifyItemHeuristic,
  computeMovedItemShelfLife,
  computeScaledDimensions,
  computeSpendingInsights,
  createInventoryFromDraft,
  exportInventoryToCsv,
  exportStateToJson,
  findDuplicateReceipt,
  formatFeedbackDelta,
  formatQuantityBadge,
  getItemAlertStatus,
  mergeDraftIntoInventory,
  normalizeParsedReceiptDraft,
  parseImportedCsvItems,
  parseImportedJsonState,
  reconcileReceiptTotal,
} from './inventory-logic';
import { createSeedState } from './seed-data';
import type { InventoryItem } from './types';

test('multilingual auto-categorization sorts items into FRIDGE, FREEZER, and CABINET', () => {
  const milkVi = classifyItemHeuristic('Sữa tươi Vinamilk', 'Fresh Milk');
  assert.equal(milkVi.location, 'FRIDGE');
  assert.equal(milkVi.category, 'dairy');
  assert.equal(milkVi.shelfZone, 'fridge_top');

  const iceCreamMs = classifyItemHeuristic('Aiskrim Vanila', 'Vanilla Ice Cream');
  assert.equal(iceCreamMs.location, 'FREEZER');
  assert.equal(iceCreamMs.shelfZone, 'freezer');

  const riceVi = classifyItemHeuristic('Gạo Jasmine 5kg', 'Jasmine Rice');
  assert.equal(riceVi.location, 'CABINET');
  assert.equal(riceVi.category, 'grains');
  assert.equal(riceVi.shelfZone, 'cabinet_top');

  const eggsJa = classifyItemHeuristic('国産たまご', 'Eggs');
  assert.equal(eggsJa.location, 'FRIDGE');
  assert.equal(eggsJa.shelfZone, 'fridge_door');
});

test('unit-aware partial usage subtracts 200g from 1kg and formats badge cleanly', () => {
  const item: InventoryItem = {
    id: 'test-chicken',
    originalName: 'Chicken Breast',
    englishName: 'Chicken Breast',
    detectedLanguage: 'en',
    quantity: 1,
    initialQuantity: 1,
    unit: 'kg',
    unitPrice: 8,
    lineTotal: 8,
    currency: 'USD',
    location: 'FRIDGE',
    shelfZone: 'fridge_mid',
    category: 'meat',
    iconKey: 'chicken',
    emoji: '🍗',
    purchaseDate: '2026-12-01',
    shelfLifeDays: 3,
    addedAt: '2026-12-01T00:00:00Z',
  };

  const step1 = applyQuantityChange(item, -200, 'g');
  assert.equal(step1.nextQuantity, 0.8);
  assert.equal(step1.actualUsed, 0.2);
  assert.equal(formatQuantityBadge(step1.nextQuantity, 'kg'), '800g');

  // Cannot go below zero
  const step2 = applyQuantityChange({ ...item, quantity: 0.1 }, -500, 'g');
  assert.equal(step2.nextQuantity, 0);
  assert.equal(step2.actualUsed, 0.1);
  assert.equal(formatQuantityBadge(0, 'kg'), 'Empty');
});

test('receipt total reconciliation flags mismatches beyond currency tolerance', () => {
  const exact = reconcileReceiptTotal([{ lineTotal: 10.5 }, { lineTotal: 4.5 }], 15.0, 'USD');
  assert.equal(exact.matches, true);
  assert.equal(exact.difference, 0);

  const mismatch = reconcileReceiptTotal([{ lineTotal: 10.5 }, { lineTotal: 4.5 }], 17.0, 'USD');
  assert.equal(mismatch.matches, false);
  assert.equal(mismatch.difference, 2);

  const vndMatch = reconcileReceiptTotal([{ lineTotal: 38000 }, { lineTotal: 42000 }], 80000, 'VND');
  assert.equal(vndMatch.matches, true);
});

test('low-stock and expiry alerts detect expiring milk, depleted carrots, and auto-build shopping list', () => {
  const seed = createSeedState(new Date('2026-12-01T12:00:00Z'));
  const today = '2026-12-01';

  const milk = seed.items.find((i) => i.id === 'seed-3')!;
  const milkAlert = getItemAlertStatus(milk, today);
  assert.equal(milkAlert.expiryStatus, 'soon');
  assert.equal(milkAlert.daysUntilExpiry, 1);

  const carrots = seed.items.find((i) => i.id === 'seed-11')!;
  const carrotAlert = getItemAlertStatus(carrots, today);
  assert.equal(carrotAlert.isDepleted, true);

  const oj = seed.items.find((i) => i.id === 'seed-13')!;
  const ojAlert = getItemAlertStatus(oj, today);
  assert.equal(ojAlert.isLowStock, true);
  assert.equal(ojAlert.percentRemaining, 15);

  const iceCream = seed.items.find((i) => i.id === 'seed-1')!;
  const iceCreamAlert = getItemAlertStatus(iceCream, today);
  assert.equal(iceCreamAlert.isLowStock, false, 'Full 1/1 pack should not trigger low stock');

  const shopping = buildAutoShoppingList(seed.items, today, []);
  const ids = shopping.map((s) => s.itemId);
  assert.ok(ids.includes('seed-11'), 'Empty carrots should be in shopping list');
  assert.ok(ids.includes('seed-13'), 'Low orange juice (15%) should be in shopping list');
  assert.ok(ids.includes('seed-5'), 'Yogurt with 1 unit left should be in shopping list');
  assert.ok(!ids.includes('seed-1'), 'Full 1/1 ice cream pack should not be in shopping list');
});

test('spending insights aggregate weekly, monthly, category totals, and isolate multi-currency bars', () => {
  const seed = createSeedState(new Date('2026-12-01T12:00:00Z'));
  const mixedReceipts = [
    ...seed.receipts,
    {
      ...seed.receipts[0],
      id: 'rcp-vnd-test',
      storeName: 'WinMart',
      currency: 'VND',
      receiptTotal: 240000,
      itemsSum: 240000,
      purchaseDate: '2026-12-01',
    },
  ];
  const insightsUsd = computeSpendingInsights(mixedReceipts, seed.items, seed.usageLog, '2026-12-01', 'USD');

  assert.equal(insightsUsd.primaryCurrency, 'USD');
  assert.deepEqual(insightsUsd.availableCurrencies, ['USD', 'VND']);
  assert.equal(insightsUsd.receiptCount, 3);
  assert.equal(insightsUsd.perReceiptSeries.length, 3, 'USD chart should not mix raw VND bars');
  assert.equal(insightsUsd.totalSpentAllTime, 135.6);
  assert.ok(insightsUsd.spentThisMonth >= insightsUsd.spentThisWeek);
  assert.ok(insightsUsd.categoryBreakdown.length >= 5);
  assert.ok(insightsUsd.topUsedItems.length >= 3);

  const insightsVnd = computeSpendingInsights(mixedReceipts, seed.items, seed.usageLog, '2026-12-01', 'USD', 'VND');
  assert.equal(insightsVnd.primaryCurrency, 'VND');
  assert.equal(insightsVnd.totalSpentAllTime, 240000);
});

test('JSON and CSV export/import round-trip safely and guard against formula injection', () => {
  const seed = createSeedState(new Date('2026-12-01T12:00:00Z'));
  const json = exportStateToJson(seed);
  const parsedJson = parseImportedJsonState(json);
  assert.equal(parsedJson.ok, true);
  if (parsedJson.ok) {
    assert.equal(parsedJson.state.items.length, seed.items.length);
  }

  // Test CSV formula neutralization & round trip
  const formulaItem: InventoryItem = {
    ...seed.items[0],
    originalName: '=CMD()',
    englishName: '=CMD()',
  };
  const csv = exportInventoryToCsv([formulaItem, seed.items[2]]);
  assert.ok(csv.includes("'=CMD()"), 'Leading formula character should be prefixed with apostrophe');

  const parsedCsv = parseImportedCsvItems(csv);
  assert.equal(parsedCsv.ok, true);
  if (parsedCsv.ok) {
    assert.equal(parsedCsv.items.length, 2);
    assert.equal(parsedCsv.items[1].englishName, 'Fresh Whole Milk');
    assert.equal(parsedCsv.items[1].location, 'FRIDGE');
  }
});

test('createInventoryFromDraft builds receipt record and assigns shelf zones', () => {
  const { receipt, newItems } = createInventoryFromDraft({
    storeName: 'Test Market',
    purchaseDate: '2026-12-01',
    currency: 'MYR',
    receiptTotal: 25,
    detectedLanguage: 'ms',
    items: [
      {
        id: '1',
        originalName: 'Susu Segar',
        englishName: 'Fresh Milk',
        quantity: 2,
        unit: 'L',
        unitPrice: 8,
        lineTotal: 16,
        category: 'dairy',
        location: 'FRIDGE',
        iconKey: 'milk',
        emoji: '🥛',
        shelfLifeDays: 7,
      },
      {
        id: '2',
        originalName: 'Beras',
        englishName: 'Rice',
        quantity: 1,
        unit: 'kg',
        unitPrice: 9,
        lineTotal: 9,
        category: 'grains',
        location: 'CABINET',
        iconKey: 'rice',
        emoji: '🍚',
        shelfLifeDays: 365,
      },
    ],
  });

  assert.equal(receipt.itemCount, 2);
  assert.equal(receipt.itemsSum, 25);
  assert.equal(newItems[0].shelfZone, assignShelfZone('FRIDGE', 'dairy'));
  assert.equal(newItems[1].shelfZone, assignShelfZone('CABINET', 'grains'));
});

test('parseImportedJsonState sanitizes malformed sub-arrays and preserves valid custom shelfZone', () => {
  const raw = JSON.stringify({
    items: [
      {
        id: 'item-1',
        originalName: 'Fresh Milk',
        englishName: 'Fresh Milk',
        quantity: 1,
        initialQuantity: 1,
        unit: 'L',
        location: 'FRIDGE',
        shelfZone: 'fridge_door', // Custom shelf within FRIDGE (default for dairy is fridge_top)
        category: 'dairy',
        iconKey: 'milk',
        emoji: '🥛',
        shelfLifeDays: 7,
      },
      {
        id: 'item-2',
        originalName: 'Rice',
        englishName: 'Rice',
        quantity: 1,
        initialQuantity: 1,
        unit: 'kg',
        location: 'CABINET',
        shelfZone: 'freezer', // Invalid for CABINET -> should reset to cabinet_top
        category: 'grains',
      },
    ],
    receipts: [null, 'bad', { id: 'r1', items: [null, { originalName: 'Milk', lineTotal: 5 }] }],
    usageLog: [null, 123, { itemName: 'Milk', amountUsed: 1, unit: 'bad_unit' }],
    manualShoppingList: [null, { name: '' }, { name: 'Salt', checked: 1 }],
    checkedAutoShoppingIds: [null, 42, 'item-1'],
  });

  const res = parseImportedJsonState(raw);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.state.settings.defaultCurrency, 'MYR');
    assert.equal(res.state.items[0].shelfZone, 'fridge_door');
    assert.equal(res.state.items[1].shelfZone, 'cabinet_top');
    assert.equal(res.state.receipts.length, 1);
    assert.equal(res.state.receipts[0].items.length, 1);
    assert.equal(res.state.usageLog.length, 1);
    assert.equal(res.state.usageLog[0].unit, 'pcs');
    assert.equal(res.state.manualShoppingList.length, 1);
    assert.deepEqual(res.state.checkedAutoShoppingIds, ['item-1']);
    // Must not crash computeSpendingInsights
    const insights = computeSpendingInsights(
      res.state.receipts,
      res.state.items,
      res.state.usageLog,
      '2026-12-02'
    );
    assert.equal(insights.primaryCurrency, 'MYR');
  }
});

test('CSV export flattens embedded newlines so rows round-trip safely', () => {
  const seed = createSeedState(new Date('2026-12-01T12:00:00Z'));
  const multilineItem: InventoryItem = {
    ...seed.items[0],
    originalName: 'Line1\nLine2',
    englishName: 'Ice Cream\r\nTub',
    storeName: 'Jaya\nGrocer',
  };
  const csv = exportInventoryToCsv([multilineItem]);
  assert.equal(csv.split('\n').length, 2);
  const parsed = parseImportedCsvItems(csv);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.items.length, 1);
    assert.equal(parsed.items[0].originalName, 'Line1 Line2');
    assert.equal(parsed.items[0].englishName, 'Ice Cream Tub');
    assert.equal(parsed.items[0].storeName, 'Jaya Grocer');
  }
});

test('computeSpendingInsights does not mix incompatible units in topUsedItems', () => {
  const insights = computeSpendingInsights(
    [],
    [],
    [
      {
        id: 'u1',
        itemId: 'milk-pcs',
        itemName: 'Milk',
        amountUsed: 2,
        unit: 'pcs',
        date: '2026-12-01',
        timestamp: '2026-12-01T08:00:00Z',
      },
      {
        id: 'u2',
        itemId: 'milk-liters',
        itemName: 'Milk',
        amountUsed: 1,
        unit: 'L',
        date: '2026-12-01',
        timestamp: '2026-12-01T09:00:00Z',
      },
    ],
    '2026-12-02'
  );
  assert.equal(insights.topUsedItems.length, 2);
});

test('normalizeParsedReceiptDraft normalizes RM to MYR, drops negative discounts, trusts printed lineTotal, and handles empty scans', () => {
  const longName = 'A'.repeat(160);
  const res = normalizeParsedReceiptDraft(
    {
      storeName: 'Jaya Grocer',
      purchaseDate: '2026-12-01',
      currency: 'RM',
      receiptTotal: 20.5,
      detectedLanguage: 'ms',
      items: [
        {
          originalName: longName,
          englishName: 'Chicken Breast',
          vietnameseName: 'Ức gà',
          quantity: 0.5,
          unit: 'KG',
          unitPrice: 99, // Wrong unitPrice; printed lineTotal 12.50 must win
          lineTotal: 12.5,
          category: 'meat',
          location: 'FRIDGE',
          iconKey: 'chicken',
          emoji: '🍗',
          shelfLifeDays: 3,
        },
        {
          originalName: 'PROMO DISCOUNT',
          englishName: 'Promo Discount',
          quantity: 1,
          unit: 'PCS',
          unitPrice: -3.0,
          lineTotal: -3.0,
        },
        {
          originalName: 'SUSU SEGAR 1L',
          englishName: 'Fresh Milk',
          vietnameseName: 'Sữa tươi',
          quantity: 1,
          unit: 'L',
          unitPrice: 8.0,
          lineTotal: 8.0,
        },
      ],
    },
    '2026-12-02'
  );

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.draft.currency, 'MYR');
    assert.equal(res.draft.items.length, 2, 'Negative discount line should be dropped');
    assert.equal(res.draft.items[0].originalName.length, 120);
    assert.equal(res.draft.items[0].unit, 'kg');
    assert.equal(res.draft.items[0].lineTotal, 12.5);
    assert.equal(res.draft.items[0].unitPrice, 25);
    assert.equal(res.draft.items[0].vietnameseName, 'Ức gà');
    assert.equal(res.draft.items[1].unit, 'L');
    assert.equal(res.draft.items[1].location, 'FRIDGE');
  }

  const empty = normalizeParsedReceiptDraft({ storeName: 'Shop', items: [] }, '2026-12-02');
  assert.deepEqual(empty, { ok: false, code: 'EMPTY_ITEMS' });
});

test('classifyItemHeuristic follows Malaysian/Vietnamese storage rules and avoids false substring matches', () => {
  const cases: Array<[string, string, 'FRIDGE' | 'FREEZER' | 'CABINET']> = [
    // 8 user core examples
    ['Thịt heo ba rọi', 'Pork Belly', 'FRIDGE'],
    ['Cá hồi phi lê', 'Salmon Fillet', 'FRIDGE'],
    ['Rau muống', 'Water Spinach', 'FRIDGE'],
    ['Kem socola', 'Chocolate Ice Cream', 'FREEZER'],
    ['Mì gói Hảo Hảo', 'Instant Noodles', 'CABINET'],
    ['Gia vị nấu phở', 'Pho Spices', 'CABINET'],
    ['Bún khô', 'Dry Rice Vermicelli', 'CABINET'],
    ['Nước tương Tam Thái Tử', 'Soy Sauce', 'CABINET'],
    // Malaysian bills & false-hit traps
    ['MAGGI AYAM 5X79G', 'Maggi Chicken Noodles', 'CABINET'],
    ['MEE SEDAAP GORENG', 'Fried Instant Noodles', 'CABINET'],
    ['BAYAM HIJAU', 'Green Spinach', 'FRIDGE'],
    ['BUNGA KUBIS', 'Cauliflower', 'FRIDGE'],
    ['KICAP MANIS HABHAL', 'Sweet Soy Sauce', 'CABINET'],
    ['SOS CILI LIFE', 'Chilli Sauce', 'CABINET'],
    ['SUSU UHT COKLAT', 'Chocolate UHT Milk', 'CABINET'],
    ['AIR MINERAL SPRITZER', 'Mineral Water', 'CABINET'],
    ['BAWANG BESAR', 'Big Onion', 'CABINET'],
    ['UBI KENTANG', 'Potato', 'CABINET'],
    ['SABUN PINGGAN JOY', 'Dishwashing Liquid', 'CABINET'],
    ['TOILET ROLL 10S', 'Toilet Roll', 'CABINET'],
    ['AYAM BRAND SARDIN', 'Canned Sardines', 'CABINET'],
    ['SERBUK KARI DAGING', 'Meat Curry Powder', 'CABINET'],
    ['SOTONG SEGAR', 'Fresh Squid', 'FRIDGE'],
    ['KANGKUNG', 'Water Spinach', 'FRIDGE'],
    ['AISKRIM WALLS', 'Walls Ice Cream', 'FREEZER'],
    ['KEM ĐÁNH RĂNG COLGATE', 'Toothpaste', 'CABINET'],
    ['SHAMPOO HEAD & SHOULDERS', 'Shampoo', 'CABINET'],
    ['CHOCOLATE BAR', 'Chocolate Bar', 'CABINET'],
    ['Sữa tươi'.normalize('NFD'), 'Fresh Milk', 'FRIDGE'],
  ];

  for (const [orig, eng, expectedLoc] of cases) {
    const result = classifyItemHeuristic(orig, eng);
    assert.equal(
      result.location,
      expectedLoc,
      `Expected "${orig}" (${eng}) -> ${expectedLoc}, got ${result.location} (${result.category})`
    );
  }
});

test('computeScaledDimensions caps total pixels at 4 MP and max side at 4096 while keeping small images unchanged', () => {
  // 12 MP 4:3 photo (4000x3000)
  const photo = computeScaledDimensions(4000, 3000);
  assert.ok(photo.width * photo.height <= 4_050_000, `Expected <= ~4MP, got ${photo.width}x${photo.height}`);
  assert.ok(photo.width < 4000 && photo.height < 3000);

  // Tall narrow receipt (1200x5000 = 6 MP, height > 4096)
  const tall = computeScaledDimensions(1200, 5000);
  assert.ok(tall.height <= 4096);
  assert.ok(tall.width * tall.height <= 4_050_000);

  // Small image stays exact
  const small = computeScaledDimensions(800, 1200);
  assert.deepEqual(small, { width: 800, height: 1200 });
});

test('mergeDraftIntoInventory merges matching items, keeps older date when stocked, resets when depleted, and splits on unit/location mismatch', () => {
  const existing: InventoryItem[] = [
    {
      id: 'existing-milk',
      originalName: 'SUSU  SEGAR 1L',
      englishName: 'Fresh Milk',
      detectedLanguage: 'ms',
      quantity: 1,
      initialQuantity: 2,
      unit: 'L',
      unitPrice: 7.5,
      lineTotal: 15,
      currency: 'MYR',
      location: 'FRIDGE',
      shelfZone: 'fridge_top',
      category: 'dairy',
      iconKey: 'milk',
      emoji: '🥛',
      purchaseDate: '2026-11-28',
      shelfLifeDays: 7,
      addedAt: '2026-11-28T00:00:00Z',
    },
    {
      id: 'existing-maggi-empty',
      originalName: 'MAGGI AYAM 5X79G',
      englishName: 'Maggi Chicken Noodles',
      detectedLanguage: 'ms',
      quantity: 0,
      initialQuantity: 2,
      unit: 'pcs',
      unitPrice: 5.0,
      lineTotal: 10,
      currency: 'MYR',
      location: 'CABINET',
      shelfZone: 'cabinet_top',
      category: 'grains',
      iconKey: 'noodles',
      emoji: '🍜',
      purchaseDate: '2026-11-01',
      shelfLifeDays: 180,
      addedAt: '2026-11-01T00:00:00Z',
    },
  ];

  const merged = mergeDraftIntoInventory(existing, {
    storeName: 'Jaya Grocer',
    purchaseDate: '2026-12-02',
    currency: 'MYR',
    receiptTotal: 32.5,
    detectedLanguage: 'ms',
    items: [
      {
        id: 'l1',
        originalName: 'susu segar 1l', // Different case & single space -> must merge into existing-milk
        englishName: 'Fresh Milk',
        vietnameseName: 'Sữa tươi',
        quantity: 2,
        unit: 'L',
        unitPrice: 8,
        lineTotal: 16,
        category: 'dairy',
        location: 'FRIDGE',
        iconKey: 'milk',
        emoji: '🥛',
        shelfLifeDays: 10,
      },
      {
        id: 'l2',
        originalName: 'MAGGI AYAM 5X79G', // Depleted -> must take new date & initialQuantity
        englishName: 'Maggi Chicken Noodles',
        vietnameseName: 'Mì Maggi gà',
        quantity: 1,
        unit: 'pcs',
        unitPrice: 5.5,
        lineTotal: 5.5,
        category: 'grains',
        location: 'CABINET',
        iconKey: 'noodles',
        emoji: '🍜',
        shelfLifeDays: 180,
      },
      {
        id: 'l3',
        originalName: 'SUSU SEGAR 1L', // Different unit ('pcs') -> must NOT merge
        englishName: 'Fresh Milk Pack',
        quantity: 1,
        unit: 'pcs',
        unitPrice: 11,
        lineTotal: 11,
        category: 'dairy',
        location: 'FRIDGE',
        iconKey: 'milk',
        emoji: '🥛',
        shelfLifeDays: 7,
      },
    ],
  });

  assert.equal(merged.nextItems.length, 3);
  const milk = merged.nextItems.find((i) => i.id === 'existing-milk')!;
  assert.equal(milk.quantity, 3);
  assert.equal(milk.initialQuantity, 3);
  assert.equal(milk.purchaseDate, '2026-11-28', 'Stocked item must keep older purchaseDate');
  assert.equal(milk.shelfLifeDays, 7, 'Stocked item must keep older shelfLifeDays');
  assert.equal(milk.vietnameseName, 'Sữa tươi', 'Missing vietnameseName should be filled');

  const maggi = merged.nextItems.find((i) => i.id === 'existing-maggi-empty')!;
  assert.equal(maggi.quantity, 1);
  assert.equal(maggi.initialQuantity, 1);
  assert.equal(maggi.purchaseDate, '2026-12-02', 'Depleted item must take new purchaseDate');

  assert.equal(merged.affectedIds.length, 3);
  assert.equal(merged.feedbackDeltas.length, 3);
});

test('findDuplicateReceipt matches same store, date, currency, and total within tolerance', () => {
  const existing = [
    {
      id: 'rcp-1',
      storeName: 'Jaya  Grocer',
      purchaseDate: '2026-12-01',
      currency: 'MYR',
      receiptTotal: 42.5,
      itemsSum: 42.5,
      detectedLanguage: 'ms',
      itemCount: 3,
      createdAt: '2026-12-01T10:00:00Z',
      items: [],
    },
  ];

  const dup = findDuplicateReceipt(existing, {
    storeName: 'jaya grocer',
    purchaseDate: '2026-12-01',
    currency: 'MYR',
    receiptTotal: 42.52,
    detectedLanguage: 'ms',
    items: [],
  });
  assert.equal(dup?.id, 'rcp-1');

  const diffDate = findDuplicateReceipt(existing, {
    storeName: 'Jaya Grocer',
    purchaseDate: '2026-12-02',
    currency: 'MYR',
    receiptTotal: 42.5,
    detectedLanguage: 'ms',
    items: [],
  });
  assert.equal(diffDate, null);

  const diffTotal = findDuplicateReceipt(existing, {
    storeName: 'Jaya Grocer',
    purchaseDate: '2026-12-01',
    currency: 'MYR',
    receiptTotal: 45.0,
    detectedLanguage: 'ms',
    items: [],
  });
  assert.equal(diffTotal, null);
});

test('formatFeedbackDelta formats count items without x prefix and preserves units for weighed items', () => {
  assert.equal(formatFeedbackDelta(1, 'pcs'), '+1');
  assert.equal(formatFeedbackDelta(-1, 'pcs'), '-1');
  assert.equal(formatFeedbackDelta(2, 'pcs'), '+2');
  assert.equal(formatFeedbackDelta(0.2, 'kg'), '+200g');
  assert.equal(formatFeedbackDelta(-0.2, 'kg'), '-200g');
  assert.equal(formatFeedbackDelta(1.5, 'kg'), '+1.5kg');
  assert.equal(formatFeedbackDelta(-0.25, 'L'), '-250ml');
  assert.equal(formatFeedbackDelta(1, 'L'), '+1L');
  assert.equal(formatFeedbackDelta(1, 'pack'), '+1 pk');
});

test('classifyItemHeuristic avoids Vietnamese/Malay/English keyword collisions and places sauces on cabinet_mid', () => {
  const cases: Array<[string, string, 'FRIDGE' | 'FREEZER' | 'CABINET', string]> = [
    ['Bơ sáp Đắk Lắk', 'Avocado', 'FRIDGE', 'produce'],
    ['Quả bơ', 'Fresh Avocado', 'FRIDGE', 'produce'],
    ['Bơ lạt President', 'Unsalted Butter', 'FRIDGE', 'dairy'],
    ['Ớt chuông đỏ', 'Red Bell Pepper', 'FRIDGE', 'produce'],
    ['LADA BENGGALA HIJAU', 'Green Bell Pepper', 'FRIDGE', 'produce'],
    ['Tiêu đen xay', 'Ground Black Pepper', 'CABINET', 'spices_oil'],
    ['Hành lá tươi', 'Spring Onion', 'FRIDGE', 'produce'],
    ['DAUN BAWANG', 'Scallion', 'FRIDGE', 'produce'],
    ['Hành tây Đà Lạt', 'Yellow Onion', 'CABINET', 'produce'],
    ['Kem tươi Whipping Cream', 'Whipping Cream', 'FRIDGE', 'dairy'],
    ['Chả cá thác lác', 'Fish Cake', 'FRIDGE', 'seafood'],
    ['Chả lụa Huế', 'Vietnamese Pork Roll', 'FRIDGE', 'meat'],
    ['Kem chống nắng Anessa', 'Sunscreen SPF50', 'CABINET', 'household'],
  ];

  for (const [orig, eng, expectedLoc, expectedCat] of cases) {
    const result = classifyItemHeuristic(orig, eng);
    assert.equal(
      result.location,
      expectedLoc,
      `Expected "${orig}" (${eng}) -> ${expectedLoc}, got ${result.location}`
    );
    assert.equal(
      result.category,
      expectedCat,
      `Expected "${orig}" (${eng}) -> ${expectedCat}, got ${result.category}`
    );
  }

  assert.equal(assignShelfZone('CABINET', 'sauces'), 'cabinet_mid');
});

test('computeMovedItemShelfLife and getItemAlertStatus handle moving meat into FREEZER and thawing back', () => {
  const freshChicken: InventoryItem = {
    id: 'chicken-move',
    originalName: 'Chicken Breast',
    englishName: 'Chicken Breast',
    detectedLanguage: 'en',
    quantity: 1,
    initialQuantity: 1,
    unit: 'kg',
    unitPrice: 12,
    lineTotal: 12,
    currency: 'MYR',
    location: 'FRIDGE',
    shelfZone: 'fridge_mid',
    category: 'meat',
    iconKey: 'chicken',
    emoji: '🍗',
    purchaseDate: '2026-12-01',
    shelfLifeDays: 3,
    addedAt: '2026-12-01T00:00:00Z',
  };

  // Moving fresh meat to FREEZER extends shelfLifeDays to 90
  const frozenShelfLife = computeMovedItemShelfLife(freshChicken, 'FREEZER', '2026-12-02');
  assert.equal(frozenShelfLife, 90);

  // Even when a meat override (3d) is configured, a frozen meat item uses the frozen override/shelf life
  const frozenChicken: InventoryItem = {
    ...freshChicken,
    location: 'FREEZER',
    shelfZone: 'freezer',
    shelfLifeDays: frozenShelfLife,
  };
  const frozenAlert = getItemAlertStatus(frozenChicken, '2026-12-15', { meat: 3, frozen: 90 });
  assert.equal(frozenAlert.shelfLifeDays, 90);
  assert.equal(frozenAlert.expiryStatus, 'fresh');

  // Thawing back to FRIDGE 10 days later grants fresh meat shelf life from today (10 + 3 = 13d from purchase)
  const thawedShelfLife = computeMovedItemShelfLife(frozenChicken, 'FRIDGE', '2026-12-11');
  assert.equal(thawedShelfLife, 13);
  const thawedAlert = getItemAlertStatus(
    { ...frozenChicken, location: 'FRIDGE', shelfZone: 'fridge_mid', shelfLifeDays: thawedShelfLife },
    '2026-12-11'
  );
  assert.equal(thawedAlert.daysUntilExpiry, 3);
  assert.equal(thawedAlert.expiryStatus, 'soon');

  // Thawing a 7-day dairy item after 10 days yields 7 days left -> fresh
  const frozenMilk: InventoryItem = {
    ...frozenChicken,
    id: 'milk-move',
    category: 'dairy',
    shelfLifeDays: 90,
  };
  const thawedMilkShelfLife = computeMovedItemShelfLife(frozenMilk, 'FRIDGE', '2026-12-11');
  assert.equal(thawedMilkShelfLife, 17);
  const thawedMilkAlert = getItemAlertStatus(
    { ...frozenMilk, location: 'FRIDGE', shelfZone: 'fridge_top', shelfLifeDays: thawedMilkShelfLife },
    '2026-12-11'
  );
  assert.equal(thawedMilkAlert.daysUntilExpiry, 7);
  assert.equal(thawedMilkAlert.expiryStatus, 'fresh');
});

test('parseImportedCsvItems strips UTF-8 BOM and preserves legitimate leading apostrophes', () => {
  const csvWithBom =
    '\uFEFFOriginal Name,English Name,Quantity,Unit,Location,Category\n' +
    "'O'Brien's Bread,'O'Brien's Bread,1,pcs,CABINET,bakery\n" +
    "'=SUM(A1),Formula Item,2,pcs,CABINET,other";

  const parsed = parseImportedCsvItems(csvWithBom);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.items.length, 2);
    assert.equal(parsed.items[0].originalName, "'O'Brien's Bread");
    assert.equal(parsed.items[1].originalName, '=SUM(A1)');
  }
});

test('computeSpendingInsights does not inflate day-1 usage velocity by 7x', () => {
  const insights = computeSpendingInsights(
    [],
    [],
    [
      {
        id: 'u-day1',
        itemId: 'eggs-1',
        itemName: 'Eggs',
        amountUsed: 2,
        unit: 'pcs',
        date: '2026-12-01',
        timestamp: '2026-12-01T08:00:00Z',
      },
    ],
    '2026-12-01'
  );
  assert.equal(insights.topUsedItems.length, 1);
  assert.equal(insights.topUsedItems[0].perWeekRate, 2);
});



