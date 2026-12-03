'use client';

import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Clock, Receipt, Trash2, Undo2 } from 'lucide-react';
import type { InventoryItem, ReceiptRecord, UsageLogEntry } from '@/lib/types';
import {
  formatMoney,
  formatQuantityBadge,
  getDisplayItemName,
} from '@/lib/inventory-logic';
import { getLanguageLabel, getLocationLabel, t, type Locale } from '@/lib/i18n';

interface HistoryViewProps {
  locale: Locale;
  items: InventoryItem[];
  usageLog: UsageLogEntry[];
  receipts: ReceiptRecord[];
  onUndoUsage: (entryId: string) => void;
  onDeleteReceipt: (receiptId: string) => void;
}

export default function HistoryView({
  locale,
  items,
  usageLog,
  receipts,
  onUndoUsage,
  onDeleteReceipt,
}: HistoryViewProps) {
  const [expandedReceiptId, setExpandedReceiptId] = useState<string | null>(
    receipts[0]?.id ?? null
  );
  const [confirmDeleteReceiptId, setConfirmDeleteReceiptId] = useState<string | null>(null);

  const itemById = useMemo(() => {
    const map = new Map<string, InventoryItem>();
    for (const item of items) map.set(item.id, item);
    return map;
  }, [items]);

  const badgeOpts = {
    emptyLabel: t(locale, 'common.empty'),
    packLabel: t(locale, 'common.packShort'),
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          {t(locale, 'history.title')}
        </h1>
        <p className="text-sm text-slate-600 mt-1">{t(locale, 'history.subtitle')}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Daily Usage History Log */}
        <section
          aria-label={t(locale, 'history.usageAria')}
          className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-teal-700" />
              <h2 className="text-base font-bold text-slate-900">
                {t(locale, 'history.usageTitle')}
              </h2>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-600">
              {t(locale, 'history.entriesCount', { count: usageLog.length })}
            </span>
          </div>

          {usageLog.length === 0 ? (
            <p className="p-8 text-sm text-slate-600 text-center">
              {t(locale, 'history.usageEmpty')}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
              {usageLog.map((entry) => {
                const matched = entry.itemId ? itemById.get(entry.itemId) : undefined;
                const displayName = matched ? getDisplayItemName(matched, locale) : entry.itemName;
                return (
                  <li
                    key={entry.id}
                    className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/60"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{displayName}</p>
                      <p className="text-xs text-slate-600 font-mono tabular-nums">
                        {t(locale, 'history.usedLine', {
                          amount: formatQuantityBadge(entry.amountUsed, entry.unit, badgeOpts),
                          date: entry.date,
                        })}
                        {!matched && (
                          <span className="font-sans text-slate-500">
                            {' '}
                            · {t(locale, 'history.itemRemovedNote')}
                          </span>
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onUndoUsage(entry.id)}
                      aria-label={t(locale, 'history.undoAria', { name: displayName })}
                      className="min-h-[44px] px-3 py-2 text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-lg inline-flex items-center gap-1 transition-colors shrink-0"
                    >
                      <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
                      {t(locale, 'common.undo')}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Past Receipts Archive */}
        <section
          aria-label={t(locale, 'history.receiptsAria')}
          className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Receipt className="w-4 h-4 text-teal-700" aria-hidden="true" />
              <h2 className="text-base font-bold text-slate-900">
                {t(locale, 'history.receiptsTitle')}
              </h2>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-600">
              {t(locale, 'history.billsCount', { count: receipts.length })}
            </span>
          </div>

          {receipts.length === 0 ? (
            <p className="p-8 text-sm text-slate-600 text-center">
              {t(locale, 'history.receiptsEmpty')}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {receipts.map((receipt) => {
                const isOpen = expandedReceiptId === receipt.id;
                const hasDiff = Math.abs(receipt.receiptTotal - receipt.itemsSum) > 0.05;
                return (
                  <li key={receipt.id}>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedReceiptId((prev) => (prev === receipt.id ? null : receipt.id))
                      }
                      aria-expanded={isOpen}
                      className="w-full min-h-[56px] px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">
                          {receipt.storeName}
                        </p>
                        <p className="text-xs text-slate-600 mt-0.5 font-mono tabular-nums">
                          {receipt.purchaseDate} ·{' '}
                          {t(locale, 'common.itemsCount', { count: receipt.itemCount })} ·{' '}
                          {getLanguageLabel(receipt.detectedLanguage, locale)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-sm font-bold font-mono tabular-nums text-slate-900">
                          {formatMoney(receipt.receiptTotal, receipt.currency)}
                        </span>
                        {isOpen ? (
                          <ChevronUp className="w-4 h-4 text-slate-600" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-600" aria-hidden="true" />
                        )}
                      </div>
                    </button>

                    {isOpen && (
                      <div className="px-5 pb-4 pt-1 bg-slate-50/70 border-t border-slate-100">
                        <ul className="divide-y divide-slate-200/70 text-xs">
                          {receipt.items.map((line, i) => {
                            const lineDisplay = getDisplayItemName(line, locale);
                            return (
                              <li
                                key={`${receipt.id}-l-${i}`}
                                className="py-2 flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <span className="font-medium text-slate-900">{lineDisplay}</span>
                                  {line.originalName.trim().toLowerCase() !==
                                    lineDisplay.trim().toLowerCase() && (
                                    <span className="text-slate-600"> ({line.originalName})</span>
                                  )}
                                  <span className="text-slate-600">
                                    {' '}
                                    · {formatQuantityBadge(line.quantity, line.unit, badgeOpts)} ·{' '}
                                    {getLocationLabel(line.location, locale)}
                                  </span>
                                </div>
                                <span className="font-mono tabular-nums font-semibold text-slate-800 shrink-0">
                                  {formatMoney(line.lineTotal, receipt.currency)}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                        {hasDiff && (
                          <p className="mt-2 text-[11px] font-mono tabular-nums text-slate-600 text-right">
                            {t(locale, 'history.itemsSumLabel', {
                              sum: formatMoney(receipt.itemsSum, receipt.currency),
                            })}
                          </p>
                        )}
                        <div className="mt-3 pt-2.5 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2">
                          {confirmDeleteReceiptId === receipt.id ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs text-red-700 font-medium">
                                {t(locale, 'history.deleteReceiptConfirm')}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteReceipt(receipt.id);
                                  setConfirmDeleteReceiptId(null);
                                  setExpandedReceiptId(null);
                                }}
                                className="min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors"
                              >
                                {t(locale, 'history.confirmDelete')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteReceiptId(null)}
                                className="min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 transition-colors"
                              >
                                {t(locale, 'common.cancel')}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteReceiptId(receipt.id)}
                              className="min-h-[44px] px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 rounded-lg inline-flex items-center gap-1.5 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              {t(locale, 'history.deleteReceipt')}
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
