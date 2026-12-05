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
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-[var(--text-primary)] tracking-tight text-balance">
            {t(locale, 'insights.title')}
          </h1>
          <p className="text-sm text-[var(--text-secondary)] tabular-nums mt-1">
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
            className="inline-flex items-center gap-1 p-1 bg-[var(--bg-subtle)] rounded-[12px] border border-[var(--border-subtle)]"
          >
            {insights.availableCurrencies.map((curr) => {
              const active = (selectedCurrency || insights.primaryCurrency) === curr;
              return (
                <button
                  key={curr}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSelectCurrency(curr)}
                  className={`min-h-[44px] px-3.5 py-2 text-[13px] font-semibold tabular-nums rounded-[8px] whitespace-nowrap fk-press ui-ease focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                    active
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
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
        <div className="bg-[var(--bg-surface)] rounded-[var(--radius-panel)] border border-[var(--border-subtle)] p-4">
          <p className="text-[13px] font-medium text-[var(--text-secondary)]">
            {t(locale, 'insights.kpiWeek')}
          </p>
          <p className="text-2xl font-bold text-[var(--text-primary)] tabular-nums tracking-tight mt-1.5">
            {formatMoney(insights.spentThisWeek, insights.primaryCurrency)}
          </p>
          <p className="text-[13px] text-[var(--text-secondary)] mt-1">
            {t(locale, 'insights.kpiWeekSub')}
          </p>
        </div>
        <div className="bg-[var(--bg-surface)] rounded-[var(--radius-panel)] border border-[var(--border-subtle)] p-4">
          <p className="text-[13px] font-medium text-[var(--text-secondary)]">
            {t(locale, 'insights.kpi30d')}
          </p>
          <p className="text-2xl font-bold text-[var(--text-primary)] tabular-nums tracking-tight mt-1.5">
            {formatMoney(insights.spentThisMonth, insights.primaryCurrency)}
          </p>
          <p className="text-[13px] text-[var(--text-secondary)] mt-1">
            {t(locale, 'insights.kpi30dSub')}
          </p>
        </div>
        <div className="bg-[var(--bg-surface)] rounded-[var(--radius-panel)] border border-[var(--border-subtle)] p-4">
          <p className="text-[13px] font-medium text-[var(--text-secondary)]">
            {t(locale, 'insights.kpiTotal')}
          </p>
          <p className="text-2xl font-bold text-[var(--text-primary)] tabular-nums tracking-tight mt-1.5">
            {formatMoney(insights.totalSpentAllTime, insights.primaryCurrency)}
          </p>
          <p className="text-[13px] text-[var(--text-secondary)] tabular-nums mt-1">
            {t(locale, 'insights.kpiReceipts', { count: insights.receiptCount })}
          </p>
        </div>
        <div className="bg-[var(--bg-surface)] rounded-[var(--radius-panel)] border border-[var(--border-subtle)] p-4">
          <p className="text-[13px] font-medium text-[var(--text-secondary)]">
            {t(locale, 'insights.kpiStock')}
          </p>
          <p className="text-2xl font-bold text-[var(--text-primary)] tabular-nums tracking-tight mt-1.5">
            {activeItemCount}
          </p>
          <p className="text-[13px] text-[var(--text-secondary)] tabular-nums mt-1">
            {t(locale, 'insights.kpiAttention', { count: lowOrExpiringCount })}
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Spending Bar Chart (Per Receipt / Week / Month) */}
        <section
          aria-label={t(locale, 'insights.spendingOverTimeAria')}
          className="lg:col-span-7 min-w-0 bg-[var(--bg-surface)] rounded-[var(--radius-panel)] border border-[var(--border-subtle)] p-5 flex flex-col justify-between"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                {t(locale, 'insights.spendingBreakdown')}
              </h2>
            </div>
            <div
              role="tablist"
              aria-label={t(locale, 'insights.timeframeAria')}
              className="inline-flex items-center gap-1 p-1 bg-[var(--bg-subtle)] rounded-[12px] border border-[var(--border-subtle)]"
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
                  className={`min-h-[44px] px-3.5 py-2 text-[13px] font-semibold rounded-[8px] whitespace-nowrap fk-press ui-ease focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                    periodView === tab.id
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {barData.length === 0 ? (
            <div className="py-14 text-center">
              <div className="w-10 h-10 rounded-full bg-[var(--bg-subtle)] flex items-center justify-center mx-auto mb-3">
                <Receipt className="w-5 h-5 text-[var(--text-secondary)]" aria-hidden="true" />
              </div>
              <p className="text-sm text-[var(--text-secondary)]">
                {t(locale, 'insights.emptyChart')}
              </p>
            </div>
          ) : (
            <div className="flex items-end justify-between gap-2 sm:gap-3 h-56 pt-6 pb-2 border-b border-[var(--border-subtle)]">
              {barData.map((bar) => {
                const hasSpend = bar.amount > 0;
                const heightPct = hasSpend ? Math.max(4, Math.round((bar.amount / maxBar) * 100)) : 0;
                return (
                  <div
                    key={bar.key}
                    className="flex-1 flex flex-col items-center justify-end h-full min-w-0 group"
                  >
                    <span className="text-xs tabular-nums font-semibold text-[var(--text-primary)] mb-1.5 truncate max-w-full">
                      {hasSpend ? formatMoney(bar.amount, bar.currency) : '-'}
                    </span>
                    <div className="w-full max-w-[52px] flex-1 flex items-end">
                      {hasSpend ? (
                        <div
                          title={`${bar.label} (${bar.sublabel}): ${formatMoney(bar.amount, bar.currency)}`}
                          className="w-full rounded-t-[6px] bg-[var(--accent)] group-hover:bg-[var(--accent-hover)] transition-[background-color,opacity,transform] duration-[var(--dur-base)] ease-[var(--ease-out-smooth)] ui-ease"
                          style={{ height: `${heightPct}%` }}
                        />
                      ) : (
                        <div
                          title={`${bar.label} (${bar.sublabel}): ${formatMoney(0, bar.currency)}`}
                          className="w-full h-1 rounded-full bg-[var(--border-strong)]"
                        />
                      )}
                    </div>
                    <span className="mt-2 text-xs font-medium text-[var(--text-secondary)] truncate w-full text-center">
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
          className="lg:col-span-5 min-w-0 bg-[var(--bg-surface)] rounded-[var(--radius-panel)] border border-[var(--border-subtle)] p-5 flex flex-col"
        >
          <div className="flex items-center gap-2 mb-4">
            <PieChart className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              {t(locale, 'insights.byCategoryTitle')}
            </h2>
          </div>

          {insights.categoryBreakdown.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-12 text-center">
              <div className="w-10 h-10 rounded-full bg-[var(--bg-subtle)] flex items-center justify-center mb-3">
                <PieChart className="w-5 h-5 text-[var(--text-secondary)]" aria-hidden="true" />
              </div>
              <p className="text-sm text-[var(--text-secondary)]">
                {t(locale, 'insights.noCategoryData')}
              </p>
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
                    stroke="#EEF2F5"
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
                        opacity={hoveredCat && !isHovered ? 0.45 : 1}
                        strokeDasharray={`${dash} ${circumference}`}
                        strokeDashoffset={-offset}
                        className="transition-[stroke-width,opacity,transform] duration-200 ease-[var(--ease-out-smooth)] ui-ease cursor-pointer"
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
                  <span className="text-xs text-[var(--text-secondary)] truncate max-w-full">
                    {hoveredSlice
                      ? getCategoryLabel(hoveredSlice.category, locale)
                      : t(locale, 'insights.totalLabel')}
                  </span>
                  <span className="text-sm font-bold text-[var(--text-primary)] tabular-nums">
                    {hoveredSlice
                      ? formatMoney(hoveredSlice.amount, insights.primaryCurrency)
                      : formatMoney(totalCatAmount, insights.primaryCurrency)}
                  </span>
                </div>
              </div>

              <ul className="flex-1 w-full space-y-1 text-[13px] max-h-60 overflow-y-auto pr-1">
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
                        className={`w-full min-h-[44px] flex items-center justify-between gap-2 px-2.5 py-2 rounded-[var(--radius-inner)] text-left fk-press ui-ease focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                          isActive ? 'bg-[var(--bg-subtle)]' : 'hover:bg-[var(--bg-subtle)]/60'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                            style={{ backgroundColor: slice.color }}
                            aria-hidden="true"
                          />
                          <span className="font-medium text-[var(--text-primary)] truncate">
                            {getCategoryLabel(slice.category, locale)}
                          </span>
                        </span>
                        <span className="tabular-nums text-[var(--text-secondary)] shrink-0">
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
        className="bg-[var(--bg-surface)] rounded-[var(--radius-panel)] border border-[var(--border-subtle)] p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              {t(locale, 'insights.topUsedTitle')}
            </h2>
          </div>
          <span className="text-[13px] text-[var(--text-secondary)]">
            {t(locale, 'insights.topUsedSub')}
          </span>
        </div>

        {insights.topUsedItems.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)] py-6 text-center">
            {t(locale, 'insights.topUsedEmpty')}
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {insights.topUsedItems.map((u) => (
              <div
                key={`${u.itemId}-${u.unit}`}
                className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)]/75 p-4 flex flex-col justify-between gap-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-bold text-[var(--text-primary)] truncate">
                    {u.itemName}
                  </p>
                  <span className="text-[13px] tabular-nums font-semibold text-[var(--accent-ink)] whitespace-nowrap">
                    {u.rateLabel}
                  </span>
                </div>
                <p className="text-[13px] text-[var(--text-secondary)] tabular-nums">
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
