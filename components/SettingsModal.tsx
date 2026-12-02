'use client';

import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { AppSettings, FoodCategory, FridgeKeeperState } from '@/lib/types';
import {
  CATEGORY_LABELS,
  DEFAULT_SHELF_LIFE_DAYS,
  exportInventoryToCsv,
  exportStateToJson,
  parseImportedCsvItems,
  parseImportedJsonState,
} from '@/lib/inventory-logic';

interface SettingsModalProps {
  state: FridgeKeeperState;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onImportState: (nextState: FridgeKeeperState) => void;
  onImportCsvItems: (items: FridgeKeeperState['items']) => void;
  onResetDemo: () => void;
  onClearAll: () => void;
}

const KEY_SHELF_LIFE_CATEGORIES: FoodCategory[] = [
  'dairy',
  'bakery',
  'meat',
  'seafood',
  'produce',
  'eggs',
  'grains',
];

export default function SettingsModal({
  state,
  onClose,
  onUpdateSettings,
  onImportState,
  onImportCsvItems,
  onResetDemo,
  onClearAll,
}: SettingsModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const triggerDownload = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    triggerDownload(
      exportStateToJson(state),
      `fridgekeeper-backup-${new Date().toISOString().slice(0, 10)}.json`,
      'application/json'
    );
    setStatusMsg({ type: 'ok', text: 'Exported full inventory backup as JSON.' });
  };

  const handleExportCsv = () => {
    triggerDownload(
      exportInventoryToCsv(state.items),
      `fridgekeeper-inventory-${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8'
    );
    setStatusMsg({ type: 'ok', text: 'Exported inventory items as CSV.' });
  };

  const handleImportFile = (file: File | null | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      if (file.name.toLowerCase().endsWith('.csv')) {
        const res = parseImportedCsvItems(text);
        if (!res.ok) {
          setStatusMsg({ type: 'err', text: res.error });
          return;
        }
        onImportCsvItems(res.items);
        setStatusMsg({
          type: 'ok',
          text: `Imported ${res.items.length} items from CSV into your kitchen.`,
        });
      } else {
        const res = parseImportedJsonState(text);
        if (!res.ok) {
          setStatusMsg({ type: 'err', text: res.error });
          return;
        }
        onImportState(res.state);
        setStatusMsg({
          type: 'ok',
          text: `Restored ${res.state.items.length} items from JSON backup.`,
        });
      }
    };
    reader.readAsText(file);
  };

  const handleShelfLifeChange = (cat: FoodCategory, value: string) => {
    const num = Math.max(1, Math.min(1825, Math.round(Number(value) || DEFAULT_SHELF_LIFE_DAYS[cat])));
    onUpdateSettings({
      shelfLifeOverrides: {
        ...state.settings.shelfLifeOverrides,
        [cat]: num,
      },
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-3"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div>
            <h2 id="settings-modal-title" className="text-lg font-bold text-slate-900">
              Kitchen Settings &amp; Data
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              All inventory data is saved locally in your browser with no account required
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="min-w-[40px] min-h-[40px] rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-6 overflow-y-auto">
          {statusMsg && (
            <div
              role="status"
              className={`flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-medium border ${
                statusMsg.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-900'
              }`}
            >
              {statusMsg.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
              )}
              <span>{statusMsg.text}</span>
            </div>
          )}

          {/* Display Preferences */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Display Preferences</h3>

            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-800">Shelf Item Visuals</p>
                <p className="text-xs text-slate-500">
                  Switch between flat cartoon illustrations and emoji icons
                </p>
              </div>
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ iconStyle: 'illustrated' })}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    state.settings.iconStyle === 'illustrated'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Illustrated
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ iconStyle: 'emoji' })}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    state.settings.iconStyle === 'emoji'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Emoji
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4">
              <label htmlFor="settings-default-currency" className="text-sm font-medium text-slate-800">
                Default Currency (Manual Entry)
              </label>
              <select
                id="settings-default-currency"
                value={state.settings.defaultCurrency}
                onChange={(e) => onUpdateSettings({ defaultCurrency: e.target.value })}
                className="min-h-[38px] px-3 py-1.5 text-sm font-mono bg-white border border-slate-200 rounded-lg"
              >
                {['USD', 'MYR', 'VND', 'JPY', 'THB', 'CNY', 'SGD', 'EUR', 'GBP'].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Export / Import */}
          <div className="space-y-3 pt-4 border-t border-slate-100">
            <h3 className="text-sm font-bold text-slate-900">Export &amp; Import Inventory</h3>
            <p className="text-xs text-slate-500">
              Back up your fridge, cabinet, receipts, and usage log as JSON, or export items to CSV.
            </p>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleExportJson}
                className="min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Export JSON
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                Import JSON / CSV
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,.csv,application/json,text/csv"
                className="hidden"
                onChange={(e) => {
                  handleImportFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </div>
          </div>

          {/* Default Shelf-Life Days */}
          <div className="space-y-3 pt-4 border-t border-slate-100">
            <h3 className="text-sm font-bold text-slate-900">Expiry Alert Estimates (Days)</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {KEY_SHELF_LIFE_CATEGORIES.map((cat) => (
                <label
                  key={cat}
                  className="flex flex-col gap-1 bg-slate-50 rounded-lg p-2.5 border border-slate-100"
                >
                  <span className="text-xs font-medium text-slate-700 truncate">
                    {CATEGORY_LABELS[cat]}
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={1825}
                    value={
                      state.settings.shelfLifeOverrides[cat] ?? DEFAULT_SHELF_LIFE_DAYS[cat]
                    }
                    onChange={(e) => handleShelfLifeChange(cat, e.target.value)}
                    className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Data Reset */}
          <div className="space-y-2.5 pt-4 border-t border-slate-100">
            <h3 className="text-sm font-bold text-slate-900">Kitchen Data Reset</h3>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onResetDemo();
                  setStatusMsg({ type: 'ok', text: 'Reloaded sample demo kitchen.' });
                }}
                className="min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Load Demo Kitchen
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setStatusMsg({ type: 'ok', text: 'Cleared all inventory items and receipts.' });
                }}
                className="min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear Kitchen
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
