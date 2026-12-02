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
  CATEGORY_LABELS,
  classifyItemHeuristic,
  computeScaledDimensions,
  DEFAULT_CURRENCY,
  findDuplicateReceipt,
  formatMoney,
  getTodayIso,
  LANGUAGE_LABELS,
  reconcileReceiptTotal,
  roundMoney,
  SUPPORTED_CURRENCIES,
  VALID_CATEGORIES,
  VALID_UNITS,
} from '@/lib/inventory-logic';

interface ReceiptScannerModalProps {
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

const DEFAULT_CROP: CropBounds = { top: 0, bottom: 0, left: 0, right: 0 };
const MAX_UPLOAD_BASE64_LENGTH = 5_000_000; // ~3.75 MB decoded, safely below 4 MB server cap
const SCAN_TIMEOUT_MS = 60_000;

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
    shelfLifeDays: 30,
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
    const sw = Math.max(40, Math.round(img.naturalWidth * (1 - (crop.left + crop.right) / 100)));
    const sh = Math.max(40, Math.round(img.naturalHeight * (1 - (crop.top + crop.bottom) / 100)));

    const scaled = computeScaledDimensions(sw, sh);
    const canvas = document.createElement('canvas');
    canvas.width = scaled.width;
    canvas.height = scaled.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { base64: src, mimeType, decodedOnCanvas: false };
    }
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, scaled.width, scaled.height);
    let dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    if (dataUrl.length > MAX_UPLOAD_BASE64_LENGTH) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.7);
    }
    return { base64: dataUrl, mimeType: 'image/jpeg', decodedOnCanvas: true };
  } catch {
    // Undecodable format (e.g., HEIC in Chromium): pass through only if small enough
    return { base64: src, mimeType, decodedOnCanvas: false };
  }
}

export default function ReceiptScannerModal({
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

  const [draft, setDraft] = useState<ParsedReceiptDraft>(() => ({
    storeName: '',
    purchaseDate: getTodayIso(),
    currency: defaultCurrency || DEFAULT_CURRENCY,
    receiptTotal: 0,
    detectedLanguage: 'en',
    items: [],
  }));

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const reconciliation = useMemo(
    () => reconcileReceiptTotal(draft.items, draft.receiptTotal, draft.currency),
    [draft.items, draft.receiptTotal, draft.currency]
  );

  const currencyOptions = useMemo(() => {
    const list: string[] = [...SUPPORTED_CURRENCIES];
    const current = (draft.currency || DEFAULT_CURRENCY).toUpperCase();
    if (current && !list.includes(current)) {
      list.unshift(current);
    }
    return list;
  }, [draft.currency]);

  const handleClose = () => {
    abortRef.current?.abort();
    onClose();
  };

  const handleFileSelected = (file: File | null | undefined) => {
    if (!file || isScanning) return;
    setScanError(null);
    setImageFileName(file.name);
    const mime =
      file.type || (file.name.toLowerCase().endsWith('.heic') ? 'image/heic' : 'image/jpeg');
    setImageMimeType(mime);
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
      setScanError('Could not rotate this image format in your browser.');
    } finally {
      setIsRotating(false);
    }
  };

  const handleRunAiScan = async () => {
    if (!imageDataUrl || isScanning) {
      if (!imageDataUrl) setScanError('Please upload a receipt photo first.');
      return;
    }
    setIsScanning(true);
    setScanError(null);

    const controller = new AbortController();
    abortRef.current = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), SCAN_TIMEOUT_MS);

    try {
      const processed = await resizeAndCropImage(imageDataUrl, imageMimeType, crop);
      if (processed.base64.length > MAX_UPLOAD_BASE64_LENGTH) {
        setScanError(
          processed.decodedOnCanvas
            ? 'Receipt image is still over 4 MB after resizing. Please crop out the background or retake the photo.'
            : 'This HEIC photo is too large and cannot be resized by your browser. Please retake it with the Use Camera button.'
        );
        return;
      }

      const res = await fetch('/api/receipt/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          imageBase64: processed.base64,
          mimeType: processed.mimeType,
          clientDate: getTodayIso(),
        }),
      });

      if (res.status === 401 || res.status === 403) {
        onAuthRequired?.(res.status);
        onClose();
        return;
      }

      let data: { draft?: ParsedReceiptDraft; error?: string } | null = null;
      try {
        data = (await res.json()) as { draft?: ParsedReceiptDraft; error?: string };
      } catch {
        setScanError(
          res.status === 413
            ? 'Receipt image is too large (max 4 MB). Please crop or retake the photo.'
            : 'The server returned an unexpected response while scanning. Please try again.'
        );
        return;
      }

      if (!res.ok || !data?.draft) {
        setScanError(data?.error || 'Could not extract items from this receipt.');
        return;
      }

      setDraft(data.draft);
      setStep('review');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setScanError('Scanning timed out after 60 seconds. Please try again or enter items manually.');
      } else {
        setScanError('Network error while scanning receipt. Check your connection and try again.');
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
    setDraft({
      storeName: '',
      purchaseDate: getTodayIso(),
      currency: defaultCurrency || DEFAULT_CURRENCY,
      receiptTotal: 0,
      detectedLanguage: 'en',
      items: [createBlankLine(`manual-${Date.now()}`)],
    });
    setStep('review');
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
        if (!row.originalName.trim() && !row.englishName.trim()) return row;
        const inferred = classifyItemHeuristic(row.originalName, row.englishName);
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
  };

  const handleConfirm = (forceDuplicate = false) => {
    const validItems = draft.items
      .filter((i) => i.originalName.trim().length > 0 || i.englishName.trim().length > 0)
      .map((i) => ({
        ...i,
        quantity: Number.isFinite(i.quantity) && i.quantity > 0 ? i.quantity : 1,
        unitPrice: Number.isFinite(i.unitPrice) && i.unitPrice >= 0 ? i.unitPrice : 0,
        lineTotal: Number.isFinite(i.lineTotal) && i.lineTotal >= 0 ? i.lineTotal : 0,
      }));
    if (validItems.length === 0) {
      setScanError('Add at least one grocery item before confirming.');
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scanner-modal-title"
    >
      <div className="w-full max-w-5xl bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col max-h-[94vh] overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-200">
          <div>
            <h2 id="scanner-modal-title" className="text-lg font-bold text-slate-900">
              {step === 'upload' ? 'Upload Grocery Receipt' : 'Review & Edit Receipt Items'}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              {step === 'upload'
                ? 'Photos are resized before upload and sent to our server and Google (Gemini) to read. Images are not saved.'
                : 'Check product names, quantities, and fridge or cabinet placement before stocking'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close receipt scanner"
            className="min-w-[40px] min-h-[40px] rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Indicator */}
        <div className="flex items-center gap-4 px-5 py-2.5 bg-slate-50 border-b border-slate-100 text-xs font-medium">
          <button
            type="button"
            disabled={isScanning}
            onClick={() => setStep('upload')}
            className={`whitespace-nowrap disabled:opacity-50 ${
              step === 'upload' ? 'text-teal-800 font-bold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            1. Upload &amp; Crop Photo
          </button>
          <span className="text-slate-400" aria-hidden="true">/</span>
          <button
            type="button"
            disabled={!canOpenReview || isScanning}
            onClick={() => {
              if (canOpenReview) setStep('review');
            }}
            className={`whitespace-nowrap disabled:opacity-50 ${
              step === 'review'
                ? 'text-teal-800 font-bold'
                : canOpenReview
                  ? 'text-slate-600 hover:text-slate-900'
                  : 'text-slate-400'
            }`}
          >
            2. Review &amp; Categorize
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {scanError && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800"
            >
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div className="flex-1">{scanError}</div>
            </div>
          )}

          {step === 'upload' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left: Dropzone + Camera + Manual Entry */}
              <div className="lg:col-span-5 flex flex-col gap-4">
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
                  className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
                    isDraggingFile
                      ? 'border-teal-600 bg-teal-50/70'
                      : 'border-slate-300 bg-slate-50/60 hover:border-slate-400'
                  }`}
                >
                  <Upload className="w-8 h-8 text-teal-700 mx-auto mb-2.5" />
                  <p className="text-sm font-semibold text-slate-900">
                    Drag &amp; drop a grocery receipt photo
                  </p>
                  <p className="text-xs text-slate-600 mt-1">
                    JPG, PNG, WebP, or HEIC (auto-resized under 4 MB before upload)
                  </p>

                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      disabled={isScanning}
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-45 transition-colors whitespace-nowrap"
                    >
                      Choose Image
                    </button>
                    <button
                      type="button"
                      disabled={isScanning}
                      onClick={() => cameraInputRef.current?.click()}
                      className="min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg bg-white text-slate-800 border border-slate-300 hover:bg-slate-50 disabled:opacity-45 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      Use Camera
                    </button>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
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

                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-600 space-y-1.5">
                  <p className="font-semibold text-slate-800">Sorting rules applied automatically</p>
                  <p>
                    Fresh meat, fish, eggs, fresh dairy, fruit and vegetables go to the{' '}
                    <strong>Fridge</strong>. Frozen items and ice cream go to the{' '}
                    <strong>Freezer</strong>. Dry goods, noodles, spices, sauces, UHT/canned drinks,
                    onions, garlic, potatoes and household items go to the <strong>Cabinet</strong>.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isScanning}
                  onClick={handleManualEntryStart}
                  className="text-xs font-semibold text-teal-800 hover:text-teal-950 disabled:opacity-45 underline underline-offset-2 text-left pt-1"
                >
                  Skip photo and type receipt items manually
                </button>
              </div>

              {/* Right: Image Preview with Real Rotate & Crop Controls */}
              <div className="lg:col-span-7 flex flex-col rounded-2xl border border-slate-200 bg-slate-50/80 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-white border-b border-slate-200">
                  <span className="text-xs font-semibold text-slate-700 truncate max-w-[200px]">
                    {imageFileName || 'Receipt Preview'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={!imageDataUrl || isScanning || isRotating || !canTransformImage}
                      onClick={() => handleRotate(-90)}
                      aria-label="Rotate receipt left 90 degrees"
                      className="min-h-[36px] px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Rotate left
                    </button>
                    <button
                      type="button"
                      disabled={!imageDataUrl || isScanning || isRotating || !canTransformImage}
                      onClick={() => handleRotate(90)}
                      aria-label="Rotate receipt right 90 degrees"
                      className="min-h-[36px] px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      Rotate right
                    </button>
                    <button
                      type="button"
                      disabled={!imageDataUrl || isScanning || !canTransformImage}
                      onClick={() => setShowCropControls((v) => !v)}
                      aria-expanded={showCropControls}
                      className={`min-h-[36px] px-2.5 py-1.5 text-xs font-medium rounded-lg border inline-flex items-center gap-1 disabled:opacity-40 transition-colors ${
                        showCropControls
                          ? 'bg-teal-700 text-white border-teal-700'
                          : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      <Crop className="w-3.5 h-3.5" />
                      Crop
                    </button>
                  </div>
                </div>

                {/* Preview Canvas Container */}
                <div className="flex-1 min-h-[260px] max-h-[380px] flex items-center justify-center p-4 overflow-hidden relative">
                  {imageDataUrl ? (
                    canTransformImage ? (
                      <div className="relative inline-flex items-center justify-center max-h-[340px]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={imageDataUrl}
                          alt="Uploaded grocery receipt preview"
                          referrerPolicy="no-referrer"
                          className="max-h-[330px] max-w-full object-contain rounded-lg shadow border border-slate-200"
                        />
                        {(showCropControls ||
                          crop.top > 0 ||
                          crop.bottom > 0 ||
                          crop.left > 0 ||
                          crop.right > 0) && (
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute border-2 border-teal-500 bg-teal-500/10"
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
                      <div className="text-center text-slate-600 px-4 py-8 max-w-xs">
                        <p className="text-sm font-semibold text-slate-800">{imageFileName}</p>
                        <p className="text-xs mt-1">
                          Preview and crop are unavailable for HEIC in this browser, but you can
                          still scan it directly if under 4 MB.
                        </p>
                      </div>
                    )
                  ) : (
                    <div className="text-center text-slate-500 py-10">
                      <ScanLine className="w-10 h-10 mx-auto mb-2 opacity-50" />
                      <p className="text-sm font-medium text-slate-600">No receipt image yet</p>
                      <p className="text-xs mt-1">
                        Choose a receipt photo or take one with your camera on the left
                      </p>
                    </div>
                  )}
                </div>

                {/* Adjustable Crop Margin Sliders */}
                {showCropControls && imageDataUrl && canTransformImage && (
                  <div className="px-4 py-3 bg-white border-t border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    {(['top', 'bottom', 'left', 'right'] as const).map((edge) => (
                      <label key={edge} className="flex flex-col gap-1">
                        <span className="font-medium text-slate-600 capitalize">
                          Trim {edge}: <span className="font-mono">{crop[edge]}%</span>
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={40}
                          value={crop[edge]}
                          onChange={(e) =>
                            setCrop((prev) => ({ ...prev, [edge]: Number(e.target.value) }))
                          }
                          className="accent-teal-700"
                        />
                      </label>
                    ))}
                  </div>
                )}

                {/* Scan Action Bar */}
                <div className="px-4 py-3 bg-white border-t border-slate-200 flex flex-wrap items-center justify-end gap-2.5">
                  <button
                    type="button"
                    disabled={!imageDataUrl || isScanning || isRotating}
                    onClick={handleRunAiScan}
                    className="min-h-[42px] px-5 py-2 text-sm font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-45 inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                  >
                    {isScanning ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Reading receipt...
                      </>
                    ) : (
                      <>
                        <ScanLine className="w-4 h-4" />
                        Scan receipt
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
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 bg-slate-50 rounded-xl p-4 border border-slate-200">
                <label className="flex flex-col gap-1 lg:col-span-2">
                  <span className="text-xs font-medium text-slate-600">Store Name</span>
                  <input
                    type="text"
                    value={draft.storeName}
                    onChange={(e) => setDraft({ ...draft, storeName: e.target.value })}
                    placeholder="e.g. Jaya Grocer, Lotus's, AEON"
                    className="min-h-[38px] px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-slate-600">Purchase Date</span>
                  <input
                    type="date"
                    value={draft.purchaseDate}
                    onChange={(e) => setDraft({ ...draft, purchaseDate: e.target.value })}
                    className="min-h-[38px] px-3 py-1.5 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-slate-600">Currency</span>
                  <select
                    value={draft.currency}
                    onChange={(e) => setDraft({ ...draft, currency: e.target.value })}
                    className="min-h-[38px] px-2.5 py-1.5 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                  >
                    {currencyOptions.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-xs font-medium text-slate-600">Receipt Total</span>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={draft.receiptTotal}
                    onChange={(e) =>
                      setDraft({ ...draft, receiptTotal: Number(e.target.value) || 0 })
                    }
                    className="min-h-[38px] px-3 py-1.5 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </label>
              </div>

              {/* Neutral Total Info Strip (R5: bags/discounts/rounding are skipped) */}
              <div
                data-testid="reconciliation-banner"
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3 border text-xs sm:text-sm ${
                  reconciliation.matches
                    ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                    : 'bg-slate-50 border-slate-200 text-slate-700'
                }`}
              >
                <div className="flex items-start gap-2">
                  {reconciliation.matches ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                  )}
                  <span className="font-medium">
                    {reconciliation.matches
                      ? `Line items match receipt total (${formatMoney(reconciliation.itemsSum, draft.currency)}).`
                      : `Items sum: ${formatMoney(reconciliation.itemsSum, draft.currency)}. Receipt total: ${formatMoney(reconciliation.receiptTotal, draft.currency)}. The difference comes from skipped non-item lines such as bags, discounts, tax, or rounding.`}
                  </span>
                </div>
                <span className="text-xs text-slate-600 whitespace-nowrap">
                  Language:{' '}
                  <strong>
                    {LANGUAGE_LABELS[draft.detectedLanguage] ?? draft.detectedLanguage.toUpperCase()}
                  </strong>
                </span>
              </div>

              {/* Mobile Stacked Review Cards (< 768px, I8) */}
              <div className="md:hidden space-y-3">
                {draft.items.map((row) => (
                  <div
                    key={row.id}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 space-y-2">
                        <label className="block">
                          <span className="text-[11px] font-medium text-slate-600">
                            Printed Name
                          </span>
                          <input
                            type="text"
                            value={row.originalName}
                            onChange={(e) =>
                              updateLine(row.id, { originalName: e.target.value })
                            }
                            onBlur={() => inferCategoryOnBlur(row.id)}
                            placeholder="e.g. MAGGI KARI 5X79G"
                            className="mt-0.5 w-full min-h-[40px] px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[11px] font-medium text-slate-600">
                            Display Name
                          </span>
                          <input
                            type="text"
                            value={row.englishName}
                            onChange={(e) =>
                              updateLine(row.id, { englishName: e.target.value })
                            }
                            onBlur={() => inferCategoryOnBlur(row.id)}
                            placeholder="e.g. Curry Instant Noodles"
                            className="mt-0.5 w-full min-h-[40px] px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                          />
                        </label>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteLine(row.id)}
                        aria-label={`Remove line ${row.englishName || row.originalName || 'item'}`}
                        className="min-w-[40px] min-h-[40px] rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 inline-flex items-center justify-center transition-colors shrink-0 mt-4"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <label className="block">
                        <span className="text-[11px] font-medium text-slate-600">Qty</span>
                        <input
                          type="number"
                          step="any"
                          min="0.01"
                          value={row.quantity}
                          onChange={(e) =>
                            updateLine(row.id, { quantity: Number(e.target.value) || 0 })
                          }
                          className="mt-0.5 w-full min-h-[40px] px-2 py-1.5 text-xs font-mono tabular-nums border border-slate-200 rounded-lg"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[11px] font-medium text-slate-600">Unit</span>
                        <select
                          value={row.unit}
                          onChange={(e) =>
                            updateLine(row.id, { unit: e.target.value as GroceryUnit })
                          }
                          className="mt-0.5 w-full min-h-[40px] px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                        >
                          {VALID_UNITS.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block">
                        <span className="text-[11px] font-medium text-slate-600">Total</span>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={row.lineTotal}
                          onChange={(e) =>
                            updateLine(row.id, { lineTotal: Number(e.target.value) || 0 })
                          }
                          className="mt-0.5 w-full min-h-[40px] px-2 py-1.5 text-xs font-mono tabular-nums font-semibold border border-slate-200 rounded-lg"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="block">
                        <span className="text-[11px] font-medium text-slate-600">Location</span>
                        <select
                          value={row.location}
                          onChange={(e) =>
                            updateLine(row.id, { location: e.target.value as StorageLocation })
                          }
                          className="mt-0.5 w-full min-h-[40px] px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                        >
                          <option value="FRIDGE">Fridge</option>
                          <option value="FREEZER">Freezer</option>
                          <option value="CABINET">Cabinet</option>
                        </select>
                      </label>
                      <label className="block">
                        <span className="text-[11px] font-medium text-slate-600">Category</span>
                        <select
                          value={row.category}
                          onChange={(e) =>
                            updateLine(row.id, { category: e.target.value as FoodCategory })
                          }
                          className="mt-0.5 w-full min-h-[40px] px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                        >
                          {VALID_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {CATEGORY_LABELS[c]}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Editable Line Items Table (>= 768px) */}
              <div className="hidden md:block border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[880px]">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                      <th className="py-2.5 px-3 min-w-[175px]">Printed Name</th>
                      <th className="py-2.5 px-3 min-w-[175px]">Display Name</th>
                      <th className="py-2.5 px-2 w-16 text-right">Qty</th>
                      <th className="py-2.5 px-2 w-20">Unit</th>
                      <th className="py-2.5 px-2 w-24 text-right">Unit Price</th>
                      <th className="py-2.5 px-2 w-24 text-right">Line Total</th>
                      <th className="py-2.5 px-2 w-28">Location</th>
                      <th className="py-2.5 px-2 w-32">Category</th>
                      <th className="py-2.5 px-2 w-14 text-center">Remove</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {draft.items.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50/70">
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            aria-label="Printed item name"
                            value={row.originalName}
                            onChange={(e) =>
                              updateLine(row.id, { originalName: e.target.value })
                            }
                            onBlur={() => inferCategoryOnBlur(row.id)}
                            placeholder="e.g. SUSU SEGAR 1L"
                            className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            aria-label="Display item name"
                            value={row.englishName}
                            onChange={(e) =>
                              updateLine(row.id, { englishName: e.target.value })
                            }
                            onBlur={() => inferCategoryOnBlur(row.id)}
                            placeholder="e.g. Fresh Milk"
                            className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="number"
                            step="any"
                            min="0.01"
                            aria-label={`Quantity for ${row.englishName || 'item'}`}
                            value={row.quantity}
                            onChange={(e) =>
                              updateLine(row.id, { quantity: Number(e.target.value) || 0 })
                            }
                            className="w-full px-2 py-1.5 text-xs text-right font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <select
                            aria-label={`Unit for ${row.englishName || 'item'}`}
                            value={row.unit}
                            onChange={(e) =>
                              updateLine(row.id, { unit: e.target.value as GroceryUnit })
                            }
                            className="w-full px-1.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500"
                          >
                            {VALID_UNITS.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="number"
                            step="any"
                            min="0"
                            aria-label={`Unit price for ${row.englishName || 'item'}`}
                            value={row.unitPrice}
                            onChange={(e) =>
                              updateLine(row.id, { unitPrice: Number(e.target.value) || 0 })
                            }
                            className="w-full px-2 py-1.5 text-xs text-right font-mono tabular-nums border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <input
                            type="number"
                            step="any"
                            min="0"
                            aria-label={`Line total for ${row.englishName || 'item'}`}
                            value={row.lineTotal}
                            onChange={(e) =>
                              updateLine(row.id, { lineTotal: Number(e.target.value) || 0 })
                            }
                            className="w-full px-2 py-1.5 text-xs text-right font-mono tabular-nums font-semibold border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500"
                          />
                        </td>
                        <td className="py-2 px-2">
                          <select
                            aria-label={`Storage location for ${row.englishName || 'item'}`}
                            value={row.location}
                            onChange={(e) =>
                              updateLine(row.id, {
                                location: e.target.value as StorageLocation,
                              })
                            }
                            className="w-full px-1.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500"
                          >
                            <option value="FRIDGE">Fridge</option>
                            <option value="FREEZER">Freezer</option>
                            <option value="CABINET">Cabinet</option>
                          </select>
                        </td>
                        <td className="py-2 px-2">
                          <select
                            aria-label={`Category for ${row.englishName || 'item'}`}
                            value={row.category}
                            onChange={(e) =>
                              updateLine(row.id, {
                                category: e.target.value as FoodCategory,
                              })
                            }
                            className="w-full px-1.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500"
                          >
                            {VALID_CATEGORIES.map((c) => (
                              <option key={c} value={c}>
                                {CATEGORY_LABELS[c]}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleDeleteLine(row.id)}
                            aria-label={`Remove line ${row.englishName || row.originalName || 'item'}`}
                            className="min-w-[36px] min-h-[36px] rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 inline-flex items-center justify-center transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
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
                className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-teal-800 border border-teal-200 bg-teal-50/70 hover:bg-teal-100 rounded-lg inline-flex items-center gap-1.5 transition-colors"
              >
                <Plus className="w-4 h-4" />
                Add Missing Item
              </button>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        {step === 'review' && (
          <div className="bg-slate-50 border-t border-slate-200">
            {duplicateMatch && (
              <div
                role="alert"
                className="px-5 py-3 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-amber-950"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    This receipt matches an existing one ({duplicateMatch.storeName},{' '}
                    {duplicateMatch.purchaseDate},{' '}
                    {formatMoney(duplicateMatch.receiptTotal, duplicateMatch.currency)}). Add
                    anyway?
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleConfirm(true)}
                    className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-amber-700 text-white hover:bg-amber-800 transition-colors"
                  >
                    Add anyway
                  </button>
                  <button
                    type="button"
                    onClick={() => setDuplicateMatch(null)}
                    className="min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg border border-amber-300 bg-white text-amber-950 hover:bg-amber-100 transition-colors"
                  >
                    Cancel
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
                className="min-h-[42px] px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200/70 rounded-lg transition-colors"
              >
                Back to Photo
              </button>
              <div className="flex items-center gap-3">
                <span className="text-xs text-slate-600 font-mono tabular-nums hidden sm:inline">
                  {draft.items.length} items · {formatMoney(reconciliation.itemsSum, draft.currency)}
                </span>
                <button
                  type="button"
                  onClick={() => handleConfirm(false)}
                  className="min-h-[42px] px-5 py-2 text-sm font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 transition-colors whitespace-nowrap"
                >
                  Confirm &amp; Stock Kitchen ({draft.items.length})
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
