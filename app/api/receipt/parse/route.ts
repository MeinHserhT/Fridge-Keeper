import { NextRequest, NextResponse } from 'next/server';
import { Type } from '@google/genai';
import { requireAllowedUser } from '@/lib/auth';
import { getGeminiServerClient } from '@/lib/gemini-server';
import {
  classifyItemHeuristic,
  DEFAULT_SHELF_LIFE_DAYS,
  getTodayIso,
  roundMoney,
  roundQty,
  VALID_CATEGORIES,
  VALID_LOCATIONS,
  VALID_UNITS,
} from '@/lib/inventory-logic';
import type {
  FoodCategory,
  FoodIconKey,
  GroceryUnit,
  ParsedReceiptDraft,
  ParsedReceiptLine,
  StorageLocation,
} from '@/lib/types';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const MAX_BASE64_LENGTH = 16 * 1024 * 1024; // ~12MB decoded image

const VALID_ICON_KEYS: FoodIconKey[] = [
  'milk', 'cheese', 'butter', 'yogurt', 'eggs', 'beef', 'chicken', 'fish', 'shrimp', 'tofu',
  'apple', 'banana', 'orange', 'berries', 'tomato', 'broccoli', 'carrot', 'greens', 'onion', 'mushroom',
  'juice', 'water', 'soda', 'sauce', 'ice_cream', 'frozen_food', 'rice', 'pasta', 'noodles', 'bread',
  'cereal', 'canned', 'chips', 'oil', 'spices', 'coffee', 'cleaning', 'box',
];

export async function POST(req: NextRequest) {
  const auth = await requireAllowedUser();
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const body = (await req.json()) as {
      imageBase64?: unknown;
      mimeType?: unknown;
    };

    if (typeof body?.imageBase64 !== 'string' || !body.imageBase64.trim()) {
      return NextResponse.json(
        { error: 'Please provide a receipt image to scan.' },
        { status: 400 }
      );
    }

    let rawBase64 = body.imageBase64.trim();
    let mimeType =
      typeof body.mimeType === 'string' && body.mimeType.trim()
        ? body.mimeType.trim().toLowerCase()
        : 'image/jpeg';

    const dataUrlMatch = rawBase64.match(/^data:([^;]+);base64,(.+)$/);
    if (dataUrlMatch) {
      mimeType = dataUrlMatch[1].toLowerCase();
      rawBase64 = dataUrlMatch[2];
    }

    if (mimeType === 'image/jpg') {
      mimeType = 'image/jpeg';
    }

    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      return NextResponse.json(
        { error: 'Unsupported image format. Please upload JPG, PNG, WebP, or HEIC.' },
        { status: 400 }
      );
    }

    if (rawBase64.length > MAX_BASE64_LENGTH) {
      return NextResponse.json(
        { error: 'Receipt image is too large. Please upload an image under 12 MB.' },
        { status: 413 }
      );
    }

    const ai = getGeminiServerClient();
    const todayIso = getTodayIso();

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: rawBase64,
            },
          },
          {
            text: `Extract all grocery receipt details and line items from this receipt photo.
Today's fallback date is ${todayIso} if no purchase date is readable on the receipt.
Follow every instruction strictly:
1. Auto-detect the receipt language (especially English 'en', Vietnamese 'vi', Malay 'ms', Chinese 'zh', Japanese 'ja', Thai 'th').
2. Keep originalName in the receipt's original language.
3. For englishName: if the receipt is already in English, keep the clean English item name; if non-English, provide a natural, concise English translation.
4. Auto-detect currency (e.g. MYR, USD, VND, JPY, THB, CNY, SGD, EUR).
5. Extract every line item (default quantity to 1 if missing). Pick unit strictly from: pcs, kg, g, L, ml, pack.
6. Sort each item into location:
   - FRIDGE: dairy, meat, seafood, eggs, fresh vegetables, fruit, drinks, sauces that need chilling
   - FREEZER: frozen food, ice cream
   - CABINET: rice, pasta, canned goods, snacks, spices, oil, cereal, bread, instant noodles, cleaning supplies
7. Pick category from: ${VALID_CATEGORIES.join(', ')}.
8. Pick iconKey from: ${VALID_ICON_KEYS.join(', ')} and a matching single food emoji.
9. Estimate typical shelfLifeDays for the item (e.g. milk 7, bread 5, chicken 3, fresh veg 6, eggs 21, rice 365).`,
          },
        ],
      },
      config: {
        systemInstruction:
          'You are a precise multilingual grocery receipt OCR, translation, and kitchen storage categorization engine. Return strictly valid JSON matching the schema.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            storeName: { type: Type.STRING, description: 'Store or supermarket name' },
            purchaseDate: { type: Type.STRING, description: 'Purchase date in YYYY-MM-DD format' },
            currency: { type: Type.STRING, description: '3-letter ISO currency code like USD, MYR, VND, JPY, THB, CNY' },
            receiptTotal: { type: Type.NUMBER, description: 'Grand total printed on the receipt' },
            detectedLanguage: { type: Type.STRING, description: '2-letter ISO language code: en, vi, ms, zh, ja, th' },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  originalName: { type: Type.STRING },
                  englishName: { type: Type.STRING },
                  quantity: { type: Type.NUMBER },
                  unit: { type: Type.STRING },
                  unitPrice: { type: Type.NUMBER },
                  lineTotal: { type: Type.NUMBER },
                  location: { type: Type.STRING },
                  category: { type: Type.STRING },
                  iconKey: { type: Type.STRING },
                  emoji: { type: Type.STRING },
                  shelfLifeDays: { type: Type.INTEGER },
                },
                required: [
                  'originalName',
                  'englishName',
                  'quantity',
                  'unit',
                  'unitPrice',
                  'lineTotal',
                  'location',
                  'category',
                ],
              },
            },
          },
          required: ['storeName', 'purchaseDate', 'currency', 'receiptTotal', 'detectedLanguage', 'items'],
        },
      },
    });

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      return NextResponse.json(
        { error: 'The vision model returned an empty result. Please try a clearer receipt photo.' },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(rawText) as {
      storeName?: string;
      purchaseDate?: string;
      currency?: string;
      receiptTotal?: number;
      detectedLanguage?: string;
      items?: Array<Record<string, unknown>>;
    };

    const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
    const normalizedItems: ParsedReceiptLine[] = rawItems.map((row, idx) => {
      const originalName = String(row.originalName || row.englishName || `Item ${idx + 1}`).trim();
      const englishName = String(row.englishName || originalName).trim();
      const fallback = classifyItemHeuristic(originalName, englishName);

      const rawUnit = String(row.unit || 'pcs') as GroceryUnit;
      const unit: GroceryUnit = VALID_UNITS.includes(rawUnit) ? rawUnit : 'pcs';

      const rawLoc = String(row.location || '').toUpperCase() as StorageLocation;
      const location: StorageLocation = VALID_LOCATIONS.includes(rawLoc)
        ? rawLoc
        : fallback.location;

      const rawCat = String(row.category || '').toLowerCase() as FoodCategory;
      const category: FoodCategory = VALID_CATEGORIES.includes(rawCat)
        ? rawCat
        : fallback.category;

      const rawIcon = String(row.iconKey || '') as FoodIconKey;
      const iconKey: FoodIconKey = VALID_ICON_KEYS.includes(rawIcon)
        ? rawIcon
        : fallback.iconKey;

      const quantity = roundQty(Math.max(0.01, Number(row.quantity) || 1));
      const lineTotalRaw = Number(row.lineTotal);
      const unitPriceRaw = Number(row.unitPrice);

      const lineTotal = roundMoney(
        Number.isFinite(lineTotalRaw) && lineTotalRaw >= 0
          ? lineTotalRaw
          : Number.isFinite(unitPriceRaw) && unitPriceRaw >= 0
            ? unitPriceRaw * quantity
            : 0
      );
      const unitPrice = roundMoney(
        Number.isFinite(unitPriceRaw) && unitPriceRaw >= 0
          ? unitPriceRaw
          : quantity > 0
            ? lineTotal / quantity
            : lineTotal
      );

      const shelfLifeDays = Math.max(
        1,
        Math.round(Number(row.shelfLifeDays) || DEFAULT_SHELF_LIFE_DAYS[category] || fallback.shelfLifeDays)
      );

      return {
        id: `ocr-${Date.now()}-${idx}`,
        originalName,
        englishName,
        quantity,
        unit,
        unitPrice,
        lineTotal,
        category,
        location,
        iconKey,
        emoji: typeof row.emoji === 'string' && row.emoji.trim() ? row.emoji.trim().slice(0, 8) : fallback.emoji,
        shelfLifeDays,
      };
    });

    const dateStr =
      typeof parsed.purchaseDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.purchaseDate)
        ? parsed.purchaseDate
        : todayIso;

    const draft: ParsedReceiptDraft = {
      storeName: String(parsed.storeName || 'Grocery Store').trim().slice(0, 100),
      purchaseDate: dateStr,
      currency: String(parsed.currency || 'USD').trim().toUpperCase().slice(0, 8),
      receiptTotal: roundMoney(Math.max(0, Number(parsed.receiptTotal) || 0)),
      detectedLanguage: String(parsed.detectedLanguage || 'en').trim().toLowerCase().slice(0, 8),
      items: normalizedItems,
    };

    return NextResponse.json({ draft });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    if (message === 'GEMINI_API_KEY_MISSING') {
      return NextResponse.json(
        {
          error:
            'Gemini API key is not configured on the server yet. Please check Settings > Secrets, or use Manual Entry / Sample Receipts.',
        },
        { status: 503 }
      );
    }
    if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
      return NextResponse.json(
        { error: 'AI receipt scanning rate limit reached. Please try again in a moment.' },
        { status: 429 }
      );
    }
    return NextResponse.json(
      { error: `Could not read receipt image: ${message}` },
      { status: 500 }
    );
  }
}
