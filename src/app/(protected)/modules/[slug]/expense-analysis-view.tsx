"use client";

// Expense → Analysis. Renders the payload `analyzeExpenses` built on the server;
// nothing here computes a statistic. The timeframe and month live in the URL
// (?tab= / ?anchor=), so every view is a real, bookmarkable address and a change
// re-renders on the server — no client-side recomputation, no server action.
//
// Narrow (< 1024px): stat tiles and insight cards fall to one column, the
// timeframe chips wrap, and every DataGrid switches to its compact card layout
// on its own. Nothing here forks a component by viewport.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ChartLine } from "@/components/chart-line";
import { CHART_CATEGORICAL_COLORS } from "@/components/chart-colors";
import { ChartXY } from "@/components/chart-xy";
import { CollapsibleCard } from "@/components/collapsible-card";
import { DataGrid, type DataGridColumn } from "@/components/data-grid";
import { InsightCard } from "@/components/insight-card";
import {
  ANALYSIS_TIMEFRAMES,
  categoryGroupKey,
  formatPercent,
  formatWholeDollars,
  monthLabel,
  nextMonthOf,
  previousMonthOf,
  vendorGroupKeyForName,
  type ExpenseAnalysis,
  type Insight,
  type RecurringCharge,
  type SpendComparison,
  type TransactionOutlier,
} from "@/lib/expense";
import { formatCents } from "./expense-shared";
import { expenseAnalysisHref, expenseDateHref, expenseGroupHref } from "./expense-sections";

/** How many insight cards the digest banner shows before "Show all". */
const DIGEST_CARD_COUNT = 5;
/** How many categories the trend chart draws beside the total. */
const TREND_CATEGORY_COUNT = 4;
/** How many categories the current-vs-average chart compares. */
const COMPARISON_CATEGORY_COUNT = 8;

const UNCATEGORISED_LABEL = "uncategorised";

const INPUT_CLASS =
  "rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";

function categoryName(name: string): string {
  return name === "" ? UNCATEGORISED_LABEL : name;
}

function categoryHref(name: string): string {
  return expenseGroupHref("category", categoryGroupKey(name));
}

function merchantHref(key: string): string {
  return expenseGroupHref("vendor", vendorGroupKeyForName(key));
}

/** The drill-down for an insight, or undefined for the overall summary. */
function insightHref(insight: Insight): string | undefined {
  if (insight.subject.kind === "category") return categoryHref(insight.subject.key);
  if (insight.subject.kind === "merchant" && insight.subject.key !== "") return merchantHref(insight.subject.key);
  return undefined;
}

function insightMetric(insight: Insight): string | undefined {
  const { valueCents, baselineCents, changeRatio } = insight.metric;
  if (baselineCents === undefined) return undefined;
  const change = changeRatio === undefined ? "" : ` · ${changeRatio >= 0 ? "+" : "−"}${formatPercent(Math.abs(changeRatio))}`;
  return `${formatWholeDollars(valueCents)} vs ${formatWholeDollars(baselineCents)}${change}`;
}

/** A signed percentage, or an em dash when there is no base to compare with. */
function signedPercent(ratio: number | undefined): string {
  if (ratio === undefined) return "—";
  return `${ratio >= 0 ? "+" : "−"}${formatPercent(Math.abs(ratio))}`;
}

function changeClass(cents: number): string {
  if (cents > 0) return "text-red-400";
  if (cents < 0) return "text-emerald-400";
  return "text-muted";
}

function StatTile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-xl border border-line p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 font-display text-xl text-ink">{value}</p>
      {note && <p className="mt-0.5 text-xs text-muted">{note}</p>}
    </div>
  );
}

/** Timeframe chips, the month picker and its ‹ › steppers. */
function PeriodSelector({ analysis }: { analysis: ExpenseAnalysis }) {
  const router = useRouter();
  const { timeframe, anchorMonth } = analysis.period;
  const lastMonth = analysis.availableMonths.at(-1);
  const firstMonth = analysis.availableMonths[0];
  const previous = previousMonthOf(anchorMonth);
  const next = nextMonthOf(anchorMonth);

  // The picker offers every month with data, plus the anchor itself so the
  // select always shows the month actually being viewed.
  const monthOptions = useMemo(() => {
    const months = new Set(analysis.availableMonths);
    months.add(anchorMonth);
    return [...months].sort().reverse();
  }, [analysis.availableMonths, anchorMonth]);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <nav aria-label="Timeframe" className="flex flex-wrap gap-1.5">
        {ANALYSIS_TIMEFRAMES.map((option) => {
          const active = option === timeframe;
          return (
            <Link
              key={option}
              href={expenseAnalysisHref(option, anchorMonth)}
              aria-current={active ? "page" : undefined}
              className={`rounded-md border px-3 py-1 text-sm ${
                active ? "border-brass bg-brass-soft text-brass-dark" : "border-line text-muted hover:text-ink"
              }`}
            >
              {option}
            </Link>
          );
        })}
      </nav>

      <div className="flex items-center gap-1.5">
        {previous && (firstMonth === undefined || previous >= firstMonth) ? (
          <Link
            href={expenseAnalysisHref(timeframe, previous)}
            aria-label="Previous month"
            className="px-2 text-lg text-muted hover:text-ink"
          >
            ‹
          </Link>
        ) : (
          <span className="px-2 text-lg text-line" aria-hidden>
            ‹
          </span>
        )}
        <label className="sr-only" htmlFor="analysis-month">
          Ending month
        </label>
        <select
          id="analysis-month"
          className={INPUT_CLASS}
          value={anchorMonth}
          onChange={(event) => router.push(expenseAnalysisHref(timeframe, event.target.value))}
        >
          {monthOptions.map((month) => (
            <option key={month} value={month}>
              {monthLabel(month)}
            </option>
          ))}
        </select>
        {next && lastMonth !== undefined && next <= lastMonth ? (
          <Link
            href={expenseAnalysisHref(timeframe, next)}
            aria-label="Next month"
            className="px-2 text-lg text-muted hover:text-ink"
          >
            ›
          </Link>
        ) : (
          <span className="px-2 text-lg text-line" aria-hidden>
            ›
          </span>
        )}
      </div>

      <p className="text-sm text-muted">{analysis.period.label}</p>
    </div>
  );
}

function DigestBanner({ insights }: { insights: Insight[] }) {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? insights : insights.slice(0, DIGEST_CARD_COUNT);
  return (
    <section aria-label="Smart digest" className="flex flex-col gap-3">
      <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-3">
        {shown.map((insight) => (
          <InsightCard
            key={insight.id}
            severity={insight.severity}
            title={insight.title}
            description={insight.description}
            metric={insightMetric(insight)}
            href={insightHref(insight)}
          />
        ))}
      </div>
      {insights.length > DIGEST_CARD_COUNT && (
        <button
          type="button"
          onClick={() => setShowAll((value) => !value)}
          className="self-start text-sm text-brass-dark hover:underline"
        >
          {showAll ? "Show the top findings only" : `Show all ${insights.length} findings`}
        </button>
      )}
    </section>
  );
}

function TrendChart({ analysis }: { analysis: ExpenseAnalysis }) {
  const { data, series } = useMemo(() => {
    const categories = analysis.categoryTrends.slice(0, TREND_CATEGORY_COUNT);
    // Series keys are positional ("c0"…), not category names, which can hold
    // characters a chart data key shouldn't.
    const rows = analysis.monthlyTotals.map((point, index) => {
      const row: Record<string, number | string> = { label: point.label, total: point.totalCents / 100 };
      categories.forEach((trend, categoryIndex) => {
        row[`c${categoryIndex}`] = (trend.series[index]?.totalCents ?? 0) / 100;
      });
      return row;
    });
    return {
      data: rows,
      series: [
        { key: "total", label: "All spending", color: CHART_CATEGORICAL_COLORS[0] },
        ...categories.map((trend, index) => ({
          key: `c${index}`,
          label: categoryName(trend.categoryName),
          color: CHART_CATEGORICAL_COLORS[(index + 1) % CHART_CATEGORICAL_COLORS.length],
        })),
      ],
    };
  }, [analysis]);

  if (analysis.monthlyTotals.every((point) => point.totalCents === 0)) {
    return <p className="text-sm text-muted">No spending in the last 12 months.</p>;
  }
  return (
    <ChartLine
      data={data}
      series={series}
      xKey="label"
      curve="linear"
      formatValue={(value) => formatWholeDollars(value * 100)}
      displayStorageKey="myhomebase:chart:expense-analysis-trend"
    />
  );
}

function ComparisonChart({ rows }: { rows: SpendComparison[] }) {
  const data = useMemo(
    () =>
      rows.slice(0, COMPARISON_CATEGORY_COUNT).map((row) => ({
        label: categoryName(row.label),
        current: Math.round(row.periodMonthlyAverageCents) / 100,
        avg3: Math.round(row.trailing3AverageCents) / 100,
        avg6: Math.round(row.trailing6AverageCents) / 100,
      })),
    [rows],
  );
  const series = useMemo(
    () => [
      { key: "current", label: "This period (per month)" },
      { key: "avg3", label: "3-month average" },
      { key: "avg6", label: "6-month average" },
    ],
    [],
  );
  if (data.length === 0) return <p className="text-sm text-muted">No category spending in this period.</p>;
  return (
    <ChartXY
      type="bar"
      chartTypes={["bar"]}
      data={data}
      xKey="label"
      series={series}
      formatValue={(value) => formatWholeDollars(value * 100)}
      displayStorageKey="myhomebase:chart:expense-analysis-comparison"
    />
  );
}

function spendColumns(
  kind: "category" | "merchant",
  velocityByCategory: Map<string, number | undefined>,
): DataGridColumn<SpendComparison>[] {
  const columns: DataGridColumn<SpendComparison>[] = [
    {
      key: "label", compact: "title",
      header: kind === "category" ? "Category" : "Merchant",
      value: (row) => (kind === "category" ? categoryName(row.label) : row.label),
      render: (row) => (
        <Link
          href={kind === "category" ? categoryHref(row.key) : merchantHref(row.key)}
          className="text-brass-dark hover:underline"
        >
          {kind === "category" ? categoryName(row.label) : row.label}
        </Link>
      ),
    },
    {
      key: "total", compact: "trailing",
      header: "Period total",
      value: (row) => row.periodTotalCents,
      render: (row) => formatCents(row.periodTotalCents),
      aggregate: "sum",
      formatAggregate: (cents) => formatCents(cents),
    },
    {
      key: "count",
      header: "Charges",
      value: (row) => row.transactionCount,
      render: (row) => row.transactionCount,
    },
    {
      key: "monthly", compact: "meta",
      header: "Per month",
      value: (row) => row.periodMonthlyAverageCents,
      render: (row) => formatWholeDollars(row.periodMonthlyAverageCents),
    },
    {
      key: "avg3",
      header: "3-mo avg",
      value: (row) => row.trailing3AverageCents,
      render: (row) => (
        <span>
          {formatWholeDollars(row.trailing3AverageCents)}{" "}
          <span className={changeClass(row.changeFrom3MonthCents)}>{signedPercent(row.changeFrom3MonthRatio)}</span>
        </span>
      ),
    },
    {
      key: "avg6",
      header: "6-mo avg",
      hint: "The percentage is this period's per-month spend against the average of the 6 months before it.",
      value: (row) => row.trailing6AverageCents,
      render: (row) => (
        <span>
          {formatWholeDollars(row.trailing6AverageCents)}{" "}
          <span className={changeClass(row.changeFrom6MonthCents)}>{signedPercent(row.changeFrom6MonthRatio)}</span>
        </span>
      ),
    },
  ];
  if (kind === "category") {
    columns.push({
      key: "velocity", compact: "meta",
      header: "Trend $/mo",
      hint: "Best-fit change per month over the last 6 months. Positive means rising.",
      value: (row) => velocityByCategory.get(row.key) ?? 0,
      render: (row) => {
        const slope = velocityByCategory.get(row.key);
        if (slope === undefined) return <span className="text-muted">—</span>;
        return (
          <span className={changeClass(Math.round(slope))}>
            {slope >= 0 ? "+" : "−"}
            {formatWholeDollars(Math.abs(slope))}
          </span>
        );
      },
    });
  }
  return columns;
}

const RECURRING_COLUMNS: DataGridColumn<RecurringCharge>[] = [
  {
    key: "merchant", compact: "title",
    header: "Merchant",
    value: (row) => row.merchantLabel,
    render: (row) => (
      <Link href={merchantHref(row.merchantKey)} className="text-brass-dark hover:underline">
        {row.merchantLabel}
      </Link>
    ),
  },
  {
    key: "category",
    header: "Category",
    value: (row) => categoryName(row.categoryName),
    render: (row) => categoryName(row.categoryName),
  },
  {
    key: "frequency", compact: "meta",
    header: "Frequency",
    value: (row) => row.monthCount,
    render: (row) => `Monthly, ~day ${row.typicalDayOfMonth} · ${row.monthCount} months`,
  },
  {
    key: "last",
    header: "Last charge",
    value: (row) => row.lastChargeDate,
    render: (row) => row.lastChargeDate,
  },
  {
    key: "amount", compact: "trailing",
    header: "Amount",
    value: (row) => row.lastAmountCents,
    render: (row) => formatCents(row.lastAmountCents),
  },
  {
    key: "change",
    header: "Price change",
    hint: "Last charge against the one before. A bill whose amount always varies is marked variable instead.",
    value: (row) => row.priceChangeCents,
    render: (row) => {
      if (row.isVariableAmount) return <span className="text-muted">varies</span>;
      if (row.priceChangeCents === 0) return <span className="text-muted">—</span>;
      return (
        <span className={changeClass(row.priceChangeCents)}>
          {formatCents(row.previousAmountCents)} → {formatCents(row.lastAmountCents)} (
          {signedPercent(row.priceChangeRatio)})
        </span>
      );
    },
  },
  {
    key: "status", compact: "meta",
    header: "Status",
    value: (row) => (row.isActive ? "active" : "lapsed"),
    render: (row) => (row.isActive ? "Active" : <span className="text-muted">Lapsed</span>),
  },
];

const OUTLIER_COLUMNS: DataGridColumn<TransactionOutlier>[] = [
  {
    key: "date", compact: "meta",
    header: "Date",
    value: (row) => row.transactionDate,
    render: (row) => (
      <Link href={expenseDateHref(row.transactionDate)} className="text-brass-dark hover:underline">
        {row.transactionDate}
      </Link>
    ),
  },
  {
    key: "merchant", compact: "title",
    header: "Merchant",
    value: (row) => row.merchantLabel,
    searchValue: (row) => row.description,
    render: (row) =>
      row.merchantKey === "" ? (
        row.merchantLabel
      ) : (
        <Link href={merchantHref(row.merchantKey)} className="text-brass-dark hover:underline">
          {row.merchantLabel}
        </Link>
      ),
  },
  {
    key: "category",
    header: "Category",
    value: (row) => categoryName(row.categoryName),
    render: (row) => categoryName(row.categoryName),
  },
  {
    key: "amount", compact: "trailing",
    header: "Amount",
    value: (row) => row.amountCents,
    render: (row) => formatCents(row.amountCents),
  },
  {
    key: "usual",
    header: "Usual charge",
    hint: "The average charge in this category over the 12 months before the period.",
    value: (row) => row.baselineMeanCents,
    render: (row) => formatWholeDollars(row.baselineMeanCents),
  },
  {
    key: "z", compact: "meta",
    header: "σ above",
    hint: "How many standard deviations above the usual charge. Over 2 is high.",
    value: (row) => row.zScore,
    render: (row) => (
      <span className={row.severity === "high" ? "text-red-400" : "text-amber-300"}>{row.zScore.toFixed(1)}</span>
    ),
  },
];

/** Shared DataGrid settings for these dashboard tables: no chrome, no paging. */
const GRID_DEFAULTS = {
  showToolbar: false,
  enableRecordView: false,
  defaultPageSize: "ALL" as const,
  maxHeight: "",
  // The phone list layout (CompactDataGrid) for all four grids; the `compact`
  // roles on each column set decide the summary rows. Desktop is unaffected.
  compactLayout: "list" as const,
};

export function ExpenseAnalysisView({ analysis }: { analysis: ExpenseAnalysis }) {
  const velocityByCategory = useMemo(
    () => new Map(analysis.categoryTrends.map((trend) => [trend.categoryName, trend.slopeCentsPerMonth])),
    [analysis.categoryTrends],
  );
  const categoryColumns = useMemo(() => spendColumns("category", velocityByCategory), [velocityByCategory]);
  const merchantColumns = useMemo(() => spendColumns("merchant", velocityByCategory), [velocityByCategory]);

  const { period, recurring } = analysis;
  const perMonth = period.months.length > 1;

  return (
    <div className="flex flex-col gap-6">
      <PeriodSelector analysis={analysis} />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatTile
          label={perMonth ? "Spent, per month" : "Spent"}
          value={formatWholeDollars(analysis.periodMonthlyAverageCents)}
          note={perMonth ? `${formatWholeDollars(analysis.periodTotalCents)} over ${period.months.length} months` : period.label}
        />
        <StatTile
          label="Recurring burn"
          value={`${formatWholeDollars(recurring.monthlyBurnCents)} / mo`}
          note={`${formatWholeDollars(recurring.annualBurnCents)} a year · ${recurring.activeCount} active`}
        />
        <StatTile
          label="Findings"
          value={String(analysis.insights.length)}
          note={`${analysis.categorySpikes.length} spikes · ${analysis.transactionOutliers.length} large charges`}
        />
      </div>

      <DigestBanner insights={analysis.insights} />

      <CollapsibleCard title="Spend over time" defaultOpen>
        <TrendChart analysis={analysis} />
      </CollapsibleCard>

      <CollapsibleCard title="Categories: this period vs average" defaultOpen>
        <div className="flex flex-col gap-4">
          <ComparisonChart rows={analysis.topCategories} />
          <DataGrid
            {...GRID_DEFAULTS}
            columns={categoryColumns}
            rows={analysis.topCategories}
            getRowKey={(row) => row.key}
            emptyMessage="No category spending in this period."
            exportFileName="expense-analysis-categories"
          />
        </div>
      </CollapsibleCard>

      <CollapsibleCard title="Recurring charges and subscriptions" defaultOpen>
        <DataGrid
          {...GRID_DEFAULTS}
          columns={RECURRING_COLUMNS}
          rows={recurring.charges}
          getRowKey={(row) => row.id}
          emptyMessage="No monthly recurring charges found yet — a charge needs 3 months to count."
          exportFileName="expense-analysis-recurring"
        />
      </CollapsibleCard>

      <CollapsibleCard title="Biggest merchants" defaultOpen>
        <DataGrid
          {...GRID_DEFAULTS}
          columns={merchantColumns}
          rows={analysis.topMerchants}
          getRowKey={(row) => row.key}
          emptyMessage="No merchant spending in this period."
          exportFileName="expense-analysis-merchants"
        />
      </CollapsibleCard>

      <CollapsibleCard title="Unusually large charges" defaultOpen>
        <DataGrid
          {...GRID_DEFAULTS}
          columns={OUTLIER_COLUMNS}
          rows={analysis.transactionOutliers}
          getRowKey={(row) => row.transactionId}
          emptyMessage="Nothing out of the ordinary in this period."
          exportFileName="expense-analysis-outliers"
        />
      </CollapsibleCard>
    </div>
  );
}
