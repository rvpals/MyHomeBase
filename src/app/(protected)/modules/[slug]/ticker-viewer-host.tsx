"use client";

// Drives `TickerViewer`: owns the per-panel load state and calls the server
// actions. Route-local rather than a registered component — it's the "page that
// fetched it" half of the pair, and it knows about this module's actions, which
// a shared component must not.
//
// Loading is per *tab*, not per card: entering a tab loads everything on it, so
// a reader scrolling its cards never meets one that hasn't started. Each result
// is then kept for as long as the dialog is up. Risk is the cheap one despite
// being the heaviest to compute — it comes from `inv_ticker_risk_cache` and only
// hits the provider on a first-ever calculation or an explicit Recalculate.

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  TickerViewer,
  type TickerPanelGroup,
  type TickerPanelState,
} from "@/components/ticker-viewer";
import { TickerLogo } from "@/components/ticker-logo";
import type { TickerHistoryRange } from "@/lib/ticker-overview";
import { encodeAdhocLots, lotsFromTrades } from "@/lib/tax-lots";
import { MonitorWarningDialog } from "@/components/message-queue";
import { TickerConsultDialog } from "./ticker-consult-dialog";
import { TickerMonitorDialog } from "./ticker-monitor-dialog";
import { tickerMonitorWarningsAction } from "./ticker-monitors-actions";
import {
  isFavoriteTickerAction,
  toggleFavoriteTickerAction,
} from "./ticker-favorites-actions";
import {
  fetchTickerDetailAction,
  fetchTickerEventsAction,
  fetchTickerIntradayAction,
  fetchTickerNewsFeedAction,
  fetchTickerOwnDataAction,
  fetchTickerPriceSeriesAction,
  fetchTickerQuoteAction,
  fetchTickerRiskAction,
  fetchTickerTradeTimelineAction,
  type PanelResult,
} from "./ticker-viewer-actions";

export interface TickerViewerHostProps {
  ticker: string;
  onClose: () => void;
  /**
   * Which tab to land on. Defaults to `"own"` — the reader's own holdings and
   * trades, which is the right opening for a symbol reached from a grid row.
   *
   * The dashboard search passes `"yahoo"` for a symbol the system has never
   * seen: "Our data" would be three empty cards, so it opens where there is
   * something to read instead.
   */
  initialGroup?: TickerPanelGroup;
}

/**
 * The logo-plus-symbol cell, as a button that opens the viewer.
 *
 * Route-local, not a registered shared component — same call as
 * `AccountIconImage`: it's the identical two-line cell that the positions,
 * transactions and watchlist grids in this folder were each rendering inline,
 * so it's shared between siblings rather than promoted to `src/components/`.
 * It stays a plain text link rather than a `Button` because design.md keeps
 * row-level actions inside a grid unstyled.
 */
export function TickerCell({
  ticker,
  onOpen,
  size = 24,
}: {
  ticker: string;
  onOpen: (ticker: string) => void;
  size?: number;
}) {
  return (
    <button
      type="button"
      onClick={() => onOpen(ticker)}
      title={`Open the ${ticker} viewer`}
      className="flex items-center gap-2 text-brass-dark hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
    >
      <TickerLogo ticker={ticker} size={size} />
      {ticker}
    </button>
  );
}

/**
 * Loads a panel the first time it is shown, and again whenever `requestKey`
 * changes (which is how the chart reloads on a range switch).
 *
 * A refetch keeps the previous data in state and only raises `isLoading`, so the
 * panel can show an inline spinner over content that's already on screen rather
 * than blanking.
 */
function useLazyPanel<T>(
  isActive: boolean,
  requestKey: string,
  load: () => Promise<PanelResult<T>>,
): TickerPanelState<T> {
  const [state, setState] = useState<TickerPanelState<T>>({});
  const requested = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!isActive || requested.current === requestKey) return;
    requested.current = requestKey;

    let cancelled = false;
    setState((previous) => ({ ...previous, isLoading: true, error: undefined }));

    load()
      .then((result) => {
        if (cancelled) return;
        setState(
          result.ok && result.data
            ? { data: result.data }
            : { error: result.error ?? "Nothing came back." },
        );
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setState({ error: error instanceof Error ? error.message : "Something went wrong." });
      });

    return () => {
      cancelled = true;
    };
    // `load` is a fresh closure every render; `requestKey` is the request's real
    // identity, so it — not the function — is what should retrigger the fetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isActive, requestKey]);

  return state;
}

function TickerViewerHostInner({
  ticker,
  onClose,
  initialGroup = "own",
}: TickerViewerHostProps) {
  const router = useRouter();
  const [activeGroup, setActiveGroup] = useState<TickerPanelGroup>(initialGroup);
  const [range, setRange] = useState<TickerHistoryRange>("1y");
  // Bumped by Recalculate. It's part of the risk panel's request key, so the
  // hook treats each press as a new request and refetches — while keeping the
  // figures already on screen until the new ones land.
  const [riskRecalculations, setRiskRecalculations] = useState(0);

  const onOwnTab = activeGroup === "own";
  const onMarketTab = activeGroup === "market";

  const ownData = useLazyPanel(true, ticker, () => fetchTickerOwnDataAction(ticker));
  // A provider call that lives on the "Our data" tab. It loads with the rest of
  // that tab — i.e. on open — but nothing waits for it: the trade table renders
  // from `ownData` immediately and the chart below fills in when this arrives.
  const tradeTimeline = useLazyPanel(onOwnTab, ticker, () =>
    fetchTickerTradeTimelineAction(ticker),
  );
  // Today's session, for the chart under the Today figure. Same deal as the
  // timeline above: a provider call that loads with the "Our data" tab, so its
  // high/low/average are as of the moment the reader opened the viewer.
  const intraday = useLazyPanel(onOwnTab, ticker, () => fetchTickerIntradayAction(ticker));
  // Loaded on open, whatever the tab: the header's price, day move and ranges
  // come from it, and the header is the one thing every tab shares.
  const quote = useLazyPanel(true, ticker, () => fetchTickerQuoteAction(ticker));
  const priceSeries = useLazyPanel(onMarketTab, `${ticker}:${range}`, () =>
    fetchTickerPriceSeriesAction(ticker, range),
  );
  const events = useLazyPanel(onMarketTab, ticker, () => fetchTickerEventsAction(ticker));
  const risk = useLazyPanel(onMarketTab, `${ticker}:${riskRecalculations}`, () =>
    // Only a press of Recalculate asks the provider for new figures; the first
    // load reads whatever is stored, at any age.
    fetchTickerRiskAction(ticker, riskRecalculations > 0),
  );
  const news = useLazyPanel(onMarketTab, ticker, () => fetchTickerNewsFeedAction(ticker));
  // One call feeds all six cards on the Yahoo tab, so there's nothing to stagger.
  const detail = useLazyPanel(activeGroup === "yahoo", ticker, () =>
    fetchTickerDetailAction(ticker),
  );

  const recalculateRisk = useCallback(() => setRiskRecalculations((count) => count + 1), []);

  // The Consult AI dialog. Open state only — the prompt itself is built by
  // `lib/ticker-consult` from `ownData`, which is already loaded.
  const [isConsultOpen, setIsConsultOpen] = useState(false);

  // The Ticker Monitor screen, and the warning dialog the marker opens.
  //
  // `monitorWarnings` is the live evaluation — which of this ticker's monitors
  // are true *right now* — not the fire-once latch. The marker therefore shows
  // for as long as a condition holds, while the queue gets one message per
  // crossing; see migrations/0110.
  const [isMonitorOpen, setIsMonitorOpen] = useState(false);
  const [isWarningOpen, setIsWarningOpen] = useState(false);
  const [monitorWarnings, setMonitorWarnings] = useState<string[]>([]);

  // Re-read after a change to the monitors. Fire-and-forget: the marker is a
  // hint, and a failed read leaves the previous answer rather than an error.
  const loadMonitorWarnings = useCallback(() => {
    void tickerMonitorWarningsAction(ticker).then(setMonitorWarnings);
  }, [ticker]);

  // On open, with its own staleness guard — switching symbols quickly must not
  // let a slow first response land on top of a newer one.
  useEffect(() => {
    let stale = false;
    void tickerMonitorWarningsAction(ticker).then((messages) => {
      if (!stale) setMonitorWarnings(messages);
    });
    return () => {
      stale = true;
    };
  }, [ticker]);

  // The star's own state, loaded once on open. Kept here rather than in
  // `TickerViewer` because the toggle is a server action, and that component is
  // shared presentation that must not know about this module's actions.
  const [isFavorite, setIsFavorite] = useState(false);
  const [isSavingFavorite, setIsSavingFavorite] = useState(false);

  useEffect(() => {
    let stale = false;
    void isFavoriteTickerAction(ticker).then((value) => {
      if (!stale) setIsFavorite(value);
    });
    return () => {
      stale = true;
    };
  }, [ticker]);

  // Optimistic: the star flips immediately and the action's answer is what it
  // settles on. A failure therefore rolls back to the truth rather than to a
  // guess, which is why the action returns the current state on error.
  const toggleFavorite = useCallback(() => {
    setIsSavingFavorite(true);
    setIsFavorite((current) => !current);
    void toggleFavoriteTickerAction(ticker)
      .then((result) => setIsFavorite(result.isFavorite))
      .finally(() => setIsSavingFavorite(false));
  }, [ticker]);

  /**
   * Sends this ticker's recorded buys to the Tax Lots analyzer.
   *
   * The mapping is `lotsFromTrades`, a `lib/tax-lots` function — which rows count
   * as lots, and what a broker export's numbers mean, are domain decisions and must
   * come out the same here as from the CLI. This handler only navigates.
   *
   * No fetch: `ownData` is already loaded (the Transactions card is rendering from
   * it), so the trades are in hand. The button is only offered once they are.
   */
  const calculateTaxLots = useCallback(() => {
    const trades = ownData.data?.trades.transactions;
    if (!trades) return;

    const { lots } = lotsFromTrades(trades);
    const query = new URLSearchParams({ ticker });
    // With no buys there is nothing to analyze, so the link goes to the ticker's
    // stored lots instead of an ad-hoc set the schema would reject.
    if (lots.length > 0) query.set("lots", encodeAdhocLots(lots));
    router.push(`/modules/investments/tax-lots?${query.toString()}`);
  }, [ownData.data, router, ticker]);

  return (
    <>
      <TickerViewer
        ticker={ticker}
        activeGroup={activeGroup}
        onSelectGroup={setActiveGroup}
        onClose={onClose}
        ownData={ownData}
        intraday={intraday}
        tradeTimeline={tradeTimeline}
        quote={quote}
        priceSeries={priceSeries}
        events={events}
        risk={risk}
        news={news}
        detail={detail}
        range={range}
        onSelectRange={setRange}
        onRecalculateRisk={recalculateRisk}
        // Withheld until the trades are loaded and there is at least one buy — a
        // button that navigates to an empty analysis is worse than no button.
        onCalculateTaxLots={
          ownData.data && ownData.data.trades.transactions.length > 0
            ? calculateTaxLots
            : undefined
        }
        favorite={{ isFavorite, onToggle: toggleFavorite, isSaving: isSavingFavorite }}
        // Withheld until the records are loaded: the prompt is built from them, and
        // a button that opens a dialog with nothing in it is worse than no button.
        onConsultAi={ownData.data ? () => setIsConsultOpen(true) : undefined}
        // Always offered, unlike Consult AI: setting a monitor is exactly what a
        // reader wants to do on a ticker whose panels are still loading, and the
        // setup screen reads its own figures.
        monitor={{
          onOpen: () => setIsMonitorOpen(true),
          warningCount: monitorWarnings.length,
          onShowWarning: () => setIsWarningOpen(true),
        }}
      />

      {isMonitorOpen && (
        <TickerMonitorDialog
          ticker={ticker}
          onClose={() => setIsMonitorOpen(false)}
          // A changed monitor can make the marker appear or disappear, so the
          // live evaluation is re-read rather than left until the next refresh.
          onChanged={loadMonitorWarnings}
        />
      )}

      {isWarningOpen && monitorWarnings.length > 0 && (
        <MonitorWarningDialog
          ticker={ticker}
          messages={monitorWarnings}
          onClose={() => setIsWarningOpen(false)}
        />
      )}

      {isConsultOpen && ownData.data && (
        <TickerConsultDialog
          ticker={ticker}
          ownData={ownData.data}
          quote={quote.data}
          // The sector is deliberately *not* passed from `detail`, even when the
          // Yahoo tab has already loaded one. The dialog resolves it through the
          // profile cache instead, which honours a sector the owner has set by
          // hand — and the hand-set one is the answer wherever else this app
          // shows a sector, so the prompt must not disagree with the dashboard.
          onClose={() => setIsConsultOpen(false)}
        />
      )}
    </>
  );
}

/**
 * Keyed by ticker so opening a different symbol remounts with clean state —
 * cheaper and less error-prone than resetting five panels by hand. The key
 * includes `initialGroup` because it only takes effect on mount: without it, a
 * caller that reopens the same symbol on a different tab would be ignored.
 */
export function TickerViewerHost(props: TickerViewerHostProps) {
  return (
    <TickerViewerHostInner key={`${props.ticker}:${props.initialGroup ?? "own"}`} {...props} />
  );
}
