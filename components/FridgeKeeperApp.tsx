'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MotionConfig } from 'motion/react';
import {
  AlertTriangle,
  BarChart3,
  Clock,
  Hand,
  History,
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
  computeSpendingInsights,
  createEmptyState,
  formatFeedbackDelta,
  formatQuantityBadge,
  getDefaultTapUseAmount,
  getItemAlertStatus,
  getTodayIso,
  mergeDraftIntoInventory,
  roundQty,
} from '@/lib/inventory-logic';
import { loadFridgeKeeperState, saveFridgeKeeperState } from '@/lib/storage';
import VisualKitchen from './VisualKitchen';
import ItemDetailModal from './ItemDetailModal';
import ReceiptScannerModal from './ReceiptScannerModal';
import ShoppingListView from './ShoppingListView';
import InsightsDashboard from './InsightsDashboard';
import HistoryView from './HistoryView';
import SettingsModal from './SettingsModal';
import SignInGate, { triggerSignOut } from './SignInGate';
import type { FeedbackPopData } from './FeedbackPop';

interface AuthState {
  status: 'checking' | 'authenticated' | 'unauthenticated' | 'forbidden';
  user: { email: string; name: string } | null;
  deniedEmail?: string | null;
  authErrorCode?: string | null;
}

export default function FridgeKeeperApp() {
  const [auth, setAuth] = useState<AuthState>({
    status: 'checking',
    user: null,
  });
  const [state, setState] = useState<FridgeKeeperState>(() => createEmptyState());
  const [hydrated, setHydrated] = useState(false);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const lastLoadedRef = useRef<FridgeKeeperState | null>(null);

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

  useEffect(() => {
    let active = true;
    const urlError = new URLSearchParams(window.location.search).get('error');

    fetch('/api/auth/me', { cache: 'no-store' })
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as {
          authenticated?: boolean;
          user?: { email: string; name: string };
          reason?: string;
          email?: string;
        };
        if (!active) return;
        if (res.ok && data.authenticated && data.user) {
          setAuth({ status: 'authenticated', user: data.user });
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
      })
      .catch(() => {
        if (!active) return;
        setAuth({
          status: 'unauthenticated',
          user: null,
          authErrorCode: urlError,
        });
      });

    const timer = window.setTimeout(() => {
      const loaded = loadFridgeKeeperState();
      lastLoadedRef.current = loaded.state;
      setState(loaded.state);
      if (loaded.corruptBackedUp) {
        setStorageWarning(
          'Saved browser data could not be read and was backed up locally. Started with an empty kitchen.'
        );
      }
      setHydrated(true);
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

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

  useEffect(() => {
    if (!hydrated) return;
    if (lastLoadedRef.current === state) return;
    lastLoadedRef.current = state;
    const saved = saveFridgeKeeperState(state);
    if (!saved) {
      const timer = window.setTimeout(() => {
        setStorageWarning(
          'Could not save changes to browser storage (storage may be full or blocked).'
        );
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [state, hydrated]);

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

  // Filtered items for visual shelves
  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.items.filter((item) => {
      if (q) {
        const hay = `${item.englishName} ${item.originalName} ${item.category}`.toLowerCase();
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
  }, [state.items, searchQuery, stockFilter, todayIso, state.settings.shelfLifeOverrides]);

  const autoShoppingEntries = useMemo(
    () =>
      buildAutoShoppingList(
        state.items,
        todayIso,
        state.checkedAutoShoppingIds,
        state.settings.shelfLifeOverrides
      ),
    [state.items, todayIso, state.checkedAutoShoppingIds, state.settings.shelfLifeOverrides]
  );

  const insights = useMemo(() => {
    if (activeTab !== 'insights') return null;
    return computeSpendingInsights(
      state.receipts,
      state.items,
      state.usageLog,
      todayIso,
      state.settings.defaultCurrency,
      insightsCurrency
    );
  }, [
    activeTab,
    state.receipts,
    state.items,
    state.usageLog,
    todayIso,
    state.settings.defaultCurrency,
    insightsCurrency,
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

    const batchUpdates: Record<string, FeedbackPopData> = {};
    for (const entry of valid) {
      const existingTimer = feedbackTimersRef.current.get(entry.itemId);
      if (existingTimer !== undefined) {
        window.clearTimeout(existingTimer);
      }
      const seq = ++feedbackSeqRef.current;
      const text = formatFeedbackDelta(entry.delta, entry.unit);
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

    const logEntryId = `use-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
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
      usageLog: newEntry ? [newEntry, ...prev.usageLog] : prev.usageLog,
      checkedAutoShoppingIds:
        nextQuantity > 0
          ? prev.checkedAutoShoppingIds.filter((id) => id !== itemId)
          : prev.checkedAutoShoppingIds,
    }));

    if (newEntry) {
      triggerFeedback(itemId, -actualUsed, target.unit);
      const usedStr = formatQuantityBadge(actualUsed, target.unit);
      setLastUsageToast({
        entryId: logEntryId,
        message: `Logged ${usedStr} of ${target.englishName}`,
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

  const navItems: Array<{ id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'kitchen', label: 'Kitchen', icon: Refrigerator },
    { id: 'shopping', label: 'Shopping', icon: ShoppingCart },
    { id: 'insights', label: 'Insights', icon: BarChart3 },
    { id: 'history', label: 'History', icon: History },
  ];

  const shoppingBadgeCount =
    autoShoppingEntries.filter((e) => !e.checked).length +
    state.manualShoppingList.filter((m) => !m.checked).length;

  if (auth.status !== 'authenticated') {
    return (
      <SignInGate
        status={auth.status}
        deniedEmail={auth.deniedEmail}
        authErrorCode={auth.authErrorCode}
        onSignOut={triggerSignOut}
      />
    );
  }

  if (!hydrated) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F6F8F9]">
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
            <span className="text-lg font-extrabold tracking-tight text-slate-900 font-display">
              FridgeKeeper
            </span>
          </div>
        </header>
        <main className="flex-1 flex items-center justify-center p-6">
          <p role="status" className="text-sm font-medium text-slate-600">
            Loading kitchen...
          </p>
        </main>
      </div>
    );
  }

  const hasActiveFilter = stockFilter !== 'all' || searchQuery.trim().length > 0;

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen flex flex-col pb-16 md:pb-0">
      {/* STRICT 3-ZONE TOP BAR CONTRACT */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('kitchen')}
            className="text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 font-display"
          >
            FridgeKeeper
          </button>

          {/* Zone 2: 4 Single-line Navigation Links */}
          <nav
            aria-label="Primary navigation"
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
                  className={`py-4 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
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

          {/* Zone 3: 1 Primary CTA Button */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="min-h-[40px] px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <ScanLine className="w-4 h-4" />
              Scan Receipt
            </button>
          </div>
        </div>
      </header>

      {/* MAIN VIEWPORT */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-4 space-y-4">
        {storageWarning && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs sm:text-sm text-red-900"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{storageWarning}</span>
            </div>
            <button
              type="button"
              onClick={() => setStorageWarning(null)}
              className="text-xs font-semibold text-red-800 hover:text-red-950 whitespace-nowrap"
            >
              Dismiss
            </button>
          </div>
        )}

        {activeTab === 'kitchen' && (
          <>
            {/* Compact Hero & Live Inventory Summary */}
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
              <div>
                <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight text-balance">
                  Your Visual Fridge &amp; Pantry
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5 font-mono tabular-nums">
                  {alertSummary.active} stocked · {alertSummary.low} low stock ·{' '}
                  {alertSummary.expiring} expiring soon · {alertSummary.empty} empty
                </p>
              </div>

              {/* Workspace Toolbar */}
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setUseTodayMode((v) => !v)}
                  aria-pressed={useTodayMode}
                  className={`min-h-[40px] px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-xl border inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
                    useTodayMode
                      ? 'bg-teal-700 text-white border-teal-700 shadow-sm'
                      : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <Hand className="w-4 h-4" />
                  {useTodayMode ? 'Use Today: On' : 'Use Today Mode'}
                </button>

                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  aria-label="Open kitchen settings and export data"
                  className="min-h-[40px] px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Settings className="w-4 h-4" />
                  Settings &amp; Data
                </button>
              </div>
            </div>

            {/* Filter & Search Bar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200 p-3">
              <div className="flex flex-wrap items-center gap-2">
                {/* Stock Status Filter Buttons */}
                <div
                  role="group"
                  aria-label="Filter items by stock status"
                  className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
                >
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'low', label: `Low (${alertSummary.low})` },
                      { id: 'expiring', label: `Expiring (${alertSummary.expiring})` },
                      { id: 'empty', label: `Empty (${alertSummary.empty})` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setStockFilter(f.id)}
                      className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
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
                  aria-label="Storage section view"
                  className="inline-flex lg:hidden items-center gap-1 p-1 bg-slate-100 rounded-lg"
                >
                  {(
                    [
                      { id: 'all', label: 'Both' },
                      { id: 'fridge', label: 'Fridge' },
                      { id: 'cabinet', label: 'Cabinet' },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setMobilePane(p.id)}
                      className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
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
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <label htmlFor="kitchen-search" className="sr-only">
                  Search groceries
                </label>
                <input
                  id="kitchen-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search item or translation…"
                  className="w-full min-h-[38px] pl-9 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
            </div>

            {/* Active Alerts Strip (non-color-only) */}
            {(alertSummary.expiring > 0 || alertSummary.low > 0 || alertSummary.empty > 0) && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50/90 border border-amber-200 px-4 py-2.5 text-xs sm:text-sm text-amber-950">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  {alertSummary.expiring > 0 && (
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                      {alertSummary.expiring} item{alertSummary.expiring === 1 ? '' : 's'} nearing
                      estimated expiry
                    </span>
                  )}
                  {(alertSummary.low > 0 || alertSummary.empty > 0) && (
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                      {alertSummary.low + alertSummary.empty} item
                      {alertSummary.low + alertSummary.empty === 1 ? '' : 's'} ready for shopping
                      list
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('shopping')}
                  className="text-xs font-bold text-amber-900 underline underline-offset-2 hover:text-amber-950 whitespace-nowrap"
                >
                  View Shopping List
                </button>
              </div>
            )}

            {/* Empty Search/Filter Result Notice */}
            {state.items.length > 0 && hasActiveFilter && filteredItems.length === 0 && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white border border-slate-200 px-4 py-3 text-sm text-slate-700"
              >
                <span>No items match your current search or filter.</span>
                <button
                  type="button"
                  onClick={() => {
                    setStockFilter('all');
                    setSearchQuery('');
                  }}
                  className="text-xs font-semibold text-teal-800 hover:text-teal-950 underline underline-offset-2 whitespace-nowrap"
                >
                  Reset filters
                </button>
              </div>
            )}

            {/* ILLUSTRATED FRIDGE & WOODEN CABINET */}
            <VisualKitchen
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
                  { id: `man-${Date.now()}`, name, quantityLabel, checked: false },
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
            insights={insights}
            selectedCurrency={insightsCurrency}
            onSelectCurrency={setInsightsCurrency}
            activeItemCount={alertSummary.active}
            lowOrExpiringCount={alertSummary.low + alertSummary.expiring}
          />
        )}

        {activeTab === 'history' && (
          <HistoryView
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
          className="fixed bottom-16 md:bottom-4 right-4 left-4 md:left-auto md:max-w-md z-40 flex items-center justify-between gap-3 rounded-xl bg-slate-900 text-white px-4 py-2.5 text-xs sm:text-sm shadow-lg border border-slate-700"
        >
          <span className="truncate">{lastUsageToast.message}</span>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleUndoUsage(lastUsageToast.entryId)}
              className="inline-flex items-center gap-1 font-semibold text-teal-300 hover:text-teal-200"
            >
              <Undo2 className="w-3.5 h-3.5" />
              Undo
            </button>
            <button
              type="button"
              onClick={() => setLastUsageToast(null)}
              className="text-slate-300 hover:text-white"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* MOBILE BOTTOM NAVIGATION (Compact 56px -> total sticky < 15% of 844px mobile viewport) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-14 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-4"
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
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
                isActive ? 'text-teal-700' : 'text-slate-500'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{nav.label}</span>
            </button>
          );
        })}
      </nav>

      {/* MODALS */}
      {selectedItem && (
        <ItemDetailModal
          item={selectedItem}
          todayIso={todayIso}
          iconStyle={state.settings.iconStyle}
          shelfLifeOverrides={state.settings.shelfLifeOverrides}
          feedback={recentFeedback[selectedItem.id]}
          onClose={() => setSelectedItemId(null)}
          onAdjustQuantity={handleAdjustQuantity}
          onMoveLocation={(itemId, location) => handleMoveLocation(itemId, location)}
          onRestockFull={handleRestockFull}
          onDelete={handleDeleteItem}
        />
      )}

      {scannerOpen && (
        <ReceiptScannerModal
          defaultCurrency={state.settings.defaultCurrency}
          existingReceipts={state.receipts}
          onClose={() => setScannerOpen(false)}
          onConfirmReceipt={handleConfirmReceipt}
          onAuthRequired={(code) =>
            setAuth({
              status: code === 403 ? 'forbidden' : 'unauthenticated',
              user: null,
              deniedEmail: auth.user?.email ?? null,
            })
          }
        />
      )}

      {settingsOpen && (
        <SettingsModal
          state={state}
          userEmail={auth.user?.email ?? null}
          onSignOut={triggerSignOut}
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
