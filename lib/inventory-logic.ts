import type {
  AppSettings,
  FoodCategory,
  FoodIconKey,
  FridgeKeeperState,
  GroceryUnit,
  InventoryItem,
  ParsedReceiptDraft,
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

export const MAX_USAGE_LOG_ENTRIES = 1000;

export function createIdSuffix(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 8);
  }
  return Math.random().toString(36).slice(2, 10).padEnd(8, '0');
}

export function generateUniqueId(prefix: string): string {
  return `${prefix}-${Date.now()}-${createIdSuffix()}`;
}

export function capUsageLog(entries: UsageLogEntry[]): UsageLogEntry[] {
  return entries.length > MAX_USAGE_LOG_ENTRIES
    ? entries.slice(0, MAX_USAGE_LOG_ENTRIES)
    : entries;
}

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
  if (category === 'canned' || category === 'spices_oil' || category === 'sauces') return 'cabinet_mid';
  return 'cabinet_bottom';
}

export const VALID_ICON_KEYS: FoodIconKey[] = [
  'milk', 'cheese', 'butter', 'yogurt', 'eggs', 'beef', 'chicken', 'fish', 'shrimp', 'tofu',
  'apple', 'banana', 'orange', 'berries', 'tomato', 'broccoli', 'carrot', 'greens', 'onion', 'mushroom',
  'juice', 'water', 'soda', 'sauce', 'ice_cream', 'frozen_food', 'rice', 'pasta', 'noodles', 'bread',
  'cereal', 'canned', 'chips', 'oil', 'spices', 'coffee', 'cleaning', 'box',
];

export const DEFAULT_CATEGORY_VISUALS: Record<
  FoodCategory,
  { iconKey: FoodIconKey; emoji: string; defaultLocation: StorageLocation; shelfLifeDays: number }
> = {
  dairy: { iconKey: 'milk', emoji: '🥛', defaultLocation: 'FRIDGE', shelfLifeDays: DEFAULT_SHELF_LIFE_DAYS.dairy },
  meat: { iconKey: 'beef', emoji: '🥩', defaultLocation: 'FRIDGE', shelfLifeDays: DEFAULT_SHELF_LIFE_DAYS.meat },
  seafood: { iconKey: 'fish', emoji: '🐟', defaultLocation: 'FRIDGE', shelfLifeDays: DEFAULT_SHELF_LIFE_DAYS.seafood },
  eggs: { iconKey: 'eggs', emoji: '🥚', defaultLocation: 'FRIDGE', shelfLifeDays: DEFAULT_SHELF_LIFE_DAYS.eggs },
  produce: { iconKey: 'greens', emoji: '🥬', defaultLocation: 'FRIDGE', shelfLifeDays: DEFAULT_SHELF_LIFE_DAYS.produce },
  drinks: { iconKey: 'water', emoji: '💧', defaultLocation: 'CABINET', shelfLifeDays: DEFAULT_SHELF_LIFE_DAYS.drinks },
  sauces: { iconKey: 'sauce', emoji: '🫙', defaultLocation: 'CABINET', shelfLifeDays: DEFAULT_SHELF_LIFE_DAYS.sauces },
  frozen: { iconKey: 'frozen_food', emoji: '🧊', defaultLocation: 'FREEZER', shelfLifeDays: DEFAULT_SHELF_LIFE_DAYS.frozen },
  grains: { iconKey: 'rice', emoji: '🍚', defaultLocation: 'CABINET', shelfLifeDays: DEFAULT_SHELF_LIFE_DAYS.grains },
  canned: { iconKey: 'canned', emoji: '🥫', defaultLocation: 'CABINET', shelfLifeDays: DEFAULT_SHELF_LIFE_DAYS.canned },
  snacks: { iconKey: 'chips', emoji: '🥨', defaultLocation: 'CABINET', shelfLifeDays: DEFAULT_SHELF_LIFE_DAYS.snacks },
  bakery: { iconKey: 'bread', emoji: '🍞', defaultLocation: 'CABINET', shelfLifeDays: DEFAULT_SHELF_LIFE_DAYS.bakery },
  spices_oil: { iconKey: 'spices', emoji: '🧂', defaultLocation: 'CABINET', shelfLifeDays: DEFAULT_SHELF_LIFE_DAYS.spices_oil },
  household: { iconKey: 'cleaning', emoji: '🧴', defaultLocation: 'CABINET', shelfLifeDays: DEFAULT_SHELF_LIFE_DAYS.household },
  other: { iconKey: 'box', emoji: '📦', defaultLocation: 'CABINET', shelfLifeDays: DEFAULT_SHELF_LIFE_DAYS.other },
};

interface HeuristicMatch {
  keywords: string[];
  category: FoodCategory;
  location: StorageLocation;
  iconKey: FoodIconKey;
  emoji: string;
  shelfLifeDays?: number;
}

/**
 * Ordered so shelf-stable / flavored dry goods and household products match before fresh meat/seafood/dairy.
 * Storage locations follow the single rule: spoils at room temperature within days -> FRIDGE,
 * frozen/ice cream -> FREEZER, everything else -> CABINET.
 */
const HEURISTIC_RULES: HeuristicMatch[] = [
  // 1. Household & non-food supplies (CABINET) — must precede "kem" (ice cream), "ham" (shampoo), "oil" (toilet)
  {
    keywords: [
      'toothpaste', 'kem đánh răng', 'ubat gigi', 'sunscreen', 'kem chống nắng', 'kem dưỡng', 'lotion',
      'shampoo', 'syampu', 'soap', 'sabun',
      'detergent', 'dishwash', 'pencuci', 'serbuk pencuci', 'bleach', 'toilet roll',
      'toilet paper', 'giấy vệ sinh', 'tissue', 'tisu', 'paper towel', 'cleaner', 'sponge',
      'lampin', 'diaper', 'aluminium foil', 'aluminum foil', 'xà phòng', 'nước rửa',
      'nước giặt', '洗剤', '洗衣液', 'น้ำยาล้างจาน',
    ],
    category: 'household',
    location: 'CABINET',
    iconKey: 'cleaning',
    emoji: '🧴',
    shelfLifeDays: 730,
  },
  // 2. Dry noodles, instant noodles & vermicelli (CABINET) — must precede chicken/beef/egg/prawn flavors
  {
    keywords: [
      'instant noodle', 'instant noodles', 'ramen', 'mì gói', 'mì tôm', 'mì ăn liền',
      'mì ly', 'mì trộn', 'hảo hảo', 'omachi', 'bún khô', 'miến', 'miến khô',
      'phở khô', 'hủ tiếu khô', 'maggi', 'indomie', 'mee segera', 'mee goreng',
      'mi goreng', 'bihun', 'bee hoon', 'mee hoon', 'rice vermicelli', 'vermicelli',
      'egg noodle', 'egg noodles', 'mee telur', 'カップ麺', '方便面', 'มาม่า',
    ],
    category: 'grains',
    location: 'CABINET',
    iconKey: 'noodles',
    emoji: '🍜',
    shelfLifeDays: 180,
  },
  // 3. Canned goods (CABINET) — must precede fish/chicken (e.g. "AYAM BRAND SARDIN")
  {
    keywords: [
      'canned', 'sardine', 'sardines', 'sardin', 'baked beans', 'canned tuna',
      'đồ hộp', 'cá hộp', 'tin', '缶詰', '罐头', 'กระป๋อง',
    ],
    category: 'canned',
    location: 'CABINET',
    iconKey: 'canned',
    emoji: '🥫',
    shelfLifeDays: 365,
  },
  // 3b. Fresh bell pepper / capsicum (FRIDGE) — must precede 'pepper' and 'lada' in spices
  {
    keywords: [
      'bell pepper', 'green pepper', 'red pepper', 'yellow pepper', 'capsicum',
      'ớt chuông', 'lada benggala',
    ],
    category: 'produce',
    location: 'FRIDGE',
    iconKey: 'greens',
    emoji: '🫑',
    shelfLifeDays: 7,
  },
  // 4. Spices, curry powder, stock cubes & cooking oil (CABINET) — must precede meat/fish flavors
  {
    keywords: [
      'serbuk kari', 'curry powder', 'bột cà ri', 'perencah', 'kiub pati', 'chicken essence',
      'stock cube', 'seasoning', 'hạt nêm', 'bột ngọt', 'ajinomoto', 'spice', 'spices',
      'gia vị', 'salt', 'sugar', 'black pepper', 'white pepper', 'pepper', 'muối', 'đường',
      'tiêu', 'garam', 'gula', 'lada', 'lada hitam', '塩', '砂糖', '盐', 'เกลือ',
    ],
    category: 'spices_oil',
    location: 'CABINET',
    iconKey: 'spices',
    emoji: '🧂',
    shelfLifeDays: 365,
  },
  {
    keywords: [
      'cooking oil', 'olive oil', 'vegetable oil', 'sesame oil', 'oil',
      'dầu ăn', 'minyak masak', 'minyak', '油', 'น้ำมัน',
    ],
    category: 'spices_oil',
    location: 'CABINET',
    iconKey: 'oil',
    emoji: '🫒',
    shelfLifeDays: 365,
  },
  // 5. Bottled sauces & condiments (CABINET per Q11) — must precede fish/tomato/chilli
  {
    keywords: [
      'soy sauce', 'sweet soy sauce', 'fish sauce', 'oyster sauce', 'chilli sauce', 'chili sauce',
      'tomato sauce', 'kicap', 'kicap manis', 'kicap masin', 'sos', 'sos cili', 'sos tomato',
      'sos tiram', 'sambal', 'ketchup', 'mayo', 'mayonnaise', 'mustard', 'vinegar', 'cuka',
      'nước tương', 'nước mắm', 'tương ớt', 'tương cà', 'dầu hào', 'sauce',
      '醤油', 'ソース', '酱油', 'ซอส',
    ],
    category: 'sauces',
    location: 'CABINET',
    iconKey: 'sauce',
    emoji: '🫙',
    shelfLifeDays: 180,
  },
  // 6. Shelf-stable milk, coffee, tea, soft drinks & bottled water (CABINET per Q11)
  {
    keywords: [
      'uht', 'susu uht', 'sữa tiệt trùng', 'condensed milk', 'susu pekat', 'sữa đặc',
      'evaporated milk', 'susu cair', 'milk powder', 'susu tepung', 'sữa bột',
      'coconut milk', 'santan', 'nước cốt dừa', 'milo', 'ovaltine',
      'coffee', 'cocoa', 'cà phê', 'kopi', 'コーヒー', '咖啡', 'กาแฟ',
      'tea', 'trà', 'teh', 'お茶', '茶', 'ชา',
    ],
    category: 'drinks',
    location: 'CABINET',
    iconKey: 'coffee',
    emoji: '☕',
    shelfLifeDays: 180,
  },
  {
    keywords: [
      'mineral water', 'drinking water', 'bottled water', 'sparkling water', 'spring water',
      'nước suối', 'nước khoáng', 'air mineral', 'air minuman', '矿泉水', 'น้ำดื่ม',
    ],
    category: 'drinks',
    location: 'CABINET',
    iconKey: 'water',
    emoji: '💧',
    shelfLifeDays: 365,
  },
  {
    keywords: [
      'soda', 'cola', 'coca-cola', 'pepsi', 'sprite', '100plus', 'isotonic', 'soft drink',
      'beer', 'bia', 'sirap', 'kordial', 'minuman', 'nước ngọt', 'packaged juice',
    ],
    category: 'drinks',
    location: 'CABINET',
    iconKey: 'soda',
    emoji: '🥤',
    shelfLifeDays: 180,
  },
  // 6b. Fresh dairy cream (FRIDGE) — must precede 'kem' (ice cream)
  {
    keywords: [
      'whipping cream', 'heavy cream', 'cooking cream', 'sour cream', 'kem tươi', 'kem béo',
    ],
    category: 'dairy',
    location: 'FRIDGE',
    iconKey: 'milk',
    emoji: '🥛',
    shelfLifeDays: 10,
  },
  // 7. Frozen & ice cream (FREEZER) - before snacks (chocolate) & root produce (kentang goreng)
  {
    keywords: [
      'ice cream', 'gelato', 'sorbet', 'aiskrim', 'cornetto', 'magnum', 'kem',
      'アイスクリーム', '冰淇淋', 'ไอศกรีม',
    ],
    category: 'frozen',
    location: 'FREEZER',
    iconKey: 'ice_cream',
    emoji: '🍨',
    shelfLifeDays: 60,
  },
  {
    keywords: [
      'frozen', 'sejuk beku', 'đông lạnh', 'nugget', 'nuggets', 'nuget',
      'ramly burger', 'dumpling', 'gyoza', 'french fries', 'kentang goreng',
      'pizza', '冷凍', '冷冻', 'แช่แข็ง',
    ],
    category: 'frozen',
    location: 'FREEZER',
    iconKey: 'frozen_food',
    emoji: '🧊',
    shelfLifeDays: 90,
  },
  // 7b. Chilled fish cake & Vietnamese rolls (FRIDGE) — must precede 'cake'/'kek' in snacks
  {
    keywords: ['fish cake', 'fishcake', 'chả cá', 'kek ikan'],
    category: 'seafood',
    location: 'FRIDGE',
    iconKey: 'fish',
    emoji: '🐟',
    shelfLifeDays: 5,
  },
  {
    keywords: ['chả lụa', 'giò lụa'],
    category: 'meat',
    location: 'FRIDGE',
    iconKey: 'beef',
    emoji: '🥩',
    shelfLifeDays: 5,
  },
  // 8. Snacks, crackers, dried anchovies, peanut butter, biscuits, chocolate (CABINET)
  {
    keywords: [
      'keropok', 'bánh phồng', 'ikan bilis', 'peanut butter', 'mentega kacang',
      'butter cookie', 'butter cookies', 'chocolate', 'coklat', 'biskut', 'biscuit',
      'cookie', 'cookies', 'chip', 'chips', 'crisp', 'cracker', 'crackers', 'snack',
      'snacks', 'pringles', 'kek', 'cake', 'お菓子', '零食', 'ขนม',
    ],
    category: 'snacks',
    location: 'CABINET',
    iconKey: 'chips',
    emoji: '🥨',
    shelfLifeDays: 90,
  },
  {
    keywords: ['cereal', 'granola', 'cornflakes', 'oatmeal', 'oats', 'ngũ cốc', 'シリアル', '麦片', 'ซีเรียล'],
    category: 'snacks',
    location: 'CABINET',
    iconKey: 'cereal',
    emoji: '🥣',
    shelfLifeDays: 180,
  },
  // 9. Bakery, rice, pasta, flour (CABINET)
  {
    keywords: [
      'bread', 'loaf', 'bun', 'buns', 'baguette', 'croissant', 'bánh mì',
      'roti', 'gardenia', 'パン', '面包', 'ขนมปัง',
    ],
    category: 'bakery',
    location: 'CABINET',
    iconKey: 'bread',
    emoji: '🍞',
    shelfLifeDays: 5,
  },
  {
    keywords: ['rice', 'jasmine', 'basmati', 'gạo', 'beras', '白米', '米', 'ข้าว'],
    category: 'grains',
    location: 'CABINET',
    iconKey: 'rice',
    emoji: '🍚',
    shelfLifeDays: 365,
  },
  {
    keywords: ['pasta', 'spaghetti', 'macaroni', 'penne', 'flour', 'tepung', 'bột mì', 'パスタ', '意面', 'พาสต้า'],
    category: 'grains',
    location: 'CABINET',
    iconKey: 'pasta',
    emoji: '🍝',
    shelfLifeDays: 365,
  },
  // 9b. Fresh spring onion / scallion (FRIDGE) — must precede 'hành' and 'onion' in root produce
  {
    keywords: [
      'spring onion', 'green onion', 'scallion', 'scallions',
      'hành lá', 'hành hoa', 'daun bawang',
    ],
    category: 'produce',
    location: 'FRIDGE',
    iconKey: 'greens',
    emoji: '🥬',
    shelfLifeDays: 5,
  },
  // 10. Shelf-stable root produce: onion, garlic, shallot, potato (CABINET per Q11)
  {
    keywords: [
      'onion', 'onions', 'garlic', 'shallot', 'shallots', 'potato', 'potatoes',
      'bawang', 'bawang besar', 'bawang putih', 'bawang merah', 'kentang', 'ubi kentang',
      'hành', 'hành tây', 'hành tím', 'tỏi', 'khoai tây', '玉ねぎ', '洋葱', 'หอม',
    ],
    category: 'produce',
    location: 'CABINET',
    iconKey: 'onion',
    emoji: '🧅',
    shelfLifeDays: 21,
  },
  // 11. Fresh dairy, chilled drinks & tofu (FRIDGE)
  {
    keywords: ['fresh juice', 'orange juice', 'nước ép tươi', 'nước ép', 'cold-pressed'],
    category: 'drinks',
    location: 'FRIDGE',
    iconKey: 'juice',
    emoji: '🧃',
    shelfLifeDays: 7,
  },
  {
    keywords: [
      'fresh milk', 'susu segar', 'sữa tươi', 'milk', 'susu', 'oat milk', 'soy milk',
      '牛乳', 'ミルク', '牛奶', 'นม',
    ],
    category: 'dairy',
    location: 'FRIDGE',
    iconKey: 'milk',
    emoji: '🥛',
    shelfLifeDays: 7,
  },
  {
    keywords: ['yogurt', 'yoghurt', 'sữa chua', 'vitagen', 'yakult', 'dadih', 'ヨーグルト', '酸奶', 'โยเกิร์ต'],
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
  // Avocado (FRIDGE produce) — must precede Vietnamese 'bơ' (butter)
  {
    keywords: ['avocado', 'avocados', 'quả bơ', 'trái bơ', 'bơ sáp', 'bơ booth', 'bơ 034'],
    category: 'produce',
    location: 'FRIDGE',
    iconKey: 'greens',
    emoji: '🥑',
    shelfLifeDays: 5,
  },
  {
    keywords: ['butter', 'margarine', 'bơ', 'mentega', 'バター', '黄油', 'เนย'],
    category: 'dairy',
    location: 'FRIDGE',
    iconKey: 'butter',
    emoji: '🧈',
    shelfLifeDays: 30,
  },
  {
    keywords: ['tofu', 'đậu phụ', 'đậu hũ', 'tauhu', 'tempe', 'tempeh', '豆腐', 'เต้าหู้'],
    category: 'dairy',
    location: 'FRIDGE',
    iconKey: 'tofu',
    emoji: '🧊',
    shelfLifeDays: 6,
  },
  // 12. Eggs (FRIDGE per Q11)
  {
    keywords: ['egg', 'eggs', 'trứng', 'telur', '卵', 'たまご', '鸡蛋', 'ไข่'],
    category: 'eggs',
    location: 'FRIDGE',
    iconKey: 'eggs',
    emoji: '🥚',
    shelfLifeDays: 21,
  },
  // 13. Fresh meat & seafood (FRIDGE)
  {
    keywords: ['chicken', 'poultry', 'duck', 'gà', 'vịt', 'ayam', 'itik', '鶏', 'チキン', '鸡肉', 'ไก่'],
    category: 'meat',
    location: 'FRIDGE',
    iconKey: 'chicken',
    emoji: '🍗',
    shelfLifeDays: 3,
  },
  {
    keywords: [
      'beef', 'steak', 'pork', 'lamb', 'mutton', 'bacon', 'sausage', 'ham',
      'thịt', 'daging', 'lembu', 'kambing', '牛', '豚', '肉', 'หมู', 'เนื้อ',
    ],
    category: 'meat',
    location: 'FRIDGE',
    iconKey: 'beef',
    emoji: '🥩',
    shelfLifeDays: 3,
  },
  {
    keywords: ['shrimp', 'prawn', 'prawns', 'squid', 'crab', 'cockles', 'tôm', 'mực', 'cua', 'udang', 'sotong', 'ketam', 'kerang', 'エビ', '虾', 'กุ้ง'],
    category: 'seafood',
    location: 'FRIDGE',
    iconKey: 'shrimp',
    emoji: '🦐',
    shelfLifeDays: 2,
  },
  {
    keywords: ['salmon', 'tuna', 'fish', 'fillet', 'cá', 'ikan', '魚', 'サーモン', '鱼', 'ปลา'],
    category: 'seafood',
    location: 'FRIDGE',
    iconKey: 'fish',
    emoji: '🐟',
    shelfLifeDays: 2,
  },
  // 14. Fresh vegetables, herbs, fresh noodles & fruit (FRIDGE)
  {
    keywords: ['apple', 'apples', 'táo', 'epal', 'りんご', '苹果', 'แอปเปิ้ล'],
    category: 'produce',
    location: 'FRIDGE',
    iconKey: 'apple',
    emoji: '🍎',
    shelfLifeDays: 14,
  },
  {
    keywords: ['banana', 'bananas', 'chuối', 'pisang', 'バナナ', '香蕉', 'กล้วย'],
    category: 'produce',
    location: 'FRIDGE',
    iconKey: 'banana',
    emoji: '🍌',
    shelfLifeDays: 5,
  },
  {
    keywords: ['orange', 'oranges', 'lemon', 'lime', 'citrus', 'cam', 'chanh', 'oren', 'limau', 'オレンジ', '橙', 'ส้ม'],
    category: 'produce',
    location: 'FRIDGE',
    iconKey: 'orange',
    emoji: '🍊',
    shelfLifeDays: 12,
  },
  {
    keywords: [
      'berry', 'berries', 'strawberry', 'blueberry', 'grape', 'grapes', 'watermelon',
      'papaya', 'mango', 'pineapple', 'dâu', 'nho', 'dưa hấu', 'xoài',
      'anggur', 'tembikai', 'betik', 'mangga', 'nanas', 'いちご', '草莓', 'สตรอว์เบอร์รี่',
    ],
    category: 'produce',
    location: 'FRIDGE',
    iconKey: 'berries',
    emoji: '🍓',
    shelfLifeDays: 5,
  },
  {
    keywords: ['tomato', 'tomatoes', 'cà chua', 'トマト', '番茄', 'มะเขือเทศ'],
    category: 'produce',
    location: 'FRIDGE',
    iconKey: 'tomato',
    emoji: '🍅',
    shelfLifeDays: 7,
  },
  {
    keywords: ['broccoli', 'cauliflower', 'bông cải', 'brokoli', 'bunga kubis', 'ブロッコリー', '西兰花', 'บรอกโคลี'],
    category: 'produce',
    location: 'FRIDGE',
    iconKey: 'broccoli',
    emoji: '🥦',
    shelfLifeDays: 5,
  },
  {
    keywords: ['carrot', 'carrots', 'cà rốt', 'lobak', 'にんじん', '胡萝卜', 'แครอท'],
    category: 'produce',
    location: 'FRIDGE',
    iconKey: 'carrot',
    emoji: '🥕',
    shelfLifeDays: 14,
  },
  {
    keywords: ['mushroom', 'mushrooms', 'nấm', 'cendawan', 'きのこ', '蘑菇', 'เห็ด'],
    category: 'produce',
    location: 'FRIDGE',
    iconKey: 'mushroom',
    emoji: '🍄',
    shelfLifeDays: 5,
  },
  {
    keywords: [
      'spinach', 'water spinach', 'lettuce', 'cabbage', 'kale', 'bok choy', 'salad',
      'avocado', 'cucumber', 'eggplant', 'bell pepper', 'chilli', 'chili', 'ginger', 'lemongrass',
      'bayam', 'kangkung', 'sawi', 'kubis', 'sayur', 'timun', 'tauge', 'terung', 'rebung',
      'kacang panjang', 'daun sup', 'halia', 'serai', 'cili', 'cili merah',
      'rau', 'cải', 'dưa leo', 'ớt', 'gừng', 'sả', 'kuey teow', 'mee kuning',
      'ผัก', '野菜', '青菜',
    ],
    category: 'produce',
    location: 'FRIDGE',
    iconKey: 'greens',
    emoji: '🥬',
    shelfLifeDays: 5,
  },
  // Broad 'water' fallback after produce so 'Water Spinach' stays FRIDGE
  {
    keywords: ['water'],
    category: 'drinks',
    location: 'CABINET',
    iconKey: 'water',
    emoji: '💧',
    shelfLifeDays: 365,
  },
];

interface CompiledHeuristicRule extends HeuristicMatch {
  matchers: Array<(haystack: string) => boolean>;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildKeywordMatcher(keyword: string): (haystack: string) => boolean {
  const normalized = keyword.normalize('NFC').toLowerCase().trim();
  // CJK/Japanese/Thai scripts do not separate words with spaces
  const isNonSpacedScript = /[\u3040-\u30ff\u3400-\u9fff\u0e00-\u0e7f]/.test(normalized);
  if (isNonSpacedScript) {
    return (haystack: string) => haystack.includes(normalized);
  }
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(normalized)}(?![\\p{L}\\p{N}])`, 'u');
  return (haystack: string) => re.test(haystack);
}

const COMPILED_HEURISTIC_RULES: CompiledHeuristicRule[] = HEURISTIC_RULES.map((rule) => ({
  ...rule,
  matchers: rule.keywords.map(buildKeywordMatcher),
}));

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
  const haystack = `${originalName} ${englishName ?? ''}`.normalize('NFC').toLowerCase();
  for (const rule of COMPILED_HEURISTIC_RULES) {
    if (rule.matchers.some((match) => match(haystack))) {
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
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const sign = safeAmount < 0 ? '-' : '';
  const formatted = Math.abs(safeAmount).toLocaleString('en-US', {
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
  if (code === 'VND') return `${sign}${formatted}₫`;
  if (prefix) return `${sign}${prefix}${formatted}`;
  return `${sign}${code} ${formatted}`;
}

export function getDisplayItemName(
  item: { originalName: string; englishName: string; vietnameseName?: string },
  locale: 'en' | 'vi' = 'en'
): string {
  if (locale === 'vi') {
    return item.vietnameseName?.trim() || item.englishName?.trim() || item.originalName?.trim() || '';
  }
  return item.englishName?.trim() || item.originalName?.trim() || '';
}

export function formatQuantityBadge(
  quantity: number,
  unit: GroceryUnit,
  opts?: { emptyLabel?: string; packLabel?: string }
): string {
  const emptyLabel = opts?.emptyLabel ?? 'Empty';
  const packLabel = opts?.packLabel ?? 'pk';
  const q = Math.max(0, roundQty(quantity));
  if (q === 0) return emptyLabel;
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
    return `${trimTrailingZeros(q)} ${packLabel}`;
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

export function getQuickUseSteps(
  unit: GroceryUnit,
  packLabel: string = 'pk'
): QuickStepOption[] {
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
        { label: `-0.5 ${packLabel}`, amount: 0.5, unit: 'pack' },
        { label: `-1 ${packLabel}`, amount: 1, unit: 'pack' },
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
  const effectiveCategoryForOverride: FoodCategory =
    item.location === 'FREEZER' ? 'frozen' : item.category;
  const shelfLifeDays =
    shelfLifeOverrides?.[effectiveCategoryForOverride] ??
    item.shelfLifeDays ??
    DEFAULT_SHELF_LIFE_DAYS[effectiveCategoryForOverride];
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

/**
 * Adjusts estimated shelf life when moving an item into or out of the FREEZER.
 * Moving into FREEZER extends shelf life to at least 90 days; thawing back to FRIDGE/CABINET
 * grants the category's fresh shelf life from today so previously frozen items do not immediately flag expired.
 */
export function computeMovedItemShelfLife(
  item: Pick<InventoryItem, 'location' | 'category' | 'shelfLifeDays' | 'purchaseDate'>,
  nextLocation: StorageLocation,
  todayIso: string
): number {
  if (nextLocation === item.location) {
    return item.shelfLifeDays;
  }
  if (nextLocation === 'FREEZER') {
    return Math.max(item.shelfLifeDays, DEFAULT_SHELF_LIFE_DAYS.frozen);
  }
  if (item.location === 'FREEZER' && item.category !== 'frozen') {
    const categoryDefault = DEFAULT_SHELF_LIFE_DAYS[item.category];
    if (
      categoryDefault < DEFAULT_SHELF_LIFE_DAYS.frozen &&
      item.shelfLifeDays >= DEFAULT_SHELF_LIFE_DAYS.frozen
    ) {
      const daysElapsed = Math.max(0, daysBetweenIso(item.purchaseDate, todayIso));
      return Math.min(1825, Math.max(categoryDefault, daysElapsed + categoryDefault));
    }
  }
  return item.shelfLifeDays;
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
  shelfLifeOverrides?: Partial<Record<FoodCategory, number>>,
  locale: 'en' | 'vi' = 'en'
): AutoShoppingEntry[] {
  const checkedSet = new Set(checkedAutoIds);
  const badgeOpts =
    locale === 'vi' ? { emptyLabel: 'Hết', packLabel: 'gói' } : undefined;
  const entries: AutoShoppingEntry[] = [];

  for (const item of items) {
    const alert = getItemAlertStatus(item, todayIso, shelfLifeOverrides);
    if (alert.isDepleted || alert.isLowStock) {
      entries.push({
        itemId: item.id,
        name: getDisplayItemName(item, locale),
        originalName: item.originalName,
        reason: alert.isDepleted ? 'empty' : 'low',
        remainingLabel: formatQuantityBadge(item.quantity, item.unit, badgeOpts),
        suggestedQuantityLabel: formatQuantityBadge(
          Math.max(1, item.initialQuantity),
          item.unit,
          badgeOpts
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
  selectedCurrency?: string,
  locale: 'en' | 'vi' = 'en'
): SpendingInsights {
  const badgeOpts =
    locale === 'vi' ? { emptyLabel: 'Hết', packLabel: 'gói' } : undefined;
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
    .sort(
      (a, b) =>
        a.purchaseDate.localeCompare(b.purchaseDate) || a.createdAt.localeCompare(b.createdAt)
    )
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
        sum += Number.isFinite(r.receiptTotal) ? r.receiptTotal : 0;
      }
    }
    const label =
      locale === 'vi'
        ? w === 0
          ? 'Tuần này'
          : w === 1
            ? 'Tuần trước'
            : `${w} tuần`
        : w === 0
          ? 'This wk'
          : w === 1
            ? 'Last wk'
            : `${w}w ago`;
    weeklySeries.push({
      label,
      amount: roundMoney(sum),
    });
  }

  // Last 6 months buckets
  const monthlySeries: Array<{ label: string; amount: number }> = [];
  const todayDate = new Date(`${todayIso}T00:00:00Z`);
  for (let m = 5; m >= 0; m--) {
    const d = new Date(Date.UTC(todayDate.getUTCFullYear(), todayDate.getUTCMonth() - m, 1));
    const prefix = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    const label =
      locale === 'vi'
        ? `Th${d.getUTCMonth() + 1}`
        : d.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
    let sum = 0;
    for (const r of filteredReceipts) {
      if (r.purchaseDate.startsWith(prefix)) {
        sum += Number.isFinite(r.receiptTotal) ? r.receiptTotal : 0;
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
  const itemLookup = new Map<string, InventoryItem>();
  for (const it of items) {
    itemLookup.set(it.id, it);
  }
  const unitFamily = (u: GroceryUnit) =>
    u === 'g' || u === 'kg' ? 'mass' : u === 'ml' || u === 'L' ? 'vol' : u;
  const usageByItem = new Map<
    string,
    { itemId: string; itemName: string; unit: GroceryUnit; totalUsed: number; usageCount: number; earliestDate: string }
  >();
  for (const entry of usageLog) {
    const key = `${entry.itemId || entry.itemName.toLowerCase()}::${unitFamily(entry.unit)}`;
    const existing = usageByItem.get(key);
    const matchedItem = entry.itemId ? itemLookup.get(entry.itemId) : undefined;
    const resolvedName = matchedItem ? getDisplayItemName(matchedItem, locale) : entry.itemName;
    if (!existing) {
      usageByItem.set(key, {
        itemId: entry.itemId,
        itemName: resolvedName,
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

  const perWeekSuffix = locale === 'vi' ? '/tuần' : '/ wk';
  const topUsedItems: UsageVelocityItem[] = Array.from(usageByItem.values())
    .map((u) => {
      const spanDays = Math.max(1, daysBetweenIso(u.earliestDate, todayIso) + 1);
      const weeks = Math.max(1, spanDays / 7);
      const perWeekRate = roundQty(u.totalUsed / weeks);
      return {
        itemId: u.itemId,
        itemName: u.itemName,
        unit: u.unit,
        totalUsed: u.totalUsed,
        usageCount: u.usageCount,
        perWeekRate,
        rateLabel: `${formatQuantityBadge(perWeekRate, u.unit, badgeOpts)} ${perWeekSuffix}`,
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

export function parseImportedJsonState(raw: string):
  | { ok: true; state: FridgeKeeperState }
  | { ok: false; error: string; errorCode: 'INVALID_JSON' | 'INVALID_JSON_SHAPE' } {
  try {
    const parsed = JSON.parse(raw) as Partial<FridgeKeeperState>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.items)) {
      return {
        ok: false,
        errorCode: 'INVALID_JSON_SHAPE',
        error: 'Invalid FridgeKeeper JSON file: missing items array.',
      };
    }
    const today = getTodayIso();
    const nowIso = new Date().toISOString();

    const sanitizedItems: InventoryItem[] = parsed.items
      .filter((i): i is InventoryItem => Boolean(i && typeof i === 'object' && (i.englishName || i.originalName)))
      .map((item, idx) => {
        const originalName = String(item.originalName || item.englishName || `Item ${idx + 1}`).slice(0, 120);
        const englishName = String(item.englishName || originalName).slice(0, 120);
        const vietnameseName =
          typeof item.vietnameseName === 'string' && item.vietnameseName.trim()
            ? item.vietnameseName.trim().slice(0, 120)
            : undefined;

        const hasValidLoc = VALID_LOCATIONS.includes(item.location);
        const hasValidCat = VALID_CATEGORIES.includes(item.category);
        const hasIconKey =
          typeof item.iconKey === 'string' && VALID_ICON_KEYS.includes(item.iconKey as FoodIconKey);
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
        const hasQuantity =
          item.quantity !== null &&
          (item.quantity as unknown) !== '' &&
          Number.isFinite(Number(item.quantity));
        const quantity = Math.max(0, hasQuantity ? Number(item.quantity) : initialQuantity);
        const savedZone = item.shelfZone;
        const shelfZone: ShelfZone =
          savedZone && VALID_SHELF_ZONES_BY_LOCATION[location].includes(savedZone)
            ? savedZone
            : assignShelfZone(location, category);

        return {
          id: String(item.id || `imp-${Date.now()}-${idx}-${createIdSuffix()}`),
          receiptId: item.receiptId ? String(item.receiptId) : undefined,
          originalName,
          englishName,
          vietnameseName,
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
          iconKey: hasIconKey ? (item.iconKey as FoodIconKey) : fallback!.iconKey,
          emoji: String(hasEmoji ? item.emoji : fallback!.emoji).slice(0, 8),
          purchaseDate: /^\d{4}-\d{2}-\d{2}$/.test(String(item.purchaseDate))
            ? String(item.purchaseDate)
            : today,
          shelfLifeDays: Math.max(
            1,
            Math.min(1825, Math.round(hasShelfLife ? Number(item.shelfLifeDays) : fallback!.shelfLifeDays))
          ),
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
                const vie =
                  typeof l.vietnameseName === 'string' && l.vietnameseName.trim()
                    ? l.vietnameseName.trim().slice(0, 120)
                    : undefined;
                const cat: FoodCategory = VALID_CATEGORIES.includes(l.category) ? l.category : 'other';
                const loc: StorageLocation = VALID_LOCATIONS.includes(l.location) ? l.location : 'CABINET';
                const unit: GroceryUnit = VALID_UNITS.includes(l.unit) ? l.unit : 'pcs';
                return {
                  originalName: orig,
                  englishName: eng,
                  vietnameseName: vie,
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
              id: String(r.id || `rcp-imp-${Date.now()}-${idx}-${createIdSuffix()}`),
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

    const sanitizedUsageLog: UsageLogEntry[] = capUsageLog(
      Array.isArray(parsed.usageLog)
        ? parsed.usageLog
            .filter(
              (u): u is UsageLogEntry =>
                Boolean(u && typeof u === 'object' && (u.itemName || u.itemId))
            )
            .map((u, idx) => ({
              id: String(u.id || `use-imp-${Date.now()}-${idx}-${createIdSuffix()}`),
              itemId: String(u.itemId || `item-${idx}`),
              itemName: String(u.itemName || 'Item').slice(0, 120),
              amountUsed: roundQty(Math.max(0, Number(u.amountUsed) || 0)),
              unit: VALID_UNITS.includes(u.unit) ? u.unit : 'pcs',
              date: /^\d{4}-\d{2}-\d{2}$/.test(String(u.date)) ? String(u.date) : today,
              timestamp: String(u.timestamp || nowIso),
            }))
        : []
    );

    const sanitizedManualShopping = Array.isArray(parsed.manualShoppingList)
      ? parsed.manualShoppingList
          .filter((m): m is FridgeKeeperState['manualShoppingList'][number] =>
            Boolean(m && typeof m === 'object' && typeof m.name === 'string' && m.name.trim())
          )
          .map((m, idx) => ({
            id: String(m.id || `man-imp-${Date.now()}-${idx}-${createIdSuffix()}`),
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
    return {
      ok: false,
      errorCode: 'INVALID_JSON',
      error: 'Could not parse JSON file. Please check the file syntax.',
    };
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
    'vietnameseName',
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
      item.vietnameseName ?? '',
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
):
  | { ok: true; items: InventoryItem[] }
  | { ok: false; error: string; errorCode: 'CSV_EMPTY' | 'CSV_MISSING_NAME' | 'CSV_NO_ITEMS' } {
  const lines = raw
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    return {
      ok: false,
      errorCode: 'CSV_EMPTY',
      error: 'CSV must include a header row and at least one item row.',
    };
  }
  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[\s_-]+/g, ''));
  const col = (name: string) => headers.indexOf(name.toLowerCase().replace(/[\s_-]+/g, ''));

  const idxOrig = col('originalName');
  const idxEng = col('englishName') !== -1 ? col('englishName') : col('name');
  const idxVie = col('vietnameseName');
  if (idxOrig === -1 && idxEng === -1) {
    return {
      ok: false,
      errorCode: 'CSV_MISSING_NAME',
      error: 'CSV must include a Name, originalName, or englishName column.',
    };
  }

  const today = getTodayIso();
  const items: InventoryItem[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cells = parseCsvLine(lines[i]);
    const cleanCell = (idx: number) =>
      idx >= 0 ? (cells[idx] ?? '').replace(/^'(?=[=+\-@\t])/, '') : '';
    const originalName = cleanCell(idxOrig) || cleanCell(idxEng);
    const englishName = cleanCell(idxEng) || originalName;
    const vietnameseRaw = cleanCell(idxVie);
    if (!originalName) continue;

    const fallback = classifyItemHeuristic(originalName, englishName);
    const rawLoc = cleanCell(col('location')).toUpperCase() as StorageLocation;
    const location = VALID_LOCATIONS.includes(rawLoc) ? rawLoc : fallback.location;
    const rawCat = cleanCell(col('category')).toLowerCase() as FoodCategory;
    const category = VALID_CATEGORIES.includes(rawCat) ? rawCat : fallback.category;
    const rawUnit = cleanCell(col('unit')) as GroceryUnit;
    const unit = VALID_UNITS.includes(rawUnit) ? rawUnit : 'pcs';

    const rawQtyStr = cleanCell(col('quantity'));
    const rawInitStr = cleanCell(col('initialQuantity'));
    const qtyNum = rawQtyStr === '' ? Number.NaN : Number(rawQtyStr);
    const initNum = rawInitStr === '' ? Number.NaN : Number(rawInitStr);
    const quantity = Number.isFinite(qtyNum) && qtyNum >= 0 ? roundQty(qtyNum) : 1;
    const initialQuantity =
      Number.isFinite(initNum) && initNum > 0 ? roundQty(initNum) : Math.max(1, quantity);
    const unitPrice = roundMoney(Math.max(0, Number(cleanCell(col('unitPrice'))) || 0));
    const lineTotal = roundMoney(
      Math.max(0, Number(cleanCell(col('lineTotal'))) || unitPrice * initialQuantity)
    );
    const rawDate = cleanCell(col('purchaseDate'));
    const purchaseDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : today;
    const rawShelfLife = Number(cleanCell(col('shelfLifeDays')));
    const shelfLifeDays = Math.max(
      1,
      Math.min(
        1825,
        Math.round(Number.isFinite(rawShelfLife) && rawShelfLife >= 1 ? rawShelfLife : fallback.shelfLifeDays)
      )
    );

    items.push({
      id: `csv-${Date.now()}-${i}-${createIdSuffix()}`,
      originalName: originalName.slice(0, 120),
      englishName: englishName.slice(0, 120),
      vietnameseName: vietnameseRaw ? vietnameseRaw.slice(0, 120) : undefined,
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
    return { ok: false, errorCode: 'CSV_NO_ITEMS', error: 'No valid grocery items found in CSV.' };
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
  idPrefix: string = generateUniqueId('rcp')
): { receipt: ReceiptRecord; newItems: InventoryItem[] } {
  const nowIso = new Date().toISOString();
  const receiptId = idPrefix;
  const newItems: InventoryItem[] = draft.items.map((line, idx) => ({
    id: `${receiptId}-item-${idx}`,
    receiptId,
    originalName: line.originalName.trim() || line.englishName.trim() || 'Grocery Item',
    englishName: line.englishName.trim() || line.originalName.trim() || 'Grocery Item',
    vietnameseName: line.vietnameseName?.trim() || undefined,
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
      vietnameseName: i.vietnameseName,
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

// --- Receipt OCR Normalization & Image Scaling ---

export function normalizeCurrencyCode(raw: unknown): string {
  const code = String(raw || '').trim().toUpperCase();
  if (!code) return DEFAULT_CURRENCY;
  if (code === 'RM' || code === 'RINGGIT' || code === 'MYR$') return 'MYR';
  return code.slice(0, 8);
}

function normalizeUnit(raw: unknown): GroceryUnit {
  const lower = String(raw || '').trim().toLowerCase();
  if (lower === 'kg' || lower === 'kgs') return 'kg';
  if (lower === 'g' || lower === 'gm' || lower === 'gram' || lower === 'grams') return 'g';
  if (lower === 'l' || lower === 'lt' || lower === 'liter' || lower === 'litre') return 'L';
  if (lower === 'ml') return 'ml';
  if (lower === 'pack' || lower === 'pkt' || lower === 'pk') return 'pack';
  return 'pcs';
}

export function normalizeParsedReceiptDraft(
  raw: unknown,
  fallbackDate: string = getTodayIso()
):
  | { ok: true; draft: ParsedReceiptDraft }
  | { ok: false; code: 'INVALID_FORMAT' | 'EMPTY_ITEMS' } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, code: 'INVALID_FORMAT' };
  }
  const parsed = raw as {
    storeName?: unknown;
    purchaseDate?: unknown;
    currency?: unknown;
    receiptTotal?: unknown;
    detectedLanguage?: unknown;
    items?: unknown;
  };

  const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
  const normalizedItems: ParsedReceiptLine[] = [];

  for (let idx = 0; idx < rawItems.length; idx++) {
    const row = rawItems[idx];
    if (!row || typeof row !== 'object') continue;
    const rec = row as Record<string, unknown>;

    // Drop negative-amount lines (discounts/vouchers/rounding adjustments) instead of making them positive
    const rawLineTotal = Number(rec.lineTotal);
    const rawUnitPrice = Number(rec.unitPrice);
    if (
      (Number.isFinite(rawLineTotal) && rawLineTotal < 0) ||
      (Number.isFinite(rawUnitPrice) && rawUnitPrice < 0)
    ) {
      continue;
    }

    const rawOrig = String(rec.originalName || rec.englishName || '').trim().slice(0, 120);
    const rawEng = String(rec.englishName || rawOrig).trim().slice(0, 120);
    if (!rawOrig && !rawEng) continue;
    const originalName = rawOrig || rawEng;
    const englishName = rawEng || originalName;
    const rawVie =
      typeof rec.vietnameseName === 'string' && rec.vietnameseName.trim()
        ? rec.vietnameseName.trim().slice(0, 120)
        : undefined;

    const fallback = classifyItemHeuristic(originalName, englishName);
    const unit = normalizeUnit(rec.unit);

    const rawLoc = String(rec.location || '').trim().toUpperCase() as StorageLocation;
    const location: StorageLocation = VALID_LOCATIONS.includes(rawLoc)
      ? rawLoc
      : fallback.location;

    const rawCat = String(rec.category || '').trim().toLowerCase() as FoodCategory;
    const category: FoodCategory = VALID_CATEGORIES.includes(rawCat)
      ? rawCat
      : fallback.category;

    const rawIcon = String(rec.iconKey || '').trim() as FoodIconKey;
    const iconKey: FoodIconKey = VALID_ICON_KEYS.includes(rawIcon)
      ? rawIcon
      : fallback.iconKey;

    const rawQty = Number(rec.quantity);
    const quantity = roundQty(Number.isFinite(rawQty) && rawQty > 0 ? rawQty : 1);

    // Trust printed lineTotal when present; derive unitPrice if missing or inconsistent with lineTotal (Bug 19)
    const hasLineTotal = Number.isFinite(rawLineTotal) && rawLineTotal >= 0;
    const hasUnitPrice = Number.isFinite(rawUnitPrice) && rawUnitPrice >= 0;
    const lineTotal = roundMoney(
      hasLineTotal ? rawLineTotal : hasUnitPrice ? rawUnitPrice * quantity : 0
    );
    const unitPriceFromTotal = quantity > 0 ? roundMoney(lineTotal / quantity) : lineTotal;
    const unitPriceMatches =
      hasUnitPrice && Math.abs(roundMoney(rawUnitPrice * quantity) - lineTotal) <= 0.05;
    const unitPrice = roundMoney(
      hasUnitPrice && (!hasLineTotal || unitPriceMatches) ? rawUnitPrice : unitPriceFromTotal
    );

    const shelfLifeDays = Math.max(
      1,
      Math.round(
        Number(rec.shelfLifeDays) || DEFAULT_SHELF_LIFE_DAYS[category] || fallback.shelfLifeDays
      )
    );

    normalizedItems.push({
      id: `ocr-${Date.now()}-${idx}-${createIdSuffix()}`,
      originalName,
      englishName,
      vietnameseName: rawVie,
      quantity,
      unit,
      unitPrice,
      lineTotal,
      category,
      location,
      iconKey,
      emoji:
        typeof rec.emoji === 'string' && rec.emoji.trim()
          ? rec.emoji.trim().slice(0, 8)
          : fallback.emoji,
      shelfLifeDays,
    });
  }

  if (normalizedItems.length === 0) {
    return { ok: false, code: 'EMPTY_ITEMS' };
  }

  const dateStr =
    typeof parsed.purchaseDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.purchaseDate)
      ? parsed.purchaseDate
      : fallbackDate;

  const rawTotal = Number(parsed.receiptTotal);
  const itemsSum = roundMoney(normalizedItems.reduce((acc, i) => acc + i.lineTotal, 0));

  return {
    ok: true,
    draft: {
      storeName: String(parsed.storeName || '').trim().slice(0, 100),
      purchaseDate: dateStr,
      currency: normalizeCurrencyCode(parsed.currency),
      receiptTotal: roundMoney(Number.isFinite(rawTotal) && rawTotal >= 0 ? rawTotal : itemsSum),
      detectedLanguage: String(parsed.detectedLanguage || 'en').trim().toLowerCase().slice(0, 8),
      items: normalizedItems,
    },
  };
}

/**
 * Scales dimensions down to a total pixel budget (default 4 MP) and max side (4096 px)
 * while preserving aspect ratio so long narrow receipts stay readable and safe for mobile canvas limits.
 */
// shortcut: fixed 4 MP cap, tune after scanning real Malaysian bills
export function computeScaledDimensions(
  width: number,
  height: number,
  maxPixels: number = 4_000_000,
  maxSide: number = 4096
): { width: number; height: number } {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  const pixelScale = safeW * safeH > maxPixels ? Math.sqrt(maxPixels / (safeW * safeH)) : 1;
  const sideScale = Math.max(safeW, safeH) > maxSide ? maxSide / Math.max(safeW, safeH) : 1;
  const scale = Math.min(1, pixelScale, sideScale);
  return {
    width: Math.max(1, Math.round(safeW * scale)),
    height: Math.max(1, Math.round(safeH * scale)),
  };
}

// --- Part 6: Re-purchase Merging, Duplicate Receipt Detection & Popup Delta Formatting ---

export function normalizePrintName(name: string): string {
  return String(name || '')
    .normalize('NFC')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function formatFeedbackDelta(
  delta: number,
  unit: GroceryUnit,
  packLabel: string = 'pk'
): string {
  const sign = delta >= 0 ? '+' : '-';
  const abs = roundQty(Math.abs(delta));
  if (unit === 'kg') {
    return abs < 1 ? `${sign}${Math.round(abs * 1000)}g` : `${sign}${abs}kg`;
  }
  if (unit === 'g') return `${sign}${abs}g`;
  if (unit === 'L') {
    return abs < 1 ? `${sign}${Math.round(abs * 1000)}ml` : `${sign}${abs}L`;
  }
  if (unit === 'ml') return `${sign}${abs}ml`;
  if (unit === 'pack') return `${sign}${abs} ${packLabel}`;
  return `${sign}${abs}`;
}

export function findDuplicateReceipt(
  receipts: ReceiptRecord[],
  draft: ParsedReceiptDraft
): ReceiptRecord | null {
  const draftStore = normalizePrintName(draft.storeName || 'Grocery Store');
  const draftCurrency = (draft.currency || DEFAULT_CURRENCY).trim().toUpperCase();
  const tolerance = ZERO_DECIMAL_CURRENCIES.has(draftCurrency) ? 1 : 0.05;

  for (const r of receipts) {
    if (r.purchaseDate !== draft.purchaseDate) continue;
    if (r.currency.trim().toUpperCase() !== draftCurrency) continue;
    if (normalizePrintName(r.storeName) !== draftStore) continue;
    if (Math.abs(r.receiptTotal - draft.receiptTotal) <= tolerance) {
      return r;
    }
  }
  return null;
}

export interface MergeDraftResult {
  receipt: ReceiptRecord;
  nextItems: InventoryItem[];
  affectedIds: string[];
  feedbackDeltas: Array<{ itemId: string; delta: number; unit: GroceryUnit }>;
}

export function mergeDraftIntoInventory(
  existingItems: InventoryItem[],
  draft: ParsedReceiptDraft,
  idPrefix: string = `item-${Date.now()}`
): MergeDraftResult {
  const randSuffix = createIdSuffix();
  const receiptId = `rcp-${Date.now()}-${randSuffix}`;
  const nowIso = new Date().toISOString();
  const storeName = draft.storeName.trim() || 'Grocery Store';
  const currency = draft.currency || DEFAULT_CURRENCY;

  const updatedExisting = existingItems.map((item) => ({ ...item }));
  const createdItems: InventoryItem[] = [];
  const affectedSet = new Set<string>();
  const deltaMap = new Map<string, { delta: number; unit: GroceryUnit }>();

  const recordDelta = (itemId: string, delta: number, unit: GroceryUnit) => {
    affectedSet.add(itemId);
    const prev = deltaMap.get(itemId);
    if (prev && prev.unit === unit) {
      deltaMap.set(itemId, { delta: roundQty(prev.delta + delta), unit });
    } else {
      deltaMap.set(itemId, { delta: roundQty(delta), unit });
    }
  };

  const receiptLines: ReceiptRecord['items'] = [];

  draft.items.forEach((line, idx) => {
    const origName = line.originalName.trim() || line.englishName.trim() || 'Grocery Item';
    const engName = line.englishName.trim() || origName;
    const vieName = line.vietnameseName?.trim() || undefined;
    const addedQty = roundQty(Math.max(0.01, Number.isFinite(line.quantity) ? line.quantity : 1));
    const unitPrice = roundMoney(Math.max(0, Number.isFinite(line.unitPrice) ? line.unitPrice : 0));
    const lineTotal = roundMoney(Math.max(0, Number.isFinite(line.lineTotal) ? line.lineTotal : 0));
    const lineKey = normalizePrintName(origName);

    receiptLines.push({
      originalName: origName,
      englishName: engName,
      vietnameseName: vieName,
      quantity: addedQty,
      unit: line.unit,
      unitPrice,
      lineTotal,
      category: line.category,
      location: line.location,
    });

    const match =
      updatedExisting.find(
        (i) =>
          normalizePrintName(i.originalName) === lineKey &&
          i.location === line.location &&
          i.unit === line.unit
      ) ??
      createdItems.find(
        (i) =>
          normalizePrintName(i.originalName) === lineKey &&
          i.location === line.location &&
          i.unit === line.unit
      );

    if (match) {
      if (match.quantity > 0) {
        const nextQty = roundQty(match.quantity + addedQty);
        match.quantity = nextQty;
        match.initialQuantity = Math.max(match.initialQuantity, nextQty);
        // Keep older purchaseDate & shelfLifeDays while stock remains (Q9)
      } else {
        match.quantity = addedQty;
        match.initialQuantity = addedQty;
        match.purchaseDate = draft.purchaseDate;
        match.shelfLifeDays = Math.max(
          1,
          line.shelfLifeDays || DEFAULT_SHELF_LIFE_DAYS[line.category] || match.shelfLifeDays
        );
      }
      match.unitPrice = unitPrice;
      match.lineTotal = lineTotal;
      match.currency = currency;
      match.storeName = storeName;
      match.receiptId = receiptId;
      if (!match.vietnameseName && vieName) {
        match.vietnameseName = vieName;
      }
      recordDelta(match.id, addedQty, match.unit);
    } else {
      const newItem: InventoryItem = {
        id: `${idPrefix}-${idx}-${randSuffix}`,
        receiptId,
        originalName: origName,
        englishName: engName,
        vietnameseName: vieName,
        detectedLanguage: draft.detectedLanguage || 'en',
        quantity: addedQty,
        initialQuantity: addedQty,
        unit: line.unit,
        unitPrice,
        lineTotal,
        currency,
        location: line.location,
        shelfZone: assignShelfZone(line.location, line.category),
        category: line.category,
        iconKey: line.iconKey,
        emoji: line.emoji,
        purchaseDate: draft.purchaseDate,
        shelfLifeDays: Math.max(1, line.shelfLifeDays || DEFAULT_SHELF_LIFE_DAYS[line.category] || 7),
        addedAt: nowIso,
        storeName,
      };
      createdItems.push(newItem);
      recordDelta(newItem.id, addedQty, newItem.unit);
    }
  });

  const itemsSum = roundMoney(receiptLines.reduce((acc, i) => acc + i.lineTotal, 0));
  const receipt: ReceiptRecord = {
    id: receiptId,
    storeName,
    purchaseDate: draft.purchaseDate,
    currency,
    receiptTotal: roundMoney(
      Number.isFinite(draft.receiptTotal) && draft.receiptTotal > 0 ? draft.receiptTotal : itemsSum
    ),
    itemsSum,
    detectedLanguage: draft.detectedLanguage || 'en',
    itemCount: receiptLines.length,
    createdAt: nowIso,
    items: receiptLines,
  };

  return {
    receipt,
    nextItems: [...createdItems, ...updatedExisting],
    affectedIds: Array.from(affectedSet),
    feedbackDeltas: Array.from(deltaMap.entries()).map(([itemId, info]) => ({
      itemId,
      delta: info.delta,
      unit: info.unit,
    })),
  };
}

