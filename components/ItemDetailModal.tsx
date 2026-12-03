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

  return (
    <Modal
      ariaLabelledBy="item-detail-title"
      onClose={onClose}
      maxWidthClass="sm:max-w-lg"
      alignBottomOnMobile
    >
      {/* Top bar */}
      <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-16 h-16 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0">
            <FoodIllustration
              iconKey={item.iconKey}
              emoji={item.emoji}
              mode={iconStyle}
              size={48}
            />
          </div>
          <div className="min-w-0">
            <h2
              id="item-detail-title"
              className="text-lg font-bold text-slate-900 leading-snug truncate"
            >
              {displayName}
            </h2>
            <p className="text-xs text-slate-600 truncate mt-0.5">
              <span className="font-medium text-slate-600">
                {t(locale, 'detail.receiptLabel')}{' '}
              </span>
              <span className="font-mono">{item.originalName}</span>
              <span className="text-slate-600">
                {' '}
                · {getLanguageLabel(item.detectedLanguage, locale)}
              </span>
            </p>
            <p className="text-xs text-slate-600 mt-1">
              {getCategoryLabel(item.category, locale)}
              {item.storeName ? ` · ${item.storeName}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {!isEditing && (
            <button
              type="button"
              onClick={openEditMode}
              aria-label={t(locale, 'detail.editItem')}
              className="min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 inline-flex items-center gap-1.5 transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{t(locale, 'detail.editItem')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={t(locale, 'detail.closeAria')}
            className="min-w-[44px] min-h-[44px] rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Body */}
      {isEditing ? (
        <form onSubmit={handleSaveEdit} className="p-5 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">
                {t(locale, 'detail.editNameVi')}
              </span>
              <input
                type="text"
                value={editVietnameseName}
                onChange={(e) => setEditVietnameseName(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">
                {t(locale, 'detail.editNameEn')}
              </span>
              <input
                type="text"
                value={editEnglishName}
                onChange={(e) => setEditEnglishName(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700">
              {t(locale, 'detail.editOriginalName')}
            </span>
            <input
              type="text"
              value={editOriginalName}
              onChange={(e) => setEditOriginalName(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </label>

          <div className="grid grid-cols-3 gap-2.5">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">
                {t(locale, 'detail.editQuantity')}
              </span>
              <input
                type="number"
                step="any"
                min="0"
                value={editQtyText}
                onChange={(e) => setEditQtyText(e.target.value)}
                className="w-full min-h-[44px] px-2.5 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">
                {t(locale, 'detail.editInitialQuantity')}
              </span>
              <input
                type="number"
                step="any"
                min="0.01"
                value={editInitQtyText}
                onChange={(e) => setEditInitQtyText(e.target.value)}
                className="w-full min-h-[44px] px-2.5 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">
                {t(locale, 'detail.editUnit')}
              </span>
              <select
                value={editUnit}
                onChange={(e) => setEditUnit(e.target.value as GroceryUnit)}
                className="w-full min-h-[44px] px-2.5 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                {VALID_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {getUnitLabel(u, locale)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">
                {t(locale, 'detail.storageLocation')}
              </span>
              <select
                value={editLocation}
                onChange={(e) => {
                  const nextLoc = e.target.value as StorageLocation;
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
                }}
                className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                <option value="FRIDGE">{t(locale, 'detail.locFridge')}</option>
                <option value="FREEZER">{t(locale, 'detail.locFreezer')}</option>
                <option value="CABINET">{t(locale, 'detail.locCabinet')}</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">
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
                className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                {VALID_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {getCategoryLabel(c, locale)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">
                {t(locale, 'detail.editPurchaseDate')}
              </span>
              <input
                type="date"
                value={editPurchaseDate}
                onChange={(e) => setEditPurchaseDate(e.target.value)}
                className="w-full min-h-[44px] px-2 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">
                {t(locale, 'detail.editShelfLifeDays')}
              </span>
              <input
                type="number"
                min="1"
                max="1825"
                value={editShelfLifeText}
                onChange={(e) => setEditShelfLifeText(e.target.value)}
                className="w-full min-h-[44px] px-2.5 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">
                {t(locale, 'detail.editLineTotal', { currency: item.currency })}
              </span>
              <input
                type="number"
                step="any"
                min="0"
                value={editLineTotalText}
                onChange={(e) => setEditLineTotalText(e.target.value)}
                className="w-full min-h-[44px] px-2.5 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="min-h-[44px] px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors"
            >
              {t(locale, 'common.cancel')}
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 inline-flex items-center gap-1.5 transition-colors"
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
              <div className="flex flex-wrap gap-3 text-xs font-medium">
                {alert.isDepleted && (
                  <span className="inline-flex items-center gap-1.5 text-slate-700">
                    <AlertTriangle className="w-4 h-4 text-slate-600" aria-hidden="true" />
                    {t(locale, 'detail.outOfStockAlert')}
                  </span>
                )}
                {!alert.isDepleted && alert.isLowStock && (
                  <span className="inline-flex items-center gap-1.5 text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-700" aria-hidden="true" />
                    {t(locale, 'detail.lowStockAlert', { pct: alert.percentRemaining })}
                  </span>
                )}
                {alert.expiryStatus === 'expired' && (
                  <span className="inline-flex items-center gap-1.5 text-red-700">
                    <Calendar className="w-4 h-4 text-red-600" aria-hidden="true" />
                    {t(locale, 'detail.expiredAlert', { days: Math.abs(alert.daysUntilExpiry) })}
                  </span>
                )}
                {alert.expiryStatus === 'soon' && (
                  <span className="inline-flex items-center gap-1.5 text-amber-900">
                    <Calendar className="w-4 h-4 text-amber-700" aria-hidden="true" />
                    {t(locale, 'detail.useSoonAlert', {
                      days: alert.daysUntilExpiry,
                      shelfLife: alert.shelfLifeDays,
                    })}
                  </span>
                )}
              </div>
            )}

            {/* Stock & Pricing Metrics */}
            <div className="grid grid-cols-3 gap-3 bg-slate-50 rounded-xl p-3.5 border border-slate-100">
              <div>
                <p className="text-xs text-slate-600">{t(locale, 'detail.remaining')}</p>
                <div className="relative inline-block mt-0.5">
                  <p className="text-base font-bold text-slate-900 font-mono tabular-nums">
                    {formatQuantityBadge(item.quantity, item.unit, badgeOpts)}
                  </p>
                  <FeedbackPop feedback={feedback} />
                </div>
                <p className="text-[11px] text-slate-600 font-mono tabular-nums">
                  {t(locale, 'detail.ofInitial', {
                    qty: formatQuantityBadge(item.initialQuantity, item.unit, badgeOpts),
                  })}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-600">{t(locale, 'detail.pricePaid')}</p>
                <p className="text-base font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                  {formatMoney(item.lineTotal, item.currency)}
                </p>
                <p className="text-[11px] text-slate-600 font-mono tabular-nums">
                  {formatMoney(item.unitPrice, item.currency)} / {getUnitLabel(item.unit, locale)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-600">{t(locale, 'detail.purchased')}</p>
                <p className="text-base font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                  {alert.daysSincePurchase === 0
                    ? t(locale, 'common.today')
                    : t(locale, 'common.daysAgo', { days: alert.daysSincePurchase })}
                </p>
                <p className="text-[11px] text-slate-600 font-mono tabular-nums">
                  {item.purchaseDate}
                </p>
              </div>
            </div>

            {/* Remaining Progress Bar */}
            <div>
              <div className="flex items-center justify-between text-xs text-slate-600 mb-1.5">
                <span>{t(locale, 'detail.stockLevel')}</span>
                <span className="font-mono tabular-nums font-medium">{alert.percentRemaining}%</span>
              </div>
              <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-200 ${
                    alert.isDepleted
                      ? 'bg-slate-300'
                      : alert.isLowStock
                        ? 'bg-amber-500'
                        : 'bg-teal-600'
                  }`}
                  style={{ width: `${alert.percentRemaining}%` }}
                />
              </div>
            </div>

            {/* Quick +/- Daily Usage */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900">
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
                    className="min-w-[44px] min-h-[44px] rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 flex items-center justify-center text-slate-800 transition-colors"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onAdjustQuantity(item.id, stepUnit.amount, stepUnit.unit)}
                    aria-label={t(locale, 'detail.increaseAria', {
                      name: displayName,
                      amount: stepUnit.amount,
                      unit: getUnitLabel(stepUnit.unit, locale),
                    })}
                    className="min-w-[44px] min-h-[44px] rounded-lg border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-800 transition-colors"
                  >
                    <Plus className="w-4 h-4" />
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
                    className="px-3.5 py-2 min-h-[44px] text-xs font-semibold font-mono tabular-nums rounded-lg bg-teal-50 text-teal-900 border border-teal-200 hover:bg-teal-100 disabled:opacity-40 transition-colors whitespace-nowrap"
                  >
                    {t(locale, 'detail.useAmount', { label: step.label.replace('-', '') })}
                  </button>
                ))}
                {(alert.isDepleted || alert.isLowStock || item.quantity < item.initialQuantity) && (
                  <button
                    type="button"
                    onClick={() => onRestockFull(item.id)}
                    className="px-3.5 py-2 min-h-[44px] text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {t(locale, 'detail.restockFull')}
                  </button>
                )}
              </div>

              {/* Custom Partial Amount Form */}
              <form onSubmit={handleCustomUse} className="flex items-center gap-2 pt-1">
                <label htmlFor="custom-use-amount" className="sr-only">
                  {t(locale, 'detail.customAmountLabel')}
                </label>
                <input
                  id="custom-use-amount"
                  type="number"
                  step="any"
                  min="0.01"
                  value={customAmount}
                  onChange={(e) => setCustomAmount(e.target.value)}
                  className="w-24 min-h-[44px] px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
                <label htmlFor="custom-use-unit" className="sr-only">
                  {t(locale, 'detail.unitLabel')}
                </label>
                <select
                  id="custom-use-unit"
                  value={customUnit}
                  onChange={(e) => setCustomUnit(e.target.value as GroceryUnit)}
                  className="min-h-[44px] px-2.5 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                  {compatibleUnits.map((u) => (
                    <option key={u} value={u}>
                      {getUnitLabel(u, locale)}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={item.quantity <= 0}
                  className="flex-1 min-h-[44px] px-4 py-2 text-sm font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-40 transition-colors whitespace-nowrap"
                >
                  {t(locale, 'detail.logPartialUse')}
                </button>
              </form>
            </div>

            {/* Storage Location & Specific Shelf Zone Mover (I10: keyboard & touch accessible) */}
            <div className="space-y-2.5 pt-3 border-t border-slate-100">
              <div className="flex items-center justify-between gap-3">
                <label
                  htmlFor="item-location-select"
                  className="text-sm font-medium text-slate-700 inline-flex items-center gap-1.5"
                >
                  <MapPin className="w-4 h-4 text-slate-600" aria-hidden="true" />
                  {t(locale, 'detail.storageLocation')}
                </label>
                <select
                  id="item-location-select"
                  value={item.location}
                  onChange={(e) => onMoveLocation(item.id, e.target.value as StorageLocation)}
                  className="min-h-[44px] px-3 py-2 text-sm font-medium border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                  <option value="FRIDGE">{t(locale, 'detail.locFridge')}</option>
                  <option value="FREEZER">{t(locale, 'detail.locFreezer')}</option>
                  <option value="CABINET">{t(locale, 'detail.locCabinet')}</option>
                </select>
              </div>

              {item.location === 'FREEZER' && (
                <p className="text-xs text-sky-900 bg-sky-50 border border-sky-200 rounded-lg px-3 py-2 inline-flex items-center gap-1.5 w-full">
                  <Snowflake className="w-3.5 h-3.5 text-sky-700 shrink-0" aria-hidden="true" />
                  <span>{t(locale, 'detail.freezerShelfLifeNote')}</span>
                </p>
              )}

              {validZones.length > 1 && (
                <div className="flex items-center justify-between gap-3">
                  <label
                    htmlFor="item-shelf-zone-select"
                    className="text-sm font-medium text-slate-700"
                  >
                    {t(locale, 'detail.shelfZone')}
                  </label>
                  <select
                    id="item-shelf-zone-select"
                    value={item.shelfZone}
                    onChange={(e) =>
                      onMoveLocation(item.id, item.location, e.target.value as ShelfZone)
                    }
                    className="min-h-[44px] px-3 py-2 text-sm font-medium border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500 max-w-[240px]"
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
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 bg-slate-50 border-t border-slate-100">
            {confirmDelete ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-red-700">
                  {t(locale, 'detail.removeConfirmPrompt')}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onDelete(item.id);
                    onClose();
                  }}
                  className="min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors"
                >
                  {t(locale, 'detail.confirmRemove')}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  {t(locale, 'common.cancel')}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="min-h-[44px] px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 rounded-lg inline-flex items-center gap-1.5 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {t(locale, 'detail.removeItem')}
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors"
            >
              {t(locale, 'detail.done')}
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
