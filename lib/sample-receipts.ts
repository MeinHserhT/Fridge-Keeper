import type { ParsedReceiptDraft } from './types';
import { getTodayIso } from './inventory-logic';

export interface SampleReceiptPreset {
  id: string;
  label: string;
  languageLabel: string;
  currency: string;
  storeName: string;
  receiptLines: string[];
  draft: ParsedReceiptDraft;
}

export function getSampleReceipts(): SampleReceiptPreset[] {
  const today = getTodayIso();

  return [
    {
      id: 'sample-vi',
      label: 'WinMart (Vietnamese)',
      languageLabel: 'Vietnamese · VND',
      currency: 'VND',
      storeName: 'WinMart Nguyen Trai',
      receiptLines: [
        'WINMART NGUYEN TRAI',
        `NGAY: ${today}  18:24`,
        '--------------------------------',
        'Sua tuoi TH True Milk 1L   1  38,000',
        'Thit ba roi heo 500g       1  82,000',
        'Rau muong huu co 300g      2  30,000',
        'Mi Hao Hao tom chua cay    1  42,000',
        'Kem Merino Vani            1  48,000',
        'Tui nilon tu huy           1   2,000',
        '--------------------------------',
        'TONG CONG (VND):            242,000',
      ],
      draft: {
        storeName: 'WinMart Nguyen Trai',
        purchaseDate: today,
        currency: 'VND',
        receiptTotal: 242000,
        detectedLanguage: 'vi',
        items: [
          {
            id: 'vi-1',
            originalName: 'Sữa tươi TH True Milk 1L',
            englishName: 'TH True Fresh Milk',
            quantity: 1,
            unit: 'L',
            unitPrice: 38000,
            lineTotal: 38000,
            category: 'dairy',
            location: 'FRIDGE',
            iconKey: 'milk',
            emoji: '🥛',
            shelfLifeDays: 7,
          },
          {
            id: 'vi-2',
            originalName: 'Thịt ba rọi heo 500g',
            englishName: 'Pork Belly',
            quantity: 500,
            unit: 'g',
            unitPrice: 82000,
            lineTotal: 82000,
            category: 'meat',
            location: 'FRIDGE',
            iconKey: 'beef',
            emoji: '🥩',
            shelfLifeDays: 3,
          },
          {
            id: 'vi-3',
            originalName: 'Rau muống hữu cơ',
            englishName: 'Organic Water Spinach',
            quantity: 2,
            unit: 'pack',
            unitPrice: 15000,
            lineTotal: 30000,
            category: 'produce',
            location: 'FRIDGE',
            iconKey: 'greens',
            emoji: '🥬',
            shelfLifeDays: 5,
          },
          {
            id: 'vi-4',
            originalName: 'Mì Hảo Hảo tôm chua cay',
            englishName: 'Instant Shrimp Noodles',
            quantity: 1,
            unit: 'pack',
            unitPrice: 42000,
            lineTotal: 42000,
            category: 'grains',
            location: 'CABINET',
            iconKey: 'noodles',
            emoji: '🍜',
            shelfLifeDays: 180,
          },
          {
            id: 'vi-5',
            originalName: 'Kem Merino Vani',
            englishName: 'Vanilla Ice Cream Tub',
            quantity: 1,
            unit: 'pack',
            unitPrice: 48000,
            lineTotal: 48000,
            category: 'frozen',
            location: 'FREEZER',
            iconKey: 'ice_cream',
            emoji: '🍨',
            shelfLifeDays: 60,
          },
          {
            id: 'vi-6',
            originalName: 'Túi nilon tự hủy (Shopping Bag)',
            englishName: 'Biodegradable Plastic Bag',
            quantity: 1,
            unit: 'pcs',
            unitPrice: 2000,
            lineTotal: 2000,
            category: 'household',
            location: 'CABINET',
            iconKey: 'box',
            emoji: '🛍️',
            shelfLifeDays: 365,
          },
        ],
      },
    },
    {
      id: 'sample-ms',
      label: 'Jaya Grocer (Malay)',
      languageLabel: 'Malay · MYR',
      currency: 'MYR',
      storeName: 'Jaya Grocer KLCC',
      receiptLines: [
        'JAYA GROCER SDN BHD',
        `TARIKH: ${today}  14:10`,
        '--------------------------------',
        'Susu Segar Farm Fresh 1L   2   17.80',
        'Roti Gardenia Wholemeal    1    4.70',
        'Beras Wangi Jasmine 2kg    1   16.50',
        'Sos Cili Maggi 500g        1    6.20',
        'Ayam Segar Dada 600g       1   13.90',
        '--------------------------------',
        'JUMLAH (MYR):                  59.10',
      ],
      draft: {
        storeName: 'Jaya Grocer KLCC',
        purchaseDate: today,
        currency: 'MYR',
        receiptTotal: 59.1,
        detectedLanguage: 'ms',
        items: [
          {
            id: 'ms-1',
            originalName: 'Susu Segar Farm Fresh',
            englishName: 'Farm Fresh Milk',
            quantity: 2,
            unit: 'L',
            unitPrice: 8.9,
            lineTotal: 17.8,
            category: 'dairy',
            location: 'FRIDGE',
            iconKey: 'milk',
            emoji: '🥛',
            shelfLifeDays: 7,
          },
          {
            id: 'ms-2',
            originalName: 'Roti Gardenia Wholemeal',
            englishName: 'Wholemeal Bread Loaf',
            quantity: 1,
            unit: 'pack',
            unitPrice: 4.7,
            lineTotal: 4.7,
            category: 'bakery',
            location: 'CABINET',
            iconKey: 'bread',
            emoji: '🍞',
            shelfLifeDays: 5,
          },
          {
            id: 'ms-3',
            originalName: 'Beras Wangi Jasmine',
            englishName: 'Fragrant Jasmine Rice',
            quantity: 2,
            unit: 'kg',
            unitPrice: 8.25,
            lineTotal: 16.5,
            category: 'grains',
            location: 'CABINET',
            iconKey: 'rice',
            emoji: '🍚',
            shelfLifeDays: 365,
          },
          {
            id: 'ms-4',
            originalName: 'Sos Cili Maggi',
            englishName: 'Chili Sauce',
            quantity: 500,
            unit: 'g',
            unitPrice: 6.2,
            lineTotal: 6.2,
            category: 'sauces',
            location: 'FRIDGE',
            iconKey: 'sauce',
            emoji: '🫙',
            shelfLifeDays: 90,
          },
          {
            id: 'ms-5',
            originalName: 'Ayam Segar Dada',
            englishName: 'Fresh Chicken Breast',
            quantity: 600,
            unit: 'g',
            unitPrice: 13.9,
            lineTotal: 13.9,
            category: 'meat',
            location: 'FRIDGE',
            iconKey: 'chicken',
            emoji: '🍗',
            shelfLifeDays: 3,
          },
        ],
      },
    },
    {
      id: 'sample-ja',
      label: 'AEON Style (Japanese)',
      languageLabel: 'Japanese · JPY',
      currency: 'JPY',
      storeName: 'AEON Style Shibuya',
      receiptLines: [
        'AEON STYLE SHIBUYA',
        `DATE: ${today}  19:05`,
        '--------------------------------',
        '明治おいしい牛乳 1L        1     278',
        '国産たまご 10個入          1     298',
        'ブロッコリー 1株           2     396',
        'ハーゲンダッツ 抹茶        2     640',
        '日清カップヌードル         3     630',
        '--------------------------------',
        '合計 (JPY):                    2,242',
      ],
      draft: {
        storeName: 'AEON Style Shibuya',
        purchaseDate: today,
        currency: 'JPY',
        receiptTotal: 2242,
        detectedLanguage: 'ja',
        items: [
          {
            id: 'ja-1',
            originalName: '明治おいしい牛乳',
            englishName: 'Meiji Fresh Milk',
            quantity: 1,
            unit: 'L',
            unitPrice: 278,
            lineTotal: 278,
            category: 'dairy',
            location: 'FRIDGE',
            iconKey: 'milk',
            emoji: '🥛',
            shelfLifeDays: 7,
          },
          {
            id: 'ja-2',
            originalName: '国産たまご 10個入',
            englishName: 'Japanese Eggs (10-pack)',
            quantity: 10,
            unit: 'pcs',
            unitPrice: 29.8,
            lineTotal: 298,
            category: 'eggs',
            location: 'FRIDGE',
            iconKey: 'eggs',
            emoji: '🥚',
            shelfLifeDays: 21,
          },
          {
            id: 'ja-3',
            originalName: 'ブロッコリー',
            englishName: 'Fresh Broccoli',
            quantity: 2,
            unit: 'pcs',
            unitPrice: 198,
            lineTotal: 396,
            category: 'produce',
            location: 'FRIDGE',
            iconKey: 'broccoli',
            emoji: '🥦',
            shelfLifeDays: 5,
          },
          {
            id: 'ja-4',
            originalName: 'ハーゲンダッツ 抹茶',
            englishName: 'Matcha Ice Cream',
            quantity: 2,
            unit: 'pcs',
            unitPrice: 320,
            lineTotal: 640,
            category: 'frozen',
            location: 'FREEZER',
            iconKey: 'ice_cream',
            emoji: '🍨',
            shelfLifeDays: 60,
          },
          {
            id: 'ja-5',
            originalName: '日清カップヌードル',
            englishName: 'Nissin Cup Noodles',
            quantity: 3,
            unit: 'pcs',
            unitPrice: 210,
            lineTotal: 630,
            category: 'grains',
            location: 'CABINET',
            iconKey: 'noodles',
            emoji: '🍜',
            shelfLifeDays: 180,
          },
        ],
      },
    },
  ];
}

/**
 * Renders a realistic thermal paper receipt image onto a data URL so sample presets
 * can go through the exact same Crop & Rotate image preview canvas as user uploads.
 */
export function renderSampleReceiptDataUrl(preset: SampleReceiptPreset): string {
  if (typeof document === 'undefined') return '';
  const width = 560;
  const lineHeight = 32;
  const height = 160 + preset.receiptLines.length * lineHeight;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Subtle paper background
  ctx.fillStyle = '#FCFBF7';
  ctx.fillRect(0, 0, width, height);

  // Subtle top/bottom serrated edges
  ctx.fillStyle = '#E2E8F0';
  for (let x = 0; x < width; x += 18) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 9, 10);
    ctx.lineTo(x + 18, 0);
    ctx.fill();
  }

  ctx.fillStyle = '#1E293B';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(preset.storeName.toUpperCase(), width / 2, 58);

  ctx.font = '15px monospace';
  ctx.fillStyle = '#475569';
  ctx.fillText(`${preset.languageLabel}`, width / 2, 84);

  ctx.textAlign = 'left';
  ctx.font = '18px monospace';
  ctx.fillStyle = '#0F172A';
  let y = 132;
  for (const line of preset.receiptLines) {
    if (line.startsWith('---') || line.startsWith('TONG') || line.startsWith('JUMLAH') || line.startsWith('合計')) {
      ctx.font = 'bold 18px monospace';
    } else {
      ctx.font = '17px monospace';
    }
    ctx.fillText(line, 34, y);
    y += lineHeight;
  }

  return canvas.toDataURL('image/png');
}
