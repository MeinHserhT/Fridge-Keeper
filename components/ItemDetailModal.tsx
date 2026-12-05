'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  MapPin,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Snowflake,
  Trash2,
  X,
} from 'lucide-react';
import type {
  FoodCategory,
  GroceryUnit,
  InventoryItem,
  ShelfZone,
  StorageLocation,
} from '@/lib/types';
import {
  assignShelfZone,
  computeMovedItemShelfLife,
  DEFAULT_CATEGORY_VISUALS,
  formatMoney,
  formatQuantityBadge,
  getDefaultTapUseAmount,
  getDisplayItemName,
  getItemAlertStatus,
  getQuickUseSteps,
  roundMoney,
  roundQty,
  VALID_CATEGORIES,
  VALID_SHELF_ZONES_BY_LOCATION,
  VALID_UNITS,
} from '@/lib/inventory-logic';
import {
  getCategoryLabel,
  getLanguageLabel,
  getShelfZoneLabel,
  getUnitLabel,
  t,
  type Locale,
} from '@/lib/i18n';
import FoodIllustration from './FoodIllustration';
import FeedbackPop, { type FeedbackPopData } from './FeedbackPop';
import Modal from './Modal';

export interface ItemEditPatch {
  originalName: string;
  englishName: string;
  vietnameseName?: string;
  quantity: number;
  initialQuantity: number;
  unit: GroceryUnit;
  category: FoodCategory;
  location: StorageLocation;
  shelfZone: ShelfZone;
  iconKey: InventoryItem['iconKey'];
  emoji: string;
  purchaseDate: string;
  shelfLifeDays: number;
  lineTotal: number;
  unitPrice: number;
}

interface ItemDetailModalProps {
  locale: Locale;
  item: InventoryItem;
  todayIso: string;
  iconStyle: 'illustrated' | 'emoji';
  shelfLifeOverrides?: Partial<Record<FoodCategory, number>>;
  feedback?: FeedbackPopData;
  onClose: () => void;
  onAdjustQuantity: (itemId: string, delta: number, unit?: GroceryUnit) => void;
  onMoveLocation: (itemId: string, location: StorageLocation, explicitZone?: ShelfZone) => void;
  onUpdateItem: (itemId: string, patch: ItemEditPatch) => void;
  onRestockFull: (itemId: string) => void;
  onDelete: (itemId: string) => void;
}

export default function ItemDetailModal({
  locale,
  item,
  todayIso,
  iconStyle,
  shelfLifeOverrides,
  feedback,
  onClose,
  onAdjustQuantity,
  onMoveLocation,
  onUpdateItem,
  onRestockFull,
  onDelete,
}: ItemDetailModalProps) {
  const alert = getItemAlertStatus(item, todayIso, shelfLifeOverrides);
  const packShort = t(locale, 'common.packShort');
  const quickSteps = getQuickUseSteps(item.unit, packShort);
  const stepUnit = getDefaultTapUseAmount(item);
  const displayName = getDisplayItemName(item, locale);
  const badgeOpts = {
    emptyLabel: t(locale, 'common.empty'),
    packLabel: packShort,
  };

  const compatibleUnits: GroceryUnit[] =
    item.unit === 'kg' || item.unit === 'g'
      ? ['g', 'kg']
      : item.unit === 'L' || item.unit === 'ml'
        ? ['ml', 'L']
        : [item.unit];

  const [customAmount, setCustomAmount] = useState<string>(
    item.unit === 'kg' ? '200' : item.unit === 'L' ? '250' : '1'
  );
  const [customUnit, setCustomUnit] = useState<GroceryUnit>(compatibleUnits[0]);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Inline edit state
  const [isEditing, setIsEditing] = useState(false);
  const [editOriginalName, setEditOriginalName] = useState(item.originalName);
  const [editEnglishName, setEditEnglishName] = useState(item.englishName);
  const [editVietnameseName, setEditVietnameseName] = useState(item.vietnameseName ?? '');
  const [editQtyText, setEditQtyText] = useState(String(item.quantity));
  const [editInitQtyText, setEditInitQtyText] = useState(String(item.initialQuantity));
  const [editUnit, setEditUnit] = useState<GroceryUnit>(item.unit);
  const [editCategory, setEditCategory] = useState<FoodCategory>(item.category);
  const [editLocation, setEditLocation] = useState<StorageLocation>(item.location);
  const [editPurchaseDate, setEditPurchaseDate] = useState(item.purchaseDate);
  const [editShelfLifeText, setEditShelfLifeText] = useState(String(item.shelfLifeDays));
  const [editLineTotalText, setEditLineTotalText] = useState(String(item.lineTotal));

  const openEditMode = () => {
    setEditOriginalName(item.originalName);
    setEditEnglishName(item.englishName);
    setEditVietnameseName(item.vietnameseName ?? '');
    setEditQtyText(String(item.quantity));
    setEditInitQtyText(String(item.initialQuantity));
    setEditUnit(item.unit);
    setEditCategory(item.category);
    setEditLocation(item.location);
    setEditPurchaseDate(item.purchaseDate);
    setEditShelfLifeText(String(item.shelfLifeDays));
    setEditLineTotalText(String(item.lineTotal));
    setConfirmDelete(false);
    setIsEditing(true);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanOrig = editOriginalName.trim() || editEnglishName.trim() || editVietnameseName.trim() || item.originalName;
    const cleanEng = editEnglishName.trim() || editVietnameseName.trim() || cleanOrig;
    const cleanVie = editVietnameseName.trim() || undefined;

    const parsedQty = Number.parseFloat(editQtyText);
    const quantity = roundQty(Number.isFinite(parsedQty) && parsedQty >= 0 ? parsedQty : item.quantity);
    const parsedInit = Number.parseFloat(editInitQtyText);
    const initialQuantity = roundQty(
      Math.max(
        0.01,
        Number.isFinite(parsedInit) && parsedInit > 0 ? parsedInit : item.initialQuantity,
        quantity
      )
    );
    const parsedTotal = Number.parseFloat(editLineTotalText);
    const lineTotal = roundMoney(
      Number.isFinite(parsedTotal) && parsedTotal >= 0 ? parsedTotal : item.lineTotal
    );
    const unitPrice = initialQuantity > 0 ? roundMoney(lineTotal / initialQuantity) : lineTotal;
    const parsedShelf = Number.parseInt(editShelfLifeText, 10);
    const shelfLifeDays = Math.max(
      1,
      Math.min(1825, Number.isFinite(parsedShelf) && parsedShelf >= 1 ? parsedShelf : item.shelfLifeDays)
    );
    const purchaseDate = /^\d{4}-\d{2}-\d{2}$/.test(editPurchaseDate)
      ? editPurchaseDate
      : item.purchaseDate;

    const categoryChanged = editCategory !== item.category;
    const locationChanged = editLocation !== item.location;
    const nextZone =
      locationChanged || categoryChanged
        ? assignShelfZone(editLocation, editCategory)
        : item.shelfZone;
    const visuals = categoryChanged ? DEFAULT_CATEGORY_VISUALS[editCategory] : null;

    onUpdateItem(item.id, {
      originalName: cleanOrig.slice(0, 120),
      englishName: cleanEng.slice(0, 120),
      vietnameseName: cleanVie ? cleanVie.slice(0, 120) : undefined,
      quantity,
      initialQuantity,
      unit: editUnit,
      category: editCategory,
      location: editLocation,
      shelfZone: nextZone,
      iconKey: visuals ? visuals.iconKey : item.iconKey,
      emoji: visuals ? visuals.emoji : item.emoji,
      purchaseDate,
      shelfLifeDays,
      lineTotal,
      unitPrice,
    });
    setIsEditing(false);
  };

  const validZones = VALID_SHELF_ZONES_BY_LOCATION[item.location];

  const handleCustomUse = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(customAmount);
    if (!Number.isFinite(num) || num <= 0) return;
    onAdjustQuantity(item.id, -num, customUnit);
  };

  const storageOptions = [
    { value: 'FRIDGE', labelKey: 'scan.storageFridge' },
    { value: 'FREEZER', labelKey: 'scan.storageFreezer' },
    { value: 'CABINET', labelKey: 'scan.storageCabinet' },
  ] as const satisfies readonly { value: StorageLocation; labelKey: 'scan.storageFridge' | 'scan.storageFreezer' | 'scan.storageCabinet' }[];

  const handleEditLocationSelect = (nextLoc: StorageLocation) => {
    const nextDays = computeMovedItemShelfLife(
      {
        location: editLocation,
        category: editCategory,
        shelfLifeDays: Number.parseInt(editShelfLifeText, 10) || item.shelfLifeDays,
        purchaseDate: editPurchaseDate,
      },
      nextLoc,
      todayIso
    );
    setEditLocation(nextLoc);
    setEditShelfLifeText(String(nextDays));
  };

  const progressScale = Math.max(0, Math.min(100, alert.percentRemaining)) / 100;

  return (
    <Modal
      ariaLabelledBy="item-detail-title"
      onClose={onClose}
      maxWidthClass="sm:max-w-lg"
      alignBottomOnMobile
    >
      {/* Top bar */}
      <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-[12px] bg-[var(--bg-subtle)] flex items-center justify-center shrink-0">
            <FoodIllustration
              iconKey={item.iconKey}
              emoji={item.emoji}
              mode={iconStyle}
              size={44}
            />
          </div>
          <div className="min-w-0">
            <h2
              id="item-detail-title"
              title={displayName}
              className="text-lg font-bold tracking-tight text-[var(--text-primary)] leading-snug truncate"
            >
              {displayName}
            </h2>
            <p className="text-[13px] text-[var(--text-secondary)] truncate mt-0.5">
              <span>{t(locale, 'detail.receiptLabel')} </span>
              <span className="font-medium text-[var(--text-primary)]">{item.originalName}</span>
              <span> · {getLanguageLabel(item.detectedLanguage, locale)}</span>
            </p>
            <p className="text-[13px] text-[var(--text-muted)] truncate mt-0.5">
              {getCategoryLabel(item.category, locale)}
              {item.storeName ? ` · ${item.storeName}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!isEditing && (
            <button
              type="button"
              onClick={openEditMode}
              aria-label={t(locale, 'detail.editItem')}
              className="min-h-[44px] px-3.5 py-2 rounded-[10px] text-[13px] font-semibold text-[var(--accent-ink)] bg-[var(--accent-soft)] hover:bg-teal-100 border border-[var(--accent-border)] inline-flex items-center gap-1.5 ui-ease fk-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-1"
            >
              <Pencil className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{t(locale, 'detail.editItem')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={t(locale, 'detail.closeAria')}
            className="min-w-[44px] min-h-[44px] rounded-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] flex items-center justify-center ui-ease fk-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Body */}
      {isEditing ? (
        <form onSubmit={handleSaveEdit} className="p-5 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1.5 min-w-0">
              <span className="block text-[13px] font-semibold text-[var(--text-primary)]">
                {t(locale, 'detail.editNameVi')}
              </span>
              <input
                type="text"
                value={editVietnameseName}
                onChange={(e) => setEditVietnameseName(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm text-[var(--text-primary)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] rounded-[10px] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:border-[var(--accent)] transition-[border-color,box-shadow] duration-150 ui-ease"
              />
            </label>
            <label className="block space-y-1.5 min-w-0">
              <span className="block text-[13px] font-semibold text-[var(--text-primary)]">
                {t(locale, 'detail.editNameEn')}
              </span>
              <input
                type="text"
                value={editEnglishName}
                onChange={(e) => setEditEnglishName(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm text-[var(--text-primary)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] rounded-[10px] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:border-[var(--accent)] transition-[border-color,box-shadow] duration-150 ui-ease"
              />
            </label>
          </div>

          <label className="block space-y-1.5 min-w-0">
            <span className="block text-[13px] font-semibold text-[var(--text-primary)]">
              {t(locale, 'detail.editOriginalName')}
            </span>
            <input
              type="text"
              value={editOriginalName}
              onChange={(e) => setEditOriginalName(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 text-sm text-[var(--text-primary)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] rounded-[10px] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:border-[var(--accent)] transition-[border-color,box-shadow] duration-150 ui-ease"
            />
          </label>

          <div className="grid grid-cols-2 sm:grid-cols-3 items-end gap-3">
            <label className="block space-y-1.5 min-w-0">
              <span className="block text-[13px] font-semibold text-[var(--text-primary)]">
                {t(locale, 'detail.editQuantity')}
              </span>
              <input
                type="number"
                step="any"
                min="0"
                value={editQtyText}
                onChange={(e) => setEditQtyText(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm tabular-nums text-[var(--text-primary)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] rounded-[10px] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:border-[var(--accent)] transition-[border-color,box-shadow] duration-150 ui-ease"
              />
            </label>
            <label className="block space-y-1.5 min-w-0">
              <span className="block text-[13px] font-semibold text-[var(--text-primary)]">
                {t(locale, 'detail.editInitialQuantity')}
              </span>
              <input
                type="number"
                step="any"
                min="0.01"
                value={editInitQtyText}
                onChange={(e) => setEditInitQtyText(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm tabular-nums text-[var(--text-primary)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] rounded-[10px] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:border-[var(--accent)] transition-[border-color,box-shadow] duration-150 ui-ease"
              />
            </label>
            <label className="block space-y-1.5 min-w-0 col-span-2 sm:col-span-1">
              <span className="block text-[13px] font-semibold text-[var(--text-primary)]">
                {t(locale, 'detail.editUnit')}
              </span>
              <select
                value={editUnit}
                onChange={(e) => setEditUnit(e.target.value as GroceryUnit)}
                className="w-full min-h-[44px] px-3 py-2 text-sm text-[var(--text-primary)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] rounded-[10px] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:border-[var(--accent)] transition-[border-color,box-shadow] duration-150 ui-ease"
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
                id="edit-item-location-label"
                className="block text-[13px] font-semibold text-[var(--text-primary)]"
              >
                {t(locale, 'detail.storageLocation')}
              </span>
              <div
                role="group"
                aria-labelledby="edit-item-location-label"
                className="grid grid-cols-3 gap-1 p-1 bg-[var(--bg-subtle)] rounded-[12px]"
              >
                {storageOptions.map((opt) => {
                  const active = editLocation === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleEditLocationSelect(opt.value)}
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
                value={editCategory}
                onChange={(e) => {
                  const nextCat = e.target.value as FoodCategory;
                  setEditCategory(nextCat);
                  if (editLocation !== 'FREEZER') {
                    setEditShelfLifeText(String(DEFAULT_CATEGORY_VISUALS[nextCat].shelfLifeDays));
                  }
                }}
                className="w-full min-h-[44px] px-3 py-2 text-sm text-[var(--text-primary)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] rounded-[10px] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:border-[var(--accent)] transition-[border-color,box-shadow] duration-150 ui-ease"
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
                value={editPurchaseDate}
                onChange={(e) => setEditPurchaseDate(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm tabular-nums text-[var(--text-primary)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] rounded-[10px] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:border-[var(--accent)] transition-[border-color,box-shadow] duration-150 ui-ease"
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
                value={editShelfLifeText}
                onChange={(e) => setEditShelfLifeText(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm tabular-nums text-[var(--text-primary)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] rounded-[10px] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:border-[var(--accent)] transition-[border-color,box-shadow] duration-150 ui-ease"
              />
            </label>
            <label className="block space-y-1.5 min-w-0">
              <span className="block text-[13px] font-semibold text-[var(--text-primary)]">
                {t(locale, 'detail.editLineTotal', { currency: item.currency })}
              </span>
              <input
                type="number"
                step="any"
                min="0"
                value={editLineTotalText}
                onChange={(e) => setEditLineTotalText(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm tabular-nums text-[var(--text-primary)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] rounded-[10px] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:border-[var(--accent)] transition-[border-color,box-shadow] duration-150 ui-ease"
              />
            </label>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="min-h-[44px] px-4 py-2 text-sm font-semibold rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] ui-ease fk-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              {t(locale, 'common.cancel')}
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-4 py-2 text-sm font-semibold rounded-[10px] bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] inline-flex items-center gap-1.5 ui-ease fk-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-1"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              {t(locale, 'detail.saveChanges')}
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="p-5 space-y-5 overflow-y-auto">
            {(alert.isDepleted || alert.isLowStock || alert.expiryStatus !== 'fresh') && (
              <div className="flex flex-wrap gap-3 text-[13px] font-medium">
                {alert.isDepleted && (
                  <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)]">
                    <AlertTriangle className="w-4 h-4 text-[var(--text-secondary)] shrink-0" aria-hidden="true" />
                    {t(locale, 'detail.outOfStockAlert')}
                  </span>
                )}
                {!alert.isDepleted && alert.isLowStock && (
                  <span className="inline-flex items-center gap-1.5 text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
                    {t(locale, 'detail.lowStockAlert', { pct: alert.percentRemaining })}
                  </span>
                )}
                {alert.expiryStatus === 'expired' && (
                  <span className="inline-flex items-center gap-1.5 text-red-700">
                    <Calendar className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
                    {t(locale, 'detail.expiredAlert', { days: Math.abs(alert.daysUntilExpiry) })}
                  </span>
                )}
                {alert.expiryStatus === 'soon' && (
                  <span className="inline-flex items-center gap-1.5 text-amber-900">
                    <Calendar className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
                    {t(locale, 'detail.useSoonAlert', {
                      days: alert.daysUntilExpiry,
                      shelfLife: alert.shelfLifeDays,
                    })}
                  </span>
                )}
              </div>
            )}

            {/* Stock & Pricing Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3 sm:gap-0 sm:divide-x sm:divide-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 rounded-[12px] p-4">
              <div className="min-w-0 sm:pr-4">
                <p className="text-[13px] text-[var(--text-secondary)]">{t(locale, 'detail.remaining')}</p>
                <div className="relative inline-block mt-0.5">
                  <p className="text-lg font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
                    {formatQuantityBadge(item.quantity, item.unit, badgeOpts)}
                  </p>
                  <FeedbackPop feedback={feedback} />
                </div>
                <p className="text-[13px] text-[var(--text-muted)] tabular-nums truncate">
                  {t(locale, 'detail.ofInitial', {
                    qty: formatQuantityBadge(item.initialQuantity, item.unit, badgeOpts),
                  })}
                </p>
              </div>
              <div className="min-w-0 sm:px-4">
                <p className="text-[13px] text-[var(--text-secondary)]">{t(locale, 'detail.pricePaid')}</p>
                <p className="text-lg font-bold tracking-tight text-[var(--text-primary)] tabular-nums mt-0.5 truncate">
                  {formatMoney(item.lineTotal, item.currency)}
                </p>
                <p className="text-[13px] text-[var(--text-muted)] tabular-nums truncate">
                  {formatMoney(item.unitPrice, item.currency)} / {getUnitLabel(item.unit, locale)}
                </p>
              </div>
              <div className="min-w-0 col-span-2 sm:col-span-1 pt-3 sm:pt-0 border-t sm:border-t-0 border-[var(--border-subtle)] sm:pl-4">
                <p className="text-[13px] text-[var(--text-secondary)]">{t(locale, 'detail.purchased')}</p>
                <p className="text-lg font-bold tracking-tight text-[var(--text-primary)] tabular-nums mt-0.5">
                  {alert.daysSincePurchase === 0
                    ? t(locale, 'common.today')
                    : t(locale, 'common.daysAgo', { days: alert.daysSincePurchase })}
                </p>
                <p className="text-[13px] text-[var(--text-muted)] tabular-nums">
                  {item.purchaseDate}
                </p>
              </div>
            </div>

            {/* Remaining Progress Bar */}
            <div>
              <div className="flex items-center justify-between text-[13px] text-[var(--text-secondary)] mb-1.5">
                <span>{t(locale, 'detail.stockLevel')}</span>
                <span className="tabular-nums font-semibold text-[var(--text-primary)]">
                  {alert.percentRemaining}%
                </span>
              </div>
              <div className="w-full h-2.5 bg-[var(--bg-subtle)] rounded-full overflow-hidden">
                <div
                  className={`h-full w-full rounded-full origin-left transition-[transform,background-color] duration-200 ui-ease ${
                    alert.isDepleted
                      ? 'bg-slate-300'
                      : alert.isLowStock
                        ? 'bg-amber-500'
                        : 'bg-[var(--accent)]'
                  }`}
                  style={{
                    transform: `scaleX(${progressScale})`,
                    transitionTimingFunction: 'var(--ease-out-smooth)',
                  }}
                />
              </div>
            </div>

            {/* Quick +/- Daily Usage */}
            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-semibold text-[var(--text-primary)]">
                  {t(locale, 'detail.quickDailyUse')}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onAdjustQuantity(item.id, -stepUnit.amount, stepUnit.unit)}
                    disabled={item.quantity <= 0}
                    aria-label={t(locale, 'detail.decreaseAria', {
                      name: displayName,
                      amount: stepUnit.amount,
                      unit: getUnitLabel(stepUnit.unit, locale),
                    })}
                    className="min-w-[44px] min-h-[44px] rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] disabled:opacity-40 flex items-center justify-center text-[var(--text-primary)] ui-ease fk-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  >
                    <Minus className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onAdjustQuantity(item.id, stepUnit.amount, stepUnit.unit)}
                    aria-label={t(locale, 'detail.increaseAria', {
                      name: displayName,
                      amount: stepUnit.amount,
                      unit: getUnitLabel(stepUnit.unit, locale),
                    })}
                    className="min-w-[44px] min-h-[44px] rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] hover:border-[var(--border-strong)] flex items-center justify-center text-[var(--text-primary)] ui-ease fk-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {quickSteps.map((step) => (
                  <button
                    key={step.label}
                    type="button"
                    disabled={item.quantity <= 0}
                    onClick={() => onAdjustQuantity(item.id, -step.amount, step.unit)}
                    className="px-3.5 py-2 min-h-[44px] text-[13px] font-semibold tabular-nums rounded-[10px] bg-[var(--accent-soft)] text-[var(--accent-ink)] border border-[var(--accent-border)] hover:bg-teal-100 disabled:opacity-40 ui-ease fk-press whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  >
                    {t(locale, 'detail.useAmount', { label: step.label.replace('-', '') })}
                  </button>
                ))}
                {(alert.isDepleted || alert.isLowStock || item.quantity < item.initialQuantity) && (
                  <button
                    type="button"
                    onClick={() => onRestockFull(item.id)}
                    className="px-3.5 py-2 min-h-[44px] text-[13px] font-semibold rounded-[10px] bg-slate-900 text-white hover:bg-slate-800 inline-flex items-center gap-1.5 ui-ease fk-press whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-1"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                    {t(locale, 'detail.restockFull')}
                  </button>
                )}
              </div>

              {/* Custom Partial Amount Form */}
              <form
                onSubmit={handleCustomUse}
                className="grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_7.5rem_auto] gap-2.5 items-end pt-1"
              >
                <div className="space-y-1 min-w-0">
                  <label
                    htmlFor="custom-use-amount"
                    className="block text-[13px] font-medium text-[var(--text-secondary)] truncate"
                  >
                    {t(locale, 'detail.customAmountLabel')}
                  </label>
                  <input
                    id="custom-use-amount"
                    type="number"
                    step="any"
                    min="0.01"
                    value={customAmount}
                    onChange={(e) => setCustomAmount(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm tabular-nums text-[var(--text-primary)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] rounded-[10px] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:border-[var(--accent)] transition-[border-color,box-shadow] duration-150 ui-ease"
                  />
                </div>
                <div className="space-y-1 min-w-[6.5rem]">
                  <label
                    htmlFor="custom-use-unit"
                    className="block text-[13px] font-medium text-[var(--text-secondary)]"
                  >
                    {t(locale, 'detail.unitLabel')}
                  </label>
                  <select
                    id="custom-use-unit"
                    value={customUnit}
                    onChange={(e) => setCustomUnit(e.target.value as GroceryUnit)}
                    className="w-full min-h-[44px] px-2.5 py-2 text-sm text-[var(--text-primary)] bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] rounded-[10px] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:border-[var(--accent)] transition-[border-color,box-shadow] duration-150 ui-ease"
                  >
                    {compatibleUnits.map((u) => (
                      <option key={u} value={u}>
                        {getUnitLabel(u, locale)}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={item.quantity <= 0}
                  className="col-span-2 sm:col-span-1 w-full min-h-[44px] px-4 py-2 text-sm font-semibold rounded-[10px] bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] disabled:opacity-40 ui-ease fk-press whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-1"
                >
                  {t(locale, 'detail.logPartialUse')}
                </button>
              </form>
            </div>

            {/* Storage Location & Specific Shelf Zone Mover (I10: keyboard & touch accessible) */}
            <div className="space-y-3 pt-4 border-t border-[var(--border-subtle)]">
              <div className="space-y-2">
                <span
                  id="item-location-label"
                  className="text-sm font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5"
                >
                  <MapPin className="w-4 h-4 text-[var(--text-secondary)]" aria-hidden="true" />
                  {t(locale, 'detail.storageLocation')}
                </span>
                <div
                  role="group"
                  aria-labelledby="item-location-label"
                  className="grid grid-cols-3 gap-1 p-1 bg-[var(--bg-subtle)] rounded-[12px]"
                >
                  {storageOptions.map((opt) => {
                    const active = item.location === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onMoveLocation(item.id, opt.value)}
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

              {item.location === 'FREEZER' && (
                <p className="text-[13px] text-sky-900 bg-sky-50 rounded-[10px] px-3.5 py-2.5 flex items-start gap-2 w-full">
                  <Snowflake className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{t(locale, 'detail.freezerShelfLifeNote')}</span>
                </p>
              )}

              {validZones.length > 1 && (
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <label
                    htmlFor="item-shelf-zone-select"
                    className="text-sm font-medium text-[var(--text-primary)]"
                  >
                    {t(locale, 'detail.shelfZone')}
                  </label>
                  <select
                    id="item-shelf-zone-select"
                    value={item.shelfZone}
                    onChange={(e) =>
                      onMoveLocation(item.id, item.location, e.target.value as ShelfZone)
                    }
                    className="w-full sm:w-auto sm:max-w-[240px] min-h-[44px] px-3 py-2 text-sm font-medium border border-[var(--border-subtle)] hover:border-[var(--border-strong)] rounded-[10px] bg-[var(--bg-surface)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:border-[var(--accent)] transition-[border-color,box-shadow] duration-150 ui-ease"
                  >
                    {validZones.map((zone) => (
                      <option key={zone} value={zone}>
                        {getShelfZoneLabel(zone, locale)}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 px-5 py-3.5 bg-[var(--bg-subtle)]/60 border-t border-[var(--border-subtle)]">
            {confirmDelete ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[13px] font-medium text-red-700">
                  {t(locale, 'detail.removeConfirmPrompt')}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onDelete(item.id);
                    onClose();
                  }}
                  className="min-h-[44px] px-3.5 py-2 text-[13px] font-semibold rounded-[10px] bg-red-600 text-white hover:bg-red-700 ui-ease fk-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-1"
                >
                  {t(locale, 'detail.confirmRemove')}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-[44px] px-3.5 py-2 text-[13px] font-semibold rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] ui-ease fk-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  {t(locale, 'common.cancel')}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="min-h-[44px] px-3 py-2 text-[13px] font-semibold text-red-700 hover:bg-red-50 rounded-[10px] inline-flex items-center gap-1.5 ui-ease fk-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                {t(locale, 'detail.removeItem')}
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 text-sm font-semibold rounded-[10px] bg-slate-900 text-white hover:bg-slate-800 ui-ease fk-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-1"
            >
              {t(locale, 'detail.done')}
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
