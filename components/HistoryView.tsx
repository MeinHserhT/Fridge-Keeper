'use client';

import React, { useMemo, useState } from 'react';
import { ChevronDown, Clock, Receipt, Trash2, Undo2 } from 'lucide-react';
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
        <h1 className="text-2xl font-bold text-[var(--text-primary)] tracking-tight text-balance">
          {t(locale, 'history.title')}
        </h1>
        <p className="text-sm text-[var(--text-secondary)] mt-1">{t(locale, 'history.subtitle')}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Daily Usage History Log */}
        <section
          aria-label={t(locale, 'history.usageAria')}
          className="lg:col-span-6 min-w-0 bg-[var(--bg-surface)] rounded-[var(--radius-panel)] border border-[var(--border-subtle)] overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Clock className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
              <h2 className="text-sm font-bold text-[var(--text-primary)] truncate">
                {t(locale, 'history.usageTitle')}
              </h2>
            </div>
            <span className="text-[13px] tabular-nums font-semibold text-[var(--text-secondary)] shrink-0">
              {t(locale, 'history.entriesCount', { count: usageLog.length })}
            </span>
          </div>

          {usageLog.length === 0 ? (
            <div className="p-8 text-center">
              <div className="w-10 h-10 rounded-full bg-[var(--bg-subtle)] flex items-center justify-center mx-auto mb-3">
                <Clock className="w-5 h-5 text-[var(--text-secondary)]" aria-hidden="true" />
              </div>
              <p className="text-sm text-[var(--text-secondary)]">{t(locale, 'history.usageEmpty')}</p>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)] max-h-[540px] overflow-y-auto">
              {usageLog.map((entry) => {
                const matched = entry.itemId ? itemById.get(entry.itemId) : undefined;
                const displayName = matched ? getDisplayItemName(matched, locale) : entry.itemName;
                return (
                  <li
                    key={entry.id}
                    className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-[var(--bg-subtle)]/40 transition-[background-color] duration-150 ease-[var(--ease-out-smooth)] ui-ease"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                        {displayName}
                      </p>
                      <p className="text-[13px] text-[var(--text-secondary)] tabular-nums">
                        {t(locale, 'history.usedLine', {
                          amount: formatQuantityBadge(entry.amountUsed, entry.unit, badgeOpts),
                          date: entry.date,
                        })}
                        {!matched && (
                          <span className="text-[var(--text-muted)]">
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
                      className="min-h-[44px] px-3 py-2 text-[13px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] rounded-[var(--radius-control)] inline-flex items-center gap-1.5 shrink-0 fk-press ui-ease focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-1"
                    >
                      <Undo2 className="w-4 h-4 text-[var(--text-secondary)]" aria-hidden="true" />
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
          className="lg:col-span-6 min-w-0 bg-[var(--bg-surface)] rounded-[var(--radius-panel)] border border-[var(--border-subtle)] overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Receipt className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
              <h2 className="text-sm font-bold text-[var(--text-primary)] truncate">
                {t(locale, 'history.receiptsTitle')}
              </h2>
            </div>
            <span className="text-[13px] tabular-nums font-semibold text-[var(--text-secondary)] shrink-0">
              {t(locale, 'history.billsCount', { count: receipts.length })}
            </span>
          </div>

          {receipts.length === 0 ? (
            <div className="p-8 text-center">
              <div className="w-10 h-10 rounded-full bg-[var(--bg-subtle)] flex items-center justify-center mx-auto mb-3">
                <Receipt className="w-5 h-5 text-[var(--text-secondary)]" aria-hidden="true" />
              </div>
              <p className="text-sm text-[var(--text-secondary)]">
                {t(locale, 'history.receiptsEmpty')}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {receipts.map((receipt) => {
                const isOpen = expandedReceiptId === receipt.id;
                const hasDiff = Math.abs(receipt.receiptTotal - receipt.itemsSum) > 0.05;
                const panelId = `receipt-panel-${receipt.id}`;
                return (
                  <li key={receipt.id}>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedReceiptId((prev) => (prev === receipt.id ? null : receipt.id))
                      }
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      className="w-full min-h-[56px] px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-subtle)]/50 transition-[background-color] duration-150 ease-[var(--ease-out-smooth)] ui-ease focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)]"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[var(--text-primary)] truncate">
                          {receipt.storeName}
                        </p>
                        <p className="text-[13px] text-[var(--text-secondary)] mt-0.5 tabular-nums">
                          {receipt.purchaseDate} ·{' '}
                          {t(locale, 'common.itemsCount', { count: receipt.itemCount })} ·{' '}
                          {getLanguageLabel(receipt.detectedLanguage, locale)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="text-sm font-bold tabular-nums text-[var(--text-primary)]">
                          {formatMoney(receipt.receiptTotal, receipt.currency)}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-[var(--text-secondary)] transition-transform duration-[var(--dur-base)] ease-[var(--ease-out-smooth)] ui-ease ${
                            isOpen ? 'rotate-180' : 'rotate-0'
                          }`}
                          aria-hidden="true"
                        />
                      </div>
                    </button>

                    <div
                      id={panelId}
                      className="collapsible ui-ease"
                      data-open={isOpen ? 'true' : 'false'}
                      aria-hidden={!isOpen}
                      inert={!isOpen}
                    >
                      <div className="collapsible-inner ui-ease">
                        <div className="px-5 pb-4 pt-2 bg-[var(--bg-subtle)]/55 border-t border-[var(--border-subtle)]">
                          <ul className="divide-y divide-[var(--border-subtle)] text-[13px]">
                            {receipt.items.map((line, i) => {
                              const lineDisplay = getDisplayItemName(line, locale);
                              return (
                                <li
                                  key={`${receipt.id}-l-${i}`}
                                  className="py-2 flex items-center justify-between gap-2"
                                >
                                  <div className="min-w-0">
                                    <span className="font-semibold text-[var(--text-primary)]">
                                      {lineDisplay}
                                    </span>
                                    {line.originalName.trim().toLowerCase() !==
                                      lineDisplay.trim().toLowerCase() && (
                                      <span className="text-[var(--text-secondary)]">
                                        {' '}
                                        ({line.originalName})
                                      </span>
                                    )}
                                    <span className="text-[var(--text-secondary)] tabular-nums">
                                      {' '}
                                      · {formatQuantityBadge(line.quantity, line.unit, badgeOpts)} ·{' '}
                                      {getLocationLabel(line.location, locale)}
                                    </span>
                                  </div>
                                  <span className="tabular-nums font-semibold text-[var(--text-primary)] shrink-0">
                                    {formatMoney(line.lineTotal, receipt.currency)}
                                  </span>
                                </li>
                              );
                            })}
                          </ul>
                          {hasDiff && (
                            <p className="mt-2 text-[13px] tabular-nums text-[var(--text-secondary)] text-right">
                              {t(locale, 'history.itemsSumLabel', {
                                sum: formatMoney(receipt.itemsSum, receipt.currency),
                              })}
                            </p>
                          )}
                          <div className="mt-3 pt-2.5 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
                            {confirmDeleteReceiptId === receipt.id ? (
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[13px] text-red-700 font-medium">
                                  {t(locale, 'history.deleteReceiptConfirm')}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteReceipt(receipt.id);
                                    setConfirmDeleteReceiptId(null);
                                    setExpandedReceiptId(null);
                                  }}
                                  className="min-h-[44px] px-3.5 py-2 text-[13px] font-semibold rounded-[var(--radius-control)] bg-red-600 text-white hover:bg-red-700 fk-press ui-ease focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-1"
                                >
                                  {t(locale, 'history.confirmDelete')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteReceiptId(null)}
                                  className="min-h-[44px] px-3.5 py-2 text-[13px] font-semibold rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] fk-press ui-ease focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-1"
                                >
                                  {t(locale, 'common.cancel')}
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteReceiptId(receipt.id)}
                                className="min-h-[44px] px-3 py-2 text-[13px] font-semibold text-red-700 hover:bg-red-50 rounded-[var(--radius-control)] inline-flex items-center gap-1.5 fk-press ui-ease focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-1"
                              >
                                <Trash2 className="w-4 h-4" aria-hidden="true" />
                                {t(locale, 'history.deleteReceipt')}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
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
