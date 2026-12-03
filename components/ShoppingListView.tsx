'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Plus, RotateCcw, ShoppingBag, Trash2 } from 'lucide-react';
import type { AutoShoppingEntry } from '@/lib/inventory-logic';
import type { ManualShoppingItem } from '@/lib/types';
import { getCategoryLabel, t, type Locale } from '@/lib/i18n';

interface ShoppingListViewProps {
  locale: Locale;
  autoEntries: AutoShoppingEntry[];
  manualItems: ManualShoppingItem[];
  onToggleAutoCheck: (itemId: string) => void;
  onRestockItem: (itemId: string) => void;
  onAddManualItem: (name: string, quantityLabel: string) => void;
  onToggleManualCheck: (id: string) => void;
  onDeleteManualItem: (id: string) => void;
  onClearCheckedManual: () => void;
}

export default function ShoppingListView({
  locale,
  autoEntries,
  manualItems,
  onToggleAutoCheck,
  onRestockItem,
  onAddManualItem,
  onToggleManualCheck,
  onDeleteManualItem,
  onClearCheckedManual,
}: ShoppingListViewProps) {
  const [newName, setNewName] = useState('');
  const [newQty, setNewQty] = useState('');
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const defaultQtyLabel = t(locale, 'shop.defaultQty');
  const checkedManualCount = manualItems.filter((m) => m.checked).length;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    onAddManualItem(newName.trim(), newQty.trim() || defaultQtyLabel);
    setNewName('');
    setNewQty('');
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
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopied(false);
      }, 1800);
    } catch {
      setCopyError(t(locale, 'shop.copyError'));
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
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            {t(locale, 'shop.title')}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {t(locale, 'shop.subtitle')}{' '}
            <span className="font-mono tabular-nums font-medium text-slate-900">
              {t(locale, 'shop.leftToBuy', { count: remainingToBuy })}
            </span>
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <button
            type="button"
            onClick={handleCopy}
            disabled={remainingToBuy === 0}
            className="min-h-[44px] px-4 py-2 text-sm font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 disabled:opacity-45 inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            {copied ? <Check className="w-4 h-4 text-teal-600" /> : <Copy className="w-4 h-4" />}
            {copied ? t(locale, 'shop.copiedList') : t(locale, 'shop.copyList')}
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
          aria-label={t(locale, 'shop.autoAria')}
          className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {t(locale, 'shop.autoTitle')}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">{t(locale, 'shop.autoSub')}</p>
            </div>
            <span className="text-xs font-mono tabular-nums font-semibold text-slate-600">
              {t(locale, 'common.itemsCount', { count: autoEntries.length })}
            </span>
          </div>

          {autoEntries.length === 0 ? (
            <div className="p-8 text-center">
              <ShoppingBag className="w-8 h-8 text-teal-600/70 mx-auto mb-2" aria-hidden="true" />
              <p className="text-sm font-semibold text-slate-900">
                {t(locale, 'shop.wellStocked')}
              </p>
              <p className="text-xs text-slate-600 mt-1">{t(locale, 'shop.wellStockedSub')}</p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {autoEntries.map((entry) => (
                <li
                  key={entry.itemId}
                  className={`px-4 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                    entry.checked ? 'bg-slate-50/70' : 'hover:bg-slate-50/50'
                  }`}
                >
                  <label
                    htmlFor={`auto-shop-${entry.itemId}`}
                    className="flex items-center gap-3 min-w-0 flex-1 min-h-[44px] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      id={`auto-shop-${entry.itemId}`}
                      checked={entry.checked}
                      onChange={() => onToggleAutoCheck(entry.itemId)}
                      aria-label={t(locale, 'shop.markInCartAria', { name: entry.name })}
                      className="w-5 h-5 rounded border-slate-300 text-teal-700 focus:ring-teal-500 cursor-pointer shrink-0"
                    />
                    <div className="min-w-0">
                      <span
                        className={`block text-sm font-semibold truncate ${
                          entry.checked ? 'line-through text-slate-600' : 'text-slate-900'
                        }`}
                      >
                        {entry.name}
                      </span>
                      <p className="text-xs text-slate-600 truncate">
                        {entry.reason === 'empty'
                          ? t(locale, 'shop.emptyLeft')
                          : t(locale, 'shop.lowLeft', { qty: entry.remainingLabel })}{' '}
                        · {t(locale, 'shop.suggested', { qty: entry.suggestedQuantityLabel })} ·{' '}
                        {getCategoryLabel(entry.category, locale)}
                      </p>
                    </div>
                  </label>

                  <button
                    type="button"
                    onClick={() => onRestockItem(entry.itemId)}
                    aria-label={t(locale, 'shop.restockAria', { name: entry.name })}
                    className="min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-lg border border-teal-200 bg-teal-50 text-teal-900 hover:bg-teal-100 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    {t(locale, 'shop.restock')}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Manual Extras List */}
        <section
          aria-label={t(locale, 'shop.extraAria')}
          className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {t(locale, 'shop.extraTitle')}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">{t(locale, 'shop.extraSub')}</p>
            </div>
            {checkedManualCount > 0 && (
              <button
                type="button"
                onClick={onClearCheckedManual}
                className="min-h-[44px] px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:bg-red-50 hover:text-red-700 hover:border-red-200 transition-colors whitespace-nowrap"
              >
                {t(locale, 'shop.clearChecked', { count: checkedManualCount })}
              </button>
            )}
          </div>

          <form
            onSubmit={handleAdd}
            className="p-4 border-b border-slate-100 flex flex-col sm:flex-row gap-2"
          >
            <label htmlFor="manual-shop-name" className="sr-only">
              {t(locale, 'shop.itemNameLabel')}
            </label>
            <input
              id="manual-shop-name"
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={t(locale, 'shop.itemNamePlaceholder')}
              className="flex-1 min-h-[44px] px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
            <label htmlFor="manual-shop-qty" className="sr-only">
              {t(locale, 'shop.qtyLabel')}
            </label>
            <input
              id="manual-shop-qty"
              type="text"
              value={newQty}
              onChange={(e) => setNewQty(e.target.value)}
              placeholder={defaultQtyLabel}
              className="w-full sm:w-24 min-h-[44px] px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
            <button
              type="submit"
              className="min-h-[44px] px-4 py-2 text-sm font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              {t(locale, 'common.add')}
            </button>
          </form>

          {manualItems.length === 0 ? (
            <p className="p-6 text-xs text-slate-600 text-center">{t(locale, 'shop.noExtras')}</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {manualItems.map((item) => (
                <li
                  key={item.id}
                  className="px-4 py-2 flex items-center justify-between gap-2 hover:bg-slate-50/50"
                >
                  <label
                    htmlFor={`man-shop-${item.id}`}
                    className="flex items-center gap-3 min-w-0 flex-1 min-h-[44px] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      id={`man-shop-${item.id}`}
                      checked={item.checked}
                      onChange={() => onToggleManualCheck(item.id)}
                      aria-label={t(locale, 'shop.markBoughtAria', { name: item.name })}
                      className="w-5 h-5 rounded border-slate-300 text-teal-700 focus:ring-teal-500 cursor-pointer shrink-0"
                    />
                    <div className="min-w-0">
                      <span
                        className={`block text-sm font-medium truncate ${
                          item.checked ? 'line-through text-slate-600' : 'text-slate-900'
                        }`}
                      >
                        {item.name}
                      </span>
                      <span className="text-xs text-slate-600 font-mono">{item.quantityLabel}</span>
                    </div>
                  </label>
                  <button
                    type="button"
                    onClick={() => onDeleteManualItem(item.id)}
                    aria-label={t(locale, 'shop.removeManualAria', { name: item.name })}
                    className="min-w-[44px] min-h-[44px] rounded-lg text-slate-600 hover:text-red-600 hover:bg-red-50 flex items-center justify-center transition-colors"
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
