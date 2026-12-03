'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MotionConfig } from 'motion/react';
import {
  AlertTriangle,
  BarChart3,
  Clock,
  Cloud,
  CloudOff,
  Download,
  Hand,
  History,
  RefreshCw,
  Refrigerator,
  ScanLine,
  Search,
  Settings,
  ShoppingCart,
  Undo2,
} from 'lucide-react';
import type {
  ActiveTab,
  AppSettings,
  FridgeKeeperState,
  GroceryUnit,
  InventoryItem,
  ParsedReceiptDraft,
  ShelfZone,
  StorageLocation,
} from '@/lib/types';
import {
  applyQuantityChange,
  assignShelfZone,
  buildAutoShoppingList,
  capUsageLog,
  computeSpendingInsights,
  exportStateToJson,
  formatFeedbackDelta,
  formatQuantityBadge,
  generateUniqueId,
  getDefaultTapUseAmount,
  getDisplayItemName,
  getItemAlertStatus,
  getTodayIso,
  mergeDraftIntoInventory,
  roundQty,
} from '@/lib/inventory-logic';
import { hasKitchenUserData } from '@/lib/storage';
import { useKitchenSync } from '@/hooks/use-kitchen-sync';
import {
  getCategoryLabel,
  getInitialLocale,
  saveLocale,
  t,
  type Locale,
} from '@/lib/i18n';
import dynamic from 'next/dynamic';
import VisualKitchen from './VisualKitchen';
import ItemDetailModal from './ItemDetailModal';
import ShoppingListView from './ShoppingListView';
import InsightsDashboard from './InsightsDashboard';
import HistoryView from './HistoryView';
import SignInGate, { triggerSignOut } from './SignInGate';
import type { FeedbackPopData } from './FeedbackPop';

const ReceiptScannerModal = dynamic(() => import('./ReceiptScannerModal'), { ssr: false });
const SettingsModal = dynamic(() => import('./SettingsModal'), { ssr: false });

interface AuthenticatedAppUser {
  email: string;
  name: string;
  uid: string;
}

interface AuthState {
  status: 'checking' | 'authenticated' | 'unauthenticated' | 'forbidden';
  user: AuthenticatedAppUser | null;
  deniedEmail?: string | null;
  authErrorCode?: string | null;
}

function formatSyncTime(iso: string | null, locale: Locale): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString(locale === 'vi' ? 'vi-VN' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function downloadJsonFile(content: string, filename: string): void {
  const blob = new Blob([content], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function FridgeKeeperApp() {
  const [locale, setLocale] = useState<Locale>('en');
  const [auth, setAuth] = useState<AuthState>({
    status: 'checking',
    user: null,
  });
  const [legacyExported, setLegacyExported] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('kitchen');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [useTodayMode, setUseTodayMode] = useState(false);
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'expiring' | 'empty'>('all');
  const [mobilePane, setMobilePane] = useState<'all' | 'fridge' | 'cabinet'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [newlyAddedIds, setNewlyAddedIds] = useState<string[]>([]);
  const [recentFeedback, setRecentFeedback] = useState<Record<string, FeedbackPopData>>({});
  const feedbackTimersRef = useRef<Map<string, number>>(new Map());
  const feedbackSeqRef = useRef(0);
  const newlyAddedTimerRef = useRef<number | null>(null);
  const [lastUsageToast, setLastUsageToast] = useState<{
    entryId: string;
    message: string;
  } | null>(null);
  const [insightsCurrency, setInsightsCurrency] = useState<string | undefined>(undefined);
  const [todayIso, setTodayIso] = useState<string>(() => getTodayIso());

  const handleChangeLocale = (nextLocale: Locale) => {
    setLocale(nextLocale);
    saveLocale(nextLocale);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = nextLocale;
    }
  };

  const fetchAuthMe = useCallback(async (urlError: string | null = null) => {
    try {
      const res = await fetch('/api/auth/me', { cache: 'no-store' });
      const data = (await res.json().catch(() => ({}))) as {
        authenticated?: boolean;
        user?: { email: string; name: string; uid?: string };
        reason?: string;
        email?: string;
      };
      if (res.ok && data.authenticated && data.user && data.user.uid) {
        setAuth({
          status: 'authenticated',
          user: {
            email: data.user.email,
            name: data.user.name,
            uid: data.user.uid,
          },
        });
        return;
      }
      if (res.status === 403 || data.reason === 'forbidden') {
        setAuth({
          status: 'forbidden',
          user: null,
          deniedEmail: data.email ?? null,
          authErrorCode: urlError,
        });
        return;
      }
      setAuth({
        status: 'unauthenticated',
        user: null,
        authErrorCode: urlError,
      });
    } catch {
      setAuth({
        status: 'unauthenticated',
        user: null,
        authErrorCode: urlError,
      });
    }
  }, []);

  const handleAuthRevoked = useCallback((statusCode: 401 | 403) => {
    setSettingsOpen(false);
    setScannerOpen(false);
    setSelectedItemId(null);
    setAuth((prev) => ({
      status: statusCode === 403 ? 'forbidden' : 'unauthenticated',
      user: null,
      deniedEmail: statusCode === 403 ? (prev.user?.email ?? null) : null,
    }));
  }, []);

  const authenticatedUid =
    auth.status === 'authenticated' && auth.user?.uid ? auth.user.uid : null;

  const {
    state,
    hydrated,
    syncStatus,
    lastSyncedAt,
    storageWarningKey,
    clearStorageWarning,
    legacyPrompt,
    updateState: setState,
    triggerSyncNow,
    resolveLegacyMergeOrUpload,
    resolveLegacyUseCloudOrDiscard,
    clearLocalForSignOut,
  } = useKitchenSync({
    uid: authenticatedUid,
    onAuthRevoked: handleAuthRevoked,
  });

  useEffect(() => {
    const urlError = new URLSearchParams(window.location.search).get('error');
    const timer = window.setTimeout(() => {
      const initialLocale = getInitialLocale();
      setLocale(initialLocale);
      document.documentElement.lang = initialLocale;
      void fetchAuthMe(urlError);
    }, 0);
    return () => {
      window.clearTimeout(timer);
    };
  }, [fetchAuthMe]);

  useEffect(() => {
    const refreshToday = () => {
      const next = getTodayIso();
      setTodayIso((prev) => (prev === next ? prev : next));
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') refreshToday();
    };
    window.addEventListener('focus', refreshToday);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', refreshToday);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const selectedItem = useMemo(
    () => state.items.find((i) => i.id === selectedItemId) ?? null,
    [state.items, selectedItemId]
  );

  // Derived alerts summary
  const alertSummary = useMemo(() => {
    let active = 0;
    let low = 0;
    let expiring = 0;
    let empty = 0;
    for (const item of state.items) {
      const a = getItemAlertStatus(item, todayIso, state.settings.shelfLifeOverrides);
      if (a.isDepleted) {
        empty += 1;
      } else {
        active += 1;
        if (a.isLowStock) low += 1;
        if (a.expiryStatus === 'soon' || a.expiryStatus === 'expired') expiring += 1;
      }
    }
    return { active, low, expiring, empty };
  }, [state.items, todayIso, state.settings.shelfLifeOverrides]);

  // Filtered items for visual shelves (matches EN, VI, originalName, and localized category label)
  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.items.filter((item) => {
      if (q) {
        const hay = `${item.englishName} ${item.vietnameseName ?? ''} ${item.originalName} ${item.category} ${getCategoryLabel(item.category, locale)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (stockFilter === 'all') return true;
      const a = getItemAlertStatus(item, todayIso, state.settings.shelfLifeOverrides);
      if (stockFilter === 'empty') return a.isDepleted;
      if (stockFilter === 'low') return a.isLowStock;
      if (stockFilter === 'expiring') {
        return !a.isDepleted && (a.expiryStatus === 'soon' || a.expiryStatus === 'expired');
      }
      return true;
    });
  }, [state.items, searchQuery, stockFilter, todayIso, state.settings.shelfLifeOverrides, locale]);

  const autoShoppingEntries = useMemo(
    () =>
      buildAutoShoppingList(
        state.items,
        todayIso,
        state.checkedAutoShoppingIds,
        state.settings.shelfLifeOverrides,
        locale
      ),
    [state.items, todayIso, state.checkedAutoShoppingIds, state.settings.shelfLifeOverrides, locale]
  );

  const insights = useMemo(() => {
    if (activeTab !== 'insights') return null;
    return computeSpendingInsights(
      state.receipts,
      state.items,
      state.usageLog,
      todayIso,
      state.settings.defaultCurrency,
      insightsCurrency,
      locale
    );
  }, [
    activeTab,
    state.receipts,
    state.items,
    state.usageLog,
    todayIso,
    state.settings.defaultCurrency,
    insightsCurrency,
    locale,
  ]);

  useEffect(() => {
    const timers = feedbackTimersRef.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
      if (newlyAddedTimerRef.current !== null) {
        window.clearTimeout(newlyAddedTimerRef.current);
      }
    };
  }, []);

  const triggerBatchFeedback = (
    entries: Array<{ itemId: string; delta: number; unit: GroceryUnit }>
  ) => {
    const valid = entries.filter((e) => Math.abs(e.delta) > 0);
    if (valid.length === 0) return;

    const packLabel = t(locale, 'common.packShort');
    const batchUpdates: Record<string, FeedbackPopData> = {};
    for (const entry of valid) {
      const existingTimer = feedbackTimersRef.current.get(entry.itemId);
      if (existingTimer !== undefined) {
        window.clearTimeout(existingTimer);
      }
      const seq = ++feedbackSeqRef.current;
      const text = formatFeedbackDelta(entry.delta, entry.unit, packLabel);
      batchUpdates[entry.itemId] = { text, seq };

      const timerId = window.setTimeout(() => {
        feedbackTimersRef.current.delete(entry.itemId);
        setRecentFeedback((prev) => {
          if (prev[entry.itemId]?.seq !== seq) return prev;
          const copy = { ...prev };
          delete copy[entry.itemId];
          return copy;
        });
      }, 950);
      feedbackTimersRef.current.set(entry.itemId, timerId);
    }

    setRecentFeedback((prev) => ({ ...prev, ...batchUpdates }));
  };

  const triggerFeedback = (itemId: string, delta: number, unit: GroceryUnit) => {
    triggerBatchFeedback([{ itemId, delta, unit }]);
  };

  // Handlers
  const handleAdjustQuantity = (
    itemId: string,
    delta: number,
    deltaUnit?: GroceryUnit
  ) => {
    const target = state.items.find((i) => i.id === itemId);
    if (!target) return;
    const effectiveUnit = deltaUnit ?? target.unit;
    const { nextQuantity, actualUsed } = applyQuantityChange(target, delta, effectiveUnit);
    const addedAmount = roundQty(nextQuantity - target.quantity);

    const logEntryId = generateUniqueId('use');
    const newEntry =
      actualUsed > 0
        ? {
            id: logEntryId,
            itemId: target.id,
            itemName: target.englishName,
            amountUsed: actualUsed,
            unit: target.unit,
            date: todayIso,
            timestamp: new Date().toISOString(),
          }
        : null;

    setState((prev) => ({
      ...prev,
      items: prev.items.map((i) =>
        i.id === itemId
          ? {
              ...i,
              quantity: nextQuantity,
              initialQuantity: Math.max(i.initialQuantity, nextQuantity),
            }
          : i
      ),
      usageLog: newEntry ? capUsageLog([newEntry, ...prev.usageLog]) : prev.usageLog,
      checkedAutoShoppingIds:
        nextQuantity > 0
          ? prev.checkedAutoShoppingIds.filter((id) => id !== itemId)
          : prev.checkedAutoShoppingIds,
    }));

    if (newEntry) {
      triggerFeedback(itemId, -actualUsed, target.unit);
      const usedStr = formatQuantityBadge(actualUsed, target.unit, {
        emptyLabel: t(locale, 'common.empty'),
        packLabel: t(locale, 'common.packShort'),
      });
      setLastUsageToast({
        entryId: logEntryId,
        message: t(locale, 'kitchen.loggedUsage', {
          amount: usedStr,
          name: getDisplayItemName(target, locale),
        }),
      });
    } else if (addedAmount > 0) {
      triggerFeedback(itemId, addedAmount, target.unit);
    }
  };

  const handleQuickUseTap = (item: InventoryItem) => {
    if (item.quantity <= 0) {
      setSelectedItemId(item.id);
      return;
    }
    const step = getDefaultTapUseAmount(item);
    handleAdjustQuantity(item.id, -step.amount, step.unit);
  };

  const handleMoveLocation = (
    itemId: string,
    location: StorageLocation,
    explicitZone?: ShelfZone
  ) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.map((item) =>
        item.id === itemId
          ? {
              ...item,
              location,
              shelfZone: explicitZone ?? assignShelfZone(location, item.category),
            }
          : item
      ),
    }));
  };

  const handleRestockFull = (itemId: string) => {
    const target = state.items.find((i) => i.id === itemId);
    const addedAmount = target ? roundQty(target.initialQuantity - target.quantity) : 0;

    setState((prev) => ({
      ...prev,
      items: prev.items.map((item) =>
        item.id === itemId
          ? {
              ...item,
              quantity: item.initialQuantity,
              purchaseDate: todayIso,
            }
          : item
      ),
      checkedAutoShoppingIds: prev.checkedAutoShoppingIds.filter((id) => id !== itemId),
    }));

    if (target && addedAmount > 0) {
      triggerFeedback(itemId, addedAmount, target.unit);
    }
  };

  const handleDeleteItem = (itemId: string) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.filter((i) => i.id !== itemId),
      checkedAutoShoppingIds: prev.checkedAutoShoppingIds.filter((id) => id !== itemId),
    }));
  };

  const handleDeleteReceipt = (receiptId: string) => {
    setState((prev) => ({
      ...prev,
      receipts: prev.receipts.filter((r) => r.id !== receiptId),
    }));
  };

  const handleConfirmReceipt = (draft: ParsedReceiptDraft) => {
    const { receipt, nextItems, affectedIds, feedbackDeltas } = mergeDraftIntoInventory(
      state.items,
      draft
    );
    const affectedSet = new Set(affectedIds);

    setState((prev) => ({
      ...prev,
      items: nextItems,
      receipts: [receipt, ...prev.receipts],
      checkedAutoShoppingIds: prev.checkedAutoShoppingIds.filter((id) => !affectedSet.has(id)),
    }));
    setScannerOpen(false);
    setActiveTab('kitchen');
    setStockFilter('all');
    setSearchQuery('');
    setMobilePane('all');
    setNewlyAddedIds(affectedIds);
    if (newlyAddedTimerRef.current !== null) {
      window.clearTimeout(newlyAddedTimerRef.current);
    }
    newlyAddedTimerRef.current = window.setTimeout(() => setNewlyAddedIds([]), 2800);
    triggerBatchFeedback(feedbackDeltas);
  };

  const handleUndoUsage = (entryId: string) => {
    const entry = state.usageLog.find((u) => u.id === entryId);
    if (!entry) return;
    const target = state.items.find((i) => i.id === entry.itemId);
    const restoredAmount = target
      ? roundQty(
          Math.min(target.initialQuantity, roundQty(target.quantity + entry.amountUsed)) -
            target.quantity
        )
      : 0;

    setState((prev) => ({
      ...prev,
      items: prev.items.map((item) =>
        item.id === entry.itemId
          ? {
              ...item,
              quantity: Math.min(
                item.initialQuantity,
                roundQty(item.quantity + entry.amountUsed)
              ),
            }
          : item
      ),
      usageLog: prev.usageLog.filter((u) => u.id !== entryId),
    }));

    if (target && restoredAmount > 0) {
      triggerFeedback(entry.itemId, restoredAmount, target.unit);
    }
    if (lastUsageToast?.entryId === entryId) {
      setLastUsageToast(null);
    }
  };

  const handleUpdateSettings = (patch: Partial<AppSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  };

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'kitchen', label: t(locale, 'nav.kitchen'), icon: Refrigerator },
    { id: 'shopping', label: t(locale, 'nav.shopping'), icon: ShoppingCart },
    { id: 'insights', label: t(locale, 'nav.insights'), icon: BarChart3 },
    { id: 'history', label: t(locale, 'nav.history'), icon: History },
  ];

  const shoppingBadgeCount =
    autoShoppingEntries.filter((e) => !e.checked).length +
    state.manualShoppingList.filter((m) => !m.checked).length;

  const handleSignOut = async () => {
    await triggerSignOut();
    clearLocalForSignOut();
    setLegacyExported(false);
    setSettingsOpen(false);
    setScannerOpen(false);
    setSelectedItemId(null);
    setAuth({ status: 'unauthenticated', user: null });
  };

  if (auth.status !== 'authenticated') {
    return (
      <SignInGate
        status={auth.status}
        locale={locale}
        onChangeLocale={handleChangeLocale}
        deniedEmail={auth.deniedEmail}
        authErrorCode={auth.authErrorCode}
        onSignedIn={(signedInUser) => {
          const maybeWithUid = signedInUser as { email: string; name: string; uid?: string };
          if (maybeWithUid.uid) {
            setAuth({
              status: 'authenticated',
              user: {
                email: maybeWithUid.email,
                name: maybeWithUid.name,
                uid: maybeWithUid.uid,
              },
            });
          } else {
            setAuth({ status: 'checking', user: null });
            void fetchAuthMe();
          }
        }}
        onForbidden={(email) =>
          setAuth({ status: 'forbidden', user: null, deniedEmail: email })
        }
        onSignOut={handleSignOut}
      />
    );
  }

  if (!hydrated) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F6F8F9]">
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
            <span className="text-lg font-extrabold tracking-tight text-slate-900 font-display">
              {t(locale, 'app.name')}
            </span>
          </div>
        </header>
        <main className="flex-1 flex items-center justify-center p-6">
          <p role="status" className="text-sm font-medium text-slate-600">
            {t(locale, 'app.loadingKitchen')}
          </p>
        </main>
      </div>
    );
  }

  const hasActiveFilter = stockFilter !== 'all' || searchQuery.trim().length > 0;
  const lowOrEmptyCount = alertSummary.low + alertSummary.empty;
  const formattedSyncTime = formatSyncTime(lastSyncedAt, locale);
  const syncStatusLabel =
    syncStatus === 'syncing'
      ? t(locale, 'sync.syncing')
      : syncStatus === 'offline'
        ? t(locale, 'sync.offline')
        : syncStatus === 'error'
          ? t(locale, 'sync.error')
          : syncStatus === 'pending'
            ? t(locale, 'sync.pending')
            : formattedSyncTime
              ? t(locale, 'sync.syncedTime', { time: formattedSyncTime })
              : t(locale, 'sync.synced');
  const syncNeedsRetry =
    syncStatus === 'error' || syncStatus === 'offline' || syncStatus === 'pending';
  const legacyHasCloudData = Boolean(
    legacyPrompt?.cloudState && hasKitchenUserData(legacyPrompt.cloudState)
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col pb-16 md:pb-0">
        {/* Top Bar (solid white, zero backdrop-blur per R-10 / P4) */}
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
            <button
              type="button"
              onClick={() => setActiveTab('kitchen')}
              className="min-h-[44px] text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 font-display"
            >
              {t(locale, 'app.name')}
            </button>

            <nav
              aria-label={t(locale, 'nav.primaryAria')}
              className="hidden md:flex items-center gap-7 text-sm font-medium"
            >
              {navItems.map((nav) => {
                const isActive = activeTab === nav.id;
                return (
                  <button
                    key={nav.id}
                    type="button"
                    onClick={() => setActiveTab(nav.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`min-h-[44px] py-3 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'border-teal-700 text-teal-800 font-semibold'
                        : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {nav.label}
                    {nav.id === 'shopping' && shoppingBadgeCount > 0 && (
                      <span className="ml-1.5 font-mono tabular-nums text-xs text-teal-700">
                        ({shoppingBadgeCount})
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center shrink-0">
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="min-h-[44px] px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
              >
                <ScanLine className="w-4 h-4" aria-hidden="true" />
                {t(locale, 'nav.scanReceipt')}
              </button>
            </div>
          </div>
        </header>

        {/* MAIN VIEWPORT */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-4 space-y-4">
          {storageWarningKey && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs sm:text-sm text-red-900"
            >
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
                <span>{t(locale, storageWarningKey)}</span>
              </div>
              <button
                type="button"
                onClick={clearStorageWarning}
                className="min-h-[44px] px-2 text-xs font-semibold text-red-800 hover:text-red-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 rounded-md whitespace-nowrap"
              >
                {t(locale, 'common.dismiss')}
              </button>
            </div>
          )}

          {legacyPrompt && (
            <section
              role="alert"
              aria-labelledby="legacy-sync-title"
              className="rounded-xl bg-amber-50 border border-amber-300 p-4 text-amber-950 space-y-3"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle
                  className="w-4 h-4 text-amber-800 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="space-y-1 min-w-0">
                  <h2 id="legacy-sync-title" className="text-sm font-bold text-amber-950">
                    {t(locale, 'sync.legacyTitle')}
                  </h2>
                  <p className="text-xs sm:text-sm text-amber-950">
                    {legacyHasCloudData
                      ? t(locale, 'sync.legacyConflictBody', {
                          localItems: legacyPrompt.localState.items.length,
                          cloudItems: legacyPrompt.cloudState?.items.length ?? 0,
                        })
                      : t(locale, 'sync.legacyEmptyCloudBody', {
                          localItems: legacyPrompt.localState.items.length,
                        })}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    downloadJsonFile(
                      exportStateToJson(legacyPrompt.localState),
                      `fridgekeeper-local-backup-${todayIso}.json`
                    );
                    setLegacyExported(true);
                  }}
                  className="min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-lg border border-amber-400 bg-white text-amber-950 hover:bg-amber-100 active:bg-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1 inline-flex items-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  {legacyExported
                    ? t(locale, 'sync.legacyExported')
                    : t(locale, 'sync.legacyExportBtn')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLegacyExported(false);
                    resolveLegacyMergeOrUpload();
                  }}
                  className="min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 active:bg-teal-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1 transition-colors"
                >
                  {legacyHasCloudData
                    ? t(locale, 'sync.legacyMergeBtn')
                    : t(locale, 'sync.legacyUploadBtn')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLegacyExported(false);
                    resolveLegacyUseCloudOrDiscard();
                  }}
                  className="min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-lg border border-amber-300 bg-white text-amber-950 hover:bg-amber-100 active:bg-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1 transition-colors"
                >
                  {legacyHasCloudData
                    ? t(locale, 'sync.legacyUseCloudBtn')
                    : t(locale, 'sync.legacyDiscardBtn')}
                </button>
              </div>
            </section>
          )}

          {/* Calm Cloud Sync Status Strip (consistent height, zero glowing/pulsing dots) */}
          <div
            aria-label={t(locale, 'sync.statusAria')}
            className={`min-h-[44px] flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-1 text-xs ${
              syncStatus === 'error'
                ? 'bg-red-50 border-red-200 text-red-900'
                : syncStatus === 'offline' || syncStatus === 'pending'
                  ? 'bg-amber-50 border-amber-200 text-amber-950'
                  : 'bg-white border-slate-200 text-slate-700'
            }`}
          >
            <div
              role="status"
              aria-live="polite"
              className="flex items-center gap-2 min-w-0 font-medium"
            >
              {syncStatus === 'error' ? (
                <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" aria-hidden="true" />
              ) : syncStatus === 'offline' ? (
                <CloudOff className="w-4 h-4 text-amber-800 shrink-0" aria-hidden="true" />
              ) : syncStatus === 'syncing' ? (
                <RefreshCw className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
              ) : (
                <Cloud className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
              )}
              <span className="truncate">{syncStatusLabel}</span>
            </div>
            <button
              type="button"
              disabled={syncStatus === 'syncing'}
              onClick={triggerSyncNow}
              className={`min-h-[44px] px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-1 disabled:opacity-50 ${
                syncStatus === 'error'
                  ? 'border-red-300 bg-white text-red-900 hover:bg-red-100 active:bg-red-200'
                  : syncStatus === 'offline' || syncStatus === 'pending'
                    ? 'border-amber-300 bg-white text-amber-950 hover:bg-amber-100 active:bg-amber-200'
                    : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 active:bg-slate-200'
              }`}
            >
              {syncNeedsRetry ? t(locale, 'sync.retry') : t(locale, 'sync.syncNow')}
            </button>
          </div>

          {activeTab === 'kitchen' && (
            <>
              {/* Compact Hero & Live Inventory Summary */}
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight text-balance">
                    {t(locale, 'kitchen.title')}
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-600 mt-0.5 font-mono tabular-nums">
                    {t(locale, 'kitchen.summary', {
                      active: alertSummary.active,
                      low: alertSummary.low,
                      expiring: alertSummary.expiring,
                      empty: alertSummary.empty,
                    })}
                  </p>
                </div>

                {/* Workspace Toolbar */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setUseTodayMode((v) => !v)}
                    aria-pressed={useTodayMode}
                    className={`min-h-[44px] px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-xl border inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
                      useTodayMode
                        ? 'bg-teal-700 text-white border-teal-700 shadow-sm'
                        : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <Hand className="w-4 h-4" aria-hidden="true" />
                    {useTodayMode
                      ? t(locale, 'kitchen.useTodayOn')
                      : t(locale, 'kitchen.useTodayMode')}
                  </button>

                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    aria-label={t(locale, 'kitchen.settingsAria')}
                    className="min-h-[44px] px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Settings className="w-4 h-4" aria-hidden="true" />
                    {t(locale, 'kitchen.settingsBtn')}
                  </button>
                </div>
              </div>

              {/* Filter & Search Bar */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  {/* Stock Status Filter Buttons */}
                  <div
                    role="group"
                    aria-label={t(locale, 'kitchen.filterGroupAria')}
                    className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg"
                  >
                    {(
                      [
                        { id: 'all', label: t(locale, 'kitchen.filterAll') },
                        {
                          id: 'low',
                          label: t(locale, 'kitchen.filterLow', { count: alertSummary.low }),
                        },
                        {
                          id: 'expiring',
                          label: t(locale, 'kitchen.filterExpiring', {
                            count: alertSummary.expiring,
                          }),
                        },
                        {
                          id: 'empty',
                          label: t(locale, 'kitchen.filterEmpty', { count: alertSummary.empty }),
                        },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        aria-pressed={stockFilter === f.id}
                        onClick={() => setStockFilter(f.id)}
                        className={`min-h-[44px] px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                          stockFilter === f.id
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  {/* Mobile/Tablet Pane Switcher */}
                  <div
                    role="group"
                    aria-label={t(locale, 'kitchen.paneGroupAria')}
                    className="inline-flex lg:hidden items-center gap-1 p-1 bg-slate-100 rounded-lg"
                  >
                    {(
                      [
                        { id: 'all', label: t(locale, 'kitchen.paneBoth') },
                        { id: 'fridge', label: t(locale, 'kitchen.paneFridge') },
                        { id: 'cabinet', label: t(locale, 'kitchen.paneCabinet') },
                      ] as const
                    ).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        aria-pressed={mobilePane === p.id}
                        onClick={() => setMobilePane(p.id)}
                        className={`min-h-[44px] px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                          mobilePane === p.id
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Search Input */}
                <div className="relative w-full md:w-64">
                  <Search
                    className="w-4 h-4 text-slate-600 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <label htmlFor="kitchen-search" className="sr-only">
                    {t(locale, 'kitchen.searchLabel')}
                  </label>
                  <input
                    id="kitchen-search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t(locale, 'kitchen.searchPlaceholder')}
                    className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
              </div>

              {/* Active Alerts Strip (non-color-only) */}
              {(alertSummary.expiring > 0 || lowOrEmptyCount > 0) && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50 border border-amber-200 px-4 py-2 text-xs sm:text-sm text-amber-950">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    {alertSummary.expiring > 0 && (
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <Clock className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
                        {alertSummary.expiring === 1
                          ? t(locale, 'kitchen.alertExpiringOne')
                          : t(locale, 'kitchen.alertExpiringMany', {
                              count: alertSummary.expiring,
                            })}
                      </span>
                    )}
                    {lowOrEmptyCount > 0 && (
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
                        {lowOrEmptyCount === 1
                          ? t(locale, 'kitchen.alertShoppingOne')
                          : t(locale, 'kitchen.alertShoppingMany', { count: lowOrEmptyCount })}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('shopping')}
                    className="min-h-[44px] px-1 text-xs font-bold text-amber-900 underline underline-offset-2 hover:text-amber-950 whitespace-nowrap"
                  >
                    {t(locale, 'kitchen.viewShoppingList')}
                  </button>
                </div>
              )}

              {/* Empty Search/Filter Result Notice */}
              {state.items.length > 0 && hasActiveFilter && filteredItems.length === 0 && (
                <div
                  role="status"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white border border-slate-200 px-4 py-2 text-sm text-slate-700"
                >
                  <span>{t(locale, 'kitchen.noFilterMatch')}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setStockFilter('all');
                      setSearchQuery('');
                    }}
                    className="min-h-[44px] px-2 text-xs font-semibold text-teal-800 hover:text-teal-950 underline underline-offset-2 whitespace-nowrap"
                  >
                    {t(locale, 'kitchen.resetFilters')}
                  </button>
                </div>
              )}

              {/* ILLUSTRATED FRIDGE & WOODEN CABINET */}
              <VisualKitchen
                locale={locale}
                items={filteredItems}
                todayIso={todayIso}
                iconStyle={state.settings.iconStyle}
                useTodayMode={useTodayMode}
                newlyAddedIds={newlyAddedIds}
                recentFeedback={recentFeedback}
                mobilePane={mobilePane}
                shelfLifeOverrides={state.settings.shelfLifeOverrides}
                onSelectItem={(item) => setSelectedItemId(item.id)}
                onQuickUseTap={handleQuickUseTap}
                onDropMoveItem={handleMoveLocation}
              />
            </>
          )}

          {activeTab === 'shopping' && (
            <ShoppingListView
              locale={locale}
              autoEntries={autoShoppingEntries}
              manualItems={state.manualShoppingList}
              onToggleAutoCheck={(itemId) =>
                setState((prev) => ({
                  ...prev,
                  checkedAutoShoppingIds: prev.checkedAutoShoppingIds.includes(itemId)
                    ? prev.checkedAutoShoppingIds.filter((id) => id !== itemId)
                    : [...prev.checkedAutoShoppingIds, itemId],
                }))
              }
              onRestockItem={handleRestockFull}
              onAddManualItem={(name, quantityLabel) =>
                setState((prev) => ({
                  ...prev,
                  manualShoppingList: [
                    { id: generateUniqueId('man'), name, quantityLabel, checked: false },
                    ...prev.manualShoppingList,
                  ],
                }))
              }
              onToggleManualCheck={(id) =>
                setState((prev) => ({
                  ...prev,
                  manualShoppingList: prev.manualShoppingList.map((m) =>
                    m.id === id ? { ...m, checked: !m.checked } : m
                  ),
                }))
              }
              onDeleteManualItem={(id) =>
                setState((prev) => ({
                  ...prev,
                  manualShoppingList: prev.manualShoppingList.filter((m) => m.id !== id),
                }))
              }
            />
          )}

          {activeTab === 'insights' && insights && (
            <InsightsDashboard
              locale={locale}
              insights={insights}
              selectedCurrency={insightsCurrency}
              onSelectCurrency={setInsightsCurrency}
              activeItemCount={alertSummary.active}
              lowOrExpiringCount={alertSummary.low + alertSummary.expiring}
            />
          )}

          {activeTab === 'history' && (
            <HistoryView
              locale={locale}
              items={state.items}
              usageLog={state.usageLog}
              receipts={state.receipts}
              onUndoUsage={handleUndoUsage}
              onDeleteReceipt={handleDeleteReceipt}
            />
          )}
        </main>

        {/* Fixed Undo Toast so tapping items never shifts the shelves */}
        {lastUsageToast && (
          <div
            role="status"
            className="fixed bottom-16 md:bottom-4 right-4 left-4 md:left-auto md:max-w-md z-40 flex items-center justify-between gap-3 rounded-xl bg-slate-900 text-white px-4 py-1.5 text-xs sm:text-sm shadow-lg border border-slate-700"
          >
            <span className="truncate">{lastUsageToast.message}</span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleUndoUsage(lastUsageToast.entryId)}
                className="min-h-[44px] px-2 inline-flex items-center gap-1 font-semibold text-teal-300 hover:text-teal-200"
              >
                <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
                {t(locale, 'common.undo')}
              </button>
              <button
                type="button"
                onClick={() => setLastUsageToast(null)}
                className="min-h-[44px] px-2 text-slate-300 hover:text-white"
              >
                {t(locale, 'common.dismiss')}
              </button>
            </div>
          </div>
        )}

        {/* MOBILE BOTTOM NAVIGATION (solid white, zero backdrop-blur per R-10 / P4) */}
        <nav
          aria-label={t(locale, 'nav.mobileAria')}
          className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-14 bg-white border-t border-slate-200 grid grid-cols-4"
        >
          {navItems.map((nav) => {
            const Icon = nav.icon;
            const isActive = activeTab === nav.id;
            return (
              <button
                key={nav.id}
                type="button"
                onClick={() => setActiveTab(nav.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
                  isActive ? 'text-teal-700' : 'text-slate-600'
                }`}
              >
                <Icon className="w-5 h-5" aria-hidden="true" />
                <span>{nav.label}</span>
              </button>
            );
          })}
        </nav>

        {/* MODALS */}
        {selectedItem && (
          <ItemDetailModal
            locale={locale}
            item={selectedItem}
            todayIso={todayIso}
            iconStyle={state.settings.iconStyle}
            shelfLifeOverrides={state.settings.shelfLifeOverrides}
            feedback={recentFeedback[selectedItem.id]}
            onClose={() => setSelectedItemId(null)}
            onAdjustQuantity={handleAdjustQuantity}
            onMoveLocation={handleMoveLocation}
            onRestockFull={handleRestockFull}
            onDelete={handleDeleteItem}
          />
        )}

        {scannerOpen && (
          <ReceiptScannerModal
            locale={locale}
            defaultCurrency={state.settings.defaultCurrency}
            existingReceipts={state.receipts}
            onClose={() => setScannerOpen(false)}
            onConfirmReceipt={handleConfirmReceipt}
            onAuthRequired={(code) => {
              clearLocalForSignOut();
              handleAuthRevoked(code === 403 ? 403 : 401);
            }}
          />
        )}

        {settingsOpen && (
          <SettingsModal
            locale={locale}
            onChangeLocale={handleChangeLocale}
            state={state}
            userEmail={auth.user?.email ?? null}
            onSignOut={handleSignOut}
            onClose={() => setSettingsOpen(false)}
            onUpdateSettings={handleUpdateSettings}
            onImportState={(nextState) => setState(nextState)}
            onImportCsvItems={(imported) =>
              setState((prev) => ({
                ...prev,
                items: [...imported, ...prev.items],
              }))
            }
            onClearAll={() =>
              setState((prev) => ({
                ...prev,
                items: [],
                receipts: [],
                usageLog: [],
                checkedAutoShoppingIds: [],
              }))
            }
          />
        )}
      </div>
    </MotionConfig>
  );
}
