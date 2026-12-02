'use client';

import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Clock, Receipt, Trash2, Undo2 } from 'lucide-react';
import type { ReceiptRecord, UsageLogEntry } from '@/lib/types';
import { formatMoney, formatQuantityBadge, LANGUAGE_LABELS } from '@/lib/inventory-logic';

interface HistoryViewProps {
  usageLog: UsageLogEntry[];
  receipts: ReceiptRecord[];
  onUndoUsage: (entryId: string) => void;
  onDeleteReceipt: (receiptId: string) => void;
}

export default function HistoryView({
  usageLog,
  receipts,
  onUndoUsage,
  onDeleteReceipt,
}: HistoryViewProps) {
  const [expandedReceiptId, setExpandedReceiptId] = useState<string | null>(
    receipts[0]?.id ?? null
  );
  const [confirmDeleteReceiptId, setConfirmDeleteReceiptId] = useState<string | null>(null);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
          Usage Log &amp; Receipt History
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Every daily consumption entry and uploaded grocery bill stored locally in your browser
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Daily Usage History Log */}
        <section
          aria-label="Daily usage log"
          className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-teal-700" />
              <h2 className="text-base font-bold text-slate-900">Daily Usage Log</h2>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {usageLog.length} entries
            </span>
          </div>

          {usageLog.length === 0 ? (
            <p className="p-8 text-sm text-slate-500 text-center">
              No usage logged yet. Tap any item in &ldquo;Use Today&rdquo; mode or use the +/-
              buttons to start logging.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
              {usageLog.map((entry) => (
                <li
                  key={entry.id}
                  className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/60"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {entry.itemName}
                    </p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums">
                      Used {formatQuantityBadge(entry.amountUsed, entry.unit)} · {entry.date}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUndoUsage(entry.id)}
                    aria-label={`Undo usage of ${entry.itemName}`}
                    className="min-h-[36px] px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg inline-flex items-center gap-1 transition-colors shrink-0"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    Undo
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Past Receipts Archive */}
        <section
          aria-label="Past grocery receipts"
          className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Receipt className="w-4 h-4 text-teal-700" />
              <h2 className="text-base font-bold text-slate-900">Uploaded Receipts</h2>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {receipts.length} bills
            </span>
          </div>

          {receipts.length === 0 ? (
            <p className="p-8 text-sm text-slate-500 text-center">
              No receipts uploaded yet. Click &ldquo;Scan Receipt&rdquo; to add your first grocery
              bill.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {receipts.map((receipt) => {
                const isOpen = expandedReceiptId === receipt.id;
                return (
                  <li key={receipt.id}>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedReceiptId((prev) => (prev === receipt.id ? null : receipt.id))
                      }
                      aria-expanded={isOpen}
                      className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50/70 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">
                          {receipt.storeName}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                          {receipt.purchaseDate} · {receipt.itemCount} items ·{' '}
                          {LANGUAGE_LABELS[receipt.detectedLanguage] ??
                            receipt.detectedLanguage.toUpperCase()}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-sm font-bold font-mono tabular-nums text-slate-900">
                          {formatMoney(receipt.receiptTotal, receipt.currency)}
                        </span>
                        {isOpen ? (
                          <ChevronUp className="w-4 h-4 text-slate-400" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-400" />
                        )}
                      </div>
                    </button>

                    {isOpen && (
                      <div className="px-5 pb-4 pt-1 bg-slate-50/70 border-t border-slate-100">
                        <ul className="divide-y divide-slate-200/70 text-xs">
                          {receipt.items.map((line, i) => (
                            <li
                              key={`${receipt.id}-l-${i}`}
                              className="py-2 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <span className="font-medium text-slate-900">
                                  {line.englishName}
                                </span>
                                {line.originalName !== line.englishName && (
                                  <span className="text-slate-500"> ({line.originalName})</span>
                                )}
                                <span className="text-slate-400">
                                  {' '}
                                  · {line.quantity} {line.unit} · {line.location}
                                </span>
                              </div>
                              <span className="font-mono tabular-nums font-semibold text-slate-800 shrink-0">
                                {formatMoney(line.lineTotal, receipt.currency)}
                              </span>
                            </li>
                          ))}
                        </ul>
                        <div className="mt-3 pt-2.5 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2">
                          {confirmDeleteReceiptId === receipt.id ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs text-red-700 font-medium">
                                Delete this receipt from history? Items on shelves stay unchanged.
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteReceipt(receipt.id);
                                  setConfirmDeleteReceiptId(null);
                                  setExpandedReceiptId(null);
                                }}
                                className="min-h-[36px] px-3 py-1 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors"
                              >
                                Confirm delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteReceiptId(null)}
                                className="min-h-[36px] px-3 py-1 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 transition-colors"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteReceiptId(receipt.id)}
                              className="min-h-[36px] px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 rounded-lg inline-flex items-center gap-1.5 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete receipt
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
