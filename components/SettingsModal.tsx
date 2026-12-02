'use client';

import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  LogOut,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { AppSettings, FoodCategory, FridgeKeeperState } from '@/lib/types';
import {
  DEFAULT_SHELF_LIFE_DAYS,
  exportInventoryToCsv,
  exportStateToJson,
  parseImportedCsvItems,
  parseImportedJsonState,
  SUPPORTED_CURRENCIES,
} from '@/lib/inventory-logic';
import { getCategoryLabel, t, type Locale } from '@/lib/i18n';

interface SettingsModalProps {
  locale: Locale;
  onChangeLocale: (locale: Locale) => void;
  state: FridgeKeeperState;
  userEmail?: string | null;
  onSignOut?: () => Promise<void>;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onImportState: (nextState: FridgeKeeperState) => void;
  onImportCsvItems: (items: FridgeKeeperState['items']) => void;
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
  locale,
  onChangeLocale,
  state,
  userEmail,
  onSignOut,
  onClose,
  onUpdateSettings,
  onImportState,
  onImportCsvItems,
  onClearAll,
}: SettingsModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [pendingJsonImport, setPendingJsonImport] = useState<FridgeKeeperState | null>(null);
  const [shelfDrafts, setShelfDrafts] = useState<Partial<Record<FoodCategory, string>>>(() => {
    const initial: Partial<Record<FoodCategory, string>> = {};
    for (const cat of KEY_SHELF_LIFE_CATEGORIES) {
      const override = state.settings.shelfLifeOverrides[cat];
      initial[cat] = override !== undefined ? String(override) : '';
    }
    return initial;
  });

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
    setStatusMsg({ type: 'ok', text: t(locale, 'settings.exportedJson') });
  };

  const handleExportCsv = () => {
    triggerDownload(
      exportInventoryToCsv(state.items),
      `fridgekeeper-inventory-${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8'
    );
    setStatusMsg({ type: 'ok', text: t(locale, 'settings.exportedCsv') });
  };

  const handleImportFile = (file: File | null | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      if (file.name.toLowerCase().endsWith('.csv')) {
        const res = parseImportedCsvItems(text);
        if (!res.ok) {
          const errKey =
            res.errorCode === 'CSV_EMPTY'
              ? 'settings.errCsvEmpty'
              : res.errorCode === 'CSV_MISSING_NAME'
                ? 'settings.errCsvMissingName'
                : 'settings.errCsvNoItems';
          setStatusMsg({ type: 'err', text: t(locale, errKey) });
          return;
        }
        onImportCsvItems(res.items);
        setStatusMsg({
          type: 'ok',
          text: t(locale, 'settings.importedCsv', { count: res.items.length }),
        });
      } else {
        const res = parseImportedJsonState(text);
        if (!res.ok) {
          const errKey =
            res.errorCode === 'INVALID_JSON_SHAPE'
              ? 'settings.errInvalidJsonShape'
              : 'settings.errInvalidJson';
          setStatusMsg({ type: 'err', text: t(locale, errKey) });
          return;
        }
        setPendingJsonImport(res.state);
        setStatusMsg(null);
      }
    };
    reader.readAsText(file);
  };

  const commitShelfLifeOverride = (cat: FoodCategory) => {
    const raw = (shelfDrafts[cat] ?? '').trim();
    const nextOverrides = { ...state.settings.shelfLifeOverrides };

    if (raw === '') {
      if (nextOverrides[cat] === undefined) return;
      delete nextOverrides[cat];
      onUpdateSettings({ shelfLifeOverrides: nextOverrides });
      return;
    }

    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 1) {
      const prev = state.settings.shelfLifeOverrides[cat];
      setShelfDrafts((d) => ({ ...d, [cat]: prev !== undefined ? String(prev) : '' }));
      return;
    }

    const clamped = Math.max(1, Math.min(1825, Math.round(parsed)));
    setShelfDrafts((d) => ({ ...d, [cat]: String(clamped) }));
    if (nextOverrides[cat] === clamped) return;
    nextOverrides[cat] = clamped;
    onUpdateSettings({ shelfLifeOverrides: nextOverrides });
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
              {t(locale, 'settings.title')}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">{t(locale, 'settings.subtitle')}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t(locale, 'settings.closeAria')}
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

          {userEmail && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 border border-slate-200 px-4 py-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500">
                  {t(locale, 'settings.signedInAs')}
                </p>
                <p className="text-sm font-semibold text-slate-900 truncate">{userEmail}</p>
              </div>
              {onSignOut && (
                <button
                  type="button"
                  disabled={signingOut}
                  onClick={async () => {
                    setSigningOut(true);
                    try {
                      await onSignOut();
                    } catch {
                      setStatusMsg({ type: 'err', text: t(locale, 'settings.signOutError') });
                      setSigningOut(false);
                    }
                  }}
                  className="min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  {signingOut ? t(locale, 'settings.signingOut') : t(locale, 'settings.signOut')}
                </button>
              )}
            </div>
          )}

          {/* Display Preferences */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              {t(locale, 'settings.displayPrefs')}
            </h3>

            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-800">
                  {t(locale, 'settings.languageTitle')}
                </p>
                <p className="text-xs text-slate-500">{t(locale, 'settings.languageSub')}</p>
              </div>
              <div
                role="group"
                aria-label={t(locale, 'settings.languageTitle')}
                className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
              >
                <button
                  type="button"
                  aria-pressed={locale === 'en'}
                  onClick={() => onChangeLocale('en')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    locale === 'en'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  aria-pressed={locale === 'vi'}
                  onClick={() => onChangeLocale('vi')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    locale === 'vi'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Tiếng Việt
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-slate-800">
                  {t(locale, 'settings.visualsTitle')}
                </p>
                <p className="text-xs text-slate-500">{t(locale, 'settings.visualsSub')}</p>
              </div>
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  aria-pressed={state.settings.iconStyle === 'illustrated'}
                  onClick={() => onUpdateSettings({ iconStyle: 'illustrated' })}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    state.settings.iconStyle === 'illustrated'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t(locale, 'settings.illustrated')}
                </button>
                <button
                  type="button"
                  aria-pressed={state.settings.iconStyle === 'emoji'}
                  onClick={() => onUpdateSettings({ iconStyle: 'emoji' })}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    state.settings.iconStyle === 'emoji'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t(locale, 'settings.emoji')}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4">
              <label
                htmlFor="settings-default-currency"
                className="text-sm font-medium text-slate-800"
              >
                {t(locale, 'settings.defaultCurrency')}
              </label>
              <select
                id="settings-default-currency"
                value={state.settings.defaultCurrency}
                onChange={(e) => onUpdateSettings({ defaultCurrency: e.target.value })}
                className="min-h-[38px] px-3 py-1.5 text-sm font-mono bg-white border border-slate-200 rounded-lg"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Export / Import */}
          <div className="space-y-3 pt-4 border-t border-slate-100">
            <h3 className="text-sm font-bold text-slate-900">
              {t(locale, 'settings.exportImportTitle')}
            </h3>
            <p className="text-xs text-slate-500">{t(locale, 'settings.exportImportSub')}</p>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleExportJson}
                className="min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                {t(locale, 'settings.exportJson')}
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                {t(locale, 'settings.exportCsv')}
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                {t(locale, 'settings.importBtn')}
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

            {pendingJsonImport && (
              <div
                role="alert"
                className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-2.5"
              >
                <p className="font-semibold">
                  {t(locale, 'settings.importJsonConfirm', {
                    items: pendingJsonImport.items.length,
                    receipts: pendingJsonImport.receipts.length,
                  })}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onImportState(pendingJsonImport);
                      setStatusMsg({
                        type: 'ok',
                        text: t(locale, 'settings.importedJson', {
                          count: pendingJsonImport.items.length,
                        }),
                      });
                      setPendingJsonImport(null);
                    }}
                    className="min-h-[40px] px-3.5 py-1.5 font-semibold rounded-lg bg-amber-900 text-white hover:bg-amber-950 transition-colors"
                  >
                    {t(locale, 'settings.confirmReplace')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingJsonImport(null)}
                    className="min-h-[40px] px-3.5 py-1.5 font-semibold rounded-lg border border-amber-300 bg-white text-amber-950 hover:bg-amber-100 transition-colors"
                  >
                    {t(locale, 'common.cancel')}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Default Shelf-Life Days */}
          <div className="space-y-2.5 pt-4 border-t border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {t(locale, 'settings.shelfOverridesTitle')}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {t(locale, 'settings.shelfOverridesSub')}
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {KEY_SHELF_LIFE_CATEGORIES.map((cat) => (
                <label
                  key={cat}
                  className="flex flex-col gap-1 bg-slate-50 rounded-lg p-2.5 border border-slate-100"
                >
                  <span className="text-xs font-medium text-slate-700 truncate">
                    {getCategoryLabel(cat, locale)}
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={1825}
                    placeholder={t(locale, 'settings.defaultDaysPlaceholder', {
                      days: DEFAULT_SHELF_LIFE_DAYS[cat],
                    })}
                    value={shelfDrafts[cat] ?? ''}
                    onChange={(e) =>
                      setShelfDrafts((d) => ({ ...d, [cat]: e.target.value }))
                    }
                    onBlur={() => commitShelfLifeOverride(cat)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.currentTarget.blur();
                      }
                    }}
                    className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Data Reset */}
          <div className="space-y-2.5 pt-4 border-t border-slate-100">
            <h3 className="text-sm font-bold text-slate-900">
              {t(locale, 'settings.resetTitle')}
            </h3>
            {confirmClear ? (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-900 space-y-2.5"
              >
                <p className="font-semibold">{t(locale, 'settings.resetConfirm')}</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClearAll();
                      setConfirmClear(false);
                      setStatusMsg({
                        type: 'ok',
                        text: t(locale, 'settings.clearedMsg'),
                      });
                    }}
                    className="min-h-[40px] px-3.5 py-1.5 font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors"
                  >
                    {t(locale, 'settings.confirmClear')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="min-h-[40px] px-3.5 py-1.5 font-semibold rounded-lg border border-red-200 bg-white text-red-900 hover:bg-red-100 transition-colors"
                  >
                    {t(locale, 'common.cancel')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {t(locale, 'settings.clearKitchen')}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
