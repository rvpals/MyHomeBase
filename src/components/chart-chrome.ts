// Axis, cursor and series-colour settings the cartesian charts (ChartLine, ChartXY,
// ChartCandle) all draw with, so a chart's frame reads the same on every screen.
// Colours themselves live in `chart-colors.ts`; this is how they are applied.
//
// Bar and pie charts frame themselves differently (a hidden or vertical axis, a fill
// cursor) and don't use these.

import { CHART_CATEGORICAL_COLORS, CHART_CHROME } from "./chart-colors";

/** Spread onto both `<XAxis>` and `<YAxis>`: muted 12px ticks, no tick marks. */
export const CHART_AXIS_PROPS = {
  stroke: CHART_CHROME.axis,
  tick: { fill: CHART_CHROME.mutedText, fontSize: 12 },
  tickLine: false,
} as const;

/** The x axis draws its baseline; the y axis draws none. */
export const CHART_X_AXIS_LINE = { stroke: CHART_CHROME.axis } as const;

/** The hover cursor for a line-shaped chart: one thin vertical rule. */
export const CHART_LINE_CURSOR = { stroke: CHART_CHROME.axis, strokeWidth: 1 } as const;

/** Series `index`'s colour from the categorical palette, unless the series names its own. */
export function chartSeriesColor(index: number, override?: string): string {
  return override ?? CHART_CATEGORICAL_COLORS[index % CHART_CATEGORICAL_COLORS.length];
}
