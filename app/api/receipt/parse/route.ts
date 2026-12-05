import { NextRequest, NextResponse } from 'next/server';
import { Type } from '@google/genai';
import { requireAllowedUser } from '@/lib/auth';
import { getGeminiModelName, getGeminiServerClient } from '@/lib/gemini-server';
import {
  checkDailyReceiptScanQuota,
  getCachedReceiptDraft,
  getReceiptScanQuotaStatus,
  hashReceiptImage,
  recordParsedReceiptScan,
} from '@/lib/rate-limit';
import {
  getTodayIso,
  normalizeParsedReceiptDraft,
  VALID_CATEGORIES,
  VALID_ICON_KEYS,
} from '@/lib/inventory-logic';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

// Stay safely under Vercel's 4.5 MB default request body limit (S2)
const MAX_REQUEST_BYTES = 4 * 1024 * 1024;
const MAX_BASE64_LENGTH = 4_000_000;
const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

export async function GET() {
  const auth = await requireAllowedUser();
  if (!auth.ok) {
    auth.response.headers.set('Cache-Control', 'no-store');
    return auth.response;
  }

  const userKey = auth.user.uid || auth.user.email;
  const quota = await getReceiptScanQuotaStatus(userKey);
  const headers: Record<string, string> = {
    'Cache-Control': 'no-store',
  };
  if (quota.limit > 0) {
    headers['X-RateLimit-Limit'] = String(quota.limit);
    headers['X-RateLimit-Remaining'] = String(quota.remaining);
  }

  return NextResponse.json(quota, { status: 200, headers });
}

export async function POST(req: NextRequest) {
  const auth = await requireAllowedUser();
  if (!auth.ok) {
    auth.response.headers.set('Cache-Control', 'no-store');
    return auth.response;
  }

  const contentLengthHeader = req.headers.get('content-length');
  if (contentLengthHeader) {
    const contentLength = Number(contentLengthHeader);
    if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
      return NextResponse.json(
        {
          error: 'Receipt image is too large (max 4 MB). Please crop or retake the photo.',
          code: 'IMAGE_TOO_LARGE',
        },
        { status: 413, headers: NO_STORE_HEADERS }
      );
    }
  }

  try {
    const rawBody = await req.text();
    if (Buffer.byteLength(rawBody, 'utf8') > MAX_REQUEST_BYTES) {
      return NextResponse.json(
        {
          error: 'Receipt image is too large (max 4 MB). Please crop or retake the photo.',
          code: 'IMAGE_TOO_LARGE',
        },
        { status: 413, headers: NO_STORE_HEADERS }
      );
    }

    let body: {
      imageBase64?: unknown;
      mimeType?: unknown;
      clientDate?: unknown;
    };
    try {
      body = JSON.parse(rawBody) as {
        imageBase64?: unknown;
        mimeType?: unknown;
        clientDate?: unknown;
      };
    } catch {
      return NextResponse.json(
        { error: 'Invalid request body.', code: 'INVALID_BODY' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (typeof body?.imageBase64 !== 'string' || !body.imageBase64.trim()) {
      return NextResponse.json(
        { error: 'Please provide a receipt image to scan.', code: 'MISSING_IMAGE' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    let rawBase64 = body.imageBase64.trim();
    let mimeType =
      typeof body.mimeType === 'string' && body.mimeType.trim()
        ? body.mimeType.trim().toLowerCase()
        : 'image/jpeg';

    const dataUrlMatch = rawBase64.match(/^data:([^;]+);base64,([\s\S]+)$/);
    if (dataUrlMatch) {
      mimeType = dataUrlMatch[1].trim().toLowerCase();
      rawBase64 = dataUrlMatch[2];
    }
    rawBase64 = rawBase64.replace(/\s+/g, '');

    if (mimeType === 'image/jpg') {
      mimeType = 'image/jpeg';
    }

    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      return NextResponse.json(
        {
          error: 'Unsupported image format. Please upload JPG, PNG, WebP, or HEIC.',
          code: 'UNSUPPORTED_FORMAT',
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (rawBase64.length > MAX_BASE64_LENGTH) {
      return NextResponse.json(
        {
          error: 'Receipt image is too large (max 4 MB). Please crop or retake the photo.',
          code: 'IMAGE_TOO_LARGE',
        },
        { status: 413, headers: NO_STORE_HEADERS }
      );
    }

    const fallbackDate =
      typeof body.clientDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.clientDate)
        ? body.clientDate
        : getTodayIso();

    const userKey = auth.user.uid || auth.user.email;
    const imageHash = hashReceiptImage(rawBase64);

    // Identical image re-scan returns cached draft without using quota or calling Gemini
    const cachedDraft = await getCachedReceiptDraft(userKey, imageHash);
    if (cachedDraft) {
      const quota = await checkDailyReceiptScanQuota(userKey);
      const headers: Record<string, string> = {
        'Cache-Control': 'no-store',
        'X-Receipt-Cache': 'HIT',
        'X-Receipt-Deduplicated': 'true',
      };
      if (quota.limit > 0) {
        headers['X-RateLimit-Limit'] = String(quota.limit);
        headers['X-RateLimit-Remaining'] = String(quota.remaining);
      }
      return NextResponse.json({ draft: cachedDraft }, { headers });
    }

    const quota = await checkDailyReceiptScanQuota(userKey);
    if (!quota.allowed) {
      return NextResponse.json(
        {
          error: `Daily receipt scan limit reached (${quota.limit} scans/day). Please try again tomorrow.`,
          code: 'DAILY_LIMIT_REACHED',
          limit: quota.limit,
          remaining: 0,
        },
        {
          status: 429,
          headers: {
            'Cache-Control': 'no-store',
            'Retry-After': String(quota.resetSeconds),
            'X-RateLimit-Limit': String(quota.limit),
            'X-RateLimit-Remaining': '0',
          },
        }
      );
    }

    const ai = getGeminiServerClient();

    const response = await ai.models.generateContent({
      model: getGeminiModelName(),
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: rawBase64,
            },
          },
          {
            text: `Extract grocery receipt details and purchased products from this receipt photo.
Most receipts are from supermarkets in Malaysia (dates usually DD/MM/YYYY; prices often printed with RM).
Fallback purchaseDate is ${fallbackDate} if no date is readable.
Follow every rule strictly:
1. Auto-detect receipt language (Malay 'ms', English 'en', Chinese 'zh', Vietnamese 'vi', etc.).
2. originalName: copy the exact product name as printed on the receipt character-for-character (do not fix spelling, do not abbreviate or expand, omit leading barcode/SKU numbers).
3. englishName: concise, natural English product name (short enough to fit 2 lines on a small tile).
4. vietnameseName: concise, natural Vietnamese product name (short enough to fit 2 lines on a small tile).
5. Currency: return the 3-letter ISO code (use "MYR" whenever the receipt shows "RM").
6. Quantity and unit:
   - For packaged goods (bottles, cartons, packets, boxes, trays, multipacks like 30-egg tray or 5-pack noodles printed as qty 1): use unit "pcs" and the exact count printed on the receipt (default 1 if missing). Do NOT multiply pack count by pack weight/volume.
   - Only for loose items weighed at the counter (fresh meat, fish, vegetables sold by weight): use unit "kg" or "g" with the printed weight, and set unitPrice to the price per kg/g.
7. Storage location (single strict rule):
   - FRIDGE: fresh food that spoils within a few days at room temperature (fresh meat, poultry, fish, seafood, eggs, fresh milk, yogurt, cheese, butter, tofu, fresh juice, and fresh vegetables/fruit EXCEPT onion, garlic, shallot, potato).
   - FREEZER: frozen food and ice cream.
   - CABINET: everything else, including instant noodles, dry vermicelli (bihun/mee hoon), rice, pasta, bread, bottled sauces (soy sauce/kicap, fish sauce, chilli sauce, oyster sauce, ketchup, sambal), cooking oil, spices, seasoning, UHT/condensed/powdered milk, soda, beer, bottled water, tea, coffee, snacks, onion, garlic, potato, and household supplies (dish soap, toilet paper, detergent).
8. Skip non-product lines completely: plastic bags (beg plastik), tax (SST, service tax, GST), discounts, vouchers, coupons, fees, rounding adjustments, subtotals, totals, payment lines (cash, tunai, card, QR), and change (baki). Keep household cleaning/paper supplies in CABINET.
9. Pick category from: ${VALID_CATEGORIES.join(', ')}.
10. Pick iconKey from: ${VALID_ICON_KEYS.join(', ')} and a matching single emoji.
11. Estimate typical shelfLifeDays (e.g. fresh milk 7, bread 5, chicken 3, fresh veg 6, eggs 21, rice 365, bottled sauce 180).`,
          },
        ],
      },
      config: {
        temperature: 0,
        systemInstruction:
          'You are a precise grocery receipt OCR, English/Vietnamese translator, and kitchen storage classifier. Return strictly valid JSON matching the schema.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            storeName: { type: Type.STRING, description: 'Store or supermarket name' },
            purchaseDate: { type: Type.STRING, description: 'Purchase date in YYYY-MM-DD format' },
            currency: { type: Type.STRING, description: '3-letter ISO currency code such as MYR, USD, VND, SGD' },
            receiptTotal: { type: Type.NUMBER, description: 'Final grand total paid on the receipt' },
            detectedLanguage: { type: Type.STRING, description: '2-letter ISO language code: ms, en, zh, vi, ja, th' },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  originalName: { type: Type.STRING },
                  englishName: { type: Type.STRING },
                  vietnameseName: { type: Type.STRING },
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
                  'vietnameseName',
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
        {
          error: 'Could not read any text from this receipt photo. Please try a clearer photo.',
          code: 'EMPTY_RESPONSE',
        },
        { status: 502, headers: NO_STORE_HEADERS }
      );
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      const stripped = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
      try {
        parsed = JSON.parse(stripped);
      } catch {
        return NextResponse.json(
          {
            error: 'Could not interpret the scan result. Please try again with a clearer photo.',
            code: 'INVALID_RESPONSE',
          },
          { status: 502, headers: NO_STORE_HEADERS }
        );
      }
    }

    const normalized = normalizeParsedReceiptDraft(parsed, fallbackDate);
    if (!normalized.ok) {
      return NextResponse.json(
        {
          error:
            'No grocery items were found in this receipt photo. Please try a clearer photo or enter items manually.',
          code: normalized.code === 'EMPTY_ITEMS' ? 'EMPTY_SCAN' : 'INVALID_RESPONSE',
        },
        { status: 422, headers: NO_STORE_HEADERS }
      );
    }

    const recorded = await recordParsedReceiptScan(userKey, imageHash, normalized.draft);
    const headers: Record<string, string> = {
      'Cache-Control': 'no-store',
      'X-Receipt-Cache': 'MISS',
      'X-Receipt-Deduplicated': recorded.deduplicated ? 'true' : 'false',
    };
    if (recorded.limit > 0) {
      headers['X-RateLimit-Limit'] = String(recorded.limit);
      headers['X-RateLimit-Remaining'] = String(recorded.remaining);
    }
    return NextResponse.json({ draft: normalized.draft }, { headers });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    console.error('[receipt/parse] scan failed:', message);

    if (message === 'GEMINI_API_KEY_MISSING') {
      return NextResponse.json(
        {
          error:
            'Receipt scanning is not configured on this server yet (missing GEMINI_API_KEY). You can still enter items manually.',
          code: 'API_KEY_MISSING',
        },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }
    if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
      return NextResponse.json(
        {
          error: 'Receipt scanning rate limit reached. Please wait a moment and try again.',
          code: 'RATE_LIMITED',
        },
        { status: 429, headers: NO_STORE_HEADERS }
      );
    }
    return NextResponse.json(
      {
        error: 'Could not read this receipt image. Please try again or enter items manually.',
        code: 'SCAN_FAILED',
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
