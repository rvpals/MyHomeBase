import type { PositionType } from "@/lib/stock-positions";

/** How wide one column of the heat map is. */
export type HeatMapGranularity = "hour" | "month" | "year";

/** What a cell's shade encodes. The numbers behind all three ride on every cell. */
export type HeatMapColorBy = "change" | "volume" | "interest";

/** How the rows are ordered. */
export type HeatMapSortBy = "change" | "interest" | "volume" | "ticker";

/** Why a ticker is on the map. A symbol can be on it for more than one reason. */
export type HeatMapTickerSourceKind = "position" | "watch" | "favorite";

/** One symbol to chart, with where it came from. */
export interface HeatMapTicker {
  ticker: string;
  /** The broker's name, when the symbol is held. */
  name?: string;
  /** Known only for held symbols — a watched or starred one carries no type. */
  type?: PositionType;
  sources: HeatMapTickerSourceKind[];
}

/** One column: one hour, one month or one year. */
export interface HeatMapColumn {
  /** Stable bucket key: `YYYY-MM-DD HH` (New York time), `YYYY-MM`, or `YYYY`. */
  key: string;
  /** The short header, e.g. `10a`, `Mar`, `2025`. */
  label: string;
  /** The heading this column sits under — the day for hours, the year for months. */
  group?: string;
}

/** One ticker in one bucket. Every figure is null where the data can't support it. */
export interface HeatMapCell {
  /** Close-to-close change against the previous bucket, percent. */
  changePct: number | null;
  /** High-low range of the bucket against the previous close, percent. Always ≥ 0. */
  swingPct: number | null;
  /** Shares traded in the bucket. */
  volume: number | null;
  /**
   * Volume per bar against this ticker's usual. 1 = normal, 2 = twice normal.
   * Hourly cells compare against the same hour of the day, because the opening and
   * closing hours always trade heavier and would otherwise always read as hot.
   */
  relVolume: number | null;
  /** `changePct × relVolume` — a big move on big volume scores highest. */
  interest: number | null;
}

export interface HeatMapRow {
  ticker: string;
  name?: string;
  sources: HeatMapTickerSourceKind[];
  /** One entry per column, aligned with `HeatMap.columns`; null where no bar fell in it. */
  cells: (HeatMapCell | null)[];
  /** Change across the whole visible window, percent. */
  windowChangePct: number | null;
  /** Volume per bar across the visible window, against this ticker's fetched history. */
  windowRelVolume: number | null;
  /** `windowChangePct × windowRelVolume`. */
  windowInterest: number | null;
}

/** A ticker left off the map, and why. */
export interface HeatMapOmission {
  ticker: string;
  reason: string;
}

export interface HeatMap {
  granularity: HeatMapGranularity;
  columns: HeatMapColumn[];
  rows: HeatMapRow[];
  /** Up to five, biggest gain first. */
  gainers: HeatMapRow[];
  /** Up to five, biggest loss first. */
  losers: HeatMapRow[];
  /** Up to five, by the size of `windowInterest` regardless of sign. */
  mostActive: HeatMapRow[];
  /** Expected gaps — a mutual fund has no hourly bars. Not errors. */
  skipped: HeatMapOmission[];
  /** The provider failed or returned nothing. */
  failures: HeatMapOmission[];
  /** ISO time the map was built. */
  generatedAt: string;
}
