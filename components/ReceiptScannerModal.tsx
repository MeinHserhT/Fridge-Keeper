'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Crop,
  FileText,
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
  StorageLocation,
} from '@/lib/types';
import {
  CATEGORY_LABELS,
  classifyItemHeuristic,
  DEFAULT_CURRENCY,
  formatMoney,
  getTodayIso,
  LANGUAGE_LABELS,
  reconcileReceiptTotal,
  roundMoney,
  SUPPORTED_CURRENCIES,
  VALID_CATEGORIES,
  VALID_UNITS,
} from '@/lib/inventory-logic';
import {
  getSampleReceipts,
  renderSampleReceiptDataUrl,
  type SampleReceiptPreset,
} from '@/lib/sample-receipts';

interface ReceiptScannerModalProps {
  defaultCurrency: string;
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

export default function ReceiptScannerModal({
  defaultCurrency,
  onClose,
  onConfirmReceipt,
  onAuthRequired,
}: ReceiptScannerModalProps) {
  const [step, setStep] = useState<'upload' | 'review'>('upload');
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string>('image/jpeg');
  const [imageFileName, setImageFileName] = useState<string>('');
  const [rotation, setRotation] = useState<number>(0);
  const [crop, setCrop] = useState<CropBounds>(DEFAULT_CROP);
  const [showCropControls, setShowCropControls] = useState<boolean>(false);
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [activeSample, setActiveSample] = useState<SampleReceiptPreset | null>(null);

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
  const samples = useMemo(() => getSampleReceipts(), []);

  const reconciliation = useMemo(
    () => reconcileReceiptTotal(draft.items, draft.receiptTotal, draft.currency),
    [draft.items, draft.receiptTotal, draft.currency]
  );

  const handleFileSelected = (file: File | null | undefined) => {
    if (!file) return;
    setScanError(null);
    setActiveSample(null);
    setImageFileName(file.name);
    const mime = file.type || (file.name.toLowerCase().endsWith('.heic') ? 'image/heic' : 'image/jpeg');
    setImageMimeType(mime);
    setRotation(0);
    setCrop(DEFAULT_CROP);

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePickSample = (preset: SampleReceiptPreset) => {
    setScanError(null);
    setActiveSample(preset);
    setImageFileName(`${preset.id}.png`);
    setImageMimeType('image/png');
    setRotation(0);
    setCrop(DEFAULT_CROP);
    const dataUrl = renderSampleReceiptDataUrl(preset);
    setImageDataUrl(dataUrl);
  };

  const buildProcessedImageDataUrl = async (): Promise<{
    base64: string;
    mimeType: string;
  }> => {
    if (!imageDataUrl) {
      throw new Error('No receipt image selected.');
    }
    // If HEIC (which Chromium cannot draw on canvas), send original data URL directly
    if (imageMimeType === 'image/heic' || imageMimeType === 'image/heif') {
      return { base64: imageDataUrl, mimeType: imageMimeType };
    }

    const needsTransform =
      rotation % 360 !== 0 ||
      crop.top > 0 ||
      crop.bottom > 0 ||
      crop.left > 0 ||
      crop.right > 0;

    if (!needsTransform) {
      return { base64: imageDataUrl, mimeType: imageMimeType };
    }

    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const rad = ((rotation % 360) * Math.PI) / 180;
        const swapDims = Math.abs(rotation % 180) === 90;
        const rotW = swapDims ? img.naturalHeight : img.naturalWidth;
        const rotH = swapDims ? img.naturalWidth : img.naturalHeight;

        const rotCanvas = document.createElement('canvas');
        rotCanvas.width = rotW;
        rotCanvas.height = rotH;
        const rCtx = rotCanvas.getContext('2d');
        if (!rCtx) {
          resolve({ base64: imageDataUrl, mimeType: imageMimeType });
          return;
        }
        rCtx.translate(rotW / 2, rotH / 2);
        rCtx.rotate(rad);
        rCtx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);

        const sx = Math.round((crop.left / 100) * rotW);
        const sy = Math.round((crop.top / 100) * rotH);
        const sw = Math.max(40, Math.round(rotW * (1 - (crop.left + crop.right) / 100)));
        const sh = Math.max(40, Math.round(rotH * (1 - (crop.top + crop.bottom) / 100)));

        const outCanvas = document.createElement('canvas');
        outCanvas.width = sw;
        outCanvas.height = sh;
        const oCtx = outCanvas.getContext('2d');
        if (!oCtx) {
          resolve({ base64: imageDataUrl, mimeType: imageMimeType });
          return;
        }
        oCtx.drawImage(rotCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
        resolve({ base64: outCanvas.toDataURL('image/jpeg', 0.9), mimeType: 'image/jpeg' });
      };
      img.onerror = () => {
        resolve({ base64: imageDataUrl, mimeType: imageMimeType });
      };
      img.src = imageDataUrl;
    });
  };

  const handleRunAiScan = async () => {
    if (!imageDataUrl) {
      setScanError('Please upload a receipt image or pick a sample receipt first.');
      return;
    }
    setIsScanning(true);
    setScanError(null);
    try {
      const processed = await buildProcessedImageDataUrl();
      const res = await fetch('/api/receipt/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: processed.base64,
          mimeType: processed.mimeType,
        }),
      });
      if (res.status === 401 || res.status === 403) {
        onAuthRequired?.(res.status);
        onClose();
        return;
      }
      const data = (await res.json()) as { draft?: ParsedReceiptDraft; error?: string };
      if (!res.ok || !data.draft) {
        setScanError(data.error || 'Could not extract items from this receipt.');
        return;
      }
      setDraft(data.draft);
      setStep('review');
    } catch (err) {
      setScanError(
        err instanceof Error ? err.message : 'Network error while scanning receipt.'
      );
    } finally {
      setIsScanning(false);
    }
  };

  const handleOpenSampleDirectly = () => {
    if (!activeSample) return;
    setDraft(structuredClone(activeSample.draft));
    setStep('review');
  };

  const handleManualEntryStart = () => {
    setDraft({
      storeName: 'Local Grocery',
      purchaseDate: getTodayIso(),
      currency: defaultCurrency || DEFAULT_CURRENCY,
      receiptTotal: 0,
      detectedLanguage: 'en',
      items: [
        {
          id: `manual-${Date.now()}`,
          originalName: '',
          englishName: '',
          quantity: 1,
          unit: 'pcs',
          unitPrice: 0,
          lineTotal: 0,
          category: 'produce',
          location: 'FRIDGE',
          iconKey: 'apple',
          emoji: '🍎',
          shelfLifeDays: 7,
        },
      ],
    });
    setStep('review');
  };

  const updateLine = (lineId: string, patch: Partial<ParsedReceiptLine>) => {
    setDraft((prev) => ({
      ...prev,
      items: prev.items.map((row) => {
        if (row.id !== lineId) return row;
        const next = { ...row, ...patch };
        if (patch.originalName !== undefined && (!row.englishName || row.englishName === row.originalName)) {
          next.englishName = patch.originalName;
        }
        if (patch.originalName !== undefined || patch.englishName !== undefined) {
          const inferred = classifyItemHeuristic(next.originalName, next.englishName);
          if (patch.category === undefined && row.category === 'other') {
            next.category = inferred.category;
            next.location = inferred.location;
          }
          next.iconKey = inferred.iconKey;
          next.emoji = inferred.emoji;
          next.shelfLifeDays = inferred.shelfLifeDays;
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

  const handleAddBlankLine = () => {
    setDraft((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          id: `add-${Date.now()}-${prev.items.length}`,
          originalName: '',
          englishName: '',
          quantity: 1,
          unit: 'pcs',
          unitPrice: 0,
          lineTotal: 0,
          category: 'other',
          location: 'CABINET',
          iconKey: 'box',
          emoji: '📦',
          shelfLifeDays: 30,
        },
      ],
    }));
  };

  const handleDeleteLine = (lineId: string) => {
    setDraft((prev) => ({
      ...prev,
      items: prev.items.filter((r) => r.id !== lineId),
    }));
  };

  const handleConfirm = () => {
    const validItems = draft.items.filter(
      (i) => i.originalName.trim().length > 0 || i.englishName.trim().length > 0
    );
    if (validItems.length === 0) {
      setScanError('Add at least one grocery item before confirming.');
      return;
    }
    onConfirmReceipt({ ...draft, items: validItems });
  };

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
            <p className="text-xs text-slate-500 mt-0.5">
              {step === 'upload'
                ? 'Supports English, Vietnamese, Malay, Chinese, Japanese & Thai receipts (JPG, PNG, HEIC, WebP)'
                : 'Fix OCR text, remove bags or tax lines, and adjust storage locations before stocking'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt scanner"
            className="min-w-[40px] min-h-[40px] rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Indicator */}
        <div className="flex items-center gap-6 px-5 py-2.5 bg-slate-50 border-b border-slate-100 text-xs font-medium">
          <button
            type="button"
            onClick={() => setStep('upload')}
            className={`whitespace-nowrap ${
              step === 'upload' ? 'text-teal-800 font-bold' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            1. Upload &amp; Crop Photo
          </button>
          <span className="text-slate-300">/</span>
          <span
            className={`whitespace-nowrap ${
              step === 'review' ? 'text-teal-800 font-bold' : 'text-slate-400'
            }`}
          >
            2. Review, Translate &amp; Categorize
          </span>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5">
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
              {/* Left: Dropzone + Camera + Samples */}
              <div className="lg:col-span-5 flex flex-col gap-4">
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingFile(true);
                  }}
                  onDragLeave={() => setIsDraggingFile(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingFile(false);
                    handleFileSelected(e.dataTransfer.files?.[0]);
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
                  <p className="text-xs text-slate-500 mt-1">JPG, PNG, HEIC, or WebP up to 12 MB</p>

                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
                    >
                      Choose Image
                    </button>
                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      className="min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg bg-white text-slate-800 border border-slate-300 hover:bg-slate-50 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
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
                    onChange={(e) => handleFileSelected(e.target.files?.[0])}
                  />
                  <input
                    ref={cameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => handleFileSelected(e.target.files?.[0])}
                  />
                </div>

                {/* Sample Multilingual Receipts */}
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-700">
                    Or try a multilingual sample receipt
                  </p>
                  <div className="grid grid-cols-1 gap-2">
                    {samples.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handlePickSample(preset)}
                        className={`w-full text-left px-3.5 py-2.5 rounded-xl border transition-colors flex items-center justify-between gap-2 ${
                          activeSample?.id === preset.id
                            ? 'border-teal-600 bg-teal-50/70'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {preset.label}
                          </p>
                          <p className="text-xs text-slate-500">
                            {preset.languageLabel} · {preset.draft.items.length} lines
                          </p>
                        </div>
                        <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleManualEntryStart}
                  className="text-xs font-semibold text-teal-800 hover:text-teal-950 underline underline-offset-2 text-left pt-1"
                >
                  Skip photo and type receipt items manually
                </button>
              </div>

              {/* Right: Image Preview with Rotate & Crop Controls */}
              <div className="lg:col-span-7 flex flex-col rounded-2xl border border-slate-200 bg-slate-50/80 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-white border-b border-slate-200">
                  <span className="text-xs font-semibold text-slate-700 truncate max-w-[200px]">
                    {imageFileName || 'Receipt Preview'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={!imageDataUrl}
                      onClick={() => setRotation((r) => (r - 90 + 360) % 360)}
                      aria-label="Rotate receipt left 90 degrees"
                      className="min-h-[36px] px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Rotate L
                    </button>
                    <button
                      type="button"
                      disabled={!imageDataUrl}
                      onClick={() => setRotation((r) => (r + 90) % 360)}
                      aria-label="Rotate receipt right 90 degrees"
                      className="min-h-[36px] px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 inline-flex items-center gap-1"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      Rotate R
                    </button>
                    <button
                      type="button"
                      disabled={!imageDataUrl}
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
                    <div className="relative inline-flex items-center justify-center max-h-[340px]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={imageDataUrl}
                        alt="Uploaded grocery receipt preview"
                        referrerPolicy="no-referrer"
                        className="max-h-[330px] max-w-full object-contain rounded-lg shadow border border-slate-200 transition-transform duration-150"
                        style={{ transform: `rotate(${rotation}deg)` }}
                      />
                      {/* Visual Crop Frame Overlay */}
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
                    <div className="text-center text-slate-400 py-10">
                      <ScanLine className="w-10 h-10 mx-auto mb-2 opacity-50" />
                      <p className="text-sm font-medium text-slate-500">No receipt image yet</p>
                      <p className="text-xs mt-1">
                        Upload a photo or select a sample receipt on the left
                      </p>
                    </div>
                  )}
                </div>

                {/* Adjustable Crop Margin Sliders */}
                {showCropControls && imageDataUrl && (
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
                  {activeSample && (
                    <button
                      type="button"
                      onClick={handleOpenSampleDirectly}
                      className="min-h-[42px] px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
                    >
                      Review Sample Items Directly
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!imageDataUrl || isScanning}
                    onClick={handleRunAiScan}
                    className="min-h-[42px] px-5 py-2 text-sm font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-45 inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                  >
                    {isScanning ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Reading &amp; Translating Receipt…
                      </>
                    ) : (
                      <>
                        <ScanLine className="w-4 h-4" />
                        Extract Items with AI
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* STEP 2: EDITABLE REVIEW TABLE */
            <div className="space-y-4">
              {/* Receipt Metadata Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 bg-slate-50 rounded-xl p-4 border border-slate-200">
                <label className="flex flex-col gap-1 lg:col-span-2">
                  <span className="text-xs font-medium text-slate-600">Store Name</span>
                  <input
                    type="text"
                    value={draft.storeName}
                    onChange={(e) => setDraft({ ...draft, storeName: e.target.value })}
                    placeholder="Supermarket name"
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
                    {SUPPORTED_CURRENCIES.map((c) => (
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

              {/* Total Reconciliation Check Banner */}
              <div
                data-testid="reconciliation-banner"
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3 border text-sm ${
                  reconciliation.matches
                    ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-300 text-amber-950'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  {reconciliation.matches ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  )}
                  <span className="font-medium">
                    {reconciliation.matches
                      ? `Line items match receipt total (${formatMoney(reconciliation.itemsSum, draft.currency)}).`
                      : `Total mismatch: Line items sum to ${formatMoney(reconciliation.itemsSum, draft.currency)} vs receipt total ${formatMoney(reconciliation.receiptTotal, draft.currency)} (diff ${formatMoney(Math.abs(reconciliation.difference), draft.currency)}). Check for tax, discounts, or bags.`}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className="text-slate-600">
                    Language:{' '}
                    <strong>
                      {LANGUAGE_LABELS[draft.detectedLanguage] ?? draft.detectedLanguage.toUpperCase()}
                    </strong>
                  </span>
                  {!reconciliation.matches && (
                    <button
                      type="button"
                      onClick={() => setDraft({ ...draft, receiptTotal: reconciliation.itemsSum })}
                      className="px-3 py-1.5 rounded-lg bg-amber-900 text-white font-semibold hover:bg-amber-950 transition-colors whitespace-nowrap"
                    >
                      Sync Total to Sum
                    </button>
                  )}
                </div>
              </div>

              {/* Editable Line Items Table */}
              <div className="border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[880px]">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                      <th className="py-2.5 px-3 min-w-[175px]">Original Name</th>
                      <th className="py-2.5 px-3 min-w-[175px]">English Translation</th>
                      <th className="py-2.5 px-2 w-16 text-right">Qty</th>
                      <th className="py-2.5 px-2 w-20">Unit</th>
                      <th className="py-2.5 px-2 w-24 text-right">Unit Price</th>
                      <th className="py-2.5 px-2 w-24 text-right">Line Total</th>
                      <th className="py-2.5 px-2 w-28">Location</th>
                      <th className="py-2.5 px-2 w-32">Category</th>
                      <th className="py-2.5 px-2 w-11 text-center">Del</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {draft.items.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-50/70">
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            aria-label="Original item name"
                            value={row.originalName}
                            onChange={(e) =>
                              updateLine(row.id, { originalName: e.target.value })
                            }
                            placeholder="e.g. Sữa tươi"
                            className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="text"
                            aria-label="English item name"
                            value={row.englishName}
                            onChange={(e) =>
                              updateLine(row.id, { englishName: e.target.value })
                            }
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
                            aria-label={`Delete line ${row.englishName || row.originalName || 'item'}`}
                            className="min-w-[34px] min-h-[34px] rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 inline-flex items-center justify-center transition-colors"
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
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 bg-slate-50 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setStep('upload')}
              className="min-h-[42px] px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200/70 rounded-lg transition-colors"
            >
              Back to Photo
            </button>
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-500 font-mono tabular-nums hidden sm:inline">
                {draft.items.length} items · {formatMoney(reconciliation.itemsSum, draft.currency)}
              </span>
              <button
                type="button"
                onClick={handleConfirm}
                className="min-h-[42px] px-5 py-2 text-sm font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 transition-colors whitespace-nowrap"
              >
                Confirm &amp; Stock Kitchen ({draft.items.length})
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
