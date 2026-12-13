// The Investments heat map: which of my tickers are moving, and on how much volume.
//
// Pure apart from `buildHeatMap`, which fetches. Every bar is bucketed in New York
// time, because that's the clock the US market keeps — a UTC bucket would split the
// trading day across two dates for half the year.

import type { MarketDataClient, PricePoint } from "@/lib/market-data";
import { createConcurrencyLimit } from "@/lib/shared/concurrency";
import type { StockPosition } from "@/lib/stock-positions";
import type {
  HeatMap,
  HeatMapCell,
  HeatMapColorBy,
  HeatMapColumn,
  HeatMapGranularity,
  HeatMapOmission,
  HeatMapRow,
  HeatMapSortBy,
  HeatMapTicker,
  HeatMapTickerSourceKind,
} from "./types";

/**
 * What to ask the provider for, per granularity. Each fetches more history than it
 * shows: the extra is the baseline that "relative volume" is measured against, and
 * the bucket before the first column is what its change is measured from.
 *
 * Month reads daily bars and year reads weekly ones rather than monthly: volume is
 * compared *per bar*, so a half-finished current month or year still compares fairly
 * against a full one.
 */
export const HEAT_MAP_FETCH: Record<HeatMapGranularity, { range: string; interval: string }> = {
  hour: { range: "1mo", interval: "60m" },
  month: { range: "2y", interval: "1d" },
  year: { range: "10y", interval: "1wk" },
};

/** Trading days shown by the hourly map. */
export const HEAT_MAP_HOUR_DAYS = 5;
/** Months shown by the monthly map. */
export const HEAT_MAP_MONTHS = 12;
/** Years shown by the yearly map. */
export const HEAT_MAP_YEARS = 5;
/** Length of each mover list. */
export const HEAT_MAP_MOVERS = 5;

/**
 * The hours of the regular session, New York time. Yahoo's 60-minute bars start at
 * 9:30, so `09` is the 9:30–10:30 bar and `15` the closing half hour. Crypto trades
 * around the clock; its overnight bars still feed its changes but get no column.
 */
const SESSION_HOURS = ["09", "10", "11", "12", "13", "14", "15"];

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const NEW_YORK_PARTS = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});

interface NewYorkParts {
  date: string;
  year: string;
  month: string;
  hour: string;
}

function newYorkParts(epochSeconds: number): NewYorkParts {
  const parts = NEW_YORK_PARTS.formatToParts(new Date(epochSeconds * 1000));
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  const year = get("year");
  const month = get("month");
  return { date: `${year}-${month}-${get("day")}`, year, month, hour: get("hour") };
}

function bucketKey(granularity: HeatMapGranularity, parts: NewYorkParts): string {
  if (granularity === "hour") return `${parts.date} ${parts.hour}`;
  if (granularity === "month") return `${parts.year}-${parts.month}`;
  return parts.year;
}

// ---------------------------------------------------------------------------
// Which tickers
// ---------------------------------------------------------------------------

/**
 * Every symbol worth charting: held positions, then watch-list rows, then
 * favorites, each once. Bonds are left out: they're priced by CUSIP, which the
 * market-data provider doesn't quote.
 */
export function collectHeatMapTickers(input: {
  positions: Pick<StockPosition, "ticker" | "name" | "type" | "quantity">[];
  watchTickers: string[];
  favoriteTickers: string[];
}): HeatMapTicker[] {
  const byTicker = new Map<string, HeatMapTicker>();

  const add = (rawTicker: string, source: HeatMapTickerSourceKind, extra?: Partial<HeatMapTicker>) => {
    const ticker = rawTicker.trim().toUpperCase();
    if (!ticker) return;
    const existing = byTicker.get(ticker);
    if (existing) {
      if (!existing.sources.includes(source)) existing.sources.push(source);
      return;
    }
    byTicker.set(ticker, { ticker, sources: [source], ...extra });
  };

  for (const position of input.positions) {
    if (position.quantity <= 0 || position.type === "Bond") continue;
    add(position.ticker, "position", { name: position.name || undefined, type: position.type });
  }
  for (const ticker of input.watchTickers) add(ticker, "watch");
  for (const ticker of input.favoriteTickers) add(ticker, "favorite");

  return Array.from(byTicker.values());
}

// ---------------------------------------------------------------------------
// One ticker's buckets
// ---------------------------------------------------------------------------

export interface Bucket {
  key: string;
  /** Hour of day for the hourly map; one shared slot otherwise. */
  slot: string;
  firstCloseCents: number;
  lastCloseCents: number;
  highCents: number;
  lowCents: number;
  volume: number;
  /** Bars that reported a volume. Volume is averaged over these, not over `bars`. */
  volumeBars: number;
}

/** Group a price series into buckets, oldest first. Bars with no price are dropped. */
export function aggregateBuckets(points: PricePoint[], granularity: HeatMapGranularity): Bucket[] {
  const sorted = points
    .filter((point) => point.closeCents > 0)
    .slice()
    .sort((left, right) => left.timestamp - right.timestamp);
  const buckets = new Map<string, Bucket>();

  for (const point of sorted) {
    const parts = newYorkParts(point.timestamp);
    const key = bucketKey(granularity, parts);
    const high = point.highCents ?? point.closeCents;
    const low = point.lowCents ?? point.closeCents;
    const hasVolume = point.volume !== undefined && point.volume !== null;

    const bucket = buckets.get(key);
    if (bucket) {
      bucket.lastCloseCents = point.closeCents;
      bucket.highCents = Math.max(bucket.highCents, high);
      bucket.lowCents = Math.min(bucket.lowCents, low);
      if (hasVolume) {
        bucket.volume += point.volume ?? 0;
        bucket.volumeBars += 1;
      }
    } else {
      buckets.set(key, {
        key,
        slot: granularity === "hour" ? parts.hour : "all",
        firstCloseCents: point.closeCents,
        lastCloseCents: point.closeCents,
        highCents: high,
        lowCents: low,
        volume: hasVolume ? (point.volume ?? 0) : 0,
        volumeBars: hasVolume ? 1 : 0,
      });
    }
  }

  return Array.from(buckets.values());
}

function perBarVolume(bucket: Bucket): number | null {
  return bucket.volumeBars > 0 ? bucket.volume / bucket.volumeBars : null;
}

/**
 * Each bucket's cell. Relative volume divides by the mean per-bar volume of the
 * bucket's slot — the same hour of day on the hourly map, so the always-busy open
 * and close don't read as hot every single day.
 */
export function computeCells(buckets: Bucket[]): Map<string, HeatMapCell> {
  const slotTotals = new Map<string, { sum: number; count: number }>();
  for (const bucket of buckets) {
    const perBar = perBarVolume(bucket);
    if (perBar === null) continue;
    const total = slotTotals.get(bucket.slot) ?? { sum: 0, count: 0 };
    total.sum += perBar;
    total.count += 1;
    slotTotals.set(bucket.slot, total);
  }

  const cells = new Map<string, HeatMapCell>();
  buckets.forEach((bucket, index) => {
    const previous = index > 0 ? buckets[index - 1] : undefined;
    const changePct = previous
      ? (bucket.lastCloseCents / previous.lastCloseCents - 1) * 100
      : null;
    const swingPct = previous
      ? ((bucket.highCents - bucket.lowCents) / previous.lastCloseCents) * 100
      : null;

    const perBar = perBarVolume(bucket);
    const slot = slotTotals.get(bucket.slot);
    const baseline = slot && slot.count > 0 ? slot.sum / slot.count : 0;
    const relVolume = perBar !== null && baseline > 0 ? perBar / baseline : null;

    cells.set(bucket.key, {
      changePct,
      swingPct,
      volume: bucket.volumeBars > 0 ? bucket.volume : null,
      relVolume,
      interest: changePct !== null && relVolume !== null ? changePct * relVolume : null,
    });
  });
  return cells;
}

// ---------------------------------------------------------------------------
// Columns
// ---------------------------------------------------------------------------

function hourLabel(hour: string): string {
  const value = Number(hour);
  if (value === 0) return "12a";
  if (value < 12) return `${value}a`;
  if (value === 12) return "12p";
  return `${value - 12}p`;
}

function weekdayOf(isoDate: string): number {
  return new Date(`${isoDate}T12:00:00Z`).getUTCDay();
}

function dayLabel(isoDate: string): string {
  const [, month, day] = isoDate.split("-");
  return `${WEEKDAY_LABELS[weekdayOf(isoDate)]} ${month}/${day}`;
}

/**
 * The visible columns, from every bucket key any ticker produced.
 *
 * The hourly map keeps the regular-session hours of the last five weekdays that have
 * data — weekdays only, so a crypto symbol's Saturday doesn't push a trading day off
 * the map. A year that hasn't finished is labelled YTD.
 */
export function selectColumns(
  keys: Iterable<string>,
  granularity: HeatMapGranularity,
  now: Date,
): HeatMapColumn[] {
  const sorted = Array.from(new Set(keys)).sort();

  if (granularity === "hour") {
    const inSession = sorted.filter((key) => {
      const [date, hour] = key.split(" ");
      const weekday = weekdayOf(date);
      return SESSION_HOURS.includes(hour) && weekday >= 1 && weekday <= 5;
    });
    const dates = Array.from(new Set(inSession.map((key) => key.split(" ")[0])));
    const keep = new Set(dates.slice(-HEAT_MAP_HOUR_DAYS));
    return inSession
      .filter((key) => keep.has(key.split(" ")[0]))
      .map((key) => {
        const [date, hour] = key.split(" ");
        return { key, label: hourLabel(hour), group: dayLabel(date) };
      });
  }

  if (granularity === "month") {
    return sorted.slice(-HEAT_MAP_MONTHS).map((key) => {
      const [year, month] = key.split("-");
      return { key, label: MONTH_LABELS[Number(month) - 1] ?? month, group: year };
    });
  }

  const currentYear = newYorkParts(Math.floor(now.getTime() / 1000)).year;
  return sorted.slice(-HEAT_MAP_YEARS).map((key) => ({
    key,
    label: key === currentYear ? `${key} YTD` : key,
  }));
}

// ---------------------------------------------------------------------------
// Rows
// ---------------------------------------------------------------------------

/**
 * One ticker's row over the visible columns, or null when none of its buckets fall
 * inside them.
 */
export function buildRow(
  ticker: HeatMapTicker,
  buckets: Bucket[],
  columns: HeatMapColumn[],
): HeatMapRow | null {
  if (columns.length === 0 || buckets.length === 0) return null;
  const cells = computeCells(buckets);
  const rowCells = columns.map((column) => cells.get(column.key) ?? null);
  if (rowCells.every((cell) => cell === null)) return null;

  // Keys of every format sort lexically in time order, so the window is a range test.
  const firstKey = columns[0].key;
  const lastKey = columns[columns.length - 1].key;
  const firstIndex = buckets.findIndex((bucket) => bucket.key >= firstKey);
  let lastIndex = -1;
  buckets.forEach((bucket, index) => {
    if (bucket.key <= lastKey) lastIndex = index;
  });

  let windowChangePct: number | null = null;
  let windowRelVolume: number | null = null;
  if (firstIndex >= 0 && lastIndex >= firstIndex) {
    const startCents =
      firstIndex > 0 ? buckets[firstIndex - 1].lastCloseCents : buckets[firstIndex].firstCloseCents;
    windowChangePct = (buckets[lastIndex].lastCloseCents / startCents - 1) * 100;

    const visible = buckets.slice(firstIndex, lastIndex + 1);
    const visibleVolume = visible.reduce((sum, bucket) => sum + bucket.volume, 0);
    const visibleBars = visible.reduce((sum, bucket) => sum + bucket.volumeBars, 0);
    const allVolume = buckets.reduce((sum, bucket) => sum + bucket.volume, 0);
    const allBars = buckets.reduce((sum, bucket) => sum + bucket.volumeBars, 0);
    if (visibleBars > 0 && allBars > 0 && allVolume > 0) {
      windowRelVolume = visibleVolume / visibleBars / (allVolume / allBars);
    }
  }

  return {
    ticker: ticker.ticker,
    name: ticker.name,
    sources: ticker.sources,
    cells: rowCells,
    windowChangePct,
    windowRelVolume,
    windowInterest:
      windowChangePct !== null && windowRelVolume !== null ? windowChangePct * windowRelVolume : null,
  };
}

/** Nulls sort last whichever direction the rest go. */
function byNumberDesc(read: (row: HeatMapRow) => number | null) {
  return (left: HeatMapRow, right: HeatMapRow) => {
    const a = read(left);
    const b = read(right);
    if (a === null && b === null) return left.ticker.localeCompare(right.ticker);
    if (a === null) return 1;
    if (b === null) return -1;
    return b - a || left.ticker.localeCompare(right.ticker);
  };
}

/** A sorted copy. `interest` ranks by size, so a big drop on big volume ranks high too. */
export function sortHeatMapRows(rows: HeatMapRow[], by: HeatMapSortBy): HeatMapRow[] {
  const copy = rows.slice();
  if (by === "ticker") return copy.sort((left, right) => left.ticker.localeCompare(right.ticker));
  if (by === "change") return copy.sort(byNumberDesc((row) => row.windowChangePct));
  if (by === "volume") return copy.sort(byNumberDesc((row) => row.windowRelVolume));
  return copy.sort(
    byNumberDesc((row) => (row.windowInterest === null ? null : Math.abs(row.windowInterest))),
  );
}

/** Top gainers, top losers, and the tickers drawing the most interest either way. */
export function rankMovers(rows: HeatMapRow[]): Pick<HeatMap, "gainers" | "losers" | "mostActive"> {
  const gainers = sortHeatMapRows(
    rows.filter((row) => (row.windowChangePct ?? 0) > 0),
    "change",
  ).slice(0, HEAT_MAP_MOVERS);
  const losers = sortHeatMapRows(
    rows.filter((row) => (row.windowChangePct ?? 0) < 0),
    "change",
  )
    .reverse()
    .slice(0, HEAT_MAP_MOVERS);
  const mostActive = sortHeatMapRows(
    rows.filter((row) => row.windowInterest !== null),
    "interest",
  ).slice(0, HEAT_MAP_MOVERS);
  return { gainers, losers, mostActive };
}

// ---------------------------------------------------------------------------
// Shading
// ---------------------------------------------------------------------------

/** The number a cell is shaded by. Volume is shaded on log2, so 2× and ½× are equidistant. */
export function cellMetric(cell: HeatMapCell | null, colorBy: HeatMapColorBy): number | null {
  if (!cell) return null;
  if (colorBy === "change") return cell.changePct;
  if (colorBy === "interest") return cell.interest;
  return cell.relVolume !== null && cell.relVolume > 0 ? Math.log2(cell.relVolume) : null;
}

/**
 * The value that maps to full colour: the 90th percentile of the visible values'
 * size, so one wild cell doesn't wash every other cell out to grey. Floored so a
 * quiet map isn't painted at full strength over a tenth of a percent.
 */
export function heatScaleMax(rows: HeatMapRow[], colorBy: HeatMapColorBy): number {
  const values: number[] = [];
  for (const row of rows) {
    for (const cell of row.cells) {
      const metric = cellMetric(cell, colorBy);
      if (metric === null) continue;
      if (colorBy === "volume" && metric <= 0) continue;
      values.push(Math.abs(metric));
    }
  }
  const floor = 1;
  if (values.length === 0) return floor;
  values.sort((left, right) => left - right);
  const p90 = values[Math.min(values.length - 1, Math.floor(values.length * 0.9))];
  return Math.max(floor, p90);
}

/**
 * A cell's shade from -1 (deepest loss) through 0 (neutral) to 1. Volume is one-sided:
 * quieter than usual is simply not highlighted, so it runs 0 to 1.
 */
export function cellTone(
  cell: HeatMapCell | null,
  colorBy: HeatMapColorBy,
  scaleMax: number,
): number | null {
  const metric = cellMetric(cell, colorBy);
  if (metric === null || scaleMax <= 0) return null;
  const tone = metric / scaleMax;
  return colorBy === "volume" ? Math.min(1, Math.max(0, tone)) : Math.min(1, Math.max(-1, tone));
}

// ---------------------------------------------------------------------------
// The use-case
// ---------------------------------------------------------------------------

/** Provider calls in flight at once. Enough to be quick; few enough not to be throttled. */
const FETCH_CONCURRENCY = 6;

/**
 * Fetch every ticker's history and build the map.
 *
 * One ticker failing never fails the map: it's listed in `failures` and the rest
 * are drawn. Mutual funds are left off the hourly map without a call — they price
 * once a day.
 */
export async function buildHeatMap(
  client: MarketDataClient,
  tickers: HeatMapTicker[],
  granularity: HeatMapGranularity,
  options: { now?: Date; concurrency?: number } = {},
): Promise<HeatMap> {
  const now = options.now ?? new Date();
  const { range, interval } = HEAT_MAP_FETCH[granularity];
  const skipped: HeatMapOmission[] = [];
  const failures: HeatMapOmission[] = [];

  const toFetch = tickers.filter((ticker) => {
    if (granularity === "hour" && ticker.type === "MutualFund") {
      skipped.push({ ticker: ticker.ticker, reason: "Mutual funds have no hourly prices." });
      return false;
    }
    return true;
  });

  const limit = createConcurrencyLimit(options.concurrency ?? FETCH_CONCURRENCY);
  const fetched = await Promise.all(
    toFetch.map((ticker) =>
      limit(async () => {
        try {
          return { ticker, points: await client.getHistory(ticker.ticker, range, interval) };
        } catch (error) {
          return {
            ticker,
            points: [] as PricePoint[],
            error: error instanceof Error ? error.message : "The price provider failed.",
          };
        }
      }),
    ),
  );

  const bucketed: { ticker: HeatMapTicker; buckets: Bucket[] }[] = [];
  for (const result of fetched) {
    if ("error" in result && result.error) {
      failures.push({ ticker: result.ticker.ticker, reason: result.error });
      continue;
    }
    const buckets = aggregateBuckets(result.points, granularity);
    if (buckets.length === 0) {
      failures.push({ ticker: result.ticker.ticker, reason: "No price history came back." });
      continue;
    }
    bucketed.push({ ticker: result.ticker, buckets });
  }

  const columns = selectColumns(
    bucketed.flatMap((entry) => entry.buckets.map((bucket) => bucket.key)),
    granularity,
    now,
  );

  const rows: HeatMapRow[] = [];
  for (const entry of bucketed) {
    const row = buildRow(entry.ticker, entry.buckets, columns);
    if (row) {
      rows.push(row);
    } else if (granularity === "hour") {
      skipped.push({ ticker: entry.ticker.ticker, reason: "No hourly prices in the last five trading days." });
    } else {
      failures.push({ ticker: entry.ticker.ticker, reason: "No prices inside this window." });
    }
  }

  return {
    granularity,
    columns,
    rows: sortHeatMapRows(rows, "change"),
    ...rankMovers(rows),
    skipped,
    failures,
    generatedAt: now.toISOString(),
  };
}
