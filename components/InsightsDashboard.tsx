'use client';

import React, { useState } from 'react';
import { BarChart3, Flame, PieChart, Receipt } from 'lucide-react';
import type { SpendingInsights } from '@/lib/inventory-logic';
import { formatMoney, formatQuantityBadge } from '@/lib/inventory-logic';

interface InsightsDashboardProps {
  insights: SpendingInsights;
  selectedCurrency: string | undefined;
  onSelectCurrency: (currency: string) => void;
  activeItemCount: number;
  lowOrExpiringCount: number;
}

export default function InsightsDashboard({
  insights,
  selectedCurrency,
  onSelectCurrency,
  activeItemCount,
  lowOrExpiringCount,
}: InsightsDashboardProps) {
  const [periodView, setPeriodView] = useState<'receipt' | 'week' | 'month'>('receipt');
  const [hoveredCat, setHoveredCat] = useState<string | null>(null);

  const barData =
    periodView === 'receipt'
      ? insights.perReceiptSeries.map((r) => ({
          key: r.id,
          label: r.label,
          sublabel: r.sublabel,
          amount: r.amount,
          currency: r.currency,
        }))
      : periodView === 'week'
        ? insights.weeklySeries.map((w) => ({
            key: w.label,
            label: w.label,
            sublabel: 'Weekly total',
            amount: w.amount,
            currency: insights.primaryCurrency,
          }))
        : insights.monthlySeries.map((m) => ({
            key: m.label,
            label: m.label,
            sublabel: 'Monthly total',
            amount: m.amount,
            currency: insights.primaryCurrency,
          }));

  const maxBar = Math.max(1, ...barData.map((d) => d.amount));

  // Build SVG Donut Pie chart arcs immutably
  const totalCatAmount = insights.categoryBreakdown.reduce((s, c) => s + c.amount, 0);
  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  const pieArcs = insights.categoryBreakdown.reduce<
    Array<{ slice: (typeof insights.categoryBreakdown)[number]; dash: number; offset: number }>
  >((acc, slice) => {
    const frac = totalCatAmount > 0 ? slice.amount / totalCatAmount : 0;
    const dash = frac * circumference;
    const prev = acc[acc.length - 1];
    const offset = prev ? prev.offset + prev.dash : 0;
    acc.push({ slice, dash, offset });
    return acc;
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Spending &amp; Usage Insights
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Grocery spend across {insights.receiptCount} {insights.primaryCurrency}{' '}
            {insights.receiptCount === 1 ? 'receipt' : 'receipts'} · Updated automatically as you
            scan and use items
          </p>
        </div>

        {insights.availableCurrencies.length > 1 && (
          <div
            role="group"
            aria-label="Filter insights by currency"
            className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
          >
            {insights.availableCurrencies.map((curr) => {
              const active = (selectedCurrency || insights.primaryCurrency) === curr;
              return (
                <button
                  key={curr}
                  type="button"
                  onClick={() => onSelectCurrency(curr)}
                  className={`px-3 py-1.5 text-xs font-mono font-semibold rounded-md transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {curr}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-500">Spent This Week</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1.5">
            {formatMoney(insights.spentThisWeek, insights.primaryCurrency)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Last 7 days</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-500">Spent This Month</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1.5">
            {formatMoney(insights.spentThisMonth, insights.primaryCurrency)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Last 30 days</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-500">Total Tracked Spend</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1.5">
            {formatMoney(insights.totalSpentAllTime, insights.primaryCurrency)}
          </p>
          <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            {insights.receiptCount} receipts logged
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-500">Kitchen Stock</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1.5">
            {activeItemCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {lowOrExpiringCount} need attention soon
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Spending Bar Chart (Per Receipt / Week / Month) */}
        <section
          aria-label="Spending over time"
          className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-teal-700" />
              <h2 className="text-base font-bold text-slate-900">Spending Breakdown</h2>
            </div>
            <div
              role="tablist"
              aria-label="Spending timeframe"
              className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
            >
              {(
                [
                  { id: 'receipt', label: 'Per Receipt' },
                  { id: 'week', label: 'Weekly' },
                  { id: 'month', label: 'Monthly' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={periodView === tab.id}
                  onClick={() => setPeriodView(tab.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    periodView === tab.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {barData.length === 0 ? (
            <div className="py-16 text-center text-sm text-slate-500">
              <Receipt className="w-8 h-8 mx-auto mb-2 text-slate-300" />
              Scan your first receipt to chart grocery spending.
            </div>
          ) : (
            <div className="flex items-end justify-between gap-2 sm:gap-3 h-56 pt-6 pb-2 border-b border-slate-100">
              {barData.map((bar) => {
                const heightPct = Math.max(4, Math.round((bar.amount / maxBar) * 100));
                return (
                  <div
                    key={bar.key}
                    className="flex-1 flex flex-col items-center justify-end h-full min-w-0 group"
                  >
                    <span className="text-[11px] font-mono tabular-nums font-semibold text-slate-700 mb-1.5 truncate max-w-full">
                      {bar.amount > 0 ? formatMoney(bar.amount, bar.currency) : '—'}
                    </span>
                    <div className="w-full max-w-[52px] flex-1 flex items-end">
                      <div
                        title={`${bar.label} (${bar.sublabel}): ${formatMoney(bar.amount, bar.currency)}`}
                        className="w-full rounded-t-lg bg-teal-600 group-hover:bg-teal-700 transition-all duration-200"
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span className="mt-2 text-[11px] font-medium text-slate-600 truncate w-full text-center">
                      {bar.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Spending by Category Pie/Donut Chart */}
        <section
          aria-label="Spending by category"
          className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 flex flex-col"
        >
          <div className="flex items-center gap-2 mb-4">
            <PieChart className="w-4 h-4 text-teal-700" />
            <h2 className="text-base font-bold text-slate-900">Spending by Category</h2>
          </div>

          {insights.categoryBreakdown.length === 0 ? (
            <div className="flex-1 flex items-center justify-center py-12 text-sm text-slate-500">
              No category spending data yet.
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-5 flex-1">
              <div className="relative w-44 h-44 shrink-0">
                <svg
                  viewBox="0 0 160 160"
                  className="w-full h-full -rotate-90"
                  role="img"
                  aria-label="Pie chart of grocery spending by category"
                >
                  <circle
                    cx="80"
                    cy="80"
                    r={radius}
                    fill="none"
                    stroke="#F1F5F9"
                    strokeWidth="22"
                  />
                  {pieArcs.map(({ slice, dash, offset }) => {
                    const isHovered = hoveredCat === slice.category;
                    return (
                      <circle
                        key={slice.category}
                        cx="80"
                        cy="80"
                        r={radius}
                        fill="none"
                        stroke={slice.color}
                        strokeWidth={isHovered ? 26 : 22}
                        strokeDasharray={`${dash} ${circumference}`}
                        strokeDashoffset={-offset}
                        className="transition-all duration-150 cursor-pointer"
                        onMouseEnter={() => setHoveredCat(slice.category)}
                        onMouseLeave={() => setHoveredCat(null)}
                      />
                    );
                  })}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
                  <span className="text-[11px] text-slate-500 truncate max-w-full">
                    {hoveredCat
                      ? insights.categoryBreakdown.find((c) => c.category === hoveredCat)?.label
                      : 'Total'}
                  </span>
                  <span className="text-sm font-bold text-slate-900 font-mono tabular-nums">
                    {hoveredCat
                      ? formatMoney(
                          insights.categoryBreakdown.find((c) => c.category === hoveredCat)
                            ?.amount ?? 0,
                          insights.primaryCurrency
                        )
                      : formatMoney(totalCatAmount, insights.primaryCurrency)}
                  </span>
                </div>
              </div>

              <ul className="flex-1 w-full space-y-2 text-xs">
                {insights.categoryBreakdown.slice(0, 7).map((slice) => (
                  <li
                    key={slice.category}
                    onMouseEnter={() => setHoveredCat(slice.category)}
                    onMouseLeave={() => setHoveredCat(null)}
                    className={`flex items-center justify-between gap-2 px-2 py-1 rounded-md transition-colors ${
                      hoveredCat === slice.category ? 'bg-slate-100' : ''
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: slice.color }}
                        aria-hidden="true"
                      />
                      <span className="font-medium text-slate-800 truncate">{slice.label}</span>
                    </span>
                    <span className="font-mono tabular-nums text-slate-600 shrink-0">
                      {formatMoney(slice.amount, insights.primaryCurrency)} · {slice.percentage}%
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>

      {/* Most-Used Items & Consumption Rate */}
      <section
        aria-label="Most used items and usage velocity"
        className="bg-white rounded-2xl border border-slate-200 p-5"
      >
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-amber-600" />
            <h2 className="text-base font-bold text-slate-900">
              Most-Used Items &amp; Usage Velocity
            </h2>
          </div>
          <span className="text-xs text-slate-500">Calculated from your daily usage logs</span>
        </div>

        {insights.topUsedItems.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">
            Use the +/- controls or &ldquo;Use Today&rdquo; mode on your kitchen shelves to track
            how fast you go through groceries.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {insights.topUsedItems.map((u) => (
              <div
                key={`${u.itemId}-${u.unit}`}
                className="rounded-xl border border-slate-200 p-4 flex flex-col justify-between gap-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-bold text-slate-900 truncate">{u.itemName}</p>
                  <span className="text-xs font-mono tabular-nums font-semibold text-teal-800 whitespace-nowrap">
                    {u.rateLabel}
                  </span>
                </div>
                <p className="text-xs text-slate-500 font-mono tabular-nums">
                  {formatQuantityBadge(u.totalUsed, u.unit)} used total · {u.usageCount}{' '}
                  {u.usageCount === 1 ? 'log' : 'logs'}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
