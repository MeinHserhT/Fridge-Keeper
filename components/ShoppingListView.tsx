'use client';

import React, { useState } from 'react';
import { Check, Copy, Plus, RotateCcw, ShoppingBag, Trash2 } from 'lucide-react';
import type { AutoShoppingEntry } from '@/lib/inventory-logic';
import { CATEGORY_LABELS } from '@/lib/inventory-logic';
import type { ManualShoppingItem } from '@/lib/types';

interface ShoppingListViewProps {
  autoEntries: AutoShoppingEntry[];
  manualItems: ManualShoppingItem[];
  onToggleAutoCheck: (itemId: string) => void;
  onRestockItem: (itemId: string) => void;
  onAddManualItem: (name: string, quantityLabel: string) => void;
  onToggleManualCheck: (id: string) => void;
  onDeleteManualItem: (id: string) => void;
}

export default function ShoppingListView({
  autoEntries,
  manualItems,
  onToggleAutoCheck,
  onRestockItem,
  onAddManualItem,
  onToggleManualCheck,
  onDeleteManualItem,
}: ShoppingListViewProps) {
  const [newName, setNewName] = useState('');
  const [newQty, setNewQty] = useState('1 pack');
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    onAddManualItem(newName.trim(), newQty.trim() || '1 pcs');
    setNewName('');
    setNewQty('1 pack');
  };

  const handleCopy = async () => {
    const lines = [
      ...autoEntries
        .filter((e) => !e.checked)
        .map((e) => `- ${e.name} (${e.suggestedQuantityLabel})`),
      ...manualItems
        .filter((m) => !m.checked)
        .map((m) => `- ${m.name} (${m.quantityLabel})`),
    ];
    if (lines.length === 0) return;
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopyError('Could not copy to clipboard. Check browser clipboard permissions.');
    }
  };

  const remainingToBuy =
    autoEntries.filter((e) => !e.checked).length +
    manualItems.filter((m) => !m.checked).length;

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Shopping List</h1>
          <p className="text-sm text-slate-600 mt-1">
            Automatically built from empty and low-stock items ·{' '}
            <span className="font-mono tabular-nums font-medium text-slate-900">
              {remainingToBuy} left to buy
            </span>
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <button
            type="button"
            onClick={handleCopy}
            disabled={remainingToBuy === 0}
            className="min-h-[42px] px-4 py-2 text-sm font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 disabled:opacity-45 inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            {copied ? <Check className="w-4 h-4 text-teal-600" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Copied list' : 'Copy list'}
          </button>
          {copyError && (
            <p role="alert" className="text-xs text-red-700 font-medium">
              {copyError}
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Auto-Generated Restock List */}
        <section
          aria-label="Auto-generated restock items"
          className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Running Low &amp; Empty</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Items below 20% or 1 unit remaining in your fridge or cabinet
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums font-semibold text-slate-500">
              {autoEntries.length} items
            </span>
          </div>

          {autoEntries.length === 0 ? (
            <div className="p-8 text-center">
              <ShoppingBag className="w-8 h-8 text-teal-600/60 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-900">Everything is well stocked</p>
              <p className="text-xs text-slate-500 mt-1">
                Items will appear here automatically as you log daily usage.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {autoEntries.map((entry) => (
                <li
                  key={entry.itemId}
                  className={`px-5 py-3.5 flex items-center justify-between gap-3 transition-colors ${
                    entry.checked ? 'bg-slate-50/70' : 'hover:bg-slate-50/50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <input
                      type="checkbox"
                      id={`auto-shop-${entry.itemId}`}
                      checked={entry.checked}
                      onChange={() => onToggleAutoCheck(entry.itemId)}
                      aria-label={`Mark ${entry.name} as in cart`}
                      className="w-5 h-5 rounded border-slate-300 text-teal-700 focus:ring-teal-500 cursor-pointer shrink-0"
                    />
                    <div className="min-w-0">
                      <label
                        htmlFor={`auto-shop-${entry.itemId}`}
                        className={`block text-sm font-semibold cursor-pointer truncate ${
                          entry.checked ? 'line-through text-slate-400' : 'text-slate-900'
                        }`}
                      >
                        {entry.name}
                      </label>
                      <p className="text-xs text-slate-500 truncate">
                        {entry.reason === 'empty'
                          ? 'Empty (0 left)'
                          : `Low (${entry.remainingLabel} left)`}{' '}
                        · Suggested {entry.suggestedQuantityLabel} ·{' '}
                        {CATEGORY_LABELS[entry.category]}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onRestockItem(entry.itemId)}
                    aria-label={`Restock ${entry.name} back to full`}
                    className="min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg border border-teal-200 bg-teal-50 text-teal-900 hover:bg-teal-100 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restock
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Manual Extras List */}
        <section
          aria-label="Extra shopping items"
          className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="text-base font-bold text-slate-900">Extra Items to Buy</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Add one-off groceries not currently in your kitchen
            </p>
          </div>

          <form onSubmit={handleAdd} className="p-4 border-b border-slate-100 flex flex-col sm:flex-row gap-2">
            <label htmlFor="manual-shop-name" className="sr-only">
              Item name
            </label>
            <input
              id="manual-shop-name"
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Avocados, Paper Towels"
              className="flex-1 min-h-[40px] px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
            <label htmlFor="manual-shop-qty" className="sr-only">
              Quantity
            </label>
            <input
              id="manual-shop-qty"
              type="text"
              value={newQty}
              onChange={(e) => setNewQty(e.target.value)}
              placeholder="Qty"
              className="w-full sm:w-24 min-h-[40px] px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
            <button
              type="submit"
              className="min-h-[40px] px-4 py-2 text-sm font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Add
            </button>
          </form>

          {manualItems.length === 0 ? (
            <p className="p-6 text-xs text-slate-500 text-center">No extra items added yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {manualItems.map((item) => (
                <li
                  key={item.id}
                  className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/50"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <input
                      type="checkbox"
                      id={`man-shop-${item.id}`}
                      checked={item.checked}
                      onChange={() => onToggleManualCheck(item.id)}
                      aria-label={`Mark ${item.name} bought`}
                      className="w-5 h-5 rounded border-slate-300 text-teal-700 focus:ring-teal-500 cursor-pointer shrink-0"
                    />
                    <div className="min-w-0">
                      <label
                        htmlFor={`man-shop-${item.id}`}
                        className={`block text-sm font-medium cursor-pointer truncate ${
                          item.checked ? 'line-through text-slate-400' : 'text-slate-900'
                        }`}
                      >
                        {item.name}
                      </label>
                      <span className="text-xs text-slate-500 font-mono">{item.quantityLabel}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteManualItem(item.id)}
                    aria-label={`Remove ${item.name} from shopping list`}
                    className="min-w-[36px] min-h-[36px] rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
