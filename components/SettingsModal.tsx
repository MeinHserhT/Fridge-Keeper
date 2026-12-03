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
  getTodayIso,
  parseImportedCsvItems,
  parseImportedJsonState,
  SUPPORTED_CURRENCIES,
  VALID_CATEGORIES,
} from '@/lib/inventory-logic';
import { getCategoryLabel, t, type Locale } from '@/lib/i18n';
import Modal from './Modal';

interface SettingsModalProps {
  locale: Locale;
  onChangeLocale: (locale: Locale) => void;
  state: FridgeKeeperState;
  userEmail?: string | null;
  hasUnsyncedChanges?: boolean;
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

const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

export default function SettingsModal({
  locale,
  onChangeLocale,
  state,
  userEmail,
  hasUnsyncedChanges = false,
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
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [pendingJsonImport, setPendingJsonImport] = useState<FridgeKeeperState | null>(null);
  const [shelfDrafts, setShelfDrafts] = useState<Partial<Record<FoodCategory, string>>>({});

  const visibleCategories = showAllCategories ? VALID_CATEGORIES : KEY_SHELF_LIFE_CATEGORIES;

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
      `fridgekeeper-backup-${getTodayIso()}.json`,
      'application/json'
    );
    setStatusMsg({ type: 'ok', text: t(locale, 'settings.exportedJson') });
  };

  const handleExportCsv = () => {
    // Prefix UTF-8 BOM so Microsoft Excel renders Vietnamese diacritics cleanly
    triggerDownload(
      `\uFEFF${exportInventoryToCsv(state.items)}`,
      `fridgekeeper-inventory-${getTodayIso()}.csv`,
      'text/csv;charset=utf-8'
    );
    setStatusMsg({ type: 'ok', text: t(locale, 'settings.exportedCsv') });
  };

  const handleImportFile = (file: File | null | undefined) => {
    if (!file) return;
    if (file.size > MAX_IMPORT_FILE_BYTES) {
      setStatusMsg({ type: 'err', text: t(locale, 'settings.errImportTooLarge') });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const isCsv =
        file.name.toLowerCase().endsWith('.csv') ||
        file.type === 'text/csv' ||
        file.type === 'application/vnd.ms-excel';
      if (isCsv) {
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
    reader.onerror = () => {
      setStatusMsg({ type: 'err', text: t(locale, 'settings.errImportRead') });
    };
    reader.readAsText(file);
  };

  const executeSignOut = async () => {
    if (!onSignOut) return;
    setSigningOut(true);
    try {
      await onSignOut();
    } catch {
      setStatusMsg({ type: 'err', text: t(locale, 'settings.signOutError') });
      setSigningOut(false);
    }
  };

  const clearShelfDraft = (cat: FoodCategory) => {
    setShelfDrafts((prev) => {
      if (!(cat in prev)) return prev;
      const next = { ...prev };
      delete next[cat];
      return next;
    });
  };

  const getShelfDraftValue = (cat: FoodCategory): string => {
    if (cat in shelfDrafts) return shelfDrafts[cat] ?? '';
    const saved = state.settings.shelfLifeOverrides[cat];
    return saved !== undefined ? String(saved) : '';
  };

  const commitShelfLifeOverride = (cat: FoodCategory) => {
    if (!(cat in shelfDrafts)) return;
    const raw = (shelfDrafts[cat] ?? '').trim();
    clearShelfDraft(cat);

    const nextOverrides = { ...state.settings.shelfLifeOverrides };
    if (raw === '') {
      if (nextOverrides[cat] === undefined) return;
      delete nextOverrides[cat];
      onUpdateSettings({ shelfLifeOverrides: nextOverrides });
      return;
    }

    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 1) {
      return;
    }

    const clamped = Math.max(1, Math.min(1825, Math.round(parsed)));
    if (nextOverrides[cat] === clamped) return;
    nextOverrides[cat] = clamped;
    onUpdateSettings({ shelfLifeOverrides: nextOverrides });
  };

  return (
    <Modal ariaLabelledBy="settings-modal-title" onClose={onClose} maxWidthClass="max-w-xl">
      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
        <div>
          <h2 id="settings-modal-title" className="text-lg font-bold text-slate-900">
            {t(locale, 'settings.title')}
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">{t(locale, 'settings.subtitle')}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t(locale, 'settings.closeAria')}
          className="min-w-[44px] min-h-[44px] rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center transition-colors"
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
          <div className="space-y-3 rounded-xl bg-slate-50 border border-slate-200 px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs font-medium text-slate-600">
                  {t(locale, 'settings.signedInAs')}
                </p>
                <p className="text-sm font-semibold text-slate-900 truncate">{userEmail}</p>
                <p className="text-xs text-slate-600">
                  {t(locale, 'settings.accountIsolationNote')}
                </p>
              </div>
              {onSignOut && !confirmSignOut && (
                <button
                  type="button"
                  disabled={signingOut}
                  onClick={() => {
                    if (hasUnsyncedChanges) {
                      setConfirmSignOut(true);
                    } else {
                      void executeSignOut();
                    }
                  }}
                  className="min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1 disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  {signingOut ? t(locale, 'settings.signingOut') : t(locale, 'settings.signOut')}
                </button>
              )}
            </div>

            {confirmSignOut && (
              <div
                role="alert"
                className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 space-y-2.5"
              >
                <p className="font-semibold">{t(locale, 'settings.signOutUnsyncedWarn')}</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={signingOut}
                    onClick={() => void executeSignOut()}
                    className="min-h-[44px] px-3.5 py-2 font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-50 transition-colors"
                  >
                    {signingOut
                      ? t(locale, 'settings.signingOut')
                      : t(locale, 'settings.confirmSignOutLoseData')}
                  </button>
                  <button
                    type="button"
                    disabled={signingOut}
                    onClick={() => setConfirmSignOut(false)}
                    className="min-h-[44px] px-3.5 py-2 font-semibold rounded-lg border border-amber-300 bg-white text-amber-950 hover:bg-amber-100 transition-colors"
                  >
                    {t(locale, 'common.cancel')}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Display Preferences */}
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-slate-900">
            {t(locale, 'settings.displayPrefs')}
          </h3>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-slate-800">
                {t(locale, 'settings.languageTitle')}
              </p>
              <p className="text-xs text-slate-600">{t(locale, 'settings.languageSub')}</p>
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
                className={`min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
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
                className={`min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  locale === 'vi'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Tiếng Việt
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-slate-800">
                {t(locale, 'settings.visualsTitle')}
              </p>
              <p className="text-xs text-slate-600">{t(locale, 'settings.visualsSub')}</p>
            </div>
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                aria-pressed={state.settings.iconStyle === 'illustrated'}
                onClick={() => onUpdateSettings({ iconStyle: 'illustrated' })}
                className={`min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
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
                className={`min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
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
              className="min-h-[44px] px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg"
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
          <p className="text-xs text-slate-600">{t(locale, 'settings.exportImportSub')}</p>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={handleExportJson}
              className="min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              {t(locale, 'settings.exportJson')}
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              {t(locale, 'settings.exportCsv')}
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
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
                    setShelfDrafts({});
                    setStatusMsg({
                      type: 'ok',
                      text: t(locale, 'settings.importedJson', {
                        count: pendingJsonImport.items.length,
                      }),
                    });
                    setPendingJsonImport(null);
                  }}
                  className="min-h-[44px] px-3.5 py-2 font-semibold rounded-lg bg-amber-900 text-white hover:bg-amber-950 transition-colors"
                >
                  {t(locale, 'settings.confirmReplace')}
                </button>
                <button
                  type="button"
                  onClick={() => setPendingJsonImport(null)}
                  className="min-h-[44px] px-3.5 py-2 font-semibold rounded-lg border border-amber-300 bg-white text-amber-950 hover:bg-amber-100 transition-colors"
                >
                  {t(locale, 'common.cancel')}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Default Shelf-Life Days */}
        <div className="space-y-2.5 pt-4 border-t border-slate-100">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                {t(locale, 'settings.shelfOverridesTitle')}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                {t(locale, 'settings.shelfOverridesSub')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAllCategories((v) => !v)}
              className="min-h-[44px] px-2.5 py-1.5 text-xs font-semibold text-teal-800 hover:text-teal-950 underline underline-offset-2 whitespace-nowrap"
            >
              {showAllCategories
                ? t(locale, 'settings.showFewerCategories')
                : t(locale, 'settings.showAllCategories', { count: VALID_CATEGORIES.length })}
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {visibleCategories.map((cat) => (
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
                  value={getShelfDraftValue(cat)}
                  onChange={(e) => setShelfDrafts((d) => ({ ...d, [cat]: e.target.value }))}
                  onBlur={() => commitShelfLifeOverride(cat)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.currentTarget.blur();
                    }
                  }}
                  className="w-full min-h-[44px] px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md"
                />
              </label>
            ))}
          </div>
        </div>

        {/* Data Reset */}
        <div className="space-y-2.5 pt-4 border-t border-slate-100">
          <h3 className="text-sm font-bold text-slate-900">{t(locale, 'settings.resetTitle')}</h3>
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
                  className="min-h-[44px] px-3.5 py-2 font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors"
                >
                  {t(locale, 'settings.confirmClear')}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="min-h-[44px] px-3.5 py-2 font-semibold rounded-lg border border-red-200 bg-white text-red-900 hover:bg-red-100 transition-colors"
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
                className="min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                {t(locale, 'settings.clearKitchen')}
              </button>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
