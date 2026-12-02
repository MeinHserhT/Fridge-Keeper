'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import type { FoodCategory, GroceryUnit, InventoryItem, StorageLocation } from '@/lib/types';
import {
  CATEGORY_LABELS,
  formatMoney,
  formatQuantityBadge,
  getDefaultTapUseAmount,
  getItemAlertStatus,
  getQuickUseSteps,
  LANGUAGE_LABELS,
} from '@/lib/inventory-logic';
import FoodIllustration from './FoodIllustration';
import FeedbackPop, { type FeedbackPopData } from './FeedbackPop';

interface ItemDetailModalProps {
  item: InventoryItem;
  todayIso: string;
  iconStyle: 'illustrated' | 'emoji';
  shelfLifeOverrides?: Partial<Record<FoodCategory, number>>;
  feedback?: FeedbackPopData;
  onClose: () => void;
  onAdjustQuantity: (itemId: string, delta: number, unit?: GroceryUnit) => void;
  onMoveLocation: (itemId: string, location: StorageLocation) => void;
  onRestockFull: (itemId: string) => void;
  onDelete: (itemId: string) => void;
}

export default function ItemDetailModal({
  item,
  todayIso,
  iconStyle,
  shelfLifeOverrides,
  feedback,
  onClose,
  onAdjustQuantity,
  onMoveLocation,
  onRestockFull,
  onDelete,
}: ItemDetailModalProps) {
  const alert = getItemAlertStatus(item, todayIso, shelfLifeOverrides);
  const quickSteps = getQuickUseSteps(item.unit);
  const stepUnit = getDefaultTapUseAmount(item);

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

  const isTranslated =
    item.originalName.trim().toLowerCase() !== item.englishName.trim().toLowerCase();

  const handleCustomUse = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(customAmount);
    if (!Number.isFinite(num) || num <= 0) return;
    onAdjustQuantity(item.id, -num, customUnit);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="item-detail-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Top bar */}
        <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-4 border-b border-slate-100">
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
                {item.englishName}
              </h2>
              {isTranslated && (
                <p className="text-sm text-slate-500 truncate">
                  {item.originalName}{' '}
                  <span className="text-slate-400">
                    · {LANGUAGE_LABELS[item.detectedLanguage] ?? item.detectedLanguage.toUpperCase()}
                  </span>
                </p>
              )}
              <p className="text-xs text-slate-500 mt-1">
                {CATEGORY_LABELS[item.category]}
                {item.storeName ? ` · ${item.storeName}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close item details"
            className="min-w-[40px] min-h-[40px] rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5 overflow-y-auto">
          {/* Status alerts (never color-only) */}
          {(alert.isDepleted || alert.isLowStock || alert.expiryStatus !== 'fresh') && (
            <div className="flex flex-wrap gap-3 text-xs font-medium">
              {alert.isDepleted && (
                <span className="inline-flex items-center gap-1.5 text-slate-700">
                  <AlertTriangle className="w-4 h-4 text-slate-500" />
                  Out of stock — added to Shopping List
                </span>
              )}
              {!alert.isDepleted && alert.isLowStock && (
                <span className="inline-flex items-center gap-1.5 text-amber-800">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  Low stock ({alert.percentRemaining}% left)
                </span>
              )}
              {alert.expiryStatus === 'expired' && (
                <span className="inline-flex items-center gap-1.5 text-red-700">
                  <Calendar className="w-4 h-4 text-red-600" />
                  Past estimated shelf life ({Math.abs(alert.daysUntilExpiry)}d ago)
                </span>
              )}
              {alert.expiryStatus === 'soon' && (
                <span className="inline-flex items-center gap-1.5 text-amber-800">
                  <Calendar className="w-4 h-4 text-amber-600" />
                  Use soon — ~{alert.daysUntilExpiry}d left (est. {alert.shelfLifeDays}d shelf life)
                </span>
              )}
            </div>
          )}

          {/* Stock & Pricing Metrics */}
          <div className="grid grid-cols-3 gap-3 bg-slate-50 rounded-xl p-3.5 border border-slate-100">
            <div>
              <p className="text-xs text-slate-500">Remaining</p>
              <div className="relative inline-block mt-0.5">
                <p className="text-base font-bold text-slate-900 font-mono tabular-nums">
                  {formatQuantityBadge(item.quantity, item.unit)}
                </p>
                <FeedbackPop feedback={feedback} />
              </div>
              <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                of {formatQuantityBadge(item.initialQuantity, item.unit)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Price Paid</p>
              <p className="text-base font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                {formatMoney(item.lineTotal, item.currency)}
              </p>
              <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                {formatMoney(item.unitPrice, item.currency)} / {item.unit}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Purchased</p>
              <p className="text-base font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                {alert.daysSincePurchase === 0 ? 'Today' : `${alert.daysSincePurchase}d ago`}
              </p>
              <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                {item.purchaseDate}
              </p>
            </div>
          </div>

          {/* Remaining Progress Bar */}
          <div>
            <div className="flex items-center justify-between text-xs text-slate-600 mb-1.5">
              <span>Stock level</span>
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
              <span className="text-sm font-semibold text-slate-900">Quick Daily Use</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onAdjustQuantity(item.id, -stepUnit.amount, stepUnit.unit)}
                  disabled={item.quantity <= 0}
                  aria-label={`Decrease ${item.englishName} by ${stepUnit.amount} ${stepUnit.unit}`}
                  className="min-w-[40px] min-h-[40px] rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 flex items-center justify-center text-slate-800 transition-colors"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onAdjustQuantity(item.id, stepUnit.amount, stepUnit.unit)}
                  aria-label={`Increase ${item.englishName} by ${stepUnit.amount} ${stepUnit.unit}`}
                  className="min-w-[40px] min-h-[40px] rounded-lg border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-800 transition-colors"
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
                  className="px-3.5 py-2 min-h-[40px] text-xs font-semibold font-mono tabular-nums rounded-lg bg-teal-50 text-teal-900 border border-teal-200 hover:bg-teal-100 disabled:opacity-40 transition-colors whitespace-nowrap"
                >
                  Use {step.label.replace('-', '')}
                </button>
              ))}
              {alert.isDepleted && (
                <button
                  type="button"
                  onClick={() => onRestockFull(item.id)}
                  className="px-3.5 py-2 min-h-[40px] text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Restock full
                </button>
              )}
            </div>

            {/* Custom Partial Amount Form */}
            <form onSubmit={handleCustomUse} className="flex items-center gap-2 pt-1">
              <label htmlFor="custom-use-amount" className="sr-only">
                Custom amount to use
              </label>
              <input
                id="custom-use-amount"
                type="number"
                step="any"
                min="0.01"
                value={customAmount}
                onChange={(e) => setCustomAmount(e.target.value)}
                className="w-24 min-h-[40px] px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
              <label htmlFor="custom-use-unit" className="sr-only">
                Unit
              </label>
              <select
                id="custom-use-unit"
                value={customUnit}
                onChange={(e) => setCustomUnit(e.target.value as GroceryUnit)}
                className="min-h-[40px] px-2.5 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                {compatibleUnits.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={item.quantity <= 0}
                className="flex-1 min-h-[40px] px-4 py-2 text-sm font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-40 transition-colors whitespace-nowrap"
              >
                Log Partial Use
              </button>
            </form>
          </div>

          {/* Storage Location Mover */}
          <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100">
            <label
              htmlFor="item-location-select"
              className="text-sm font-medium text-slate-700 inline-flex items-center gap-1.5"
            >
              <MapPin className="w-4 h-4 text-slate-400" />
              Storage Location
            </label>
            <select
              id="item-location-select"
              value={item.location}
              onChange={(e) => onMoveLocation(item.id, e.target.value as StorageLocation)}
              className="min-h-[40px] px-3 py-2 text-sm font-medium border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
            >
              <option value="FRIDGE">Fridge</option>
              <option value="FREEZER">Freezer (Top)</option>
              <option value="CABINET">Wooden Cabinet</option>
            </select>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 bg-slate-50 border-t border-slate-100">
          {confirmDelete ? (
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-red-700">Remove this item?</span>
              <button
                type="button"
                onClick={() => {
                  onDelete(item.id);
                  onClose();
                }}
                className="min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors"
              >
                Confirm remove
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="min-h-[40px] px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 transition-colors"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="min-h-[40px] px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 rounded-lg inline-flex items-center gap-1.5 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              Remove item
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200/70 rounded-lg transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
