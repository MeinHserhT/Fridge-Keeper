'use client';

import React, { useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import type {
  FoodCategory,
  FoodIconKey,
  GroceryUnit,
  StorageLocation,
} from '@/lib/types';
import {
  classifyItemHeuristic,
  DEFAULT_CATEGORY_VISUALS,
  DEFAULT_SHELF_LIFE_DAYS,
  roundMoney,
  roundQty,
  VALID_CATEGORIES,
  VALID_UNITS,
} from '@/lib/inventory-logic';
import { getCategoryLabel, getUnitLabel, t, type Locale } from '@/lib/i18n';
import Modal from './Modal';

export interface QuickAddItemPayload {
  name: string;
  quantity: number;
  unit: GroceryUnit;
  location: StorageLocation;
  category: FoodCategory;
  iconKey: FoodIconKey;
  emoji: string;
  shelfLifeDays: number;
  purchaseDate: string;
  lineTotal: number;
}

interface QuickAddItemModalProps {
  locale: Locale;
  todayIso: string;
  defaultCurrency: string;
  onClose: () => void;
  onAddItem: (payload: QuickAddItemPayload) => void;
}

export default function QuickAddItemModal({
  locale,
  todayIso,
  defaultCurrency,
  onClose,
  onAddItem,
}: QuickAddItemModalProps) {
  const nameInputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [quantityText, setQuantityText] = useState('1');
  const [unit, setUnit] = useState<GroceryUnit>('pcs');
  const [location, setLocation] = useState<StorageLocation>('FRIDGE');
  const [category, setCategory] = useState<FoodCategory>('other');
  const [iconKey, setIconKey] = useState<FoodIconKey>('box');
  const [emoji, setEmoji] = useState('📦');
  const [shelfLifeText, setShelfLifeText] = useState(String(DEFAULT_SHELF_LIFE_DAYS.other));
  const [purchaseDate, setPurchaseDate] = useState(todayIso);
  const [priceText, setPriceText] = useState('');
  const [hasEditedClassification, setHasEditedClassification] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const storageOptions = [
    { value: 'FRIDGE', labelKey: 'scan.storageFridge' },
    { value: 'FREEZER', labelKey: 'scan.storageFreezer' },
    { value: 'CABINET', labelKey: 'scan.storageCabinet' },
  ] as const satisfies readonly { value: StorageLocation; labelKey: 'scan.storageFridge' | 'scan.storageFreezer' | 'scan.storageCabinet' }[];

  const applyHeuristicSuggestion = (rawName: string) => {
    const trimmed = rawName.trim();
    if (!trimmed || hasEditedClassification) return;
    const match = classifyItemHeuristic(trimmed, trimmed);
    setLocation(match.location);
    setCategory(match.category);
    setIconKey(match.iconKey);
    setEmoji(match.emoji);
    setShelfLifeText(String(match.shelfLifeDays));
  };

  const handleCategoryChange = (nextCat: FoodCategory) => {
    setHasEditedClassification(true);
    setCategory(nextCat);
    const visuals = DEFAULT_CATEGORY_VISUALS[nextCat];
    setIconKey(visuals.iconKey);
    setEmoji(visuals.emoji);
    if (location !== 'FREEZER') {
      setShelfLifeText(String(visuals.shelfLifeDays));
    }
  };

  const handleLocationChange = (nextLoc: StorageLocation) => {
    setHasEditedClassification(true);
    setLocation(nextLoc);
    const currentShelf = Number(shelfLifeText);
    if (nextLoc === 'FREEZER') {
      const nextDays = Number.isFinite(currentShelf)
        ? Math.max(currentShelf, DEFAULT_SHELF_LIFE_DAYS.frozen)
        : DEFAULT_SHELF_LIFE_DAYS.frozen;
      setShelfLifeText(String(nextDays));
    } else if (location === 'FREEZER' && category !== 'frozen') {
      setShelfLifeText(String(DEFAULT_SHELF_LIFE_DAYS[category]));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setErrorMsg(t(locale, 'quickAdd.errNameRequired'));
      nameInputRef.current?.focus();
      return;
    }

    let finalLocation = location;
    let finalCategory = category;
    let finalIconKey = iconKey;
    let finalEmoji = emoji;
    let finalShelfLife = Number.parseInt(shelfLifeText, 10);

    if (!hasEditedClassification && category === 'other') {
      const match = classifyItemHeuristic(trimmedName, trimmedName);
      if (match.category !== 'other') {
        finalLocation = match.location;
        finalCategory = match.category;
        finalIconKey = match.iconKey;
        finalEmoji = match.emoji;
        finalShelfLife = match.shelfLifeDays;
      }
    }

    const parsedQty = Number.parseFloat(quantityText);
    const quantity = roundQty(Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 1);
    const parsedPrice = Number.parseFloat(priceText);
    const lineTotal = roundMoney(Number.isFinite(parsedPrice) && parsedPrice > 0 ? parsedPrice : 0);
    const safeShelfLife = Math.max(
      1,
      Math.min(
        1825,
        Number.isFinite(finalShelfLife) && finalShelfLife >= 1
          ? Math.round(finalShelfLife)
          : finalLocation === 'FREEZER'
            ? DEFAULT_SHELF_LIFE_DAYS.frozen
            : DEFAULT_SHELF_LIFE_DAYS[finalCategory]
      )
    );
    const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(purchaseDate) ? purchaseDate : todayIso;

    onAddItem({
      name: trimmedName,
      quantity,
      unit,
      location: finalLocation,
      category: finalCategory,
      iconKey: finalIconKey,
      emoji: finalEmoji,
      shelfLifeDays: safeShelfLife,
      purchaseDate: safeDate,
      lineTotal,
    });
    onClose();
  };

  const fieldClasses =
    'w-full min-h-[44px] px-3 py-2 text-sm text-[var(--text-primary)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] rounded-[10px] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:border-[var(--accent)] transition-[border-color,box-shadow] duration-150 ui-ease';

  return (
    <Modal
      ariaLabelledBy="quick-add-modal-title"
      onClose={onClose}
      maxWidthClass="sm:max-w-lg"
      alignBottomOnMobile
    >
      <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-4 border-b border-[var(--border-subtle)]">
        <div className="min-w-0">
          <h2
            id="quick-add-modal-title"
            className="text-lg font-bold tracking-tight text-[var(--text-primary)]"
          >
            {t(locale, 'quickAdd.title')}
          </h2>
          <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
            {t(locale, 'quickAdd.subtitle')}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t(locale, 'quickAdd.closeAria')}
          className="min-w-[44px] min-h-[44px] rounded-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] flex items-center justify-center ui-ease fk-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] shrink-0"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={handleSubmit} noValidate className="p-5 space-y-4 overflow-y-auto">
        {errorMsg && (
          <p
            id="quick-add-name-error"
            role="alert"
            className="rounded-[12px] bg-red-50 border border-red-200 px-3.5 py-2.5 text-[13px] font-medium text-red-900"
          >
            {errorMsg}
          </p>
        )}

        <label className="block space-y-1.5 min-w-0">
          <span className="block text-[13px] font-semibold text-[var(--text-primary)]">
            {t(locale, 'quickAdd.nameLabel')}
          </span>
          <input
            ref={nameInputRef}
            type="text"
            autoFocus
            value={name}
            aria-invalid={Boolean(errorMsg)}
            aria-describedby={errorMsg ? 'quick-add-name-error' : undefined}
            onChange={(e) => {
              setName(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            onBlur={() => applyHeuristicSuggestion(name)}
            placeholder={t(locale, 'quickAdd.namePlaceholder')}
            className={`${fieldClasses} ${
              errorMsg
                ? 'border-red-400 hover:border-red-500 focus:ring-red-500 focus:border-red-500'
                : ''
            }`}
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block space-y-1.5 min-w-0">
            <span className="block text-[13px] font-semibold text-[var(--text-primary)]">
              {t(locale, 'scan.colQty')}
            </span>
            <input
              type="number"
              step="any"
              min="0.01"
              value={quantityText}
              onChange={(e) => setQuantityText(e.target.value)}
              className={`${fieldClasses} tabular-nums`}
            />
          </label>
          <label className="block space-y-1.5 min-w-0">
            <span className="block text-[13px] font-semibold text-[var(--text-primary)]">
              {t(locale, 'detail.editUnit')}
            </span>
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value as GroceryUnit)}
              className={fieldClasses}
            >
              {VALID_UNITS.map((u) => (
                <option key={u} value={u}>
                  {getUnitLabel(u, locale)}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <span
              id="quick-add-location-label"
              className="block text-[13px] font-semibold text-[var(--text-primary)]"
            >
              {t(locale, 'detail.storageLocation')}
            </span>
            <div
              role="group"
              aria-labelledby="quick-add-location-label"
              className="grid grid-cols-3 gap-1 p-1 bg-[var(--bg-subtle)] rounded-[12px]"
            >
              {storageOptions.map((opt) => {
                const active = location === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleLocationChange(opt.value)}
                    className={`min-h-[44px] px-2.5 py-2 text-[13px] font-semibold rounded-[8px] ui-ease fk-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                      active
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {t(locale, opt.labelKey)}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="block space-y-1.5 min-w-0">
            <span className="block text-[13px] font-semibold text-[var(--text-primary)]">
              {t(locale, 'detail.editCategory')}
            </span>
            <select
              value={category}
              onChange={(e) => handleCategoryChange(e.target.value as FoodCategory)}
              className={fieldClasses}
            >
              {VALID_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {getCategoryLabel(c, locale)}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 items-end gap-3">
          <label className="block space-y-1.5 min-w-0 col-span-2 sm:col-span-1">
            <span className="block text-[13px] font-semibold text-[var(--text-primary)]">
              {t(locale, 'detail.editPurchaseDate')}
            </span>
            <input
              type="date"
              value={purchaseDate}
              onChange={(e) => setPurchaseDate(e.target.value)}
              className={`${fieldClasses} tabular-nums`}
            />
          </label>
          <label className="block space-y-1.5 min-w-0">
            <span className="block text-[13px] font-semibold text-[var(--text-primary)]">
              {t(locale, 'detail.editShelfLifeDays')}
            </span>
            <input
              type="number"
              min="1"
              max="1825"
              value={shelfLifeText}
              onChange={(e) => {
                setHasEditedClassification(true);
                setShelfLifeText(e.target.value);
              }}
              className={`${fieldClasses} tabular-nums`}
            />
          </label>
          <label className="block space-y-1.5 min-w-0">
            <span className="block text-[13px] font-semibold text-[var(--text-primary)]">
              {t(locale, 'quickAdd.priceOptional', { currency: defaultCurrency })}
            </span>
            <input
              type="number"
              step="any"
              min="0"
              value={priceText}
              onChange={(e) => setPriceText(e.target.value)}
              placeholder="0"
              className={`${fieldClasses} tabular-nums`}
            />
          </label>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 text-sm font-semibold rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] ui-ease fk-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            {t(locale, 'common.cancel')}
          </button>
          <button
            type="submit"
            className="min-h-[44px] px-4 py-2 text-sm font-semibold rounded-[10px] bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] inline-flex items-center gap-1.5 ui-ease fk-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-1"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            {t(locale, 'quickAdd.submitBtn')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
