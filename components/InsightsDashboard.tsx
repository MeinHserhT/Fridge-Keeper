'use client';

import React, { useState } from 'react';
import { BarChart3, PieChart, Receipt, TrendingUp } from 'lucide-react';
import type { SpendingInsights } from '@/lib/inventory-logic';
import { formatMoney, formatQuantityBadge } from '@/lib/inventory-logic';
import { getCategoryLabel, t, type Locale } from '@/lib/i18n';

interface InsightsDashboardProps {
  locale: Locale;
  insights: SpendingInsights;
  selectedCurrency: string | undefined;
  onSelectCurrency: (currency: string) => void;
  activeItemCount: number;
  lowOrExpiringCount: number;
}

export default function InsightsDashboard({
  locale,
  insights,
  selectedCurrency,
  onSelectCurrency,
  activeItemCount,
  lowOrExpiringCount,
}: InsightsDashboardProps) {
  const [periodView, setPeriodView] = useState<'receipt' | 'week' | 'month'>('receipt');
  const [hoveredCat, setHoveredCat] = useState<string | null>(null);
  const badgeOpts = {
    emptyLabel: t(locale, 'common.empty'),
    packLabel: t(locale, 'common.packShort'),
  };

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
            sublabel: t(locale, 'insights.weeklyTotal'),
            amount: w.amount,
            currency: insights.primaryCurrency,
          }))
        : insights.monthlySeries.map((m) => ({
            key: m.label,
            label: m.label,
            sublabel: t(locale, 'insights.monthlyTotal'),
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

  const hoveredSlice = hoveredCat
    ? insights.categoryBreakdown.find((c) => c.category === hoveredCat)
    : undefined;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            {t(locale, 'insights.title')}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {insights.receiptCount === 1
              ? t(locale, 'insights.subtitleOne', { currency: insights.primaryCurrency })
              : t(locale, 'insights.subtitleMany', {
                  count: insights.receiptCount,
                  currency: insights.primaryCurrency,
                })}
          </p>
        </div>

        {insights.availableCurrencies.length > 1 && (
          <div
            role="group"
            aria-label={t(locale, 'insights.currencyFilterAria')}
            className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
          >
            {insights.availableCurrencies.map((curr) => {
              const active = (selectedCurrency || insights.primaryCurrency) === curr;
              return (
                <button
                  key={curr}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSelectCurrency(curr)}
                  className={`min-h-[44px] px-3.5 py-2 text-xs font-mono font-semibold rounded-md transition-colors whitespace-nowrap ${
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
          <p className="text-xs font-medium text-slate-600">{t(locale, 'insights.kpiWeek')}</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1.5">
            {formatMoney(insights.spentThisWeek, insights.primaryCurrency)}
          </p>
          <p className="text-xs text-slate-600 mt-1">{t(locale, 'insights.kpiWeekSub')}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-600">{t(locale, 'insights.kpi30d')}</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1.5">
            {formatMoney(insights.spentThisMonth, insights.primaryCurrency)}
          </p>
          <p className="text-xs text-slate-600 mt-1">{t(locale, 'insights.kpi30dSub')}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-600">{t(locale, 'insights.kpiTotal')}</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1.5">
            {formatMoney(insights.totalSpentAllTime, insights.primaryCurrency)}
          </p>
          <p className="text-xs text-slate-600 mt-1 font-mono tabular-nums">
            {t(locale, 'insights.kpiReceipts', { count: insights.receiptCount })}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-600">{t(locale, 'insights.kpiStock')}</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1.5">
            {activeItemCount}
          </p>
          <p className="text-xs text-slate-600 mt-1">
            {t(locale, 'insights.kpiAttention', { count: lowOrExpiringCount })}
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Spending Bar Chart (Per Receipt / Week / Month) */}
        <section
          aria-label={t(locale, 'insights.spendingOverTimeAria')}
          className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-teal-700" aria-hidden="true" />
              <h2 className="text-base font-bold text-slate-900">
                {t(locale, 'insights.spendingBreakdown')}
              </h2>
            </div>
            <div
              role="tablist"
              aria-label={t(locale, 'insights.timeframeAria')}
              className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
            >
              {(
                [
                  { id: 'receipt', label: t(locale, 'insights.perReceipt') },
                  { id: 'week', label: t(locale, 'insights.weekly') },
                  { id: 'month', label: t(locale, 'insights.monthly') },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={periodView === tab.id}
                  onClick={() => setPeriodView(tab.id)}
                  className={`min-h-[44px] px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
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
              {t(locale, 'insights.emptyChart')}
            </div>
          ) : (
            <div className="flex items-end justify-between gap-2 sm:gap-3 h-56 pt-6 pb-2 border-b border-slate-100">
              {barData.map((bar) => {
                const hasSpend = bar.amount > 0;
                const heightPct = hasSpend ? Math.max(4, Math.round((bar.amount / maxBar) * 100)) : 0;
                return (
                  <div
                    key={bar.key}
                    className="flex-1 flex flex-col items-center justify-end h-full min-w-0 group"
                  >
                    <span className="text-[11px] font-mono tabular-nums font-semibold text-slate-700 mb-1.5 truncate max-w-full">
                      {hasSpend ? formatMoney(bar.amount, bar.currency) : '-'}
                    </span>
                    <div className="w-full max-w-[52px] flex-1 flex items-end">
                      {hasSpend ? (
                        <div
                          title={`${bar.label} (${bar.sublabel}): ${formatMoney(bar.amount, bar.currency)}`}
                          className="w-full rounded-t-lg bg-teal-600 group-hover:bg-teal-700 transition-all duration-200"
                          style={{ height: `${heightPct}%` }}
                        />
                      ) : (
                        <div
                          title={`${bar.label} (${bar.sublabel}): ${formatMoney(0, bar.currency)}`}
                          className="w-full h-1 rounded-full bg-slate-200"
                        />
                      )}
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
          aria-label={t(locale, 'insights.byCategoryAria')}
          className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 flex flex-col"
        >
          <div className="flex items-center gap-2 mb-4">
            <PieChart className="w-4 h-4 text-teal-700" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">
              {t(locale, 'insights.byCategoryTitle')}
            </h2>
          </div>

          {insights.categoryBreakdown.length === 0 ? (
            <div className="flex-1 flex items-center justify-center py-12 text-sm text-slate-500">
              {t(locale, 'insights.noCategoryData')}
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-5 flex-1">
              <div className="relative w-44 h-44 shrink-0">
                <svg
                  viewBox="0 0 160 160"
                  className="w-full h-full -rotate-90"
                  role="img"
                  aria-label={t(locale, 'insights.pieAria')}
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
                        onClick={() =>
                          setHoveredCat((prev) =>
                            prev === slice.category ? null : slice.category
                          )
                        }
                      />
                    );
                  })}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
                  <span className="text-[11px] text-slate-600 truncate max-w-full">
                    {hoveredSlice
                      ? getCategoryLabel(hoveredSlice.category, locale)
                      : t(locale, 'insights.totalLabel')}
                  </span>
                  <span className="text-sm font-bold text-slate-900 font-mono tabular-nums">
                    {hoveredSlice
                      ? formatMoney(hoveredSlice.amount, insights.primaryCurrency)
                      : formatMoney(totalCatAmount, insights.primaryCurrency)}
                  </span>
                </div>
              </div>

              <ul className="flex-1 w-full space-y-1 text-xs max-h-60 overflow-y-auto pr-1">
                {insights.categoryBreakdown.map((slice) => {
                  const isActive = hoveredCat === slice.category;
                  return (
                    <li key={slice.category}>
                      <button
                        type="button"
                        aria-pressed={isActive}
                        onMouseEnter={() => setHoveredCat(slice.category)}
                        onMouseLeave={() => setHoveredCat(null)}
                        onFocus={() => setHoveredCat(slice.category)}
                        onBlur={() => setHoveredCat(null)}
                        onClick={() =>
                          setHoveredCat((prev) =>
                            prev === slice.category ? null : slice.category
                          )
                        }
                        className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                          isActive ? 'bg-slate-100' : 'hover:bg-slate-50'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: slice.color }}
                            aria-hidden="true"
                          />
                          <span className="font-medium text-slate-800 truncate">
                            {getCategoryLabel(slice.category, locale)}
                          </span>
                        </span>
                        <span className="font-mono tabular-nums text-slate-600 shrink-0">
                          {formatMoney(slice.amount, insights.primaryCurrency)} · {slice.percentage}%
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>
      </div>

      {/* Most-Used Items & Consumption Rate */}
      <section
        aria-label={t(locale, 'insights.topUsedAria')}
        className="bg-white rounded-2xl border border-slate-200 p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-teal-700" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">
              {t(locale, 'insights.topUsedTitle')}
            </h2>
          </div>
          <span className="text-xs text-slate-600">{t(locale, 'insights.topUsedSub')}</span>
        </div>

        {insights.topUsedItems.length === 0 ? (
          <p className="text-sm text-slate-600 py-6 text-center">
            {t(locale, 'insights.topUsedEmpty')}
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
                <p className="text-xs text-slate-600 font-mono tabular-nums">
                  {u.usageCount === 1
                    ? t(locale, 'insights.usedTotalOne', {
                        amount: formatQuantityBadge(u.totalUsed, u.unit, badgeOpts),
                      })
                    : t(locale, 'insights.usedTotalMany', {
                        amount: formatQuantityBadge(u.totalUsed, u.unit, badgeOpts),
                        count: u.usageCount,
                      })}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
