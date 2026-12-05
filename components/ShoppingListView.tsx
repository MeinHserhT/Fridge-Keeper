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
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-[var(--text-primary)] tracking-tight text-balance">
            {t(locale, 'shop.title')}
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            {t(locale, 'shop.subtitle')}{' '}
            <span className="tabular-nums font-semibold text-[var(--text-primary)]">
              {t(locale, 'shop.leftToBuy', { count: remainingToBuy })}
            </span>
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <button
            type="button"
            onClick={handleCopy}
            disabled={remainingToBuy === 0}
            className="min-h-[44px] px-4 py-2 text-sm font-semibold rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-45 inline-flex items-center justify-center gap-2 whitespace-nowrap fk-press ui-ease focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-1"
          >
            <span className="relative w-4 h-4 shrink-0" aria-hidden="true">
              <Copy
                className={`w-4 h-4 absolute inset-0 transition-[opacity,transform,filter] duration-200 ease-[var(--ease-out-smooth)] ui-ease ${
                  copied ? 'opacity-0 scale-75 blur-[2px]' : 'opacity-100 scale-100 blur-0'
                }`}
              />
              <Check
                className={`w-4 h-4 absolute inset-0 text-[var(--accent)] transition-[opacity,transform,filter] duration-200 ease-[var(--ease-out-smooth)] ui-ease ${
                  copied ? 'opacity-100 scale-100 blur-0' : 'opacity-0 scale-75 blur-[2px]'
                }`}
              />
            </span>
            <span className="grid text-left">
              <span
                aria-hidden={copied}
                className={`col-start-1 row-start-1 transition-[opacity,filter] duration-200 ease-[var(--ease-out-smooth)] ui-ease ${
                  copied ? 'opacity-0 blur-[2px]' : 'opacity-100 blur-0'
                }`}
              >
                {t(locale, 'shop.copyList')}
              </span>
              <span
                aria-hidden={!copied}
                className={`col-start-1 row-start-1 text-[var(--accent)] transition-[opacity,filter] duration-200 ease-[var(--ease-out-smooth)] ui-ease ${
                  copied ? 'opacity-100 blur-0' : 'opacity-0 blur-[2px]'
                }`}
              >
                {t(locale, 'shop.copiedList')}
              </span>
            </span>
          </button>
          {copyError && (
            <p role="alert" className="text-[13px] text-red-700 font-medium">
              {copyError}
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Auto-Generated Restock List */}
        <section
          aria-label={t(locale, 'shop.autoAria')}
          className="lg:col-span-7 min-w-0 bg-[var(--bg-surface)] rounded-[var(--radius-panel)] border border-[var(--border-subtle)] overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                {t(locale, 'shop.autoTitle')}
              </h2>
              <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
                {t(locale, 'shop.autoSub')}
              </p>
            </div>
            <span className="text-[13px] tabular-nums font-semibold text-[var(--text-secondary)] shrink-0">
              {t(locale, 'common.itemsCount', { count: autoEntries.length })}
            </span>
          </div>

          {autoEntries.length === 0 ? (
            <div className="p-8 text-center">
              <div className="w-10 h-10 rounded-full bg-[var(--accent-soft)] flex items-center justify-center mx-auto mb-3">
                <ShoppingBag className="w-5 h-5 text-[var(--accent)]" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {t(locale, 'shop.wellStocked')}
              </p>
              <p className="text-[13px] text-[var(--text-secondary)] mt-1 max-w-sm mx-auto">
                {t(locale, 'shop.wellStockedSub')}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {autoEntries.map((entry) => (
                <li
                  key={entry.itemId}
                  className={`px-4 py-2.5 flex items-center justify-between gap-3 transition-[background-color] duration-150 ease-[var(--ease-out-smooth)] ui-ease ${
                    entry.checked
                      ? 'bg-[var(--bg-subtle)]/60'
                      : 'hover:bg-[var(--bg-subtle)]/40'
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
                      className="w-5 h-5 rounded border-[var(--border-strong)] accent-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-1 cursor-pointer shrink-0"
                    />
                    <div className="min-w-0">
                      <span
                        className={`block text-sm font-semibold truncate transition-[color] duration-150 ui-ease ${
                          entry.checked
                            ? 'line-through text-[var(--text-muted)]'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {entry.name}
                      </span>
                      <p className="text-[13px] text-[var(--text-secondary)] tabular-nums truncate">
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
                    className="min-h-[44px] px-3.5 py-2 text-[13px] font-semibold rounded-[var(--radius-control)] border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-ink)] hover:bg-teal-100/80 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 fk-press ui-ease focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-1"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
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
          className="lg:col-span-5 min-w-0 bg-[var(--bg-surface)] rounded-[var(--radius-panel)] border border-[var(--border-subtle)] overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                {t(locale, 'shop.extraTitle')}
              </h2>
              <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
                {t(locale, 'shop.extraSub')}
              </p>
            </div>
            {checkedManualCount > 0 && (
              <button
                type="button"
                onClick={onClearCheckedManual}
                className="min-h-[44px] px-3 py-2 text-[13px] font-semibold rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:bg-red-50 hover:text-red-700 hover:border-red-200 whitespace-nowrap fk-press ui-ease focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-1"
              >
                {t(locale, 'shop.clearChecked', { count: checkedManualCount })}
              </button>
            )}
          </div>

          <form
            onSubmit={handleAdd}
            className="p-4 border-b border-[var(--border-subtle)] flex flex-col sm:flex-row gap-2"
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
              className="flex-1 min-w-0 min-h-[44px] px-3 py-2 text-sm border border-[var(--border-strong)] rounded-[var(--radius-control)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:border-[var(--accent)] transition-[border-color,box-shadow] duration-150 ui-ease"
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
              className="w-full sm:w-24 min-h-[44px] px-3 py-2 text-sm border border-[var(--border-strong)] rounded-[var(--radius-control)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:border-[var(--accent)] transition-[border-color,box-shadow] duration-150 ui-ease"
            />
            <button
              type="submit"
              className="min-h-[44px] px-4 py-2 text-sm font-semibold rounded-[var(--radius-control)] bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] inline-flex items-center justify-center gap-1.5 whitespace-nowrap fk-press ui-ease focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-1"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              {t(locale, 'common.add')}
            </button>
          </form>

          {manualItems.length === 0 ? (
            <p className="p-8 text-[13px] text-[var(--text-secondary)] text-center">
              {t(locale, 'shop.noExtras')}
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {manualItems.map((item) => (
                <li
                  key={item.id}
                  className={`px-4 py-2 flex items-center justify-between gap-2 transition-[background-color] duration-150 ease-[var(--ease-out-smooth)] ui-ease ${
                    item.checked
                      ? 'bg-[var(--bg-subtle)]/60'
                      : 'hover:bg-[var(--bg-subtle)]/40'
                  }`}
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
                      className="w-5 h-5 rounded border-[var(--border-strong)] accent-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-1 cursor-pointer shrink-0"
                    />
                    <div className="min-w-0">
                      <span
                        className={`block text-sm font-semibold truncate transition-[color] duration-150 ui-ease ${
                          item.checked
                            ? 'line-through text-[var(--text-muted)]'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {item.name}
                      </span>
                      <span className="text-[13px] text-[var(--text-secondary)] tabular-nums">
                        {item.quantityLabel}
                      </span>
                    </div>
                  </label>
                  <button
                    type="button"
                    onClick={() => onDeleteManualItem(item.id)}
                    aria-label={t(locale, 'shop.removeManualAria', { name: item.name })}
                    className="min-w-[44px] min-h-[44px] rounded-[var(--radius-control)] text-[var(--text-secondary)] hover:text-red-700 hover:bg-red-50 flex items-center justify-center fk-press ui-ease focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-1"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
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
