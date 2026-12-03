'use client';

import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { AlertTriangle, Clock, Hand, Snowflake } from 'lucide-react';
import type { FoodCategory, InventoryItem, ShelfZone, StorageLocation } from '@/lib/types';
import {
  formatMoney,
  formatQuantityBadge,
  getDisplayItemName,
  getItemAlertStatus,
} from '@/lib/inventory-logic';
import { t, type Locale } from '@/lib/i18n';
import FoodIllustration from './FoodIllustration';
import FeedbackPop, { type FeedbackPopData } from './FeedbackPop';

interface VisualKitchenProps {
  locale: Locale;
  items: InventoryItem[];
  todayIso: string;
  iconStyle: 'illustrated' | 'emoji';
  useTodayMode: boolean;
  newlyAddedIds: string[];
  recentFeedback: Record<string, FeedbackPopData>;
  mobilePane: 'all' | 'fridge' | 'cabinet';
  shelfLifeOverrides?: Partial<Record<FoodCategory, number>>;
  onSelectItem: (item: InventoryItem) => void;
  onQuickUseTap: (item: InventoryItem) => void;
  onDropMoveItem: (itemId: string, location: StorageLocation, targetZone?: ShelfZone) => void;
}

export default function VisualKitchen({
  locale,
  items,
  todayIso,
  iconStyle,
  useTodayMode,
  newlyAddedIds,
  recentFeedback,
  mobilePane,
  shelfLifeOverrides,
  onSelectItem,
  onQuickUseTap,
  onDropMoveItem,
}: VisualKitchenProps) {
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverZone, setDragOverZone] = useState<string | null>(null);

  const badgeOpts = {
    emptyLabel: t(locale, 'common.empty'),
    packLabel: t(locale, 'common.packShort'),
  };

  const newlyAddedSet = useMemo(() => new Set(newlyAddedIds), [newlyAddedIds]);

  const { itemsByZone, fridgeCount, cabinetCount } = useMemo(() => {
    const grouped: Record<ShelfZone, InventoryItem[]> = {
      freezer: [],
      fridge_top: [],
      fridge_mid: [],
      fridge_crisper: [],
      fridge_door: [],
      cabinet_top: [],
      cabinet_mid: [],
      cabinet_bottom: [],
    };
    let fridge = 0;
    let cabinet = 0;
    for (const item of items) {
      if (item.location === 'FRIDGE' || item.location === 'FREEZER') {
        fridge += 1;
      } else {
        cabinet += 1;
      }
      if (grouped[item.shelfZone]) {
        grouped[item.shelfZone].push(item);
      } else {
        grouped.cabinet_bottom.push(item);
      }
    }
    return { itemsByZone: grouped, fridgeCount: fridge, cabinetCount: cabinet };
  }, [items]);

  // Split door items cleanly across 3 door racks without overlapping
  const doorItems = itemsByZone.fridge_door;
  const doorRack1 = doorItems.filter((_, idx) => idx % 3 === 0);
  const doorRack2 = doorItems.filter((_, idx) => idx % 3 === 1);
  const doorRack3 = doorItems.filter((_, idx) => idx % 3 === 2);

  const handleDragStart = (e: React.DragEvent<HTMLDivElement>, itemId: string) => {
    setDraggedId(itemId);
    e.dataTransfer.setData('text/plain', itemId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOverZone = (e: React.DragEvent<HTMLDivElement>, zoneKey: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverZone !== zoneKey) setDragOverZone(zoneKey);
  };

  const handleDragLeaveZone = (e: React.DragEvent<HTMLDivElement>, zoneKey: string) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setDragOverZone((prev) => (prev === zoneKey ? null : prev));
  };

  const handleDropZone = (
    e: React.DragEvent<HTMLDivElement>,
    location: StorageLocation,
    shelfZone: ShelfZone
  ) => {
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain') || draggedId;
    setDraggedId(null);
    setDragOverZone(null);
    if (id) {
      onDropMoveItem(id, location, shelfZone);
    }
  };

  const renderShelfTile = (item: InventoryItem, compact = false) => {
    const alert = getItemAlertStatus(item, todayIso, shelfLifeOverrides);
    const isNew = newlyAddedSet.has(item.id);
    const feedback = recentFeedback[item.id];
    const displayName = getDisplayItemName(item, locale);
    const badgeText = formatQuantityBadge(item.quantity, item.unit, badgeOpts);
    const isTranslated =
      item.originalName.trim().toLowerCase() !== displayName.trim().toLowerCase();
    const openTooltipBelow = item.shelfZone === 'freezer';
    const alignTooltipRight = item.location === 'CABINET' || item.shelfZone === 'fridge_door';

    return (
      <motion.div
        key={item.id}
        layout
        layoutDependency={`${mobilePane}:${item.id}:${item.shelfZone}`}
        initial={isNew ? { opacity: 0, y: -26, scale: 0.78 } : false}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 360, damping: 24 }}
        className="relative group"
      >
        <div
          draggable
          onDragStart={(e) => handleDragStart(e, item.id)}
          onDragEnd={() => {
            setDraggedId(null);
            setDragOverZone(null);
          }}
        >
          <button
            type="button"
            onClick={() => (useTodayMode ? onQuickUseTap(item) : onSelectItem(item))}
            aria-label={t(locale, useTodayMode ? 'vk.tileAriaUse' : 'vk.tileAriaDetail', {
              name: displayName,
              qty: badgeText,
            })}
            className={`relative flex flex-col items-center justify-end rounded-xl transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 select-none ${
              compact
                ? 'w-[84px] min-h-[84px] px-1 pt-4 pb-1.5'
                : 'w-[96px] min-h-[96px] px-1.5 pt-4 pb-1.5'
            } ${
              alert.isDepleted
                ? 'opacity-55 grayscale hover:opacity-80 bg-white/60'
                : useTodayMode
                  ? 'hover:-translate-y-1 active:scale-95 hover:bg-teal-50/90 ring-1 ring-teal-500/30 bg-white/80'
                  : 'hover:-translate-y-1 hover:bg-white/90 bg-white/60'
            } ${isNew ? 'ring-2 ring-teal-500 shadow-md bg-teal-50/80' : ''}`}
          >
            {/* Quantity Badge */}
            <span
              className={`absolute top-1 right-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold font-mono tabular-nums leading-none border ${
                alert.isDepleted
                  ? 'bg-slate-200 text-slate-700 border-slate-300'
                  : alert.isLowStock
                    ? 'bg-amber-100 text-amber-900 border-amber-300'
                    : 'bg-slate-900 text-white border-slate-900'
              }`}
            >
              {badgeText}
            </span>

            {/* Expiry Warning Indicator (WCAG AA: white on red-600 4.83:1, slate-900 on amber-400 10.69:1) */}
            {!alert.isDepleted && alert.expiryStatus !== 'fresh' && (
              <span
                title={
                  alert.expiryStatus === 'expired'
                    ? t(locale, 'vk.pastShelfLifeTitle')
                    : t(locale, 'vk.estDaysLeftTitle', { days: alert.daysUntilExpiry })
                }
                className={`absolute top-1 left-1 w-4 h-4 rounded-full flex items-center justify-center ${
                  alert.expiryStatus === 'expired'
                    ? 'bg-red-600 text-white'
                    : 'bg-amber-400 text-slate-900'
                }`}
              >
                {alert.expiryStatus === 'expired' ? (
                  <AlertTriangle className="w-2.5 h-2.5" aria-hidden="true" />
                ) : (
                  <Clock className="w-2.5 h-2.5" aria-hidden="true" />
                )}
              </span>
            )}

            {/* Cartoon Illustration or Emoji */}
            <FoodIllustration
              iconKey={item.iconKey}
              emoji={item.emoji}
              mode={iconStyle}
              size={compact ? 36 : 42}
            />

            {/* Compact 2-line item name */}
            <span className="mt-1 w-full text-[10.5px] font-semibold text-slate-900 leading-tight line-clamp-2 text-center">
              {displayName}
            </span>
          </button>
        </div>

        {/* Floating "+1" / "-200g" Feedback Pop */}
        <FeedbackPop feedback={feedback} />

        {/* Desktop Hover/Focus Detail Tooltip via CSS (zero React re-renders on hover) */}
        <div
          role="tooltip"
          className={`hidden lg:group-hover:block lg:group-focus-within:block pointer-events-none absolute z-40 w-56 rounded-xl bg-slate-900 text-white p-3 shadow-xl border border-slate-700 text-left ${
            openTooltipBelow ? 'top-full mt-2' : 'bottom-full mb-2'
          } ${alignTooltipRight ? 'right-0' : 'left-0'}`}
        >
          <p className="text-xs font-bold leading-snug">{displayName}</p>
          {isTranslated && (
            <p className="text-[11px] text-slate-300 truncate">{item.originalName}</p>
          )}
          <div className="mt-2 pt-2 border-t border-slate-700/80 grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] font-mono tabular-nums text-slate-200">
            <span>{t(locale, 'vk.tooltipLeft', { qty: badgeText })}</span>
            <span>{formatMoney(item.lineTotal, item.currency)}</span>
            <span>{t(locale, 'vk.tooltipBought', { date: item.purchaseDate })}</span>
            <span>
              {alert.daysSincePurchase === 0
                ? t(locale, 'common.today')
                : t(locale, 'common.daysAgo', { days: alert.daysSincePurchase })}
            </span>
          </div>
          {!alert.isDepleted && alert.expiryStatus !== 'fresh' && (
            <p className="mt-1.5 text-[11px] font-medium text-amber-300">
              {alert.expiryStatus === 'expired'
                ? t(locale, 'vk.tooltipExpired', { days: Math.abs(alert.daysUntilExpiry) })
                : t(locale, 'vk.estDaysLeftTitle', { days: alert.daysUntilExpiry })}
            </p>
          )}
        </div>
      </motion.div>
    );
  };

  const renderEmptyShelfHint = (text: string, onWood = false) => (
    <p
      className={`text-xs italic py-4 px-2 select-none ${
        onWood ? 'text-[#5C3A21]' : 'text-slate-600'
      }`}
    >
      {text}
    </p>
  );

  const showFridge = mobilePane === 'all' || mobilePane === 'fridge';
  const showCabinet = mobilePane === 'all' || mobilePane === 'cabinet';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      {/* LEFT: ILLUSTRATED OPEN-DOOR FRIDGE */}
      {showFridge && (
        <section
          aria-label={t(locale, 'vk.fridgeAria')}
          data-testid="visual-fridge"
          className={`${showCabinet ? 'lg:col-span-7' : 'lg:col-span-12'} flex flex-col`}
        >
          <div className="flex items-center justify-between mb-2.5 px-1">
            <div>
              <h2 className="text-base font-bold text-slate-900">{t(locale, 'vk.fridgeTitle')}</h2>
              <p className="hidden lg:block text-xs text-slate-600">
                {t(locale, 'vk.fridgeSub', { count: fridgeCount })}
              </p>
              <p className="lg:hidden text-xs text-slate-600">
                {t(locale, 'vk.fridgeSubTouch', { count: fridgeCount })}
              </p>
            </div>
            {useTodayMode && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800">
                <Hand className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                {t(locale, 'vk.tapToLog')}
              </span>
            )}
          </div>

          <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-0">
            {/* MAIN FRIDGE BODY (no overflow-hidden so hover tooltips are never clipped) */}
            <div className="sm:col-span-8 bg-[#F8FAFC] border-[3px] border-slate-800 rounded-t-[26px] rounded-b-[20px] sm:rounded-tr-none sm:rounded-br-none shadow-[0_10px_0_#CBD5E1] flex flex-col">
              {/* TOP FREEZER COMPARTMENT */}
              <div
                onDragOver={(e) => handleDragOverZone(e, 'freezer')}
                onDragLeave={(e) => handleDragLeaveZone(e, 'freezer')}
                onDrop={(e) => handleDropZone(e, 'FREEZER', 'freezer')}
                data-testid="zone-freezer"
                className={`bg-gradient-to-b from-[#DCEFFE] to-[#EAF5FF] border-b-[3px] border-slate-800 rounded-t-[23px] sm:rounded-tr-none p-3.5 transition-colors ${
                  dragOverZone === 'freezer' ? 'ring-4 ring-inset ring-teal-500 bg-teal-50' : ''
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-900">
                    <Snowflake className="w-3.5 h-3.5 text-sky-700" aria-hidden="true" />
                    {t(locale, 'vk.freezer')}
                  </span>
                </div>
                <div className="min-h-[96px] flex flex-wrap items-end gap-2 pb-2 border-b-[4px] border-sky-300/90">
                  {itemsByZone.freezer.length > 0
                    ? itemsByZone.freezer.map((item) => renderShelfTile(item))
                    : renderEmptyShelfHint(t(locale, 'vk.freezerHint'))}
                </div>
              </div>

              {/* MAIN FRIDGE COMPARTMENT */}
              <div className="flex-1 bg-gradient-to-b from-[#F3FAFF] to-[#FFFFFF] rounded-b-[17px] sm:rounded-br-none p-3.5 flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between">
                  <div className="h-1.5 w-24 rounded-full bg-sky-200/90" aria-hidden="true" />
                  <span className="text-[11px] font-semibold text-slate-600">
                    {t(locale, 'vk.fridgeHeader')}
                  </span>
                </div>

                {/* Shelf 1: Dairy & Ready-to-eat */}
                <div
                  onDragOver={(e) => handleDragOverZone(e, 'fridge_top')}
                  onDragLeave={(e) => handleDragLeaveZone(e, 'fridge_top')}
                  onDrop={(e) => handleDropZone(e, 'FRIDGE', 'fridge_top')}
                  data-testid="zone-fridge-top"
                  className={`rounded-lg p-1.5 transition-colors ${
                    dragOverZone === 'fridge_top' ? 'ring-2 ring-teal-500 bg-teal-50/70' : ''
                  }`}
                >
                  <p className="text-[11px] font-semibold text-slate-600 mb-1">
                    {t(locale, 'vk.shelfTop')}
                  </p>
                  <div className="min-h-[96px] flex flex-wrap items-end gap-2 pb-2 border-b-[4px] border-sky-200 shadow-[0_3px_0_rgba(14,165,233,0.12)]">
                    {itemsByZone.fridge_top.length > 0
                      ? itemsByZone.fridge_top.map((item) => renderShelfTile(item))
                      : renderEmptyShelfHint(t(locale, 'vk.shelfTopHint'))}
                  </div>
                </div>

                {/* Shelf 2: Meat & Seafood */}
                <div
                  onDragOver={(e) => handleDragOverZone(e, 'fridge_mid')}
                  onDragLeave={(e) => handleDragLeaveZone(e, 'fridge_mid')}
                  onDrop={(e) => handleDropZone(e, 'FRIDGE', 'fridge_mid')}
                  data-testid="zone-fridge-mid"
                  className={`rounded-lg p-1.5 transition-colors ${
                    dragOverZone === 'fridge_mid' ? 'ring-2 ring-teal-500 bg-teal-50/70' : ''
                  }`}
                >
                  <p className="text-[11px] font-semibold text-slate-600 mb-1">
                    {t(locale, 'vk.shelfMid')}
                  </p>
                  <div className="min-h-[96px] flex flex-wrap items-end gap-2 pb-2 border-b-[4px] border-sky-200 shadow-[0_3px_0_rgba(14,165,233,0.12)]">
                    {itemsByZone.fridge_mid.length > 0
                      ? itemsByZone.fridge_mid.map((item) => renderShelfTile(item))
                      : renderEmptyShelfHint(t(locale, 'vk.shelfMidHint'))}
                  </div>
                </div>

                {/* Shelf 3: Crisper Drawer (Fresh Produce) */}
                <div
                  onDragOver={(e) => handleDragOverZone(e, 'fridge_crisper')}
                  onDragLeave={(e) => handleDragLeaveZone(e, 'fridge_crisper')}
                  onDrop={(e) => handleDropZone(e, 'FRIDGE', 'fridge_crisper')}
                  data-testid="zone-fridge-crisper"
                  className={`rounded-xl bg-emerald-50/75 border-2 border-emerald-200 p-2.5 transition-colors ${
                    dragOverZone === 'fridge_crisper' ? 'ring-2 ring-teal-500 bg-emerald-100/80' : ''
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <p className="text-[11px] font-semibold text-emerald-900">
                      {t(locale, 'vk.shelfCrisper')}
                    </p>
                    <div className="w-10 h-1.5 rounded-full bg-emerald-300" aria-hidden="true" />
                  </div>
                  <div className="min-h-[96px] flex flex-wrap items-end gap-2">
                    {itemsByZone.fridge_crisper.length > 0
                      ? itemsByZone.fridge_crisper.map((item) => renderShelfTile(item))
                      : renderEmptyShelfHint(t(locale, 'vk.shelfCrisperHint'))}
                  </div>
                </div>
              </div>
            </div>

            {/* OPEN SWING-OUT FRIDGE DOOR */}
            <div
              onDragOver={(e) => handleDragOverZone(e, 'fridge_door')}
              onDragLeave={(e) => handleDragLeaveZone(e, 'fridge_door')}
              onDrop={(e) => handleDropZone(e, 'FRIDGE', 'fridge_door')}
              data-testid="zone-fridge-door"
              className={`sm:col-span-4 mt-3 sm:mt-0 bg-[#EEF6FB] border-[3px] sm:border-l-0 border-slate-800 rounded-[20px] sm:rounded-l-none sm:rounded-r-[24px] shadow-[0_10px_0_#CBD5E1] p-3 flex flex-col justify-between gap-3 transition-colors ${
                dragOverZone === 'fridge_door' ? 'ring-4 ring-inset ring-teal-500 bg-teal-50' : ''
              }`}
            >
              <div className="flex items-center justify-between border-b border-slate-300/80 pb-2">
                <span className="text-xs font-bold text-slate-800">{t(locale, 'vk.openDoor')}</span>
                <span className="text-[11px] text-slate-600">{t(locale, 'vk.doorSub')}</span>
              </div>

              {[
                { num: 1, list: doorRack1 },
                { num: 2, list: doorRack2 },
                { num: 3, list: doorRack3 },
              ].map((rack) => (
                <div
                  key={rack.num}
                  className="flex-1 flex flex-col justify-end rounded-xl bg-white/75 border-2 border-sky-200/90 p-2 relative"
                >
                  <span className="text-[10px] font-semibold text-slate-600 mb-1">
                    {t(locale, 'vk.doorRack', { num: rack.num })}
                  </span>
                  <div className="min-h-[82px] flex flex-wrap items-end justify-center gap-1.5 pb-1 border-b-[4px] border-sky-300/70">
                    {rack.list.length > 0 ? (
                      rack.list.map((item) => renderShelfTile(item, true))
                    ) : (
                      <span className="text-[11px] text-slate-600 italic py-4">
                        {t(locale, 'vk.emptyRack')}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* RIGHT: ILLUSTRATED WOODEN PANTRY CABINET */}
      {showCabinet && (
        <section
          aria-label={t(locale, 'vk.cabinetAria')}
          data-testid="visual-cabinet"
          className={`${showFridge ? 'lg:col-span-5' : 'lg:col-span-12'} flex flex-col`}
        >
          <div className="flex items-center justify-between mb-2.5 px-1">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {t(locale, 'vk.cabinetTitle')}
              </h2>
              <p className="text-xs text-slate-600">
                {t(locale, 'vk.cabinetSub', { count: cabinetCount })}
              </p>
            </div>
            <span className="text-xs text-amber-900 font-semibold">{t(locale, 'vk.roomTemp')}</span>
          </div>

          <div className="flex-1 bg-[#D8A46F] border-[3px] border-[#5C3A21] rounded-[24px] p-3.5 shadow-[0_10px_0_#A67240] flex flex-col">
            <div className="flex-1 bg-[#F6E6CF] border-2 border-[#8C5A32] rounded-[16px] p-3.5 flex flex-col justify-between gap-4">
              {/* Cabinet Shelf 1 */}
              <div
                onDragOver={(e) => handleDragOverZone(e, 'cabinet_top')}
                onDragLeave={(e) => handleDragLeaveZone(e, 'cabinet_top')}
                onDrop={(e) => handleDropZone(e, 'CABINET', 'cabinet_top')}
                data-testid="zone-cabinet-top"
                className={`rounded-lg p-1.5 transition-colors ${
                  dragOverZone === 'cabinet_top' ? 'ring-2 ring-amber-700 bg-amber-100/80' : ''
                }`}
              >
                <p className="text-[11px] font-bold text-[#784A24] mb-1.5">
                  {t(locale, 'vk.cabTop')}
                </p>
                <div className="min-h-[104px] flex flex-wrap items-end gap-2 pb-2.5 border-b-[8px] border-[#B97E46] rounded-b-sm shadow-[0_4px_0_rgba(92,58,33,0.18)]">
                  {itemsByZone.cabinet_top.length > 0
                    ? itemsByZone.cabinet_top.map((item) => renderShelfTile(item))
                    : renderEmptyShelfHint(t(locale, 'vk.cabTopHint'), true)}
                </div>
              </div>

              {/* Cabinet Shelf 2 */}
              <div
                onDragOver={(e) => handleDragOverZone(e, 'cabinet_mid')}
                onDragLeave={(e) => handleDragLeaveZone(e, 'cabinet_mid')}
                onDrop={(e) => handleDropZone(e, 'CABINET', 'cabinet_mid')}
                data-testid="zone-cabinet-mid"
                className={`rounded-lg p-1.5 transition-colors ${
                  dragOverZone === 'cabinet_mid' ? 'ring-2 ring-amber-700 bg-amber-100/80' : ''
                }`}
              >
                <p className="text-[11px] font-bold text-[#784A24] mb-1.5">
                  {t(locale, 'vk.cabMid')}
                </p>
                <div className="min-h-[104px] flex flex-wrap items-end gap-2 pb-2.5 border-b-[8px] border-[#B97E46] rounded-b-sm shadow-[0_4px_0_rgba(92,58,33,0.18)]">
                  {itemsByZone.cabinet_mid.length > 0
                    ? itemsByZone.cabinet_mid.map((item) => renderShelfTile(item))
                    : renderEmptyShelfHint(t(locale, 'vk.cabMidHint'), true)}
                </div>
              </div>

              {/* Cabinet Shelf 3 */}
              <div
                onDragOver={(e) => handleDragOverZone(e, 'cabinet_bottom')}
                onDragLeave={(e) => handleDragLeaveZone(e, 'cabinet_bottom')}
                onDrop={(e) => handleDropZone(e, 'CABINET', 'cabinet_bottom')}
                data-testid="zone-cabinet-bottom"
                className={`rounded-lg p-1.5 transition-colors ${
                  dragOverZone === 'cabinet_bottom' ? 'ring-2 ring-amber-700 bg-amber-100/80' : ''
                }`}
              >
                <p className="text-[11px] font-bold text-[#784A24] mb-1.5">
                  {t(locale, 'vk.cabBottom')}
                </p>
                <div className="min-h-[104px] flex flex-wrap items-end gap-2 pb-2.5 border-b-[8px] border-[#B97E46] rounded-b-sm shadow-[0_4px_0_rgba(92,58,33,0.18)]">
                  {itemsByZone.cabinet_bottom.length > 0
                    ? itemsByZone.cabinet_bottom.map((item) => renderShelfTile(item))
                    : renderEmptyShelfHint(t(locale, 'vk.cabBottomHint'), true)}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between px-6 pt-2" aria-hidden="true">
              <div className="w-8 h-2 rounded-full bg-[#8C5A32]" />
              <div className="w-8 h-2 rounded-full bg-[#8C5A32]" />
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
