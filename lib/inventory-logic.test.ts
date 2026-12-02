import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyQuantityChange,
  assignShelfZone,
  buildAutoShoppingList,
  classifyItemHeuristic,
  computeSpendingInsights,
  createInventoryFromDraft,
  exportInventoryToCsv,
  exportStateToJson,
  formatQuantityBadge,
  getItemAlertStatus,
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
