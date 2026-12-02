export type StorageLocation = 'FRIDGE' | 'FREEZER' | 'CABINET';

export type ShelfZone =
  | 'freezer'
  | 'fridge_top'
  | 'fridge_mid'
  | 'fridge_crisper'
  | 'fridge_door'
  | 'cabinet_top'
  | 'cabinet_mid'
  | 'cabinet_bottom';

export type GroceryUnit = 'pcs' | 'kg' | 'g' | 'L' | 'ml' | 'pack';

export type FoodCategory =
  | 'dairy'
  | 'meat'
  | 'seafood'
  | 'eggs'
  | 'produce'
  | 'drinks'
  | 'sauces'
  | 'frozen'
  | 'grains'
  | 'canned'
  | 'snacks'
  | 'bakery'
  | 'spices_oil'
  | 'household'
  | 'other';

export type FoodIconKey =
  | 'milk'
  | 'cheese'
  | 'butter'
  | 'yogurt'
  | 'eggs'
  | 'beef'
  | 'chicken'
  | 'fish'
  | 'shrimp'
  | 'tofu'
  | 'apple'
  | 'banana'
  | 'orange'
  | 'berries'
  | 'tomato'
  | 'broccoli'
  | 'carrot'
  | 'greens'
  | 'onion'
  | 'mushroom'
  | 'juice'
  | 'water'
  | 'soda'
  | 'sauce'
  | 'ice_cream'
  | 'frozen_food'
  | 'rice'
  | 'pasta'
  | 'noodles'
  | 'bread'
  | 'cereal'
  | 'canned'
  | 'chips'
  | 'oil'
  | 'spices'
  | 'coffee'
  | 'cleaning'
  | 'box';

export interface InventoryItem {
  id: string;
  receiptId?: string;
  originalName: string;
  englishName: string;
  vietnameseName?: string;
  detectedLanguage: string;
  quantity: number;
  initialQuantity: number;
  unit: GroceryUnit;
  unitPrice: number;
  lineTotal: number;
  currency: string;
  location: StorageLocation;
  shelfZone: ShelfZone;
  category: FoodCategory;
  iconKey: FoodIconKey;
  emoji: string;
  purchaseDate: string; // YYYY-MM-DD
  shelfLifeDays: number;
  storeName?: string;
  addedAt: string; // ISO string
}

export interface ParsedReceiptLine {
  id: string;
  originalName: string;
  englishName: string;
  vietnameseName?: string;
  quantity: number;
  unit: GroceryUnit;
  unitPrice: number;
  lineTotal: number;
  category: FoodCategory;
  location: StorageLocation;
  iconKey: FoodIconKey;
  emoji: string;
  shelfLifeDays: number;
}

export interface ParsedReceiptDraft {
  storeName: string;
  purchaseDate: string;
  currency: string;
  receiptTotal: number;
  detectedLanguage: string;
  items: ParsedReceiptLine[];
}

export interface ReceiptRecord {
  id: string;
  storeName: string;
  purchaseDate: string;
  currency: string;
  receiptTotal: number;
  itemsSum: number;
  detectedLanguage: string;
  itemCount: number;
  items: Array<{
    originalName: string;
    englishName: string;
    vietnameseName?: string;
    quantity: number;
    unit: GroceryUnit;
    unitPrice: number;
    lineTotal: number;
    category: FoodCategory;
    location: StorageLocation;
  }>;
  createdAt: string;
}

export interface UsageLogEntry {
  id: string;
  itemId: string;
  itemName: string;
  amountUsed: number;
  unit: GroceryUnit;
  date: string; // YYYY-MM-DD
  timestamp: string;
}

export interface ManualShoppingItem {
  id: string;
  name: string;
  quantityLabel: string;
  checked: boolean;
}

export interface AppSettings {
  iconStyle: 'illustrated' | 'emoji';
  defaultCurrency: string;
  shelfLifeOverrides: Partial<Record<FoodCategory, number>>;
}

export interface FridgeKeeperState {
  version: number;
  items: InventoryItem[];
  receipts: ReceiptRecord[];
  usageLog: UsageLogEntry[];
  manualShoppingList: ManualShoppingItem[];
  checkedAutoShoppingIds: string[];
  settings: AppSettings;
}

export type ActiveTab = 'kitchen' | 'shopping' | 'insights' | 'history';
