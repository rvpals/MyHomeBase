"use client";

// The Investments dashboard: what the portfolio is worth, how it moved today,
// what it has returned since you bought in, and how the value is spread. Every
// number arrives already computed by the lib — this file only formats and lays out.

import { useEffect, type ReactNode } from "react";
import { ChartBar } from "@/components/chart-bar";
import { ChartLine } from "@/components/chart-line";
import { CollapsibleCard } from "@/components/collapsible-card";
import { Comments } from "@/components/comments";
import { DataGrid, type DataGridColumn } from "@/components/data-grid";
import { SlotIcon } from "@/components/slot-icon";
import { Tabs } from "@/components/tabs";
import { getIconSlot } from "@/lib/icons";
import type { DashboardWidgetId } from "@/lib/stock-dashboard";
import { snapshotChangePct } from "@/lib/stock-daily-snapshot";
import type { DailySnapshot, PeriodSummary, ToDateSummaries } from "@/lib/stock-daily-snapshot";
import type { AllocationSlice, PortfolioSummary, StockPosition } from "@/lib/stock-positions";
import { centsToDollars, formatCents } from "@/lib/shared/money";
import { ForeignCurrenciesCard } from "./stock-currencies-card";
import { StockIndexesCard } from "./stock-indexes-card";
import { StockPlaybackControl } from "./stock-playback-control";
import { StockBiggestChanges } from "./stock-biggest-changes";
import { useStockRefreshProgress } from "./stock-refresh-progress-context";

// Module scope: the registry is a static table, so this is a lookup, not I/O. The
// non-null assertion is safe for an id that ships in the repo — an unregistered one
// is a build-time mistake, not a runtime condition.
const SUMMARY_SLOT = getIconSlot("stock_card_portfolio_summary")!;

function gainClass(cents: number): string {
  return cents < 0 ? "text-red-400" : "text-emerald-400";
}

/** Shown on History and Playback before the first snapshot exists. */
function NoHistoryYet({ what }: { what: string }) {
  return (
    <p className="rounded-md border border-dashed border-line p-4 text-center text-sm text-muted">
      {what} appears once you&apos;ve captured a day. Press the{" "}
      <span className="text-ink">refresh icon</span> beside the heading to record today.
    </p>
  );
}

function StatTile({
  label,
  value,
  hint,
  description,
  valueClassName = "text-ink",
}: {
  label: string;
  value: string;
  hint?: string;
  description?: string;
  valueClassName?: string;
}) {
  return (
    <div className="rounded-xl border border-line p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
        {description && <Comments title={label} content={description} className="mt-0.5 shrink-0" />}
      </div>
      <p className={`mt-1 font-display text-xl ${valueClassName}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

function AllocationChart({
  title,
  slices,
  note,
}: {
  title: string;
  slices: AllocationSlice[];
  /** Optional line under the chart, explaining where the labels came from. */
  note?: string;
}) {
  if (slices.length === 0) return null;
  return (
    <div>
      <h3 className="font-display text-lg text-ink">{title}</h3>
      <ChartBar
        items={slices.map((slice) => ({
          key: slice.label,
          label: slice.label,
          value: centsToDollars(slice.valueCents),
        }))}
        formatValue={(value) => formatCents(Math.round(value * 100))}
        className="mt-2"
        displayStorageKey={`myhomebase:chart:stock-allocation:${title}`}
      />
      {note && <p className="mt-1 text-xs text-muted">{note}</p>}
    </div>
  );
}

/**
 * The whole dashboard, less the Indexes board: what the portfolio is worth right
 * now and how it moved today, over three tabs that each answer a different
 * question about that number.
 *
 * - **Summary** — how it breaks down *today*: the period rollups, the stat tiles
 *   and the three allocation splits.
 * - **History** — how it got here: the value curve and the snapshot table.
 * - **Playback** — the same history revealed in sequence, at a chosen step.
 *
 * The headline figures sit **above** the strip rather than inside Summary, because
 * they're the card's identity — the thing you glance at — and because they're what
 * the live refresh counts up. Switching to History shouldn't hide the total.
 *
 * The two big numbers come from the live positions rather than the newest
 * snapshot, so they're right even before today's refresh — the snapshots feed
 * the chart and the table in the History tab.
 *
 * While the heading's refresh icon is walking the portfolio, those same two
 * numbers come from the running total in `useStockRefreshProgress` instead, so
 * they climb per ticker rather than jumping once at the end. Nothing else in the
 * card moves mid-run: the history chart and table are snapshot-derived, and the
 * snapshot isn't written until the walk finishes.
 */
function PortfolioSummaryCard({
  summary,
  snapshots,
  toDate,
  hasCostBasis,
  transactionCount,
  accountCount,
  unassignedCount,
  byType,
  byStrategy,
  bySector,
  sectorsPending,
  positions,
}: {
  summary: PortfolioSummary;
  snapshots: DailySnapshot[];
  toDate: ToDateSummaries;
  hasCostBasis: boolean;
  transactionCount: number;
  accountCount: number;
  unassignedCount: number;
  byType: AllocationSlice[];
  byStrategy: AllocationSlice[];
  bySector: AllocationSlice[];
  sectorsPending: boolean;
  positions: StockPosition[];
}) {
  const { liveSummary, isRefreshing, setLiveSummary } = useStockRefreshProgress();

  // The live total is what's shown while the walk is running, and it stays up
  // afterwards until the server's re-render lands — `router.refresh()` is
  // fire-and-forget, so dropping it the moment the loop ends would flash the
  // pre-refresh number back for as long as the round trip takes.
  const shown = liveSummary ?? summary;

  // Fresh props arriving is the signal to let go: once the walk has finished and
  // the server has re-rendered, the prop is authoritative and the live copy is
  // just a stale duplicate. Keyed on the prop's total, so a re-render carrying
  // the same data doesn't retire a still-climbing figure mid-walk.
  useEffect(() => {
    if (!isRefreshing) setLiveSummary(undefined);
     
    // the trigger; `isRefreshing` is read as a guard, not depended on.
  }, [summary.totalValueCents, summary.totalDayGainLossCents]);

  const history = snapshots.map((snapshot) => ({
    date: snapshot.snapshotDate,
    total: centsToDollars(snapshot.totalValueCents),
    stock: centsToDollars(snapshot.stockValueCents),
    etf: centsToDollars(snapshot.etfValueCents),
  }));

  // Newest first: the history table is read as "what happened lately", unlike the
  // chart, which reads left-to-right in time.
  const tableRows = [...snapshots].reverse();

  const columns: DataGridColumn<DailySnapshot>[] = [
    {
      key: "date", compact: "title",
      header: "Date",
      value: (row) => row.snapshotDate,
      render: (row) => row.snapshotDate,
    },
    {
      key: "stock",
      header: "Stock",
      value: (row) => row.stockValueCents,
      render: (row) => formatCents(row.stockValueCents),
    },
    {
      key: "etf",
      header: "ETF",
      value: (row) => row.etfValueCents,
      render: (row) => formatCents(row.etfValueCents),
    },
    {
      key: "other",
      header: "Other",
      value: (row) => row.otherValueCents,
      render: (row) => (row.otherValueCents > 0 ? formatCents(row.otherValueCents) : "—"),
    },
    {
      key: "total", compact: "trailing",
      header: "Total",
      value: (row) => row.totalValueCents,
      render: (row) => <span className="font-medium text-ink">{formatCents(row.totalValueCents)}</span>,
    },
    {
      key: "gainLoss", compact: "meta",
      header: "Day G/L",
      value: (row) => row.totalGainLossCents,
      render: (row) => (
        <span className={gainClass(row.totalGainLossCents)}>{formatCents(row.totalGainLossCents)}</span>
      ),
      // Summed across the filtered range, which makes the footer a period total:
      // filter to a month and this cell is that month's P&L.
      aggregate: "sum",
      formatAggregate: (cents) => formatCents(cents),
    },
    {
      key: "gainLossPct", compact: "meta",
      header: "Day G/L %",
      value: (row) => snapshotChangePct(row),
      render: (row) => {
        const pct = snapshotChangePct(row);
        return (
          <span className={gainClass(row.totalGainLossCents)}>
            {pct >= 0 ? "+" : ""}
            {pct.toFixed(2)}%
          </span>
        );
      },
    },
    {
      key: "positionCount",
      header: "Positions",
      value: (row) => row.positionCount,
      render: (row) => row.positionCount,
    },
  ];

  const summaryTab = (
    <div className="flex flex-col gap-6">
      <CollapsibleCard title="Statistics" defaultOpen>
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <PeriodTile label="Week to date" summary={toDate.week} />
            <PeriodTile label="Month to date" summary={toDate.month} />
            <PeriodTile label="Year to date" summary={toDate.year} />
          </div>

          {/* Total Value and Day Change deliberately absent — the headline above
              the tab strip leads with both, and the same figure twice on one
              screen reads as two different measurements. */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
            <StatTiles
              summary={summary}
              hasCostBasis={hasCostBasis}
              transactionCount={transactionCount}
              accountCount={accountCount}
              unassignedCount={unassignedCount}
            />
          </div>
        </div>
      </CollapsibleCard>

      <PortfolioAllocationCard
        byType={byType}
        byStrategy={byStrategy}
        bySector={bySector}
        sectorsPending={sectorsPending}
      />
    </div>
  );

  const historyTab =
    history.length > 0 ? (
      <div className="flex flex-col gap-6">
        <div>
          <h4 className="text-xs font-medium uppercase tracking-wide text-muted">
            Value over time
          </h4>
          <ChartLine
            className="mt-2"
            data={history}
            series={[
              { key: "total", label: "Total" },
              { key: "stock", label: "Stock" },
              { key: "etf", label: "ETF" },
            ]}
            xKey="date"
            formatValue={(value) => formatCents(Math.round(value * 100))}
            // Three overlaid series: the latest value of each, at its own line's
            // end, and nothing in between.
            pointLabels="last"
            displayStorageKey="myhomebase:chart:stock-dashboard-history"
          />
          <p className="mt-1 text-xs text-muted">
            One point per day you refreshed. A day with no capture is absent rather than
            flat-lined, so a gap in the line is a day that wasn&apos;t recorded.
          </p>
        </div>

        <div>
          <h4 className="text-xs font-medium uppercase tracking-wide text-muted">History</h4>
          <div className="mt-2">
            <DataGrid
              compactLayout="list"
              columns={columns}
              rows={tableRows}
              getRowKey={(row) => row.snapshotDate}
              emptyMessage="No snapshots captured yet."
              exportFileName="portfolio-history"
              storageKey="myhomebase:stock-snapshot-history-grid"
              recordViewTitle={(row) => `Portfolio on ${row.snapshotDate}`}
              defaultPageSize={30}
            />
          </div>
        </div>
      </div>
    ) : (
      <NoHistoryYet what="The value chart and history table" />
    );

  // The same snapshots as History, re-cut coarser and revealed in sequence. Its
  // own tab rather than a strip under the table because it answers "how did it
  // get here" — a question you ask after reading the curve, not while.
  const playbackTab =
    history.length > 0 ? (
      <StockPlaybackControl snapshots={snapshots} />
    ) : (
      <NoHistoryYet what="Playback" />
    );

  // Top gainers and losers over different time periods.
  const changesTab = positions.length > 0 ? (
    <StockBiggestChanges positions={positions} />
  ) : (
    <NoHistoryYet what="Biggest changes data" />
  );

  return (
    <CollapsibleCard
      title="Portfolio Summary"
      titleIcon={<SlotIcon slot={SUMMARY_SLOT} className="h-4 w-4" />}
      defaultOpen
    >
      {/* `aria-live="polite"` so a screen reader hears the total settle rather
          than every intermediate value: polite waits for a pause, and the figure
          changes once per ticker. `tabular-nums` keeps the digits from shuffling
          sideways as the number grows and shrinks mid-walk. */}
      <p
        className={`font-display text-3xl tabular-nums text-ink transition-opacity ${
          isRefreshing ? "opacity-80" : ""
        }`}
        aria-live="polite"
      >
        {formatCents(shown.totalValueCents)}
      </p>
      <p className={`mt-1 text-sm font-medium tabular-nums ${gainClass(shown.totalDayGainLossCents)}`}>
        {shown.totalDayGainLossCents >= 0 ? "▲" : "▼"} {formatCents(shown.totalDayGainLossCents)} (
        {shown.dayChangePct >= 0 ? "+" : ""}
        {shown.dayChangePct.toFixed(2)}%) today
      </p>
      <p className="mt-1 text-xs text-muted">
        {shown.positionCount} position(s) ·{" "}
        {isRefreshing
          ? "refreshing prices — the total above is counting up"
          : snapshots.length > 0
            ? `${snapshots.length} day(s) of history since ${snapshots[0].snapshotDate}`
            : "no history captured yet — press the refresh icon by the heading"}
      </p>

      {/* All four tabs always render, even with no snapshots: a tab set that
          changes shape under you is harder to read than one whose panels say
          they're waiting on data. */}
      <Tabs
        className="mt-6"
        items={[
          { key: "summary", label: "Summary", content: summaryTab },
          { key: "changes", label: "Biggest Changes", content: changesTab },
          { key: "history", label: "History", content: historyTab },
          { key: "playback", label: "Playback", content: playbackTab },
        ]}
      />
    </CollapsibleCard>
  );
}

/**
 * All three ways the same total splits up, in one collapsed card.
 *
 * They were three separately-toggleable widgets once; nobody wanted one without
 * the others, and three collapses to close a single idea was three too many. An
 * individual chart still hides itself when it has no slices (`AllocationChart`
 * returns null), so an empty split costs nothing here — but if all three are
 * empty the card would open onto blank space, hence the explicit empty state.
 */
function PortfolioAllocationCard({
  byType,
  byStrategy,
  bySector,
  sectorsPending,
}: {
  byType: AllocationSlice[];
  byStrategy: AllocationSlice[];
  bySector: AllocationSlice[];
  sectorsPending: boolean;
}) {
  // `sectorsPending` counts as content: it means there ARE positions, they just
  // have no looked-up sector yet, and the "press Refresh All" prompt is the whole
  // point of that state. Without it here an unrefreshed portfolio would fall
  // through to the "nothing to split up" line and never say what to do.
  const hasAny =
    byType.length > 0 || byStrategy.length > 0 || bySector.length > 0 || sectorsPending;

  return (
    <CollapsibleCard title="Portfolio Allocation">
      {hasAny ? (
        // Stacked at every width, as the three charts were before they shared a
        // card: a bar chart reads along its bars, and half-width bars with a
        // ticker label on each one wrap badly on a phone.
        <div className="flex flex-col gap-6">
          <AllocationChart title="Allocation by type" slices={byType} />
          <AllocationChart title="Allocation by strategy" slices={byStrategy} />
          {sectorsPending ? (
            <div>
              <h3 className="font-display text-lg text-ink">Allocation by sector</h3>
              <p className="mt-2 rounded-md border border-dashed border-line p-4 text-center text-sm text-muted">
                Sectors are looked up per ticker. Press{" "}
                <span className="text-ink">Refresh All</span> to fetch them — it happens once per
                symbol, not on every visit.
              </p>
            </div>
          ) : (
            <AllocationChart
              title="Allocation by sector"
              slices={bySector}
              note="A fund has no single sector, so ETFs are grouped rather than split across the industries they hold."
            />
          )}
        </div>
      ) : (
        <p className="rounded-md border border-dashed border-line p-4 text-center text-sm text-muted">
          Nothing to split up yet — import a positions CSV and the three allocation charts appear
          here.
        </p>
      )}
    </CollapsibleCard>
  );
}

/**
 * One week/month/year rollup. Shows the day count because a period with a missed
 * capture is under-reported, and that should be visible rather than smoothed over.
 */
function PeriodTile({ label, summary }: { label: string; summary: PeriodSummary }) {
  if (summary.dayCount === 0) {
    return (
      <div className="rounded-xl border border-line p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
        <p className="mt-1 font-display text-xl text-muted">—</p>
        <p className="mt-1 text-xs text-muted">no days captured yet</p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-line p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
      <p className={`mt-1 font-display text-xl ${gainClass(summary.gainLossCents)}`}>
        {formatCents(summary.gainLossCents)} ({summary.gainLossPct.toFixed(2)}%)
      </p>
      <p className="mt-1 text-xs text-muted">
        {summary.dayCount} day(s) · {summary.upDays} up / {summary.downDays} down
      </p>
    </div>
  );
}

export function StockDashboardView({
  summary,
  byType,
  byStrategy,
  bySector,
  sectorsPending,
  transactionCount,
  accountCount,
  unassignedCount,
  snapshots,
  toDate,
  widgets,
  positions,
}: {
  summary: PortfolioSummary;
  byType: AllocationSlice[];
  byStrategy: AllocationSlice[];
  bySector: AllocationSlice[];
  /**
   * True when no position has a looked-up sector yet, so the chart would be a
   * single "ETFs & funds" bar. Says why instead of showing that.
   */
  sectorsPending: boolean;
  transactionCount: number;
  accountCount: number;
  /** Positions still sitting in the "Unassigned" pseudo-account. */
  unassignedCount: number;
  /** This year's captured snapshots, oldest first. */
  snapshots: DailySnapshot[];
  toDate: ToDateSummaries;
  /** Which widgets to draw and in what order — from Configuration → Dashboard widgets. */
  widgets: DashboardWidgetId[];
  /** All held positions. */
  positions: StockPosition[];
}) {
  const hasCostBasis = summary.totalCostCents > 0;

  /**
   * Every widget, keyed by id, so the render is a lookup over the user's order
   * rather than a fixed sequence of JSX. Building the map costs nothing — these are
   * elements, not renders — and it keeps "what a widget is" in one place.
   *
   * Two widgets, since Statistics and Portfolio Allocation became tabs inside
   * Portfolio Summary rather than cards of their own.
   */
  const widgetContent: Record<DashboardWidgetId, ReactNode> = {
    // Self-contained: it takes no props because it fetches its own board from its
    // own Refresh all button, so the server loads nothing for it on page render.
    indexes: <StockIndexesCard />,
    // Self-contained in the same way, and for the same reason: its own Refresh
    // button is the only thing that fetches, so the server loads nothing for it.
    currencies: <ForeignCurrenciesCard />,
    summary: (
      <PortfolioSummaryCard
        summary={summary}
        snapshots={snapshots}
        toDate={toDate}
        hasCostBasis={hasCostBasis}
        transactionCount={transactionCount}
        accountCount={accountCount}
        unassignedCount={unassignedCount}
        byType={byType}
        byStrategy={byStrategy}
        bySector={bySector}
        sectorsPending={sectorsPending}
        positions={positions}
      />
    ),
  };

  return (
    <div className="flex flex-col gap-8">
      {widgets.map((id) => (
        <div key={id}>{widgetContent[id]}</div>
      ))}
      {widgets.length === 0 && (
        <p className="rounded-xl border border-dashed border-line p-8 text-center text-sm text-muted">
          Every dashboard widget is hidden. Turn one back on under{" "}
          <span className="text-ink">Configuration &rarr; Dashboard widgets</span>.
        </p>
      )}
    </div>
  );
}

/** Kept out of the component body only to stop the widget map running long. */
function StatTiles({
  summary,
  hasCostBasis,
  transactionCount,
  accountCount,
  unassignedCount,
}: {
  summary: PortfolioSummary;
  hasCostBasis: boolean;
  transactionCount: number;
  accountCount: number;
  unassignedCount: number;
}) {
  const dividendYieldPct =
    summary.totalValueCents > 0 ? (summary.annualDividendIncomeCents / summary.totalValueCents) * 100 : 0;

  return (
    <>
        <StatTile
          label="Positions"
          value={String(summary.positionCount)}
          hint={`${accountCount} account(s)`}
          description="Total number of holdings across all accounts"
        />
        <StatTile
          label="Total Return"
          value={
            hasCostBasis
              ? `${formatCents(summary.totalUnrealizedGainLossCents)} (${summary.totalReturnPct.toFixed(2)}%)`
              : "—"
          }
          hint={hasCostBasis ? `on ${formatCents(summary.totalCostCents)} cost` : "import a positions CSV with cost basis"}
          valueClassName={hasCostBasis ? gainClass(summary.totalUnrealizedGainLossCents) : "text-muted"}
          description="Unrealized gain or loss since original purchase, as a dollar amount and percentage"
        />
        <StatTile
          label="Cost Basis"
          value={hasCostBasis ? formatCents(summary.totalCostCents) : "—"}
          description="Total amount paid for all positions. Used to calculate total return percentage."
        />
        <StatTile
          label="Annual Income"
          value={`${formatCents(summary.annualDividendIncomeCents)} (${dividendYieldPct.toFixed(2)}%)`}
          hint="forward dividends"
          description="Expected annual dividend and interest income as a dollar amount and yield percentage"
        />
        <StatTile
          label="Transactions"
          value={String(transactionCount)}
          description="Total number of buy and sell transactions recorded"
        />
        <StatTile
          label="Volatility"
          value={`30d: ${summary.volatility30DayPct.toFixed(2)}% · 52w: ${summary.volatility52WeekPct.toFixed(2)}%`}
          hint="annualized"
          description="Portfolio price volatility annualized over 30 days and 52 weeks. Higher values indicate more price swings."
        />
    </>
  );
}
