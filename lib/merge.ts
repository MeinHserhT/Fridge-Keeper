import type {
  AppSettings,
  FoodCategory,
  FridgeKeeperState,
  GroceryUnit,
  InventoryItem,
  ManualShoppingItem,
  ReceiptRecord,
  ShelfZone,
  StorageLocation,
  UsageLogEntry,
} from './types';
import {
  assignShelfZone,
  convertUnitAmount,
  MAX_USAGE_LOG_ENTRIES,
  roundQty,
  VALID_SHELF_ZONES_BY_LOCATION,
} from './inventory-logic';

export { MAX_USAGE_LOG_ENTRIES };

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a === 'number' && typeof b === 'number' && Number.isNaN(a) && Number.isNaN(b)) {
    return true;
  }
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
    return false;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!deepEqual(a[i], b[i])) return false;
    }
    return true;
  }
  const objA = a as Record<string, unknown>;
  const objB = b as Record<string, unknown>;
  const keys = new Set([...Object.keys(objA), ...Object.keys(objB)]);
  for (const key of keys) {
    if (!deepEqual(objA[key], objB[key])) return false;
  }
  return true;
}

function isRemoteNewer(localTs?: string, remoteTs?: string): boolean {
  if (!localTs || !remoteTs || localTs === remoteTs) return false;
  const lt = Date.parse(localTs);
  const rt = Date.parse(remoteTs);
  if (Number.isFinite(lt) && Number.isFinite(rt) && lt !== rt) {
    return rt > lt;
  }
  return remoteTs > localTs;
}

function compareTimestampDesc(aTs: string, bTs: string, aFallback?: string, bFallback?: string): number {
  const ta = Date.parse(aTs);
  const tb = Date.parse(bTs);
  if (Number.isFinite(ta) && Number.isFinite(tb) && ta !== tb) {
    return tb - ta;
  }
  if (aTs !== bTs) {
    return bTs.localeCompare(aTs);
  }
  if (aFallback && bFallback && aFallback !== bFallback) {
    return bFallback.localeCompare(aFallback);
  }
  return 0;
}

function areUnitsCompatible(a: GroceryUnit, b: GroceryUnit): boolean {
  if (a === b) return true;
  if ((a === 'g' || a === 'kg') && (b === 'g' || b === 'kg')) return true;
  if ((a === 'ml' || a === 'L') && (b === 'ml' || b === 'L')) return true;
  return false;
}

function mergeField<T>(
  baseVal: T,
  localVal: T,
  remoteVal: T,
  preferRemoteOnConflict: boolean = false
): T {
  const localChanged = !deepEqual(localVal, baseVal);
  const remoteChanged = !deepEqual(remoteVal, baseVal);
  if (localChanged && !remoteChanged) return localVal;
  if (!localChanged && remoteChanged) return remoteVal;
  if (!localChanged && !remoteChanged) return localVal;
  if (deepEqual(localVal, remoteVal)) return localVal;
  return preferRemoteOnConflict ? remoteVal : localVal;
}

function cloneItem(item: InventoryItem): InventoryItem {
  return { ...item };
}

function cloneReceipt(receipt: ReceiptRecord): ReceiptRecord {
  return {
    ...receipt,
    items: receipt.items.map((line) => ({ ...line })),
  };
}

function cloneManualItem(item: ManualShoppingItem): ManualShoppingItem {
  return { ...item };
}

function cloneUsageEntry(entry: UsageLogEntry): UsageLogEntry {
  return { ...entry };
}

function mergeSingleItem(
  base: InventoryItem,
  local: InventoryItem,
  remote: InventoryItem
): InventoryItem {
  const preferRemote = isRemoteNewer(local.addedAt, remote.addedAt);

  const unit = mergeField(base.unit, local.unit, remote.unit, preferRemote);
  let mergedQuantity: number;
  let rawInitial: number;

  if (local.unit === base.unit && remote.unit === base.unit) {
    const rawQty = base.quantity + (local.quantity - base.quantity) + (remote.quantity - base.quantity);
    mergedQuantity = roundQty(Math.max(0, rawQty));
    rawInitial = mergeField(
      base.initialQuantity,
      local.initialQuantity,
      remote.initialQuantity,
      preferRemote
    );
  } else if (
    areUnitsCompatible(base.unit, unit) &&
    areUnitsCompatible(local.unit, unit) &&
    areUnitsCompatible(remote.unit, unit)
  ) {
    const baseInUnit = convertUnitAmount(base.quantity, base.unit, unit);
    const localInUnit = convertUnitAmount(local.quantity, local.unit, unit);
    const remoteInUnit = convertUnitAmount(remote.quantity, remote.unit, unit);
    const rawQty = baseInUnit + (localInUnit - baseInUnit) + (remoteInUnit - baseInUnit);
    mergedQuantity = roundQty(Math.max(0, rawQty));

    const baseInitInUnit = convertUnitAmount(base.initialQuantity, base.unit, unit);
    const localInitInUnit = convertUnitAmount(local.initialQuantity, local.unit, unit);
    const remoteInitInUnit = convertUnitAmount(remote.initialQuantity, remote.unit, unit);
    rawInitial = mergeField(baseInitInUnit, localInitInUnit, remoteInitInUnit, preferRemote);
  } else {
    const chosen =
      unit === remote.unit && (local.unit === base.unit || preferRemote) ? remote : local;
    mergedQuantity = roundQty(Math.max(0, chosen.quantity));
    rawInitial = chosen.initialQuantity;
  }

  const initialQuantity = roundQty(Math.max(0.01, rawInitial, mergedQuantity));

  const location: StorageLocation = mergeField(
    base.location,
    local.location,
    remote.location,
    preferRemote
  );
  const category: FoodCategory = mergeField(
    base.category,
    local.category,
    remote.category,
    preferRemote
  );

  let shelfZone: ShelfZone = mergeField(
    base.shelfZone,
    local.shelfZone,
    remote.shelfZone,
    preferRemote
  );
  const validZones = VALID_SHELF_ZONES_BY_LOCATION[location];
  if (!validZones.includes(shelfZone)) {
    if (validZones.includes(local.shelfZone)) {
      shelfZone = local.shelfZone;
    } else if (validZones.includes(remote.shelfZone)) {
      shelfZone = remote.shelfZone;
    } else {
      shelfZone = assignShelfZone(location, category);
    }
  }

  return {
    id: local.id,
    receiptId: mergeField(base.receiptId, local.receiptId, remote.receiptId, preferRemote),
    originalName: mergeField(base.originalName, local.originalName, remote.originalName, preferRemote),
    englishName: mergeField(base.englishName, local.englishName, remote.englishName, preferRemote),
    vietnameseName: mergeField(
      base.vietnameseName,
      local.vietnameseName,
      remote.vietnameseName,
      preferRemote
    ),
    detectedLanguage: mergeField(
      base.detectedLanguage,
      local.detectedLanguage,
      remote.detectedLanguage,
      preferRemote
    ),
    quantity: mergedQuantity,
    initialQuantity,
    unit,
    unitPrice: mergeField(base.unitPrice, local.unitPrice, remote.unitPrice, preferRemote),
    lineTotal: mergeField(base.lineTotal, local.lineTotal, remote.lineTotal, preferRemote),
    currency: mergeField(base.currency, local.currency, remote.currency, preferRemote),
    location,
    shelfZone,
    category,
    iconKey: mergeField(base.iconKey, local.iconKey, remote.iconKey, preferRemote),
    emoji: mergeField(base.emoji, local.emoji, remote.emoji, preferRemote),
    purchaseDate: mergeField(base.purchaseDate, local.purchaseDate, remote.purchaseDate, preferRemote),
    shelfLifeDays: mergeField(
      base.shelfLifeDays,
      local.shelfLifeDays,
      remote.shelfLifeDays,
      preferRemote
    ),
    storeName: mergeField(base.storeName, local.storeName, remote.storeName, preferRemote),
    addedAt: mergeField(base.addedAt, local.addedAt, remote.addedAt, preferRemote),
  };
}

function mergeItems(
  baseItems: InventoryItem[] | null,
  localItems: InventoryItem[],
  remoteItems: InventoryItem[]
): InventoryItem[] {
  const baseMap = new Map<string, InventoryItem>();
  if (baseItems) {
    for (const item of baseItems) baseMap.set(item.id, item);
  }
  const remoteMap = new Map<string, InventoryItem>();
  for (const item of remoteItems) remoteMap.set(item.id, item);

  const result: InventoryItem[] = [];
  const handled = new Set<string>();

  for (const localItem of localItems) {
    const id = localItem.id;
    if (handled.has(id)) continue;
    handled.add(id);

    const baseItem = baseMap.get(id);
    const remoteItem = remoteMap.get(id);

    if (baseItems === null) {
      if (remoteItem) {
        result.push(
          cloneItem(isRemoteNewer(localItem.addedAt, remoteItem.addedAt) ? remoteItem : localItem)
        );
      } else {
        result.push(cloneItem(localItem));
      }
      continue;
    }

    if (baseItem && remoteItem) {
      result.push(mergeSingleItem(baseItem, localItem, remoteItem));
    } else if (baseItem && !remoteItem) {
      // Edit wins over delete
      if (!deepEqual(baseItem, localItem)) {
        result.push(cloneItem(localItem));
      }
    } else if (!baseItem && remoteItem) {
      // Added independently on both devices with the same id
      result.push(
        cloneItem(isRemoteNewer(localItem.addedAt, remoteItem.addedAt) ? remoteItem : localItem)
      );
    } else {
      // Added only on local
      result.push(cloneItem(localItem));
    }
  }

  for (const remoteItem of remoteItems) {
    const id = remoteItem.id;
    if (handled.has(id)) continue;
    handled.add(id);

    if (baseItems === null) {
      result.push(cloneItem(remoteItem));
      continue;
    }

    const baseItem = baseMap.get(id);
    if (baseItem) {
      // Deleted on local: edit wins over delete
      if (!deepEqual(baseItem, remoteItem)) {
        result.push(cloneItem(remoteItem));
      }
    } else {
      // Added only on remote
      result.push(cloneItem(remoteItem));
    }
  }

  return result;
}

function mergeReceipts(
  baseReceipts: ReceiptRecord[] | null,
  localReceipts: ReceiptRecord[],
  remoteReceipts: ReceiptRecord[]
): ReceiptRecord[] {
  const baseMap = new Map<string, ReceiptRecord>();
  if (baseReceipts) {
    for (const r of baseReceipts) baseMap.set(r.id, r);
  }
  const remoteMap = new Map<string, ReceiptRecord>();
  for (const r of remoteReceipts) remoteMap.set(r.id, r);

  const result: ReceiptRecord[] = [];
  const handled = new Set<string>();

  for (const localRec of localReceipts) {
    const id = localRec.id;
    if (handled.has(id)) continue;
    handled.add(id);

    const baseRec = baseMap.get(id);
    const remoteRec = remoteMap.get(id);

    if (baseReceipts === null) {
      if (remoteRec) {
        result.push(
          cloneReceipt(
            isRemoteNewer(localRec.createdAt, remoteRec.createdAt) ? remoteRec : localRec
          )
        );
      } else {
        result.push(cloneReceipt(localRec));
      }
      continue;
    }

    if (baseRec && remoteRec) {
      const localChanged = !deepEqual(baseRec, localRec);
      const remoteChanged = !deepEqual(baseRec, remoteRec);
      if (localChanged && !remoteChanged) {
        result.push(cloneReceipt(localRec));
      } else if (!localChanged && remoteChanged) {
        result.push(cloneReceipt(remoteRec));
      } else if (localChanged && remoteChanged) {
        result.push(
          cloneReceipt(
            isRemoteNewer(localRec.createdAt, remoteRec.createdAt) ? remoteRec : localRec
          )
        );
      } else {
        result.push(cloneReceipt(localRec));
      }
    } else if (baseRec && !remoteRec) {
      if (!deepEqual(baseRec, localRec)) {
        result.push(cloneReceipt(localRec));
      }
    } else if (!baseRec && remoteRec) {
      result.push(
        cloneReceipt(isRemoteNewer(localRec.createdAt, remoteRec.createdAt) ? remoteRec : localRec)
      );
    } else {
      result.push(cloneReceipt(localRec));
    }
  }

  for (const remoteRec of remoteReceipts) {
    const id = remoteRec.id;
    if (handled.has(id)) continue;
    handled.add(id);

    if (baseReceipts === null) {
      result.push(cloneReceipt(remoteRec));
      continue;
    }

    const baseRec = baseMap.get(id);
    if (baseRec) {
      if (!deepEqual(baseRec, remoteRec)) {
        result.push(cloneReceipt(remoteRec));
      }
    } else {
      result.push(cloneReceipt(remoteRec));
    }
  }

  // Preserve FridgeKeeper's newest-first receipt ordering
  return result.sort((a, b) =>
    compareTimestampDesc(a.createdAt, b.createdAt, a.purchaseDate, b.purchaseDate)
  );
}

function mergeManualShoppingList(
  baseList: ManualShoppingItem[] | null,
  localList: ManualShoppingItem[],
  remoteList: ManualShoppingItem[]
): ManualShoppingItem[] {
  const baseMap = new Map<string, ManualShoppingItem>();
  if (baseList) {
    for (const item of baseList) baseMap.set(item.id, item);
  }
  const remoteMap = new Map<string, ManualShoppingItem>();
  for (const item of remoteList) remoteMap.set(item.id, item);

  const result: ManualShoppingItem[] = [];
  const handled = new Set<string>();

  for (const localItem of localList) {
    const id = localItem.id;
    if (handled.has(id)) continue;
    handled.add(id);

    const baseItem = baseMap.get(id);
    const remoteItem = remoteMap.get(id);

    if (baseList === null) {
      result.push(cloneManualItem(localItem));
      continue;
    }

    if (baseItem && remoteItem) {
      result.push({
        id,
        name: mergeField(baseItem.name, localItem.name, remoteItem.name),
        quantityLabel: mergeField(
          baseItem.quantityLabel,
          localItem.quantityLabel,
          remoteItem.quantityLabel
        ),
        checked: mergeField(baseItem.checked, localItem.checked, remoteItem.checked),
      });
    } else if (baseItem && !remoteItem) {
      if (!deepEqual(baseItem, localItem)) {
        result.push(cloneManualItem(localItem));
      }
    } else {
      result.push(cloneManualItem(localItem));
    }
  }

  for (const remoteItem of remoteList) {
    const id = remoteItem.id;
    if (handled.has(id)) continue;
    handled.add(id);

    if (baseList === null) {
      result.push(cloneManualItem(remoteItem));
      continue;
    }

    const baseItem = baseMap.get(id);
    if (baseItem) {
      if (!deepEqual(baseItem, remoteItem)) {
        result.push(cloneManualItem(remoteItem));
      }
    } else {
      result.push(cloneManualItem(remoteItem));
    }
  }

  return result;
}

function mergeCheckedAutoShoppingIds(
  baseIds: string[] | null,
  localIds: string[],
  remoteIds: string[]
): string[] {
  const baseSet = new Set(baseIds ?? []);
  const localSet = new Set(localIds);
  const remoteSet = new Set(remoteIds);

  const result: string[] = [];
  const seen = new Set<string>();

  const consider = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);

    if (baseIds === null) {
      result.push(id);
      return;
    }

    const inBase = baseSet.has(id);
    const inLocal = localSet.has(id);
    const inRemote = remoteSet.has(id);

    if (inLocal && inRemote) {
      result.push(id);
    } else if (!inBase && (inLocal || inRemote)) {
      result.push(id);
    }
    // If inBase and missing from either local or remote, honor the uncheck/removal
  };

  for (const id of localIds) consider(id);
  for (const id of remoteIds) consider(id);

  return result;
}

export function normalizeUsageLog(
  entries: UsageLogEntry[],
  maxEntries: number = MAX_USAGE_LOG_ENTRIES
): UsageLogEntry[] {
  const deduped: UsageLogEntry[] = [];
  const seen = new Set<string>();
  for (const entry of entries) {
    if (seen.has(entry.id)) continue;
    seen.add(entry.id);
    deduped.push(cloneUsageEntry(entry));
  }

  // FridgeKeeper prepends usageLog entries so newest is always index 0
  deduped.sort((a, b) => compareTimestampDesc(a.timestamp, b.timestamp, a.date, b.date));

  const safeMax = Math.max(0, Math.floor(maxEntries));
  return deduped.slice(0, safeMax);
}

function mergeUsageLog(
  baseLog: UsageLogEntry[] | null,
  localLog: UsageLogEntry[],
  remoteLog: UsageLogEntry[]
): UsageLogEntry[] {
  if (baseLog === null) {
    return normalizeUsageLog([...localLog, ...remoteLog], MAX_USAGE_LOG_ENTRIES);
  }

  const baseIds = new Set(baseLog.map((entry) => entry.id));
  const localIds = new Set(localLog.map((entry) => entry.id));
  const remoteIds = new Set(remoteLog.map((entry) => entry.id));

  const kept: UsageLogEntry[] = [];
  const seen = new Set<string>();

  const consider = (entry: UsageLogEntry) => {
    if (seen.has(entry.id)) return;
    seen.add(entry.id);

    const inBase = baseIds.has(entry.id);
    const inLocal = localIds.has(entry.id);
    const inRemote = remoteIds.has(entry.id);

    // Keep entries present on both sides, or newly added on either side since base.
    // Entries in base that were removed on either side (Undo / Clear Kitchen) stay deleted.
    if ((inLocal && inRemote) || (!inBase && (inLocal || inRemote))) {
      kept.push(entry);
    }
  };

  for (const entry of localLog) consider(entry);
  for (const entry of remoteLog) consider(entry);

  return normalizeUsageLog(kept, MAX_USAGE_LOG_ENTRIES);
}

function mergeSettings(
  base: AppSettings | null,
  local: AppSettings,
  remote: AppSettings
): AppSettings {
  if (base === null) {
    return {
      iconStyle: local.iconStyle,
      defaultCurrency: local.defaultCurrency,
      shelfLifeOverrides: {
        ...remote.shelfLifeOverrides,
        ...local.shelfLifeOverrides,
      },
    };
  }

  const iconStyle = mergeField(base.iconStyle, local.iconStyle, remote.iconStyle);
  const defaultCurrency = mergeField(
    base.defaultCurrency,
    local.defaultCurrency,
    remote.defaultCurrency
  );

  const mergedOverrides: Partial<Record<FoodCategory, number>> = {};
  const categoryKeys = new Set<FoodCategory>([
    ...(Object.keys(base.shelfLifeOverrides) as FoodCategory[]),
    ...(Object.keys(local.shelfLifeOverrides) as FoodCategory[]),
    ...(Object.keys(remote.shelfLifeOverrides) as FoodCategory[]),
  ]);

  for (const cat of categoryKeys) {
    const mergedVal = mergeField(
      base.shelfLifeOverrides[cat],
      local.shelfLifeOverrides[cat],
      remote.shelfLifeOverrides[cat]
    );
    if (mergedVal !== undefined) {
      mergedOverrides[cat] = mergedVal;
    }
  }

  return {
    iconStyle,
    defaultCurrency,
    shelfLifeOverrides: mergedOverrides,
  };
}

export function mergeKitchenState(
  base: FridgeKeeperState | null,
  local: FridgeKeeperState,
  remote: FridgeKeeperState
): FridgeKeeperState {
  return {
    version: Math.max(local.version || 1, remote.version || 1, 1),
    items: mergeItems(base ? base.items : null, local.items, remote.items),
    receipts: mergeReceipts(base ? base.receipts : null, local.receipts, remote.receipts),
    usageLog: mergeUsageLog(base ? base.usageLog : null, local.usageLog, remote.usageLog),
    manualShoppingList: mergeManualShoppingList(
      base ? base.manualShoppingList : null,
      local.manualShoppingList,
      remote.manualShoppingList
    ),
    checkedAutoShoppingIds: mergeCheckedAutoShoppingIds(
      base ? base.checkedAutoShoppingIds : null,
      local.checkedAutoShoppingIds,
      remote.checkedAutoShoppingIds
    ),
    settings: mergeSettings(base ? base.settings : null, local.settings, remote.settings),
  };
}
