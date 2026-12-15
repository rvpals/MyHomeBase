// Everything the ticker viewer shows about one symbol, split by where it came
// from: `TickerOwnData` is what MyHomeBase itself recorded, and the market types
// below are what the provider said. The split is deliberate and load-bearing —
// the viewer groups its tabs the same way, so a number's provenance is never a
// guess. Nothing here mixes the two sources into a single blended figure.

import type { MarketEvent, MarketEventKind } from "@/lib/market-data";
import type {
  PositionType,
  StockTransaction,
  TransactionAction,
  TransactionStats,
} from "@/lib/stock-positions";
import type { RawNewsStory } from "@/lib/ticker-news";

// ---------------------------------------------------------------------------
// Our own data — read from the database, no provider calls.
// ---------------------------------------------------------------------------

/** One account's holding of the ticker. A symbol can sit in several accounts. */
export interface TickerHolding {
  accountId: number;
  /** Resolved for display; "Unassigned" for the pseudo-account (id 0). */
  accountName: string;
  quantity: number;
  currentPriceCents: number;
  /** Total cost basis for this account's shares. 0 means unknown, not free. */
  costCents: number;
  unitCostCents: number;
  valueCents: number;
  dayGainLossCents: number;
  unrealizedGainLossCents: number;
  unrealizedGainLossPct: number;
}

/** The holdings summed across every account. */
export interface TickerHoldingTotals {
  accountCount: number;
  quantity: number;
  /** Summed only over accounts that report a basis; 0 when none do. */
  costCents: number;
  valueCents: number;
  dayGainLossCents: number;
  /** Today's move against what the holding was worth before it. 0 when nothing to move. */
  dayChangePct: number;
  unrealizedGainLossCents: number;
  /** Return against `costCents`. 0 when no account reports a basis. */
  totalReturnPct: number;
  /** Value-weighted average cost per share. 0 when no basis is recorded. */
  averageUnitCostCents: number;
}

/** What the holding pays. All figures come from the broker's own numbers. */
export interface TickerIncome {
  /** Annual dividend per share, as the broker reports it. */
  dividendRateCents: number;
  /** Forward-looking annual income across every account. */
  estAnnualIncomeCents: number;
  /** Income actually received to date. */
  incomeEarnedCents: number;
  /** Annual dividend against current value, 0-100. 0 when the holding has no value. */
  yieldOnValuePct: number;
  /** Annual dividend against cost basis, 0-100. 0 when no basis is recorded. */
  yieldOnCostPct: number;
}

/**
 * One recorded trade, with how the price has moved since it was executed.
 *
 * The move is measured against the current price on our own position row, which
 * is what keeps `getTickerOwnData` a database-only read. Both prices must be
 * real for the answer to mean anything, so a trade with no baseline — or a
 * ticker we no longer hold, and therefore have no current price for — reports
 * `hasMoveSince: false` rather than a figure computed from a zero.
 */
export interface TickerTradeRow extends StockTransaction {
  /** False when either price is missing; the other two fields are then 0. */
  hasMoveSince: boolean;
  /** Per-share move from the trade price to the current price. */
  moveSinceCentsPerShare: number;
  /** The per-share move across this trade's own share count. */
  moveSinceCents: number;
  /** The move against the trade price, 0-100. */
  moveSincePct: number;
}

/** The recorded trade history for the ticker, across every brokerage. */
export interface TickerTrades {
  /** Newest first. */
  transactions: TickerTradeRow[];
  /**
   * The price the "since this trade" moves are measured against — the current
   * price on our position row. 0 when the ticker is not held.
   */
  currentPriceCents: number;
  stats: TransactionStats;
  /** Weighted average from the buy rows; undefined when none are recorded. */
  averageCostBasisCents?: number;
  buyCount: number;
  sellCount: number;
  sharesBought: number;
  sharesSold: number;
  totalBoughtCents: number;
  totalSoldCents: number;
  /** ISO instants of the oldest and newest recorded trade. */
  firstTradeAt?: string;
  lastTradeAt?: string;
}

/** One account's share of this ticker, measured inside that account alone. */
export interface TickerAccountWeight {
  accountId: number;
  accountName: string;
  /** This ticker's value in the account. */
  valueCents: number;
  /** Everything the account holds, this ticker included. */
  accountValueCents: number;
  /** `valueCents` against `accountValueCents`, 0-100. 0 when the account is empty. */
  weightPct: number;
}

/**
 * How much of the portfolio this one ticker is.
 *
 * The denominator is every position with shares — the same base
 * `next-day-actions` measures its allocation against, so the two figures agree
 * rather than quietly differing by a rounding rule or an empty row. Cash and
 * anything an account holds outside a position row are *not* in it: this is a
 * share of the holdings, not of net worth.
 *
 * A ticker that isn't held reports zeroes and `rank: 0` — an honest "none of
 * it" rather than a missing section.
 */
export interface TickerPortfolioWeight {
  /** This ticker's value across every account. */
  valueCents: number;
  /** Summed value of every held position, this ticker included. */
  portfolioValueCents: number;
  /** `valueCents` against `portfolioValueCents`, 0-100. 0 when nothing is held. */
  weightPct: number;
  /** 1 is the largest holding. 0 when this ticker isn't held. */
  rank: number;
  /** How many distinct tickers are held, so `rank` reads as "#3 of 27". */
  holdingCount: number;
  /** The largest single holding's weight, for "the biggest is 12%" context. */
  largestWeightPct: number;
  /** An equal split across `holdingCount`. 0 when nothing is held. */
  evenWeightPct: number;
  /** Per-account weights, largest first. Empty when the ticker isn't held. */
  byAccount: TickerAccountWeight[];
}

/** The ticker's presence on one watchlist, and how it has moved since. */
export interface TickerWatchEntry {
  itemId: number;
  watchListId: number;
  watchListName: string;
  addedDate: string;
  priceWhenAddedCents: number;
  shares: number;
  /**
   * Move from the price when it was added to the price on the position row.
   * 0 when either price is missing — a watched-but-unheld ticker has no current
   * price of our own, so this stays 0 rather than inventing one.
   */
  changeSinceAddedCents: number;
  changeSinceAddedPct: number;
  reminderAt?: string;
  reminderMessage: string;
}

/**
 * Everything MyHomeBase knows about a ticker from its own records.
 *
 * Returned for any symbol, including one that is only watched and never held —
 * in that case `isHeld` is false and the holding figures are all zero, which is
 * a meaningful answer rather than a missing one.
 */
export interface TickerOwnData {
  ticker: string;
  /** The name on the position rows. Empty when the ticker is only watched. */
  name: string;
  /** Absent when nothing is held, since the type lives on the position row. */
  type?: PositionType;
  isHeld: boolean;
  isWatched: boolean;
  holdings: TickerHolding[];
  totals: TickerHoldingTotals;
  income: TickerIncome;
  trades: TickerTrades;
  watchEntries: TickerWatchEntry[];
  /** This ticker as a share of every held position. */
  portfolioWeight: TickerPortfolioWeight;
  /** Broker-reported identifiers and buckets, taken from the first holding. */
  assetClass: string;
  assetStrategy: string;
  cusip: string;
  isin: string;
  /** When a position row for this ticker was last written. */
  lastUpdatedAt?: string;
}

// ---------------------------------------------------------------------------
// Market data — everything below is the provider's answer, fetched on demand.
// ---------------------------------------------------------------------------

/** A live quote, with the day's move worked out. */
export interface TickerQuote {
  ticker: string;
  shortName?: string;
  priceCents: number;
  previousCloseCents: number;
  /** Signed against the previous close. */
  changeCents: number;
  changePct: number;
  dayHighCents: number;
  dayLowCents: number;
  dividendRateCents: number;
  /** ISO instant the quote was fetched — a quote is only true for a moment. */
  fetchedAt: string;
  // Header figures, passed through from the provider's quote. Each is
  // `undefined` when the provider didn't say; the viewer leaves that slot out
  // rather than inventing a value.
  longName?: string;
  exchangeName?: string;
  instrumentType?: string;
  fiftyTwoWeekHighCents?: number;
  fiftyTwoWeekLowCents?: number;
  volume?: number;
  /** ISO instant of the last regular-market price — what "as of" means. */
  marketTime?: string;
  /** Whether the regular session was trading when the quote was fetched. */
  session: TickerMarketSession;
}

/**
 * Where the regular session stood when a quote was fetched. `"unknown"` when the
 * provider gave no session times, so the header says nothing rather than guess.
 */
export type TickerMarketSession = "open" | "closed" | "unknown";

/** The windows the price chart offers. Values are the provider's range vocabulary. */
export const TICKER_HISTORY_RANGES = ["1mo", "3mo", "6mo", "1y", "5y"] as const;

export type TickerHistoryRange = (typeof TICKER_HISTORY_RANGES)[number];

/** One close in a chartable series. `date` is local-calendar "YYYY-MM-DD". */
export interface TickerClosePoint {
  date: string;
  closeCents: number;
  volume?: number;
  /**
   * The rest of the bar, when the provider reported it — what a candlestick needs.
   * Optional for the reason `PricePoint`'s are: every figure this series is
   * summarized by comes from the close. Present together or not at all.
   */
  openCents?: number;
  highCents?: number;
  lowCents?: number;
}

/** A price window plus the summary figures the chart is captioned with. */
export interface TickerPriceSeries {
  ticker: string;
  range: TickerHistoryRange;
  /** Oldest first, so it charts left to right. */
  points: TickerClosePoint[];
  startCloseCents: number;
  endCloseCents: number;
  changeCents: number;
  changePct: number;
  highCents: number;
  lowCents: number;
  /** Mean daily volume over the window; undefined when the provider reported none. */
  averageVolume?: number;
}

/** One intraday print. `time` is local "HH:MM" — the axis a session is read on. */
export interface TickerIntradayPoint {
  time: string;
  priceCents: number;
  /**
   * The rest of the bar, when the provider reported it — what a candlestick
   * needs. Optional for exactly the reason `TickerClosePoint`'s are: every figure
   * this series is summarized by comes from the close, so a bar without them is
   * still a usable point. **Present together or not at all.**
   *
   * `priceCents` is this bar's close, so no `closeCents` is repeated here.
   */
  openCents?: number;
  highCents?: number;
  lowCents?: number;
}

/**
 * One trading session, bar by bar, plus the figures the panel captions it with.
 *
 * A separate shape from `TickerPriceSeries` rather than a sixth range on it:
 * that series is keyed by calendar date and summarized over a window of daily
 * closes, and neither is true within a single session. This one is keyed by
 * clock time and is only ever one day long.
 *
 * **Everything here is a snapshot, not a live figure.** The provider returns the
 * session's bars up to the moment of the fetch, so `highCents`, `lowCents` and
 * `averageCents` describe the session *so far* — which is why `asOf` is not
 * optional. A reader who leaves the dialog open is looking at history.
 */
export interface TickerIntradaySeries {
  ticker: string;
  /** Oldest first, so it charts left to right. Empty when the provider had none. */
  points: TickerIntradayPoint[];
  /**
   * The session these bars belong to, local-calendar "YYYY-MM-DD". Named
   * because it is not always today: outside trading hours the provider returns
   * the last completed session, and the panel says which one it drew.
   */
  sessionDate: string;
  /** The baseline the day's move is measured from. 0 when unknown. */
  previousCloseCents: number;
  /** The session's last print — what the move and the chart's right edge show. */
  lastPriceCents: number;
  changeCents: number;
  changePct: number;
  /** Highest and lowest bar close seen in the session so far. */
  highCents: number;
  lowCents: number;
  /**
   * The midpoint of `highCents` and `lowCents` — deliberately that, not the mean
   * of the bars. It answers "the middle of today's trading range", so it moves
   * only when the range widens and is unaffected by how long the price sat at
   * either end.
   */
  averageCents: number;
  /** ISO instant the bars were fetched. What "so far" means, precisely. */
  asOf: string;
}

/** Risk and range statistics computed from a year of the provider's closes. */
export interface TickerRisk {
  ticker: string;
  annualizedVolPct: number;
  dailyStdDevPct: number;
  /** "Low" | "Moderate" | "High" | "Very High" — the shared classification. */
  volatilityLabel: string;
  low52wCents: number;
  high52wCents: number;
  currentPriceCents: number;
  /** Where the current price sits in the 52-week range, 0-100. */
  rangePositionPct: number;
  /** Correlation to the benchmark over the same window; null when uncomputable. */
  marketCorrelation: number | null;
  marketBenchmarkTicker: string;
  /** Annualized simple return over the window, as a percent. */
  annualizedReturnPct: number;
  /** How many closes the figures were computed from. */
  sampleCount: number;
  calculatedAt: string;
}

/** Whether a reported quarter came in above, below or on the estimate. */
export type TickerEventOutcome = "beat" | "miss" | "inline";

/**
 * One dated corporate action or reported quarter, worked up for display.
 *
 * A `MarketEvent` with the arithmetic already done — the surprise against the
 * estimate, and the close the market printed that day. Both are what turn "EPS
 * was $9.15" into something a reader can judge.
 */
export interface TickerEvent {
  /** Local-calendar "YYYY-MM-DD". */
  date: string;
  kind: MarketEventKind;
  /** The one-line phrasing, e.g. "Earnings $10.20 EPS vs $9.80 est." */
  summary: string;
  /** Dividend per share. Only on `dividend`. */
  amountCents?: number;
  /** Split ratio as the provider words it. Only on `split`. */
  ratio?: string;
  epsActualCents?: number;
  epsEstimateCents?: number;
  /** Reported less estimate. Present only when both figures are known. */
  epsSurpriseCents?: number;
  /** The surprise against the estimate's magnitude. Absent when the estimate is 0. */
  epsSurprisePct?: number;
  /** Present only when both EPS figures are known. */
  outcome?: TickerEventOutcome;
  /**
   * What the stock closed at on this event's date. Undefined when no fetched
   * close covers it — an event older than the window, or a history failure.
   */
  closeCents?: number;
  /**
   * Where that close actually came from, set only when it isn't `date` itself.
   * An event dated to a weekend or holiday takes the last close before it, and
   * saying so is more honest than printing a price against a shut market.
   */
  closeDate?: string;
}

/** Every event for one ticker over the window, newest first. */
export interface TickerEventFeed {
  ticker: string;
  /** Newest first — the latest quarter is what the card is opened for. */
  events: TickerEvent[];
  /**
   * True when the closes leg failed, so no event carries a price. The events
   * themselves are still worth showing, so this is reported, not thrown.
   */
  closesUnavailable: boolean;
}

/** A story with the same relevance flags the single-story picker attaches. */
export interface TickerStory extends RawNewsStory {
  /** True when the ticker leads the story rather than being a passing mention. */
  isPrimarySubject: boolean;
  isFromToday: boolean;
}

/** The recent-news list for one ticker, most relevant first. */
export interface TickerNewsFeed {
  ticker: string;
  stories: TickerStory[];
}

// ---------------------------------------------------------------------------
// The trade timeline — our trades plotted against the provider's closes. The
// one place the two sources sit on the same axis, which is the whole point of
// it: "what did I pay, and what was the market doing either side of that?".
// ---------------------------------------------------------------------------

/**
 * What a point on the timeline represents.
 *
 * `prevClose`/`nextClose` are the market's closing price on the trading day
 * either side of a trade — not necessarily the calendar day before and after,
 * since markets shut at weekends. `current` is the latest close the provider
 * has, which is what the holding is marked at now.
 */
export type TickerTimelineKind = "prevClose" | "trade" | "nextClose" | "current" | "event";

export interface TickerTimelinePoint {
  /** Local-calendar "YYYY-MM-DD". */
  date: string;
  kind: TickerTimelineKind;
  /** Our price for a `trade`; the provider's close for every other kind. */
  pricePerShareCents: number;
  /** Set on a `trade` point only. */
  transactionId?: number;
  action?: TransactionAction;
  numberOfShares?: number;
  /** The note recorded against the trade. Empty when none was. */
  note?: string;
  /**
   * Stories the provider published on this point's date. Usually empty —
   * see `newsFromDate`, the news lookup only reaches back so far.
   */
  stories: TickerStory[];
  /**
   * Dividends, splits and reported quarters dated to this point. Unlike news,
   * these go back as far as the price history does, so an old point having one
   * is normal.
   */
  events: MarketEvent[];
}

export interface TickerTradeTimeline {
  ticker: string;
  /** Oldest first. Empty when no transaction is recorded for the ticker. */
  points: TickerTimelinePoint[];
  /** Average / highest / lowest price per share across the recorded trades. */
  tradeStats: TransactionStats;
  /** The latest close the provider returned. 0 when there was no history. */
  currentPriceCents: number;
  /**
   * Trade dates the provider had no close either side of — a trade older than
   * the fetched window, or a symbol it has no history for. Reported rather than
   * silently dropped so the chart's gaps are explainable.
   */
  datesWithoutCloses: string[];
  /**
   * The oldest date the news lookup covered. Points before it show no stories
   * because the provider's search only returns recent coverage, not because
   * nothing happened — the UI should say so rather than imply a quiet day.
   */
  newsFromDate?: string;
  /** True when the news lookup failed or was skipped entirely. */
  newsUnavailable: boolean;
  /** True when the events lookup failed or was skipped entirely. */
  eventsUnavailable: boolean;
  /**
   * Events the provider reported that no close could be dated to, so they are
   * not on the chart. Counted rather than dropped silently.
   */
  unplottedEventCount: number;
}
