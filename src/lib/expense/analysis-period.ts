// Turns an Analysis request (a timeframe plus an optional month) into concrete
// calendar months: the period itself and the trailing windows it's compared to.
//
// Calendar months, string arithmetic, no Date — the same reasoning as trends.ts.

import { analysisTimeframeSchema, analysisMonthSchema } from "./schema";
import type { AnalysisPeriod, AnalysisRequest, AnalysisTimeframe } from "./analysis-types";
import { monthLabel, monthRange, previousMonthOf } from "./trends";

/** The timeframe a request gets when it names none, or one that isn't real. */
export const DEFAULT_ANALYSIS_TIMEFRAME: AnalysisTimeframe = "1M";

const TIMEFRAME_MONTH_COUNTS: Record<Exclude<AnalysisTimeframe, "YTD">, number> = {
  "1M": 1,
  "3M": 3,
  "6M": 6,
  "12M": 12,
};

/**
 * Reads raw values (from a URL or argv) into a request, dropping whatever part is
 * invalid instead of rejecting the whole thing. A hand-mangled `?anchor=` should
 * land on the default month, not on an error page — same policy as `?groupBy=`.
 */
export function parseAnalysisRequest(raw: {
  timeframe?: string;
  anchorMonth?: string;
}): AnalysisRequest {
  const timeframe = analysisTimeframeSchema.safeParse(raw.timeframe?.toUpperCase());
  // Accept a full date too ("2026-10-15") — `?anchor=` elsewhere carries one.
  const anchor = analysisMonthSchema.safeParse(raw.anchorMonth?.trim().slice(0, 7));
  return {
    timeframe: timeframe.success ? timeframe.data : DEFAULT_ANALYSIS_TIMEFRAME,
    anchorMonth: anchor.success ? anchor.data : undefined,
  };
}

/**
 * The month an unanchored request ends on: the **last complete month**.
 *
 * The current month is nearly always partial — statements lag by weeks — and a
 * partial month compared against full ones reads as a fake drop. When the data
 * stops earlier than that (nothing imported lately) the newest month with data
 * is used instead, so the screen opens on something rather than an empty month.
 */
export function defaultAnchorMonth(
  currentMonth: string,
  latestDataMonth: string | undefined,
): string {
  const lastComplete = previousMonthOf(currentMonth) ?? currentMonth;
  if (latestDataMonth !== undefined && latestDataMonth < lastComplete) return latestDataMonth;
  return lastComplete;
}

/** The `count` months ending at `month` inclusive, oldest first. */
export function monthsEndingAt(month: string, count: number): string[] {
  const months: string[] = [];
  let cursor: string | undefined = month;
  while (cursor !== undefined && months.length < count) {
    months.unshift(cursor);
    cursor = previousMonthOf(cursor);
  }
  return months;
}

/** The `count` months immediately before `month`, oldest first. */
export function monthsBefore(month: string, count: number): string[] {
  const previous = previousMonthOf(month);
  return previous === undefined || count <= 0 ? [] : monthsEndingAt(previous, count);
}

/** Resolves a request into the period's months and its trailing windows. */
export function resolveAnalysisPeriod(
  request: AnalysisRequest,
  context: { currentMonth: string; latestDataMonth: string | undefined },
): AnalysisPeriod {
  const anchorMonth =
    request.anchorMonth ?? defaultAnchorMonth(context.currentMonth, context.latestDataMonth);

  const months =
    request.timeframe === "YTD"
      ? monthRange(`${anchorMonth.slice(0, 4)}-01`, anchorMonth)
      : monthsEndingAt(anchorMonth, TIMEFRAME_MONTH_COUNTS[request.timeframe]);

  const periodStart = months[0];
  const label =
    months.length === 1
      ? monthLabel(anchorMonth)
      : `${monthLabel(periodStart)} – ${monthLabel(anchorMonth)}`;

  return {
    timeframe: request.timeframe,
    anchorMonth,
    months,
    trailing3Months: monthsBefore(periodStart, 3),
    trailing6Months: monthsBefore(periodStart, 6),
    label,
  };
}
