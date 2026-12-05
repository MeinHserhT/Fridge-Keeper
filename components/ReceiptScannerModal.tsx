'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Crop,
  Info,
  Loader2,
  Plus,
  RotateCcw,
  RotateCw,
  ScanLine,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  FoodCategory,
  GroceryUnit,
  ParsedReceiptDraft,
  ParsedReceiptLine,
  ReceiptRecord,
  StorageLocation,
} from '@/lib/types';
import {
  classifyItemHeuristic,
  computeScaledDimensions,
  DEFAULT_CATEGORY_VISUALS,
  DEFAULT_CURRENCY,
  DEFAULT_SHELF_LIFE_DAYS,
  findDuplicateReceipt,
  formatMoney,
  getTodayIso,
  reconcileReceiptTotal,
  roundMoney,
  SUPPORTED_CURRENCIES,
  VALID_CATEGORIES,
  VALID_UNITS,
} from '@/lib/inventory-logic';
import { getCategoryLabel, getLanguageLabel, getUnitLabel, t, type Locale } from '@/lib/i18n';
import Modal from './Modal';

interface ReceiptScannerModalProps {
  locale: Locale;
  defaultCurrency: string;
  existingReceipts?: ReceiptRecord[];
  onClose: () => void;
  onConfirmReceipt: (draft: ParsedReceiptDraft) => void;
  onAuthRequired?: (status: 401 | 403) => void;
}

interface CropBounds {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

type DailyScanQuotaState =
  | { status: 'loading' }
  | { status: 'ready'; limit: number; remaining: number }
  | { status: 'unavailable' };

const DEFAULT_CROP: CropBounds = { top: 0, bottom: 0, left: 0, right: 0 };
const MAX_UPLOAD_BASE64_LENGTH = 3_800_000; // Fits safely under 4 MB server / 4.5 MB Vercel body limit
const SCAN_TIMEOUT_MS = 60_000;

function mapScanServerError(
  code: string | undefined,
  fallbackError: string | undefined,
  locale: Locale
): string {
  switch (code) {
    case 'API_KEY_MISSING':
      return t(locale, 'scan.errApiKeyMissing');
    case 'RATE_LIMITED':
      return t(locale, 'scan.errRateLimited');
    case 'EMPTY_RESPONSE':
      return t(locale, 'scan.errEmptyResponse');
    case 'INVALID_RESPONSE':
      return t(locale, 'scan.errInvalidResponse');
    case 'EMPTY_SCAN':
      return t(locale, 'scan.errEmptyScan');
    case 'UNSUPPORTED_FORMAT':
      return t(locale, 'scan.errUnsupportedFormat');
    case 'IMAGE_TOO_LARGE':
      return t(locale, 'scan.errTooLarge');
    case 'SCAN_FAILED':
      return t(locale, 'scan.errScanFailed');
    default:
      return fallbackError || t(locale, 'scan.errExtractFailed');
  }
}

function parseNonNegativeIntHeader(value: string | null): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

function createBlankLine(id: string): ParsedReceiptLine {
  return {
    id,
    originalName: '',
    englishName: '',
    vietnameseName: '',
    quantity: 1,
    unit: 'pcs',
    unitPrice: 0,
    lineTotal: 0,
    category: 'other',
    location: 'CABINET',
    iconKey: 'box',
    emoji: '📦',
    shelfLifeDays: 14,
  };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('IMAGE_DECODE_FAILED'));
    img.src = src;
  });
}

async function rotateImageDataUrl(src: string, degrees: 90 | -90): Promise<string> {
  const img = await loadImage(src);
  const rotW = img.naturalHeight;
  const rotH = img.naturalWidth;
  const scaled = computeScaledDimensions(rotW, rotH);

  const canvas = document.createElement('canvas');
  canvas.width = scaled.width;
  canvas.height = scaled.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('CANVAS_UNAVAILABLE');

  const scaleX = scaled.width / rotW;
  const scaleY = scaled.height / rotH;
  ctx.translate(scaled.width / 2, scaled.height / 2);
  ctx.rotate((degrees * Math.PI) / 180);
  ctx.drawImage(
    img,
    (-img.naturalWidth * scaleX) / 2,
    (-img.naturalHeight * scaleY) / 2,
    img.naturalWidth * scaleX,
    img.naturalHeight * scaleY
  );
  return canvas.toDataURL('image/jpeg', 0.88);
}

async function resizeAndCropImage(
  src: string,
  mimeType: string,
  crop: CropBounds
): Promise<{ base64: string; mimeType: string; decodedOnCanvas: boolean }> {
  try {
    const img = await loadImage(src);
    const sx = Math.round((crop.left / 100) * img.naturalWidth);
    const sy = Math.round((crop.top / 100) * img.naturalHeight);
    const sw = Math.max(20, Math.round(((100 - crop.left - crop.right) / 100) * img.naturalWidth));
    const sh = Math.max(20, Math.round(((100 - crop.top - crop.bottom) / 100) * img.naturalHeight));

    const initial = computeScaledDimensions(sw, sh);
    const canvas = document.createElement('canvas');
    const renderAtSize = (targetW: number, targetH: number): CanvasRenderingContext2D | null => {
      canvas.width = Math.max(1, targetW);
      canvas.height = Math.max(1, targetH);
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      return ctx;
    };

    if (!renderAtSize(initial.width, initial.height)) {
      return { base64: src, mimeType, decodedOnCanvas: false };
    }

    // Progressively lower JPEG quality, then downscale dimensions if still over the request cap
    let dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    for (const quality of [0.72, 0.6]) {
      if (dataUrl.length <= MAX_UPLOAD_BASE64_LENGTH) break;
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }

    let curW = initial.width;
    let curH = initial.height;
    for (let pass = 0; pass < 2 && dataUrl.length > MAX_UPLOAD_BASE64_LENGTH; pass++) {
      curW = Math.max(120, Math.round(curW * 0.8));
      curH = Math.max(120, Math.round(curH * 0.8));
      if (!renderAtSize(curW, curH)) break;
      for (const quality of [0.72, 0.6]) {
        dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length <= MAX_UPLOAD_BASE64_LENGTH) break;
      }
    }

    return { base64: dataUrl, mimeType: 'image/jpeg', decodedOnCanvas: true };
  } catch {
    return { base64: src, mimeType, decodedOnCanvas: false };
  }
}

export default function ReceiptScannerModal({
  locale,
  defaultCurrency,
  existingReceipts = [],
  onClose,
  onConfirmReceipt,
  onAuthRequired,
}: ReceiptScannerModalProps) {
  const [step, setStep] = useState<'upload' | 'review'>('upload');
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string>('image/jpeg');
  const [imageFileName, setImageFileName] = useState<string>('');
  const [canTransformImage, setCanTransformImage] = useState<boolean>(true);
  const [crop, setCrop] = useState<CropBounds>(DEFAULT_CROP);
  const [showCropControls, setShowCropControls] = useState<boolean>(false);
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [isRotating, setIsRotating] = useState<boolean>(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [duplicateMatch, setDuplicateMatch] = useState<ReceiptRecord | null>(null);
  const [quotaState, setQuotaState] = useState<DailyScanQuotaState>({ status: 'loading' });

  const [draft, setDraft] = useState<ParsedReceiptDraft>(() => ({
    storeName: '',
    purchaseDate: getTodayIso(),
    currency: defaultCurrency || DEFAULT_CURRENCY,
    receiptTotal: 0,
    detectedLanguage: 'en',
    items: [],
  }));
  const [numericDrafts, setNumericDrafts] = useState<Record<string, string>>({});
  const [receiptTotalDraft, setReceiptTotalDraft] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const onAuthRequiredRef = useRef(onAuthRequired);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onAuthRequiredRef.current = onAuthRequired;
    onCloseRef.current = onClose;
  }, [onAuthRequired, onClose]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    fetch('/api/receipt/parse', {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!active) return;
        if (res.status === 401 || res.status === 403) {
          onAuthRequiredRef.current?.(res.status);
          onCloseRef.current();
          return;
        }
        if (!res.ok) {
          setQuotaState({ status: 'unavailable' });
          return;
        }
        const data = (await res.json().catch(() => null)) as {
          limit?: unknown;
          remaining?: unknown;
        } | null;
        if (!active) return;
        if (
          data &&
          typeof data.limit === 'number' &&
          Number.isInteger(data.limit) &&
          data.limit > 0 &&
          typeof data.remaining === 'number' &&
          Number.isInteger(data.remaining) &&
          data.remaining >= 0
        ) {
          setQuotaState({
            status: 'ready',
            limit: data.limit,
            remaining: Math.min(data.limit, data.remaining),
          });
        } else {
          setQuotaState({ status: 'unavailable' });
        }
      })
      .catch(() => {
        if (active && !controller.signal.aborted) {
          setQuotaState({ status: 'unavailable' });
        }
      });

    return () => {
      active = false;
      controller.abort();
      abortRef.current?.abort();
    };
  }, []);

  const reconciliation = useMemo(
    () => reconcileReceiptTotal(draft.items, draft.receiptTotal, draft.currency),
    [draft.items, draft.receiptTotal, draft.currency]
  );

  const currencyOptions = useMemo(() => {
    const current = (draft.currency || DEFAULT_CURRENCY).toUpperCase();
    return (SUPPORTED_CURRENCIES as readonly string[]).includes(current)
      ? [...SUPPORTED_CURRENCIES]
      : [current, ...SUPPORTED_CURRENCIES];
  }, [draft.currency]);

  const handleClose = () => {
    abortRef.current?.abort();
    onClose();
  };

  const handleFileSelected = (file: File | null | undefined) => {
    if (!file || isScanning) return;
    const isHeic =
      file.type === 'image/heic' ||
      file.type === 'image/heif' ||
      /\.(heic|heif)$/i.test(file.name);
    if (!file.type.startsWith('image/') && !isHeic) {
      setScanError(t(locale, 'scan.errImageOnly'));
      return;
    }

    setScanError(null);
    setImageFileName(file.name);
    setImageMimeType(file.type || (isHeic ? 'image/heic' : 'image/jpeg'));
    setCrop(DEFAULT_CROP);
    setShowCropControls(false);

    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') return;
      const rawUrl = reader.result;
      try {
        await loadImage(rawUrl);
        setCanTransformImage(true);
      } catch {
        setCanTransformImage(false);
      }
      setImageDataUrl(rawUrl);
    };
    reader.onerror = () => {
      setScanError(t(locale, 'scan.errReadFailed'));
    };
    reader.readAsDataURL(file);
  };

  const handleRotate = async (degrees: 90 | -90) => {
    if (!imageDataUrl || isScanning || isRotating || !canTransformImage) return;
    setIsRotating(true);
    setScanError(null);
    try {
      const rotated = await rotateImageDataUrl(imageDataUrl, degrees);
      setImageDataUrl(rotated);
      setImageMimeType('image/jpeg');
      setCrop(DEFAULT_CROP);
    } catch {
      setScanError(t(locale, 'scan.errRotateFailed'));
    } finally {
      setIsRotating(false);
    }
  };

  const handleRunScan = async () => {
    if (!imageDataUrl) {
      setScanError(t(locale, 'scan.errNoImage'));
      return;
    }
    if (isScanning) return;

    setIsScanning(true);
    setScanError(null);

    const controller = new AbortController();
    abortRef.current = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), SCAN_TIMEOUT_MS);

    try {
      const prepared = await resizeAndCropImage(imageDataUrl, imageMimeType, crop);
      if (prepared.base64.length > MAX_UPLOAD_BASE64_LENGTH) {
        setScanError(
          prepared.decodedOnCanvas
            ? t(locale, 'scan.errTooLarge')
            : t(locale, 'scan.errHeicTooLarge')
        );
        return;
      }

      const res = await fetch('/api/receipt/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          imageBase64: prepared.base64,
          mimeType: prepared.mimeType,
          clientDate: getTodayIso(),
        }),
      });

      if (res.status === 401 || res.status === 403) {
        onAuthRequired?.(res.status);
        handleClose();
        return;
      }

      const headerLimit = parseNonNegativeIntHeader(res.headers.get('X-RateLimit-Limit'));
      const headerRemaining = parseNonNegativeIntHeader(res.headers.get('X-RateLimit-Remaining'));
      if (headerLimit !== null && headerLimit > 0 && headerRemaining !== null) {
        setQuotaState({
          status: 'ready',
          limit: headerLimit,
          remaining: Math.min(headerLimit, headerRemaining),
        });
      }

      let data: {
        draft?: ParsedReceiptDraft;
        error?: string;
        code?: string;
        limit?: number;
      } | null = null;
      try {
        data = (await res.json()) as {
          draft?: ParsedReceiptDraft;
          error?: string;
          code?: string;
          limit?: number;
        };
      } catch {
        setScanError(
          res.status === 413 ? t(locale, 'scan.errTooLarge') : t(locale, 'scan.errUnexpected')
        );
        return;
      }

      if (data?.code === 'DAILY_LIMIT_REACHED') {
        if (headerLimit === null && typeof data.limit === 'number' && data.limit > 0) {
          setQuotaState({
            status: 'ready',
            limit: data.limit,
            remaining: 0,
          });
        }
        setScanError(t(locale, 'scan.errDailyLimit', { limit: data.limit ?? 5 }));
        return;
      }

      if (!res.ok || !data?.draft) {
        setScanError(mapScanServerError(data?.code, data?.error, locale));
        return;
      }

      setDraft(data.draft);
      setNumericDrafts({});
      setReceiptTotalDraft(null);
      setStep('review');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setScanError(t(locale, 'scan.errTimeout'));
      } else {
        setScanError(t(locale, 'scan.errNetwork'));
      }
    } finally {
      window.clearTimeout(timeoutId);
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setIsScanning(false);
    }
  };

  const handleManualEntryStart = () => {
    if (isScanning) return;
    setScanError(null);
    setDuplicateMatch(null);
    setDraft({
      storeName: '',
      purchaseDate: getTodayIso(),
      currency: defaultCurrency || DEFAULT_CURRENCY,
      receiptTotal: 0,
      detectedLanguage: locale,
      items: [createBlankLine(`manual-${Date.now()}`)],
    });
    setNumericDrafts({});
    setReceiptTotalDraft(null);
    setStep('review');
  };

  const getNumericInputValue = (
    lineId: string,
    field: 'quantity' | 'unitPrice' | 'lineTotal',
    numericValue: number
  ): string => {
    const key = `${lineId}:${field}`;
    return key in numericDrafts ? numericDrafts[key] : String(numericValue);
  };

  const clearNumericDraftKeys = (...keys: string[]) => {
    setNumericDrafts((prev) => {
      if (!keys.some((k) => k in prev)) return prev;
      const next = { ...prev };
      for (const k of keys) {
        delete next[k];
      }
      return next;
    });
  };

  const handleLineNumericChange = (
    lineId: string,
    field: 'quantity' | 'unitPrice' | 'lineTotal',
    raw: string
  ) => {
    const key = `${lineId}:${field}`;
    setNumericDrafts((prev) => {
      const next: Record<string, string> = { ...prev, [key]: raw };
      if (field === 'quantity' || field === 'unitPrice') {
        delete next[`${lineId}:lineTotal`];
      } else if (field === 'lineTotal') {
        delete next[`${lineId}:unitPrice`];
      }
      return next;
    });
    const trimmed = raw.trim();
    const parsed = trimmed === '' ? 0 : Number(trimmed);
    if (Number.isFinite(parsed) && parsed >= 0) {
      updateLine(lineId, { [field]: parsed });
    }
  };

  const updateLine = (lineId: string, patch: Partial<ParsedReceiptLine>) => {
    setDraft((prev) => ({
      ...prev,
      items: prev.items.map((row) => {
        if (row.id !== lineId) return row;
        const next = { ...row, ...patch };
        if (
          patch.originalName !== undefined &&
          (!row.englishName || row.englishName === row.originalName)
        ) {
          next.englishName = patch.originalName;
        }
        if (patch.quantity !== undefined || patch.unitPrice !== undefined) {
          if (patch.lineTotal === undefined) {
            next.lineTotal = roundMoney(next.quantity * next.unitPrice);
          }
        } else if (patch.lineTotal !== undefined && patch.unitPrice === undefined) {
          next.unitPrice =
            next.quantity > 0 ? roundMoney(next.lineTotal / next.quantity) : roundMoney(next.lineTotal);
        }
        if (patch.category !== undefined && patch.category !== row.category) {
          const visuals = DEFAULT_CATEGORY_VISUALS[patch.category];
          next.iconKey = visuals.iconKey;
          next.emoji = visuals.emoji;
          if (next.location !== 'FREEZER') {
            next.shelfLifeDays = visuals.shelfLifeDays;
          }
        }
        if (patch.location !== undefined && patch.location !== row.location) {
          if (patch.location === 'FREEZER') {
            next.shelfLifeDays = Math.max(next.shelfLifeDays, DEFAULT_SHELF_LIFE_DAYS.frozen);
          } else if (row.location === 'FREEZER' && next.category !== 'frozen') {
            next.shelfLifeDays = DEFAULT_SHELF_LIFE_DAYS[next.category];
          }
        }
        return next;
      }),
    }));
  };

  // Run keyword fallback only on blur and only when row is still unclassified ("other") (Bug 12)
  const inferCategoryOnBlur = (lineId: string) => {
    setDraft((prev) => ({
      ...prev,
      items: prev.items.map((row) => {
        if (row.id !== lineId || row.category !== 'other') return row;
        if (!row.originalName.trim() && !row.englishName.trim() && !row.vietnameseName?.trim()) {
          return row;
        }
        const inferred = classifyItemHeuristic(
          row.originalName || row.vietnameseName || '',
          row.englishName || row.vietnameseName || ''
        );
        if (inferred.category === 'other') return row;
        return {
          ...row,
          category: inferred.category,
          location: inferred.location,
          iconKey: inferred.iconKey,
          emoji: inferred.emoji,
          shelfLifeDays: inferred.shelfLifeDays,
        };
      }),
    }));
  };

  const handleAddBlankLine = () => {
    setDraft((prev) => ({
      ...prev,
      items: [...prev.items, createBlankLine(`add-${Date.now()}-${prev.items.length}`)],
    }));
  };

  const handleDeleteLine = (lineId: string) => {
    setDraft((prev) => ({
      ...prev,
      items: prev.items.filter((r) => r.id !== lineId),
    }));
    clearNumericDraftKeys(`${lineId}:quantity`, `${lineId}:unitPrice`, `${lineId}:lineTotal`);
  };

  const handleConfirm = (forceDuplicate = false) => {
    const validItems = draft.items
      .filter(
        (i) =>
          i.originalName.trim().length > 0 ||
          i.englishName.trim().length > 0 ||
          (i.vietnameseName?.trim().length ?? 0) > 0
      )
      .map((i) => {
        const trimmedOrig = i.originalName.trim();
        const trimmedEn = i.englishName.trim();
        const trimmedVi = i.vietnameseName?.trim() || undefined;
        const fallbackName = trimmedOrig || trimmedEn || trimmedVi || '';
        return {
          ...i,
          originalName: trimmedOrig || fallbackName,
          englishName: trimmedEn || fallbackName,
          vietnameseName: trimmedVi,
          quantity: Number.isFinite(i.quantity) && i.quantity > 0 ? i.quantity : 1,
          unitPrice: Number.isFinite(i.unitPrice) && i.unitPrice >= 0 ? i.unitPrice : 0,
          lineTotal: Number.isFinite(i.lineTotal) && i.lineTotal >= 0 ? i.lineTotal : 0,
        };
      });
    if (validItems.length === 0) {
      setScanError(t(locale, 'scan.errNoItems'));
      return;
    }
    const purchaseDate = /^\d{4}-\d{2}-\d{2}$/.test(draft.purchaseDate)
      ? draft.purchaseDate
      : getTodayIso();
    const itemsSum = roundMoney(validItems.reduce((acc, i) => acc + i.lineTotal, 0));
    const finalDraft: ParsedReceiptDraft = {
      ...draft,
      purchaseDate,
      receiptTotal: roundMoney(draft.receiptTotal || itemsSum),
      items: validItems,
    };

    if (!forceDuplicate && existingReceipts.length > 0) {
      const dup = findDuplicateReceipt(existingReceipts, finalDraft);
      if (dup) {
        setDuplicateMatch(dup);
        return;
      }
    }

    setDuplicateMatch(null);
    onConfirmReceipt(finalDraft);
  };

  const canOpenReview = draft.items.length > 0;
  const displayNameForRow = (row: ParsedReceiptLine) =>
    locale === 'vi'
      ? row.vietnameseName !== undefined
        ? row.vietnameseName
        : row.englishName
      : row.englishName;

  const updateDisplayName = (row: ParsedReceiptLine, value: string) => {
    if (locale === 'vi') {
      const shouldMirrorEnglish =
        !row.englishName || row.englishName === (row.vietnameseName ?? '');
      updateLine(row.id, {
        vietnameseName: value,
        ...(shouldMirrorEnglish ? { englishName: value } : {}),
      });
    } else {
      updateLine(row.id, { englishName: value });
    }
  };

  const cropOpen = Boolean(showCropControls && imageDataUrl && canTransformImage);
  const inputFieldClasses =
    'w-full min-h-[44px] px-3 py-2 text-sm text-[var(--text-primary)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] rounded-[10px] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:border-[var(--accent)] transition-[border-color,box-shadow] duration-150 ui-ease';
  const tableFieldClasses =
    'w-full min-h-[40px] px-2.5 py-1.5 text-[13px] text-[var(--text-primary)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] rounded-[8px] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:border-[var(--accent)] transition-[border-color,box-shadow] duration-150 ui-ease';

  return (
    <Modal ariaLabelledBy="scanner-modal-title" onClose={handleClose} maxWidthClass="max-w-5xl">
      {/* Modal Header */}
      <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-[var(--border-subtle)]">
        <div className="min-w-0">
          <h2
            id="scanner-modal-title"
            className="text-lg font-bold tracking-tight text-[var(--text-primary)]"
          >
            {step === 'upload' ? t(locale, 'scan.titleUpload') : t(locale, 'scan.titleReview')}
          </h2>
          <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
            {step === 'upload' ? t(locale, 'scan.subUpload') : t(locale, 'scan.subReview')}
          </p>
        </div>
        <button
          type="button"
          onClick={handleClose}
          aria-label={t(locale, 'scan.closeAria')}
          className="min-w-[44px] min-h-[44px] rounded-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] flex items-center justify-center ui-ease fk-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] shrink-0"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      {/* Step Indicator */}
      <div className="flex flex-wrap items-center gap-x-2 sm:gap-x-3 gap-y-0 px-3.5 sm:px-5 bg-[var(--bg-subtle)]/70 border-b border-[var(--border-subtle)] text-[13px] font-medium">
        <button
          type="button"
          disabled={isScanning}
          onClick={() => setStep('upload')}
          className={`min-h-[44px] px-0.5 sm:px-1 whitespace-nowrap border-b-2 transition-[color,border-color] duration-150 ui-ease disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
            step === 'upload'
              ? 'border-[var(--accent)] text-[var(--accent-ink)] font-semibold'
              : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          {t(locale, 'scan.step1')}
        </button>
        <span className="text-[var(--text-muted)]" aria-hidden="true">
          /
        </span>
        <button
          type="button"
          disabled={!canOpenReview || isScanning}
          onClick={() => {
            if (canOpenReview) setStep('review');
          }}
          className={`min-h-[44px] px-0.5 sm:px-1 whitespace-nowrap border-b-2 transition-[color,border-color] duration-150 ui-ease disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
            step === 'review'
              ? 'border-[var(--accent)] text-[var(--accent-ink)] font-semibold'
              : canOpenReview
                ? 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                : 'border-transparent text-[var(--text-muted)]'
          }`}
        >
          {t(locale, 'scan.step2')}
        </button>
      </div>

      {/* Content Body */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5">
        {scanError && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2.5 rounded-[12px] bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-900"
          >
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="flex-1 min-w-0">{scanError}</div>
          </div>
        )}

        {step === 'upload' ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6">
            {/* Left: Dropzone + Camera + Manual Entry */}
            <div className="lg:col-span-5 flex flex-col gap-4 min-w-0">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!isScanning) setIsDraggingFile(true);
                }}
                onDragLeave={() => setIsDraggingFile(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(false);
                  if (!isScanning) handleFileSelected(e.dataTransfer.files?.[0]);
                }}
                className={`rounded-[14px] border-2 border-dashed p-5 sm:p-6 text-center transition-[border-color,background-color] duration-150 ui-ease ${
                  isDraggingFile
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-strong)] bg-[var(--bg-subtle)]/50 hover:border-slate-400'
                }`}
              >
                <Upload className="w-8 h-8 text-[var(--accent)] mx-auto mb-2.5" aria-hidden="true" />
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  {t(locale, 'scan.dropzoneTitle')}
                </p>
                <p className="text-[13px] text-[var(--text-secondary)] mt-1">
                  {t(locale, 'scan.dropzoneSub')}
                </p>

                <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    disabled={isScanning}
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[44px] px-4 py-2 text-[13px] font-semibold rounded-[10px] bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-45 inline-flex items-center gap-1.5 ui-ease fk-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-1"
                  >
                    <Upload className="w-4 h-4" aria-hidden="true" />
                    {t(locale, 'scan.uploadPhoto')}
                  </button>
                  <button
                    type="button"
                    disabled={isScanning}
                    onClick={() => cameraInputRef.current?.click()}
                    className="min-h-[44px] px-4 py-2 text-[13px] font-semibold rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-45 inline-flex items-center gap-1.5 ui-ease fk-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  >
                    <Camera className="w-4 h-4" aria-hidden="true" />
                    {t(locale, 'scan.takePhoto')}
                  </button>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,.heic,.heif"
                  className="hidden"
                  onChange={(e) => {
                    handleFileSelected(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    handleFileSelected(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </div>

              {quotaState.status === 'loading' && (
                <p
                  role="status"
                  aria-live="polite"
                  className="text-[13px] font-medium text-[var(--text-secondary)] px-1"
                >
                  {t(locale, 'scan.quotaLoading')}
                </p>
              )}

              {quotaState.status === 'ready' && quotaState.remaining > 0 && (
                <p
                  role="status"
                  aria-live="polite"
                  className="text-[13px] font-medium text-[var(--text-primary)] tabular-nums px-1"
                >
                  {t(locale, 'scan.quotaRemaining', {
                    remaining: quotaState.remaining,
                    limit: quotaState.limit,
                  })}
                </p>
              )}

              {quotaState.status === 'ready' && quotaState.remaining === 0 && (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex items-start gap-2 rounded-[12px] bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-[13px] font-medium text-amber-950 tabular-nums"
                >
                  <AlertTriangle
                    className="w-4 h-4 text-amber-800 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>{t(locale, 'scan.quotaLimitReached', { limit: quotaState.limit })}</span>
                </div>
              )}

              <div className="rounded-[12px] bg-[var(--bg-subtle)]/70 p-3.5 text-[13px] text-[var(--text-secondary)] space-y-1">
                <p className="font-semibold text-[var(--text-primary)]">
                  {t(locale, 'scan.sortingRulesTitle')}
                </p>
                <p>{t(locale, 'scan.sortingRulesBody')}</p>
              </div>

              <button
                type="button"
                disabled={isScanning}
                onClick={handleManualEntryStart}
                className="min-h-[44px] px-1 text-[13px] font-semibold text-[var(--accent-ink)] hover:text-[var(--accent-hover)] disabled:opacity-45 underline underline-offset-4 text-left ui-ease focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-[8px] self-start"
              >
                {t(locale, 'scan.manualEntryLink')}
              </button>
            </div>

            {/* Right: Image Preview with Real Rotate & Crop Controls */}
            <div className="lg:col-span-7 flex flex-col rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 overflow-hidden min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 sm:px-4 py-2.5 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)]">
                <span className="text-[13px] font-semibold text-[var(--text-primary)] truncate max-w-[200px]">
                  {imageFileName || t(locale, 'scan.previewPlaceholder')}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!imageDataUrl || isScanning || isRotating || !canTransformImage}
                    onClick={() => handleRotate(-90)}
                    aria-label={t(locale, 'scan.rotateLeftAria')}
                    className="min-h-[44px] px-3 py-2 text-[13px] font-medium rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] disabled:opacity-40 inline-flex items-center gap-1.5 ui-ease fk-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  >
                    <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{t(locale, 'scan.rotateLeft')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!imageDataUrl || isScanning || isRotating || !canTransformImage}
                    onClick={() => handleRotate(90)}
                    aria-label={t(locale, 'scan.rotateRightAria')}
                    className="min-h-[44px] px-3 py-2 text-[13px] font-medium rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] disabled:opacity-40 inline-flex items-center gap-1.5 ui-ease fk-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  >
                    <RotateCw className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{t(locale, 'scan.rotateRight')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!imageDataUrl || isScanning || !canTransformImage}
                    onClick={() => setShowCropControls((v) => !v)}
                    aria-expanded={cropOpen}
                    className={`min-h-[44px] px-3 py-2 text-[13px] font-medium rounded-[10px] border inline-flex items-center gap-1.5 disabled:opacity-40 ui-ease fk-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                      cropOpen
                        ? 'bg-[var(--accent)] text-white border-[var(--accent)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] text-[var(--text-primary)]'
                    }`}
                  >
                    <Crop className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{t(locale, 'scan.crop')}</span>
                  </button>
                </div>
              </div>

              {/* Preview Canvas Container */}
              <div className="flex-1 min-h-[240px] sm:min-h-[260px] max-h-[380px] flex items-center justify-center p-4 overflow-hidden relative">
                {imageDataUrl ? (
                  canTransformImage ? (
                    <div className="relative inline-flex items-center justify-center max-h-[340px] max-w-full">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={imageDataUrl}
                        alt={t(locale, 'scan.previewPlaceholder')}
                        referrerPolicy="no-referrer"
                        className="max-h-[330px] max-w-full object-contain rounded-[8px] shadow-sm border border-[var(--border-subtle)]"
                      />
                      {(showCropControls ||
                        crop.top > 0 ||
                        crop.bottom > 0 ||
                        crop.left > 0 ||
                        crop.right > 0) && (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute border-2 border-[var(--accent)] bg-teal-600/10"
                          style={{
                            top: `${crop.top}%`,
                            bottom: `${crop.bottom}%`,
                            left: `${crop.left}%`,
                            right: `${crop.right}%`,
                          }}
                        />
                      )}
                    </div>
                  ) : (
                    <div className="text-center text-[var(--text-secondary)] px-4 py-8 max-w-xs">
                      <p className="text-sm font-semibold text-[var(--text-primary)] break-all">
                        {imageFileName}
                      </p>
                      <p className="text-[13px] mt-1">{t(locale, 'scan.heicNote')}</p>
                    </div>
                  )
                ) : (
                  <div className="text-center text-[var(--text-secondary)] py-10 px-4">
                    <ScanLine
                      className="w-10 h-10 mx-auto mb-2 text-[var(--text-muted)] opacity-60"
                      aria-hidden="true"
                    />
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      {t(locale, 'scan.noImageTitle')}
                    </p>
                    <p className="text-[13px] text-[var(--text-secondary)] mt-1">
                      {t(locale, 'scan.noImageSub')}
                    </p>
                  </div>
                )}
              </div>

              {/* Optional Crop Sliders (smooth CSS grid disclosure) */}
              <div
                className="collapsible ui-ease"
                data-open={cropOpen ? 'true' : 'false'}
                aria-hidden={!cropOpen}
              >
                <div className="collapsible-inner ui-ease">
                  <div className="px-4 py-3 bg-[var(--bg-surface)] border-t border-[var(--border-subtle)] grid grid-cols-2 sm:grid-cols-4 gap-3 text-[13px]">
                    {(
                      [
                        ['top', 'scan.cropTop'],
                        ['bottom', 'scan.cropBottom'],
                        ['left', 'scan.cropLeft'],
                        ['right', 'scan.cropRight'],
                      ] as const
                    ).map(([edge, key]) => (
                      <label key={edge} className="flex flex-col gap-1.5 min-w-0">
                        <span className="font-medium text-[var(--text-secondary)] tabular-nums">
                          {t(locale, key, { pct: crop[edge] })}
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={40}
                          disabled={!cropOpen}
                          value={crop[edge]}
                          onChange={(e) =>
                            setCrop((prev) => ({ ...prev, [edge]: Number(e.target.value) }))
                          }
                          className="accent-[var(--accent)] min-h-[28px]"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              <div className="px-4 py-3 bg-[var(--bg-surface)] border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={
                    isScanning ||
                    (crop.top === 0 &&
                      crop.bottom === 0 &&
                      crop.left === 0 &&
                      crop.right === 0)
                  }
                  onClick={() => setCrop(DEFAULT_CROP)}
                  className="min-h-[44px] px-3 py-2 text-[13px] font-medium rounded-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-40 ui-ease fk-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  {t(locale, 'scan.resetCrop')}
                </button>
                <button
                  type="button"
                  disabled={!imageDataUrl || isScanning || isRotating}
                  onClick={handleRunScan}
                  className="min-h-[44px] px-5 py-2 text-sm font-semibold rounded-[10px] bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] disabled:opacity-45 inline-flex items-center gap-2 ui-ease fk-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-1 whitespace-nowrap"
                >
                  {isScanning ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      {t(locale, 'scan.readingReceipt')}
                    </>
                  ) : (
                    <>
                      <ScanLine className="w-4 h-4" aria-hidden="true" />
                      {t(locale, 'scan.scanReceiptBtn')}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* STEP 2: EDITABLE REVIEW */
          <div className="space-y-4">
            {/* Receipt Metadata Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 bg-[var(--bg-subtle)]/70 rounded-[12px] p-4">
              <label className="flex flex-col gap-1.5 lg:col-span-2 min-w-0">
                <span className="text-[13px] font-medium text-[var(--text-secondary)]">
                  {t(locale, 'scan.storeName')}
                </span>
                <input
                  type="text"
                  value={draft.storeName}
                  onChange={(e) => setDraft((prev) => ({ ...prev, storeName: e.target.value }))}
                  placeholder={t(locale, 'scan.storePlaceholder')}
                  className={inputFieldClasses}
                />
              </label>
              <label className="flex flex-col gap-1.5 min-w-0">
                <span className="text-[13px] font-medium text-[var(--text-secondary)]">
                  {t(locale, 'scan.purchaseDate')}
                </span>
                <input
                  type="date"
                  value={draft.purchaseDate}
                  onChange={(e) => setDraft((prev) => ({ ...prev, purchaseDate: e.target.value }))}
                  className={`${inputFieldClasses} tabular-nums`}
                />
              </label>
              <label className="flex flex-col gap-1.5 min-w-0">
                <span className="text-[13px] font-medium text-[var(--text-secondary)]">
                  {t(locale, 'scan.currency')}
                </span>
                <select
                  value={draft.currency}
                  onChange={(e) => setDraft((prev) => ({ ...prev, currency: e.target.value }))}
                  className={`${inputFieldClasses} tabular-nums`}
                >
                  {currencyOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1.5 min-w-0">
                <span className="text-[13px] font-medium text-[var(--text-secondary)]">
                  {t(locale, 'scan.receiptTotal')}
                </span>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={receiptTotalDraft ?? String(draft.receiptTotal)}
                  onChange={(e) => {
                    const raw = e.target.value;
                    setReceiptTotalDraft(raw);
                    const trimmed = raw.trim();
                    const parsed = trimmed === '' ? 0 : Number(trimmed);
                    if (Number.isFinite(parsed) && parsed >= 0) {
                      setDraft((prev) => ({ ...prev, receiptTotal: parsed }));
                    }
                  }}
                  onBlur={() => setReceiptTotalDraft(null)}
                  className={`${inputFieldClasses} tabular-nums`}
                />
              </label>
            </div>

            {/* Neutral Total Info Strip (R5: bags/discounts/rounding are skipped) */}
            <div
              data-testid="reconciliation-banner"
              className={`flex flex-wrap items-center justify-between gap-3 rounded-[12px] px-4 py-3 text-[13px] sm:text-sm tabular-nums ${
                reconciliation.matches
                  ? 'bg-emerald-50 text-emerald-950'
                  : 'bg-[var(--bg-subtle)]/70 text-[var(--text-primary)]'
              }`}
            >
              <div className="flex items-start gap-2 min-w-0">
                {reconciliation.matches ? (
                  <CheckCircle2
                    className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                ) : (
                  <Info
                    className="w-4 h-4 text-[var(--text-secondary)] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                )}
                <span className="font-medium">
                  {reconciliation.matches
                    ? t(locale, 'scan.itemsSumMatch', {
                        sum: formatMoney(reconciliation.itemsSum, draft.currency),
                        total: formatMoney(reconciliation.receiptTotal, draft.currency),
                      })
                    : t(locale, 'scan.itemsSumDiff', {
                        sum: formatMoney(reconciliation.itemsSum, draft.currency),
                        total: formatMoney(reconciliation.receiptTotal, draft.currency),
                        diff: formatMoney(Math.abs(reconciliation.difference), draft.currency),
                      })}
                </span>
              </div>
              <span className="text-[13px] text-[var(--text-secondary)] whitespace-nowrap">
                <strong className="text-[var(--text-primary)]">
                  {getLanguageLabel(draft.detectedLanguage, locale)}
                </strong>
              </span>
            </div>

            {/* Mobile Stacked Review Items (< 768px, I8) */}
            <div className="md:hidden space-y-3">
              {draft.items.map((row) => (
                <div
                  key={row.id}
                  className="rounded-[12px] bg-[var(--bg-subtle)]/60 p-3.5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 space-y-2.5 min-w-0">
                      <label className="block space-y-1">
                        <span className="block text-[13px] font-medium text-[var(--text-secondary)]">
                          {t(locale, 'scan.receiptPrintLabel')}
                        </span>
                        <input
                          type="text"
                          value={row.originalName}
                          onChange={(e) =>
                            updateLine(row.id, { originalName: e.target.value })
                          }
                          onBlur={() => inferCategoryOnBlur(row.id)}
                          placeholder={t(locale, 'scan.receiptPrintPlaceholder')}
                          className={inputFieldClasses}
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="block text-[13px] font-medium text-[var(--text-secondary)]">
                          {locale === 'vi'
                            ? t(locale, 'scan.vietnameseNameLabel')
                            : t(locale, 'scan.englishNameLabel')}
                        </span>
                        <input
                          type="text"
                          value={displayNameForRow(row)}
                          onChange={(e) => updateDisplayName(row, e.target.value)}
                          onBlur={() => inferCategoryOnBlur(row.id)}
                          placeholder={
                            locale === 'vi'
                              ? t(locale, 'scan.vietnameseNamePlaceholder')
                              : t(locale, 'scan.englishNamePlaceholder')
                          }
                          className={inputFieldClasses}
                        />
                      </label>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteLine(row.id)}
                      aria-label={t(locale, 'scan.removeLineAria', {
                        name: displayNameForRow(row) || row.originalName || 'item',
                      })}
                      className="min-w-[44px] min-h-[44px] rounded-[10px] text-[var(--text-secondary)] hover:text-red-600 hover:bg-red-50 inline-flex items-center justify-center ui-ease fk-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 shrink-0 mt-5"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="block space-y-1 min-w-0">
                      <span className="block text-[13px] font-medium text-[var(--text-secondary)]">
                        {t(locale, 'scan.colQty')}
                      </span>
                      <input
                        type="number"
                        step="any"
                        min="0.01"
                        value={getNumericInputValue(row.id, 'quantity', row.quantity)}
                        onChange={(e) =>
                          handleLineNumericChange(row.id, 'quantity', e.target.value)
                        }
                        onBlur={() => clearNumericDraftKeys(`${row.id}:quantity`)}
                        className={`${inputFieldClasses} tabular-nums`}
                      />
                    </label>
                    <label className="block space-y-1 min-w-0">
                      <span className="block text-[13px] font-medium text-[var(--text-secondary)]">
                        {t(locale, 'scan.colUnit')}
                      </span>
                      <select
                        value={row.unit}
                        onChange={(e) =>
                          updateLine(row.id, { unit: e.target.value as GroceryUnit })
                        }
                        className={inputFieldClasses}
                      >
                        {VALID_UNITS.map((u) => (
                          <option key={u} value={u}>
                            {getUnitLabel(u, locale)}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="block space-y-1 min-w-0">
                      <span className="block text-[13px] font-medium text-[var(--text-secondary)]">
                        {t(locale, 'scan.colUnitPrice')}
                      </span>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={getNumericInputValue(row.id, 'unitPrice', row.unitPrice)}
                        onChange={(e) =>
                          handleLineNumericChange(row.id, 'unitPrice', e.target.value)
                        }
                        onBlur={() => clearNumericDraftKeys(`${row.id}:unitPrice`)}
                        className={`${inputFieldClasses} tabular-nums`}
                      />
                    </label>
                    <label className="block space-y-1 min-w-0">
                      <span className="block text-[13px] font-medium text-[var(--text-secondary)]">
                        {t(locale, 'scan.colLineTotal')}
                      </span>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={getNumericInputValue(row.id, 'lineTotal', row.lineTotal)}
                        onChange={(e) =>
                          handleLineNumericChange(row.id, 'lineTotal', e.target.value)
                        }
                        onBlur={() => clearNumericDraftKeys(`${row.id}:lineTotal`)}
                        className={`${inputFieldClasses} tabular-nums font-semibold`}
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="block space-y-1 min-w-0">
                      <span className="block text-[13px] font-medium text-[var(--text-secondary)]">
                        {t(locale, 'scan.colStorage')}
                      </span>
                      <select
                        value={row.location}
                        onChange={(e) =>
                          updateLine(row.id, { location: e.target.value as StorageLocation })
                        }
                        className={inputFieldClasses}
                      >
                        <option value="FRIDGE">{t(locale, 'scan.storageFridge')}</option>
                        <option value="FREEZER">{t(locale, 'scan.storageFreezer')}</option>
                        <option value="CABINET">{t(locale, 'scan.storageCabinet')}</option>
                      </select>
                    </label>
                    <label className="block space-y-1 min-w-0">
                      <span className="block text-[13px] font-medium text-[var(--text-secondary)]">
                        {t(locale, 'scan.colCategory')}
                      </span>
                      <select
                        value={row.category}
                        onChange={(e) =>
                          updateLine(row.id, { category: e.target.value as FoodCategory })
                        }
                        className={inputFieldClasses}
                      >
                        {VALID_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {getCategoryLabel(c, locale)}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Editable Line Items Table (>= 768px) */}
            <div className="hidden md:block border border-[var(--border-subtle)] rounded-[12px] overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[900px]">
                <thead>
                  <tr className="bg-[var(--bg-subtle)]/70 border-b border-[var(--border-subtle)] text-[13px] font-semibold text-[var(--text-secondary)]">
                    <th className="py-2.5 px-3 min-w-[175px]">
                      {t(locale, 'scan.receiptPrintLabel')}
                    </th>
                    <th className="py-2.5 px-3 min-w-[175px]">
                      {t(locale, 'scan.colProductName')}
                    </th>
                    <th className="py-2.5 px-2 w-20 text-right">{t(locale, 'scan.colQty')}</th>
                    <th className="py-2.5 px-2 w-24">{t(locale, 'scan.colUnit')}</th>
                    <th className="py-2.5 px-2 w-24 text-right">
                      {t(locale, 'scan.colUnitPrice')}
                    </th>
                    <th className="py-2.5 px-2 w-24 text-right">
                      {t(locale, 'scan.colLineTotal')}
                    </th>
                    <th className="py-2.5 px-2 w-28">{t(locale, 'scan.colStorage')}</th>
                    <th className="py-2.5 px-2 w-36">{t(locale, 'scan.colCategory')}</th>
                    <th className="py-2.5 px-2 w-16 text-center">
                      {t(locale, 'scan.colAction')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                  {draft.items.map((row) => (
                    <tr
                      key={row.id}
                      className="hover:bg-[var(--bg-subtle)]/40 transition-[background-color] duration-150 ui-ease"
                    >
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          aria-label={t(locale, 'scan.receiptPrintLabel')}
                          value={row.originalName}
                          onChange={(e) =>
                            updateLine(row.id, { originalName: e.target.value })
                          }
                          onBlur={() => inferCategoryOnBlur(row.id)}
                          placeholder={t(locale, 'scan.receiptPrintPlaceholder')}
                          className={tableFieldClasses}
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          aria-label={t(locale, 'scan.colProductName')}
                          value={displayNameForRow(row)}
                          onChange={(e) => updateDisplayName(row, e.target.value)}
                          onBlur={() => inferCategoryOnBlur(row.id)}
                          placeholder={
                            locale === 'vi'
                              ? t(locale, 'scan.vietnameseNamePlaceholder')
                              : t(locale, 'scan.englishNamePlaceholder')
                          }
                          className={tableFieldClasses}
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="number"
                          step="any"
                          min="0.01"
                          aria-label={t(locale, 'scan.colQty')}
                          value={getNumericInputValue(row.id, 'quantity', row.quantity)}
                          onChange={(e) =>
                            handleLineNumericChange(row.id, 'quantity', e.target.value)
                          }
                          onBlur={() => clearNumericDraftKeys(`${row.id}:quantity`)}
                          className={`${tableFieldClasses} text-right tabular-nums`}
                        />
                      </td>
                      <td className="py-2 px-2">
                        <select
                          aria-label={t(locale, 'scan.colUnit')}
                          value={row.unit}
                          onChange={(e) =>
                            updateLine(row.id, { unit: e.target.value as GroceryUnit })
                          }
                          className={`${tableFieldClasses} px-1.5`}
                        >
                          {VALID_UNITS.map((u) => (
                            <option key={u} value={u}>
                              {getUnitLabel(u, locale)}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          aria-label={t(locale, 'scan.colUnitPrice')}
                          value={getNumericInputValue(row.id, 'unitPrice', row.unitPrice)}
                          onChange={(e) =>
                            handleLineNumericChange(row.id, 'unitPrice', e.target.value)
                          }
                          onBlur={() => clearNumericDraftKeys(`${row.id}:unitPrice`)}
                          className={`${tableFieldClasses} text-right tabular-nums`}
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          aria-label={t(locale, 'scan.colLineTotal')}
                          value={getNumericInputValue(row.id, 'lineTotal', row.lineTotal)}
                          onChange={(e) =>
                            handleLineNumericChange(row.id, 'lineTotal', e.target.value)
                          }
                          onBlur={() => clearNumericDraftKeys(`${row.id}:lineTotal`)}
                          className={`${tableFieldClasses} text-right tabular-nums font-semibold`}
                        />
                      </td>
                      <td className="py-2 px-2">
                        <select
                          aria-label={t(locale, 'scan.colStorage')}
                          value={row.location}
                          onChange={(e) =>
                            updateLine(row.id, {
                              location: e.target.value as StorageLocation,
                            })
                          }
                          className={`${tableFieldClasses} px-1.5`}
                        >
                          <option value="FRIDGE">{t(locale, 'scan.storageFridge')}</option>
                          <option value="FREEZER">{t(locale, 'scan.storageFreezer')}</option>
                          <option value="CABINET">{t(locale, 'scan.storageCabinet')}</option>
                        </select>
                      </td>
                      <td className="py-2 px-2">
                        <select
                          aria-label={t(locale, 'scan.colCategory')}
                          value={row.category}
                          onChange={(e) =>
                            updateLine(row.id, {
                              category: e.target.value as FoodCategory,
                            })
                          }
                          className={`${tableFieldClasses} px-1.5`}
                        >
                          {VALID_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {getCategoryLabel(c, locale)}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2 px-2 text-center">
                        <button
                          type="button"
                          onClick={() => handleDeleteLine(row.id)}
                          aria-label={t(locale, 'scan.removeLineAria', {
                            name: displayNameForRow(row) || row.originalName || 'item',
                          })}
                          className="min-w-[44px] min-h-[44px] rounded-[10px] text-[var(--text-secondary)] hover:text-red-600 hover:bg-red-50 inline-flex items-center justify-center ui-ease fk-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <button
              type="button"
              onClick={handleAddBlankLine}
              className="min-h-[44px] px-3.5 py-2 text-[13px] font-semibold text-[var(--accent-ink)] border border-[var(--accent-border)] bg-[var(--accent-soft)] hover:bg-teal-100 rounded-[10px] inline-flex items-center gap-1.5 ui-ease fk-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              {t(locale, 'scan.addMissingItem')}
            </button>
          </div>
        )}
      </div>

      {/* Footer Actions */}
      {step === 'review' && (
        <div className="bg-[var(--bg-subtle)]/60 border-t border-[var(--border-subtle)]">
          {duplicateMatch && (
            <div
              role="alert"
              className="px-5 py-3 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-3 text-[13px] sm:text-sm text-amber-950"
            >
              <div className="flex items-start gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  {t(locale, 'scan.duplicateAlert', {
                    store: duplicateMatch.storeName,
                    date: duplicateMatch.purchaseDate,
                    total: formatMoney(duplicateMatch.receiptTotal, duplicateMatch.currency),
                  })}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleConfirm(true)}
                  className="min-h-[44px] px-3.5 py-2 text-[13px] font-semibold rounded-[10px] bg-amber-700 text-white hover:bg-amber-800 ui-ease fk-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-700 focus-visible:ring-offset-1"
                >
                  {t(locale, 'scan.addAnyway')}
                </button>
                <button
                  type="button"
                  onClick={() => setDuplicateMatch(null)}
                  className="min-h-[44px] px-3.5 py-2 text-[13px] font-semibold rounded-[10px] border border-amber-300 bg-[var(--bg-surface)] text-amber-950 hover:bg-amber-100 ui-ease fk-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-700"
                >
                  {t(locale, 'common.cancel')}
                </button>
              </div>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <button
              type="button"
              onClick={() => {
                setDuplicateMatch(null);
                setStep('upload');
              }}
              className="min-h-[44px] px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] rounded-[10px] ui-ease fk-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              {t(locale, 'scan.backToPhoto')}
            </button>
            <div className="flex items-center gap-3">
              <span className="text-[13px] text-[var(--text-secondary)] tabular-nums hidden sm:inline">
                {t(locale, 'common.itemsCount', { count: draft.items.length })} ·{' '}
                {formatMoney(reconciliation.itemsSum, draft.currency)}
              </span>
              <button
                type="button"
                onClick={() => handleConfirm(false)}
                className="min-h-[44px] px-5 py-2 text-sm font-semibold rounded-[10px] bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] ui-ease fk-press whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-1"
              >
                {t(locale, 'scan.confirmStock', { count: draft.items.length })}
              </button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
