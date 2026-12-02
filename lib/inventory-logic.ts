import type {
  AppSettings,
  FoodCategory,
  FoodIconKey,
  FridgeKeeperState,
  GroceryUnit,
  InventoryItem,
  ParsedReceiptLine,
  ReceiptRecord,
  ShelfZone,
  StorageLocation,
  UsageLogEntry,
} from './types';

export const DEFAULT_SHELF_LIFE_DAYS: Record<FoodCategory, number> = {
  dairy: 7,
  meat: 3,
  seafood: 2,
  eggs: 21,
  produce: 6,
  drinks: 14,
  sauces: 90,
  frozen: 90,
  grains: 365,
  canned: 365,
  snacks: 90,
  bakery: 5,
  spices_oil: 365,
  household: 730,
  other: 30,
};

export const CATEGORY_LABELS: Record<FoodCategory, string> = {
  dairy: 'Dairy',
  meat: 'Meat & Poultry',
  seafood: 'Seafood',
  eggs: 'Eggs',
  produce: 'Fresh Produce',
  drinks: 'Drinks',
  sauces: 'Sauces & Condiments',
  frozen: 'Frozen',
  grains: 'Rice, Pasta & Noodles',
  canned: 'Canned Goods',
  snacks: 'Snacks & Cereal',
  bakery: 'Bread & Bakery',
  spices_oil: 'Oil & Spices',
  household: 'Household & Cleaning',
  other: 'Other Groceries',
};

export const CATEGORY_COLORS: Record<FoodCategory, string> = {
  dairy: '#0284C7',
  meat: '#DC2626',
  seafood: '#0891B2',
  eggs: '#D97706',
  produce: '#16A34A',
  drinks: '#2563EB',
  sauces: '#B45309',
  frozen: '#38BDF8',
  grains: '#CA8A04',
  canned: '#EA580C',
  snacks: '#9333EA',
  bakery: '#C2410C',
  spices_oil: '#65A30D',
  household: '#64748B',
  other: '#475569',
};

export const LANGUAGE_LABELS: Record<string, string> = {
  en: 'English',
  vi: 'Vietnamese',
  ms: 'Malay',
  zh: 'Chinese',
  ja: 'Japanese',
  th: 'Thai',
};

export const DEFAULT_CURRENCY = 'MYR';

export const SUPPORTED_CURRENCIES = [
  'MYR',
  'USD',
  'VND',
  'JPY',
  'THB',
  'CNY',
  'SGD',
  'EUR',
  'GBP',
] as const;

export const ZERO_DECIMAL_CURRENCIES = new Set(['VND', 'JPY', 'KRW', 'IDR']);

export const VALID_UNITS: GroceryUnit[] = ['pcs', 'kg', 'g', 'L', 'ml', 'pack'];
export const VALID_LOCATIONS: StorageLocation[] = ['FRIDGE', 'FREEZER', 'CABINET'];
export const VALID_CATEGORIES: FoodCategory[] = Object.keys(
  DEFAULT_SHELF_LIFE_DAYS
) as FoodCategory[];

export const VALID_SHELF_ZONES_BY_LOCATION: Record<StorageLocation, readonly ShelfZone[]> = {
  FREEZER: ['freezer'],
  FRIDGE: ['fridge_top', 'fridge_mid', 'fridge_crisper', 'fridge_door'],
  CABINET: ['cabinet_top', 'cabinet_mid', 'cabinet_bottom'],
};

export function createEmptyState(
  defaultCurrency: string = DEFAULT_CURRENCY
): FridgeKeeperState {
  return {
    version: 1,
    items: [],
    receipts: [],
    usageLog: [],
    manualShoppingList: [],
    checkedAutoShoppingIds: [],
    settings: {
      iconStyle: 'illustrated',
      defaultCurrency,
      shelfLifeOverrides: {},
    },
  };
}

export function getTodayIso(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function daysBetweenIso(startIso: string, endIso: string): number {
  const start = new Date(`${startIso}T00:00:00Z`).getTime();
  const end = new Date(`${endIso}T00:00:00Z`).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return 0;
  return Math.floor((end - start) / (1000 * 60 * 60 * 24));
}

export function assignShelfZone(
  location: StorageLocation,
  category: FoodCategory
): ShelfZone {
  if (location === 'FREEZER') return 'freezer';
  if (location === 'FRIDGE') {
    if (category === 'drinks' || category === 'sauces' || category === 'eggs') {
      return 'fridge_door';
    }
    if (category === 'produce') {
      return 'fridge_crisper';
    }
    if (category === 'dairy') {
      return 'fridge_top';
    }
    return 'fridge_mid';
  }
  // CABINET
  if (category === 'grains' || category === 'bakery') return 'cabinet_top';
  if (category === 'canned' || category === 'spices_oil') return 'cabinet_mid';
  return 'cabinet_bottom';
}

interface HeuristicMatch {
  keywords: string[];
  category: FoodCategory;
  location: StorageLocation;
  iconKey: FoodIconKey;
  emoji: string;
  shelfLifeDays?: number;
}

const HEURISTIC_RULES: HeuristicMatch[] = [
  {
    keywords: ['ice cream', 'gelato', 'sorbet', 'aiskrim', 'kem ', 'アイスクリーム', '冰淇淋', 'ไอศกรีม'],
    category: 'frozen',
    location: 'FREEZER',
    iconKey: 'ice_cream',
    emoji: '🍨',
    shelfLifeDays: 60,
  },
  {
    keywords: ['frozen', 'dumpling', 'gyoza', 'nugget', 'french fries', 'đông lạnh', 'sejuk beku', '冷凍', '冷冻', 'แช่แข็ง', 'pizza'],
    category: 'frozen',
    location: 'FREEZER',
    iconKey: 'frozen_food',
    emoji: '🧊',
    shelfLifeDays: 90,
  },
  {
    keywords: ['milk', 'sữa tươi', 'susu', '牛乳', 'ミルク', '牛奶', 'นม', 'oat milk', 'soy milk'],
    category: 'dairy',
    location: 'FRIDGE',
    iconKey: 'milk',
    emoji: '🥛',
    shelfLifeDays: 7,
  },
  {
    keywords: ['yogurt', 'yoghurt', 'sữa chua', 'ヨーグルト', '酸奶', 'โยเกิร์ต'],
    category: 'dairy',
    location: 'FRIDGE',
    iconKey: 'yogurt',
    emoji: '🥣',
    shelfLifeDays: 10,
  },
  {
    keywords: ['cheese', 'cheddar', 'mozzarella', 'phô mai', 'keju', 'チーズ', '奶酪', 'ชีส'],
    category: 'dairy',
    location: 'FRIDGE',
    iconKey: 'cheese',
    emoji: '🧀',
    shelfLifeDays: 21,
  },
  {
    keywords: ['butter', 'margarine', 'bơ ', 'mentega', 'バター', '黄油', 'เนย'],
    category: 'dairy',
    location: 'FRIDGE',
    iconKey: 'butter',
    emoji: '🧈',
    shelfLifeDays: 30,
  },
  {
    keywords: ['egg', 'trứng', 'telur', '卵', 'たまご', '鸡蛋', 'ไข่'],
    category: 'eggs',
    location: 'FRIDGE',
    iconKey: 'eggs',
    emoji: '🥚',
    shelfLifeDays: 21,
  },
  {
    keywords: ['chicken', 'poultry', 'gà', 'ayam', '鶏', 'チキン', '鸡肉', 'ไก่'],
    category: 'meat',
    location: 'FRIDGE',
    iconKey: 'chicken',
    emoji: '🍗',
    shelfLifeDays: 3,
  },
  {
    keywords: ['beef', 'steak', 'pork', 'lamb', 'bacon', 'sausage', 'ham', 'thịt', 'daging', '牛', '豚', '肉', 'หมู', 'เนื้อ'],
    category: 'meat',
    location: 'FRIDGE',
    iconKey: 'beef',
    emoji: '🥩',
    shelfLifeDays: 3,
  },
  {
    keywords: ['shrimp', 'prawn', 'tôm', 'udang', 'エビ', '虾', 'กุ้ง'],
    category: 'seafood',
    location: 'FRIDGE',
    iconKey: 'shrimp',
    emoji: '🦐',
    shelfLifeDays: 2,
  },
  {
    keywords: ['salmon', 'tuna', 'fish', 'fillet', 'cá ', 'ikan', '魚', 'サーモン', '鱼', 'ปลา'],
    category: 'seafood',
    location: 'FRIDGE',
    iconKey: 'fish',
    emoji: '🐟',
    shelfLifeDays: 2,
  },
  {
    keywords: ['tofu', 'đậu phụ', 'tauhu', '豆腐', 'เต้าหู้'],
    category: 'dairy',
    location: 'FRIDGE',
    iconKey: 'tofu',
    emoji: '🧊',
    shelfLifeDays: 6,
  },
  {
    keywords: ['apple', 'táo', 'epal', 'りんご', '苹果', 'แอปเปิ้ล'],
    category: 'produce',
    location: 'FRIDGE',
    iconKey: 'apple',
    emoji: '🍎',
    shelfLifeDays: 14,
  },
  {
    keywords: ['banana', 'chuối', 'pisang', 'バナナ', '香蕉', 'กล้วย'],
    category: 'produce',
    location: 'FRIDGE',
    iconKey: 'banana',
    emoji: '🍌',
    shelfLifeDays: 5,
  },
  {
    keywords: ['orange', 'lemon', 'lime', 'citrus', 'cam ', 'oren', 'オレンジ', '橙', 'ส้ม'],
    category: 'produce',
    location: 'FRIDGE',
    iconKey: 'orange',
    emoji: '🍊',
    shelfLifeDays: 12,
  },
  {
    keywords: ['berry', 'strawberry', 'blueberry', 'grape', 'dâu', 'いちご', '草莓', 'สตรอว์เบอร์รี่'],
    category: 'produce',
    location: 'FRIDGE',
    iconKey: 'berries',
    emoji: '🍓',
    shelfLifeDays: 4,
  },
  {
    keywords: ['tomato', 'cà chua', 'トマト', '番茄', 'มะเขือเทศ'],
    category: 'produce',
    location: 'FRIDGE',
    iconKey: 'tomato',
    emoji: '🍅',
    shelfLifeDays: 7,
  },
  {
    keywords: ['broccoli', 'bông cải', 'brokoli', 'ブロッコリー', '西兰花', 'บรอกโคลี'],
    category: 'produce',
    location: 'FRIDGE',
    iconKey: 'broccoli',
    emoji: '🥦',
    shelfLifeDays: 5,
  },
  {
    keywords: ['carrot', 'cà rốt', 'lobak', 'にんじん', '胡萝卜', 'แครอท'],
    category: 'produce',
    location: 'FRIDGE',
    iconKey: 'carrot',
    emoji: '🥕',
    shelfLifeDays: 14,
  },
  {
    keywords: ['mushroom', 'nấm', 'cendawan', 'きのこ', '蘑菇', 'เห็ด'],
    category: 'produce',
    location: 'FRIDGE',
    iconKey: 'mushroom',
    emoji: '🍄',
    shelfLifeDays: 5,
  },
  {
    keywords: ['onion', 'garlic', 'shallot', 'hành', 'tỏi', 'bawang', '玉ねぎ', '洋葱', 'หอม'],
    category: 'produce',
    location: 'FRIDGE',
    iconKey: 'onion',
    emoji: '🧅',
    shelfLifeDays: 21,
  },
  {
    keywords: ['spinach', 'lettuce', 'cabbage', 'kale', 'bok choy', 'rau', 'sayur', 'sawi', 'ผัก', '野菜', '青菜', 'salad', 'avocado', 'cucumber'],
    category: 'produce',
    location: 'FRIDGE',
    iconKey: 'greens',
    emoji: '🥬',
    shelfLifeDays: 5,
  },
  {
    keywords: ['juice', 'nước ép', 'jus', 'ジュース', '果汁', 'น้ำผลไม้'],
    category: 'drinks',
    location: 'FRIDGE',
    iconKey: 'juice',
    emoji: '🧃',
    shelfLifeDays: 10,
  },
  {
    keywords: ['water', 'nước suối', 'air mineral', '水', 'น้ำดื่ม'],
    category: 'drinks',
    location: 'FRIDGE',
    iconKey: 'water',
    emoji: '💧',
    shelfLifeDays: 180,
  },
  {
    keywords: ['soda', 'cola', 'tea', 'trà', 'teh', 'お茶', '茶', 'ชา', 'drink', 'beer'],
    category: 'drinks',
    location: 'FRIDGE',
    iconKey: 'soda',
    emoji: '🥤',
    shelfLifeDays: 60,
  },
  {
    keywords: ['sauce', 'ketchup', 'mayo', 'mustard', 'soy sauce', 'fish sauce', 'sambal', 'chilli', 'nước mắm', 'tương', 'sos', '醤油', 'ソース', '酱油', 'ซอส'],
    category: 'sauces',
    location: 'FRIDGE',
    iconKey: 'sauce',
    emoji: '🫙',
    shelfLifeDays: 90,
  },
  {
    keywords: ['bread', 'loaf', 'bun', 'baguette', 'croissant', 'bánh mì', 'roti', 'パン', '面包', 'ขนมปัง'],
    category: 'bakery',
    location: 'CABINET',
    iconKey: 'bread',
    emoji: '🍞',
    shelfLifeDays: 5,
  },
  {
    keywords: ['rice', 'jasmine', 'basmati', 'gạo', 'beras', '米', 'ข้าว'],
    category: 'grains',
    location: 'CABINET',
    iconKey: 'rice',
    emoji: '🍚',
    shelfLifeDays: 365,
  },
  {
    keywords: ['instant noodle', 'ramen', 'mì gói', 'maggi', 'mee segera', 'カップ麺', '方便面', 'มาม่า', 'noodle', 'phở'],
    category: 'grains',
    location: 'CABINET',
    iconKey: 'noodles',
    emoji: '🍜',
    shelfLifeDays: 180,
  },
  {
    keywords: ['pasta', 'spaghetti', 'macaroni', 'penne', 'パスタ', '意面', 'พาสต้า', 'flour', 'oats'],
    category: 'grains',
    location: 'CABINET',
    iconKey: 'pasta',
    emoji: '🍝',
    shelfLifeDays: 365,
  },
  {
    keywords: ['cereal', 'granola', 'cornflakes', 'oatmeal', 'ngũ cốc', 'シリアル', '麦片', 'ซีเรียล'],
    category: 'snacks',
    location: 'CABINET',
    iconKey: 'cereal',
    emoji: '🥣',
    shelfLifeDays: 180,
  },
  {
    keywords: ['can ', 'canned', 'sardine', 'baked beans', 'soup', 'đồ hộp', 'tin ', '缶詰', '罐头', 'กระป๋อง'],
    category: 'canned',
    location: 'CABINET',
    iconKey: 'canned',
    emoji: '🥫',
    shelfLifeDays: 365,
  },
  {
    keywords: ['oil', 'olive oil', 'cooking oil', 'dầu ăn', 'minyak', '油', 'น้ำมัน'],
    category: 'spices_oil',
    location: 'CABINET',
    iconKey: 'oil',
    emoji: '🫒',
    shelfLifeDays: 365,
  },
  {
    keywords: ['salt', 'pepper', 'sugar', 'spice', 'curry', 'seasoning', 'muối', 'đường', 'tiêu', 'garam', 'gula', '塩', '砂糖', '盐', 'เกลือ'],
    category: 'spices_oil',
    location: 'CABINET',
    iconKey: 'spices',
    emoji: '🧂',
    shelfLifeDays: 365,
  },
  {
    keywords: ['coffee', 'cocoa', 'cà phê', 'kopi', 'コーヒー', '咖啡', 'กาแฟ'],
    category: 'snacks',
    location: 'CABINET',
    iconKey: 'coffee',
    emoji: '☕',
    shelfLifeDays: 180,
  },
  {
    keywords: ['chip', 'crisp', 'cracker', 'biscuit', 'cookie', 'chocolate', 'snack', 'bánh', 'keropok', 'お菓子', '零食', 'ขนม'],
    category: 'snacks',
    location: 'CABINET',
    iconKey: 'chips',
    emoji: '🥨',
    shelfLifeDays: 90,
  },
  {
    keywords: ['soap', 'detergent', 'dishwash', 'bleach', 'tissue', 'paper towel', 'cleaner', 'sponge', 'xà phòng', 'nước rửa', 'sabun', '洗剤', '洗衣液', 'น้ำยาล้างจาน'],
    category: 'household',
    location: 'CABINET',
    iconKey: 'cleaning',
    emoji: '🧴',
    shelfLifeDays: 730,
  },
];

export function classifyItemHeuristic(
  originalName: string,
  englishName?: string
): {
  category: FoodCategory;
  location: StorageLocation;
  shelfZone: ShelfZone;
  iconKey: FoodIconKey;
  emoji: string;
  shelfLifeDays: number;
} {
  const haystack = `${originalName} ${englishName ?? ''}`.toLowerCase();
  for (const rule of HEURISTIC_RULES) {
    if (rule.keywords.some((kw) => haystack.includes(kw))) {
      return {
        category: rule.category,
        location: rule.location,
        shelfZone: assignShelfZone(rule.location, rule.category),
        iconKey: rule.iconKey,
        emoji: rule.emoji,
        shelfLifeDays: rule.shelfLifeDays ?? DEFAULT_SHELF_LIFE_DAYS[rule.category],
      };
    }
  }
  return {
    category: 'other',
    location: 'CABINET',
    shelfZone: 'cabinet_bottom',
    iconKey: 'box',
    emoji: '📦',
    shelfLifeDays: DEFAULT_SHELF_LIFE_DAYS.other,
  };
}

export function reconcileReceiptTotal(
  items: Array<{ lineTotal: number }>,
  receiptTotal: number,
  currency: string = DEFAULT_CURRENCY
): {
  itemsSum: number;
  receiptTotal: number;
  difference: number;
  matches: boolean;
} {
  const itemsSum = roundMoney(
    items.reduce((acc, item) => acc + (Number.isFinite(item.lineTotal) ? item.lineTotal : 0), 0)
  );
  const safeReceiptTotal = roundMoney(Number.isFinite(receiptTotal) ? receiptTotal : 0);
  const difference = roundMoney(safeReceiptTotal - itemsSum);
  const tolerance = ZERO_DECIMAL_CURRENCIES.has(currency.toUpperCase()) ? 1 : 0.05;
  return {
    itemsSum,
    receiptTotal: safeReceiptTotal,
    difference,
    matches: Math.abs(difference) <= tolerance,
  };
}

export function roundMoney(val: number): number {
  return Math.round(val * 100) / 100;
}

export function roundQty(val: number): number {
  return Math.round(val * 1000) / 1000;
}

export function formatMoney(amount: number, currency: string = DEFAULT_CURRENCY): string {
  const code = (currency || DEFAULT_CURRENCY).toUpperCase();
  const zeroDecimal = ZERO_DECIMAL_CURRENCIES.has(code);
  const formatted = amount.toLocaleString('en-US', {
    minimumFractionDigits: zeroDecimal ? 0 : 2,
    maximumFractionDigits: zeroDecimal ? 0 : 2,
  });
  const symbolMap: Record<string, string> = {
    USD: '$',
    MYR: 'RM ',
    VND: '₫',
    JPY: '¥',
    CNY: '¥',
    THB: '฿',
    SGD: 'S$',
    EUR: '€',
    GBP: '£',
  };
  const prefix = symbolMap[code];
  if (code === 'VND') return `${formatted}₫`;
  if (prefix) return `${prefix}${formatted}`;
  return `${code} ${formatted}`;
}

export function formatQuantityBadge(quantity: number, unit: GroceryUnit): string {
  const q = Math.max(0, roundQty(quantity));
  if (q === 0) return 'Empty';
  if (unit === 'kg') {
    if (q < 1) return `${Math.round(q * 1000)}g`;
    return `${trimTrailingZeros(q)}kg`;
  }
  if (unit === 'g') {
    if (q >= 1000 && q % 100 === 0) return `${trimTrailingZeros(q / 1000)}kg`;
    return `${trimTrailingZeros(q)}g`;
  }
  if (unit === 'L') {
    if (q < 1) return `${Math.round(q * 1000)}ml`;
    return `${trimTrailingZeros(q)}L`;
  }
  if (unit === 'ml') {
    if (q >= 1000 && q % 100 === 0) return `${trimTrailingZeros(q / 1000)}L`;
    return `${trimTrailingZeros(q)}ml`;
  }
  if (unit === 'pack') {
    return `${trimTrailingZeros(q)} pk`;
  }
  return `x${trimTrailingZeros(q)}`;
}

function trimTrailingZeros(n: number): string {
  return Number(n.toFixed(2)).toString();
}

export interface QuickStepOption {
  label: string;
  amount: number;
  unit: GroceryUnit;
}

export function getQuickUseSteps(unit: GroceryUnit): QuickStepOption[] {
  switch (unit) {
    case 'kg':
      return [
        { label: '-100g', amount: 100, unit: 'g' },
        { label: '-200g', amount: 200, unit: 'g' },
        { label: '-500g', amount: 500, unit: 'g' },
      ];
    case 'g':
      return [
        { label: '-50g', amount: 50, unit: 'g' },
        { label: '-100g', amount: 100, unit: 'g' },
        { label: '-200g', amount: 200, unit: 'g' },
      ];
    case 'L':
      return [
        { label: '-200ml', amount: 200, unit: 'ml' },
        { label: '-250ml', amount: 250, unit: 'ml' },
        { label: '-500ml', amount: 500, unit: 'ml' },
      ];
    case 'ml':
      return [
        { label: '-50ml', amount: 50, unit: 'ml' },
        { label: '-100ml', amount: 100, unit: 'ml' },
        { label: '-250ml', amount: 250, unit: 'ml' },
      ];
    case 'pack':
      return [
        { label: '-0.5 pk', amount: 0.5, unit: 'pack' },
        { label: '-1 pk', amount: 1, unit: 'pack' },
      ];
    case 'pcs':
    default:
      return [
        { label: '-0.5', amount: 0.5, unit: 'pcs' },
        { label: '-1', amount: 1, unit: 'pcs' },
        { label: '-2', amount: 2, unit: 'pcs' },
      ];
  }
}

export function getDefaultTapUseAmount(item: InventoryItem): {
  amount: number;
  unit: GroceryUnit;
} {
  switch (item.unit) {
    case 'kg':
      return { amount: 200, unit: 'g' };
    case 'g':
      return { amount: Math.min(100, Math.max(25, Math.round(item.initialQuantity * 0.2))), unit: 'g' };
    case 'L':
      return { amount: 250, unit: 'ml' };
    case 'ml':
      return { amount: Math.min(200, Math.max(50, Math.round(item.initialQuantity * 0.2))), unit: 'ml' };
    case 'pack':
      return { amount: 1, unit: 'pack' };
    case 'pcs':
    default:
      return { amount: 1, unit: 'pcs' };
  }
}

export function convertUnitAmount(
  amount: number,
  fromUnit: GroceryUnit,
  toUnit: GroceryUnit
): number {
  if (fromUnit === toUnit) return amount;
  if (fromUnit === 'g' && toUnit === 'kg') return amount / 1000;
  if (fromUnit === 'kg' && toUnit === 'g') return amount * 1000;
  if (fromUnit === 'ml' && toUnit === 'L') return amount / 1000;
  if (fromUnit === 'L' && toUnit === 'ml') return amount * 1000;
  return amount;
}

export function applyQuantityChange(
  item: InventoryItem,
  delta: number, // negative to consume, positive to add
  deltaUnit: GroceryUnit = item.unit
): { nextQuantity: number; actualUsed: number } {
  const convertedDelta = convertUnitAmount(delta, deltaUnit, item.unit);
  const rawNext = roundQty(item.quantity + convertedDelta);
  const nextQuantity = Math.max(0, rawNext);
  const actualUsed =
    convertedDelta < 0 ? roundQty(Math.max(0, item.quantity - nextQuantity)) : 0;
  return { nextQuantity, actualUsed };
}

export interface ItemAlertStatus {
  isDepleted: boolean;
  isLowStock: boolean;
  daysSincePurchase: number;
  shelfLifeDays: number;
  daysUntilExpiry: number;
  expiryStatus: 'fresh' | 'soon' | 'expired';
  percentRemaining: number;
}

export function getItemAlertStatus(
  item: InventoryItem,
  todayIso: string,
  shelfLifeOverrides?: Partial<Record<FoodCategory, number>>
): ItemAlertStatus {
  const daysSincePurchase = Math.max(0, daysBetweenIso(item.purchaseDate, todayIso));
  const shelfLifeDays =
    shelfLifeOverrides?.[item.category] ??
    item.shelfLifeDays ??
    DEFAULT_SHELF_LIFE_DAYS[item.category];
  const daysUntilExpiry = shelfLifeDays - daysSincePurchase;

  const isDepleted = item.quantity <= 0;
  const percentRemaining =
    item.initialQuantity > 0
      ? Math.min(100, Math.max(0, Math.round((item.quantity / item.initialQuantity) * 100)))
      : isDepleted
        ? 0
        : 100;

  const isCountUnit = item.unit === 'pcs' || item.unit === 'pack';
  const isLowStock =
    !isDepleted &&
    (percentRemaining <= 20 || (isCountUnit && item.initialQuantity > 1 && item.quantity <= 1));

  let expiryStatus: 'fresh' | 'soon' | 'expired' = 'fresh';
  if (!isDepleted) {
    const soonThreshold = shelfLifeDays <= 7 ? 2 : 3;
    if (daysUntilExpiry < 0) {
      expiryStatus = 'expired';
    } else if (daysUntilExpiry <= soonThreshold) {
      expiryStatus = 'soon';
    }
  }

  return {
    isDepleted,
    isLowStock,
    daysSincePurchase,
    shelfLifeDays,
    daysUntilExpiry,
    expiryStatus,
    percentRemaining,
  };
}

export interface AutoShoppingEntry {
  itemId: string;
  name: string;
  originalName: string;
  reason: 'empty' | 'low';
  remainingLabel: string;
  suggestedQuantityLabel: string;
  category: FoodCategory;
  location: StorageLocation;
  emoji: string;
  checked: boolean;
}

export function buildAutoShoppingList(
  items: InventoryItem[],
  todayIso: string,
  checkedAutoIds: string[],
  shelfLifeOverrides?: Partial<Record<FoodCategory, number>>
): AutoShoppingEntry[] {
  const checkedSet = new Set(checkedAutoIds);
  const entries: AutoShoppingEntry[] = [];

  for (const item of items) {
    const alert = getItemAlertStatus(item, todayIso, shelfLifeOverrides);
    if (alert.isDepleted || alert.isLowStock) {
      entries.push({
        itemId: item.id,
        name: item.englishName || item.originalName,
        originalName: item.originalName,
        reason: alert.isDepleted ? 'empty' : 'low',
        remainingLabel: formatQuantityBadge(item.quantity, item.unit),
        suggestedQuantityLabel: formatQuantityBadge(
          Math.max(1, item.initialQuantity),
          item.unit
        ),
        category: item.category,
        location: item.location,
        emoji: item.emoji,
        checked: checkedSet.has(item.id),
      });
    }
  }

  return entries.sort((a, b) => {
    if (a.checked !== b.checked) return a.checked ? 1 : -1;
    if (a.reason !== b.reason) return a.reason === 'empty' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

export interface CategorySpendSlice {
  category: FoodCategory;
  label: string;
  color: string;
  amount: number;
  percentage: number;
}

export interface UsageVelocityItem {
  itemId: string;
  itemName: string;
  unit: GroceryUnit;
  totalUsed: number;
  usageCount: number;
  perWeekRate: number;
  rateLabel: string;
}

export interface SpendingInsights {
  primaryCurrency: string;
  availableCurrencies: string[];
  totalSpentAllTime: number;
  spentThisWeek: number;
  spentThisMonth: number;
  receiptCount: number;
  perReceiptSeries: Array<{ id: string; label: string; sublabel: string; amount: number; currency: string }>;
  weeklySeries: Array<{ label: string; amount: number }>;
  monthlySeries: Array<{ label: string; amount: number }>;
  categoryBreakdown: CategorySpendSlice[];
  topUsedItems: UsageVelocityItem[];
}

export function computeSpendingInsights(
  receipts: ReceiptRecord[],
  items: InventoryItem[],
  usageLog: UsageLogEntry[],
  todayIso: string,
  defaultCurrency: string = DEFAULT_CURRENCY,
  selectedCurrency?: string
): SpendingInsights {
  // Determine available & dominant currency
  const currencyCounts = new Map<string, number>();
  for (const r of receipts) {
    const c = (r.currency || defaultCurrency).toUpperCase();
    currencyCounts.set(c, (currencyCounts.get(c) ?? 0) + 1);
  }
  const availableCurrencies = Array.from(currencyCounts.keys());
  if (availableCurrencies.length === 0) {
    availableCurrencies.push(defaultCurrency.toUpperCase());
  }

  let dominantCurrency = defaultCurrency.toUpperCase();
  let maxCount = 0;
  for (const [c, count] of currencyCounts.entries()) {
    if (count > maxCount) {
      maxCount = count;
      dominantCurrency = c;
    }
  }

  const primaryCurrency =
    selectedCurrency && availableCurrencies.includes(selectedCurrency.toUpperCase())
      ? selectedCurrency.toUpperCase()
      : dominantCurrency;

  const filteredReceipts = receipts.filter(
    (r) => (r.currency || primaryCurrency).toUpperCase() === primaryCurrency
  );

  let totalSpentAllTime = 0;
  let spentThisWeek = 0;
  let spentThisMonth = 0;

  for (const r of filteredReceipts) {
    const amt = Number.isFinite(r.receiptTotal) ? r.receiptTotal : 0;
    totalSpentAllTime += amt;
    const ageDays = daysBetweenIso(r.purchaseDate, todayIso);
    if (ageDays >= 0 && ageDays < 7) {
      spentThisWeek += amt;
    }
    if (ageDays >= 0 && ageDays < 30) {
      spentThisMonth += amt;
    }
  }

  const perReceiptSeries = [...filteredReceipts]
    .sort((a, b) => a.purchaseDate.localeCompare(b.purchaseDate))
    .slice(-8)
    .map((r) => ({
      id: r.id,
      label: r.storeName.length > 14 ? `${r.storeName.slice(0, 12)}…` : r.storeName,
      sublabel: r.purchaseDate,
      amount: roundMoney(r.receiptTotal),
      currency: r.currency || primaryCurrency,
    }));

  // Last 6 weeks buckets (W-5 .. This Week)
  const weeklySeries: Array<{ label: string; amount: number }> = [];
  for (let w = 5; w >= 0; w--) {
    const startAge = w * 7;
    const endAge = (w + 1) * 7 - 1;
    let sum = 0;
    for (const r of filteredReceipts) {
      const age = daysBetweenIso(r.purchaseDate, todayIso);
      if (age >= startAge && age <= endAge) {
        sum += r.receiptTotal;
      }
    }
    weeklySeries.push({
      label: w === 0 ? 'This wk' : w === 1 ? 'Last wk' : `${w}w ago`,
      amount: roundMoney(sum),
    });
  }

  // Last 6 months buckets
  const monthlySeries: Array<{ label: string; amount: number }> = [];
  const todayDate = new Date(`${todayIso}T00:00:00Z`);
  for (let m = 5; m >= 0; m--) {
    const d = new Date(Date.UTC(todayDate.getUTCFullYear(), todayDate.getUTCMonth() - m, 1));
    const prefix = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
    let sum = 0;
    for (const r of filteredReceipts) {
      if (r.purchaseDate.startsWith(prefix)) {
        sum += r.receiptTotal;
      }
    }
    monthlySeries.push({ label, amount: roundMoney(sum) });
  }

  // Category breakdown from receipt line items (or inventory fallback)
  const catTotals = new Map<FoodCategory, number>();
  const sourceLines =
    filteredReceipts.length > 0
      ? filteredReceipts.flatMap((r) => r.items)
      : items.filter((i) => (i.currency || primaryCurrency).toUpperCase() === primaryCurrency);

  for (const line of sourceLines) {
    const prev = catTotals.get(line.category) ?? 0;
    catTotals.set(line.category, prev + (Number.isFinite(line.lineTotal) ? line.lineTotal : 0));
  }

  const totalCatSpend = Array.from(catTotals.values()).reduce((a, b) => a + b, 0);
  const categoryBreakdown: CategorySpendSlice[] = Array.from(catTotals.entries())
    .filter(([, amount]) => amount > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([category, amount]) => ({
      category,
      label: CATEGORY_LABELS[category],
      color: CATEGORY_COLORS[category],
      amount: roundMoney(amount),
      percentage: totalCatSpend > 0 ? Math.round((amount / totalCatSpend) * 1000) / 10 : 0,
    }));

  // Most-used items & depletion rate grouped by itemId + compatible unit family
  const unitFamily = (u: GroceryUnit) =>
    u === 'g' || u === 'kg' ? 'mass' : u === 'ml' || u === 'L' ? 'vol' : u;
  const usageByItem = new Map<
    string,
    { itemId: string; itemName: string; unit: GroceryUnit; totalUsed: number; usageCount: number; earliestDate: string }
  >();
  for (const entry of usageLog) {
    const key = `${entry.itemId || entry.itemName.toLowerCase()}::${unitFamily(entry.unit)}`;
    const existing = usageByItem.get(key);
    if (!existing) {
      usageByItem.set(key, {
        itemId: entry.itemId,
        itemName: entry.itemName,
        unit: entry.unit,
        totalUsed: entry.amountUsed,
        usageCount: 1,
        earliestDate: entry.date,
      });
    } else {
      const converted = convertUnitAmount(entry.amountUsed, entry.unit, existing.unit);
      existing.totalUsed = roundQty(existing.totalUsed + converted);
      existing.usageCount += 1;
      if (entry.date < existing.earliestDate) {
        existing.earliestDate = entry.date;
      }
    }
  }

  const topUsedItems: UsageVelocityItem[] = Array.from(usageByItem.values())
    .map((u) => {
      const spanDays = Math.max(1, daysBetweenIso(u.earliestDate, todayIso) + 1);
      const weeks = Math.max(1 / 7, spanDays / 7);
      const perWeekRate = roundQty(u.totalUsed / weeks);
      return {
        itemId: u.itemId,
        itemName: u.itemName,
        unit: u.unit,
        totalUsed: u.totalUsed,
        usageCount: u.usageCount,
        perWeekRate,
        rateLabel: `${formatQuantityBadge(perWeekRate, u.unit)} / wk`,
      };
    })
    .sort((a, b) => b.usageCount - a.usageCount || b.totalUsed - a.totalUsed)
    .slice(0, 6);

  return {
    primaryCurrency,
    availableCurrencies,
    totalSpentAllTime: roundMoney(totalSpentAllTime),
    spentThisWeek: roundMoney(spentThisWeek),
    spentThisMonth: roundMoney(spentThisMonth),
    receiptCount: filteredReceipts.length,
    perReceiptSeries,
    weeklySeries,
    monthlySeries,
    categoryBreakdown,
    topUsedItems,
  };
}

// --- Export & Import (JSON & CSV) ---

export function exportStateToJson(state: FridgeKeeperState): string {
  return JSON.stringify(state, null, 2);
}

export function parseImportedJsonState(raw: string): {
  ok: true;
  state: FridgeKeeperState;
} | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(raw) as Partial<FridgeKeeperState>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.items)) {
      return { ok: false, error: 'Invalid FridgeKeeper JSON file: missing items array.' };
    }
    const today = getTodayIso();
    const nowIso = new Date().toISOString();

    const sanitizedItems: InventoryItem[] = parsed.items
      .filter((i): i is InventoryItem => Boolean(i && typeof i === 'object' && (i.englishName || i.originalName)))
      .map((item, idx) => {
        const originalName = String(item.originalName || item.englishName || `Item ${idx + 1}`).slice(0, 120);
        const englishName = String(item.englishName || originalName).slice(0, 120);

        const hasValidLoc = VALID_LOCATIONS.includes(item.location);
        const hasValidCat = VALID_CATEGORIES.includes(item.category);
        const hasIconKey = typeof item.iconKey === 'string' && item.iconKey.length > 0;
        const hasEmoji = typeof item.emoji === 'string' && item.emoji.trim().length > 0;
        const hasShelfLife = Number.isFinite(Number(item.shelfLifeDays)) && Number(item.shelfLifeDays) >= 1;

        // Only run keyword heuristic when at least one stored field is missing/invalid (D6)
        const fallback =
          hasValidLoc && hasValidCat && hasIconKey && hasEmoji && hasShelfLife
            ? null
            : classifyItemHeuristic(originalName, englishName);

        const location: StorageLocation = hasValidLoc ? item.location : fallback!.location;
        const category: FoodCategory = hasValidCat ? item.category : fallback!.category;
        const unit: GroceryUnit = VALID_UNITS.includes(item.unit) ? item.unit : 'pcs';
        const initialQuantity = Math.max(0.01, Number(item.initialQuantity) || Number(item.quantity) || 1);
        const quantity = Math.max(0, Number.isFinite(Number(item.quantity)) ? Number(item.quantity) : initialQuantity);
        const savedZone = item.shelfZone;
        const shelfZone: ShelfZone =
          savedZone && VALID_SHELF_ZONES_BY_LOCATION[location].includes(savedZone)
            ? savedZone
            : assignShelfZone(location, category);

        return {
          id: String(item.id || `imp-${Date.now()}-${idx}`),
          receiptId: item.receiptId ? String(item.receiptId) : undefined,
          originalName,
          englishName,
          detectedLanguage: String(item.detectedLanguage || 'en').slice(0, 10),
          quantity: roundQty(quantity),
          initialQuantity: roundQty(initialQuantity),
          unit,
          unitPrice: roundMoney(Math.max(0, Number(item.unitPrice) || 0)),
          lineTotal: roundMoney(Math.max(0, Number(item.lineTotal) || 0)),
          currency: String(item.currency || DEFAULT_CURRENCY).slice(0, 8).toUpperCase(),
          location,
          shelfZone,
          category,
          iconKey: hasIconKey ? item.iconKey : fallback!.iconKey,
          emoji: String(hasEmoji ? item.emoji : fallback!.emoji).slice(0, 8),
          purchaseDate: /^\d{4}-\d{2}-\d{2}$/.test(String(item.purchaseDate))
            ? String(item.purchaseDate)
            : today,
          shelfLifeDays: Math.max(1, Number(item.shelfLifeDays) || fallback!.shelfLifeDays),
          storeName: item.storeName ? String(item.storeName).slice(0, 80) : undefined,
          addedAt: String(item.addedAt || nowIso),
        };
      });

    const rawOverrides = parsed.settings?.shelfLifeOverrides;
    const shelfLifeOverrides: Partial<Record<FoodCategory, number>> = {};
    if (rawOverrides && typeof rawOverrides === 'object') {
      for (const cat of VALID_CATEGORIES) {
        const val = Number((rawOverrides as Record<string, unknown>)[cat]);
        if (Number.isFinite(val) && val >= 1 && val <= 1825) {
          shelfLifeOverrides[cat] = Math.round(val);
        }
      }
    }

    const settings: AppSettings = {
      iconStyle: parsed.settings?.iconStyle === 'emoji' ? 'emoji' : 'illustrated',
      defaultCurrency: String(parsed.settings?.defaultCurrency || DEFAULT_CURRENCY)
        .slice(0, 8)
        .toUpperCase(),
      shelfLifeOverrides,
    };

    const sanitizedReceipts: ReceiptRecord[] = Array.isArray(parsed.receipts)
      ? parsed.receipts
          .filter((r): r is ReceiptRecord => Boolean(r && typeof r === 'object'))
          .map((r, idx) => {
            const rawLines = Array.isArray(r.items) ? r.items : [];
            const lines = rawLines
              .filter((l): l is ReceiptRecord['items'][number] => Boolean(l && typeof l === 'object'))
              .map((l) => {
                const orig = String(l.originalName || l.englishName || 'Item').slice(0, 120);
                const eng = String(l.englishName || orig).slice(0, 120);
                const cat: FoodCategory = VALID_CATEGORIES.includes(l.category) ? l.category : 'other';
                const loc: StorageLocation = VALID_LOCATIONS.includes(l.location) ? l.location : 'CABINET';
                const unit: GroceryUnit = VALID_UNITS.includes(l.unit) ? l.unit : 'pcs';
                return {
                  originalName: orig,
                  englishName: eng,
                  quantity: roundQty(Math.max(0, Number(l.quantity) || 0)),
                  unit,
                  unitPrice: roundMoney(Math.max(0, Number(l.unitPrice) || 0)),
                  lineTotal: roundMoney(Math.max(0, Number(l.lineTotal) || 0)),
                  category: cat,
                  location: loc,
                };
              });
            const itemsSum = roundMoney(lines.reduce((acc, l) => acc + l.lineTotal, 0));
            const rawTotal = Number(r.receiptTotal);
            const receiptTotal = roundMoney(
              Number.isFinite(rawTotal) && rawTotal >= 0 ? rawTotal : itemsSum
            );
            const purchaseDate = /^\d{4}-\d{2}-\d{2}$/.test(String(r.purchaseDate))
              ? String(r.purchaseDate)
              : today;
            return {
              id: String(r.id || `rcp-imp-${Date.now()}-${idx}`),
              storeName: String(r.storeName || 'Grocery Store').slice(0, 100),
              purchaseDate,
              currency: String(r.currency || settings.defaultCurrency).slice(0, 8).toUpperCase(),
              receiptTotal,
              itemsSum,
              detectedLanguage: String(r.detectedLanguage || 'en').slice(0, 10),
              itemCount: lines.length,
              items: lines,
              createdAt: String(r.createdAt || nowIso),
            };
          })
      : [];

    const sanitizedUsageLog: UsageLogEntry[] = Array.isArray(parsed.usageLog)
      ? parsed.usageLog
          .filter(
            (u): u is UsageLogEntry =>
              Boolean(u && typeof u === 'object' && (u.itemName || u.itemId))
          )
          .map((u, idx) => ({
            id: String(u.id || `use-imp-${Date.now()}-${idx}`),
            itemId: String(u.itemId || `item-${idx}`),
            itemName: String(u.itemName || 'Item').slice(0, 120),
            amountUsed: roundQty(Math.max(0, Number(u.amountUsed) || 0)),
            unit: VALID_UNITS.includes(u.unit) ? u.unit : 'pcs',
            date: /^\d{4}-\d{2}-\d{2}$/.test(String(u.date)) ? String(u.date) : today,
            timestamp: String(u.timestamp || nowIso),
          }))
      : [];

    const sanitizedManualShopping = Array.isArray(parsed.manualShoppingList)
      ? parsed.manualShoppingList
          .filter((m): m is FridgeKeeperState['manualShoppingList'][number] =>
            Boolean(m && typeof m === 'object' && typeof m.name === 'string' && m.name.trim())
          )
          .map((m, idx) => ({
            id: String(m.id || `man-imp-${Date.now()}-${idx}`),
            name: m.name.trim().slice(0, 120),
            quantityLabel: String(m.quantityLabel || '1 pcs').slice(0, 40),
            checked: Boolean(m.checked),
          }))
      : [];

    const sanitizedCheckedIds = Array.isArray(parsed.checkedAutoShoppingIds)
      ? parsed.checkedAutoShoppingIds.filter(
          (id): id is string => typeof id === 'string' && id.length > 0
        )
      : [];

    return {
      ok: true,
      state: {
        version: 1,
        items: sanitizedItems,
        receipts: sanitizedReceipts,
        usageLog: sanitizedUsageLog,
        manualShoppingList: sanitizedManualShopping,
        checkedAutoShoppingIds: sanitizedCheckedIds,
        settings,
      },
    };
  } catch {
    return { ok: false, error: 'Could not parse JSON file. Please check the file syntax.' };
  }
}

function escapeCsvCell(value: string | number): string {
  // Flatten embedded newlines so exported rows round-trip safely through line-based CSV parsing
  let str = String(value ?? '').replace(/[\r\n]+/g, ' ');
  // Guard against spreadsheet formula injection
  if (/^[=+\-@\t]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportInventoryToCsv(items: InventoryItem[]): string {
  const headers = [
    'originalName',
    'englishName',
    'quantity',
    'initialQuantity',
    'unit',
    'unitPrice',
    'lineTotal',
    'currency',
    'location',
    'category',
    'purchaseDate',
    'shelfLifeDays',
    'storeName',
  ];
  const rows = items.map((item) =>
    [
      item.originalName,
      item.englishName,
      item.quantity,
      item.initialQuantity,
      item.unit,
      item.unitPrice,
      item.lineTotal,
      item.currency,
      item.location,
      item.category,
      item.purchaseDate,
      item.shelfLifeDays,
      item.storeName ?? '',
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  return [headers.join(','), ...rows].join('\n');
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseImportedCsvItems(
  raw: string
): { ok: true; items: InventoryItem[] } | { ok: false; error: string } {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    return { ok: false, error: 'CSV must include a header row and at least one item row.' };
  }
  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const col = (name: string) => headers.indexOf(name.toLowerCase());

  const idxOrig = col('originalName');
  const idxEng = col('englishName');
  if (idxOrig === -1 && idxEng === -1) {
    return { ok: false, error: 'CSV must include an originalName or englishName column.' };
  }

  const today = getTodayIso();
  const items: InventoryItem[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cells = parseCsvLine(lines[i]);
    const cleanCell = (idx: number) => (idx >= 0 ? (cells[idx] ?? '').replace(/^'/, '') : '');
    const originalName = cleanCell(idxOrig) || cleanCell(idxEng);
    const englishName = cleanCell(idxEng) || originalName;
    if (!originalName) continue;

    const fallback = classifyItemHeuristic(originalName, englishName);
    const rawLoc = cleanCell(col('location')).toUpperCase() as StorageLocation;
    const location = VALID_LOCATIONS.includes(rawLoc) ? rawLoc : fallback.location;
    const rawCat = cleanCell(col('category')).toLowerCase() as FoodCategory;
    const category = VALID_CATEGORIES.includes(rawCat) ? rawCat : fallback.category;
    const rawUnit = cleanCell(col('unit')) as GroceryUnit;
    const unit = VALID_UNITS.includes(rawUnit) ? rawUnit : 'pcs';

    const qtyNum = Number(cleanCell(col('quantity')));
    const initNum = Number(cleanCell(col('initialQuantity')));
    const quantity = Number.isFinite(qtyNum) && qtyNum >= 0 ? roundQty(qtyNum) : 1;
    const initialQuantity =
      Number.isFinite(initNum) && initNum > 0 ? roundQty(initNum) : Math.max(1, quantity);
    const unitPrice = roundMoney(Math.max(0, Number(cleanCell(col('unitPrice'))) || 0));
    const lineTotal = roundMoney(
      Math.max(0, Number(cleanCell(col('lineTotal'))) || unitPrice * initialQuantity)
    );
    const rawDate = cleanCell(col('purchaseDate'));
    const purchaseDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : today;
    const shelfLifeDays = Math.max(
      1,
      Number(cleanCell(col('shelfLifeDays'))) || fallback.shelfLifeDays
    );

    items.push({
      id: `csv-${Date.now()}-${i}`,
      originalName: originalName.slice(0, 120),
      englishName: englishName.slice(0, 120),
      detectedLanguage: originalName.toLowerCase() === englishName.toLowerCase() ? 'en' : 'auto',
      quantity,
      initialQuantity,
      unit,
      unitPrice,
      lineTotal,
      currency: (cleanCell(col('currency')) || DEFAULT_CURRENCY).toUpperCase().slice(0, 8),
      location,
      shelfZone: assignShelfZone(location, category),
      category,
      iconKey: fallback.iconKey,
      emoji: fallback.emoji,
      purchaseDate,
      shelfLifeDays,
      storeName: cleanCell(col('storeName')) || undefined,
      addedAt: new Date().toISOString(),
    });
  }

  if (items.length === 0) {
    return { ok: false, error: 'No valid grocery items found in CSV.' };
  }
  return { ok: true, items };
}

export function createInventoryFromDraft(
  draft: {
    storeName: string;
    purchaseDate: string;
    currency: string;
    receiptTotal: number;
    detectedLanguage: string;
    items: ParsedReceiptLine[];
  },
  idPrefix: string = `rcp-${Date.now()}`
): { receipt: ReceiptRecord; newItems: InventoryItem[] } {
  const nowIso = new Date().toISOString();
  const receiptId = idPrefix;
  const newItems: InventoryItem[] = draft.items.map((line, idx) => ({
    id: `${receiptId}-item-${idx}`,
    receiptId,
    originalName: line.originalName.trim() || line.englishName.trim() || 'Grocery Item',
    englishName: line.englishName.trim() || line.originalName.trim() || 'Grocery Item',
    detectedLanguage: draft.detectedLanguage || 'en',
    quantity: roundQty(Math.max(0, line.quantity)),
    initialQuantity: roundQty(Math.max(0.01, line.quantity)),
    unit: line.unit,
    unitPrice: roundMoney(Math.max(0, line.unitPrice)),
    lineTotal: roundMoney(Math.max(0, line.lineTotal)),
    currency: (draft.currency || DEFAULT_CURRENCY).toUpperCase(),
    location: line.location,
    shelfZone: assignShelfZone(line.location, line.category),
    category: line.category,
    iconKey: line.iconKey,
    emoji: line.emoji,
    purchaseDate: draft.purchaseDate,
    shelfLifeDays: line.shelfLifeDays || DEFAULT_SHELF_LIFE_DAYS[line.category],
    storeName: draft.storeName,
    addedAt: nowIso,
  }));

  const itemsSum = roundMoney(newItems.reduce((acc, i) => acc + i.lineTotal, 0));
  const receipt: ReceiptRecord = {
    id: receiptId,
    storeName: draft.storeName.trim() || 'Grocery Store',
    purchaseDate: draft.purchaseDate,
    currency: (draft.currency || DEFAULT_CURRENCY).toUpperCase(),
    receiptTotal: roundMoney(draft.receiptTotal || itemsSum),
    itemsSum,
    detectedLanguage: draft.detectedLanguage || 'en',
    itemCount: newItems.length,
    items: newItems.map((i) => ({
      originalName: i.originalName,
      englishName: i.englishName,
      quantity: i.initialQuantity,
      unit: i.unit,
      unitPrice: i.unitPrice,
      lineTotal: i.lineTotal,
      category: i.category,
      location: i.location,
    })),
    createdAt: nowIso,
  };

  return { receipt, newItems };
}
