// Investments' at-a-glance line, in the one-screen hero beside the module name
// (new_module_ui.md §1c): "14 holdings · last captured today".
//
// A holding is a ticker held in any account with shares left: one ticker split across
// two accounts is one holding, and a sold-out position (quantity 0) is none. "Captured"
// is the newest daily snapshot, the word the dashboard's Refresh control uses for it.
//
// No money in the line, on purpose (Min, 2026-12-26): the hero shows on every tab,
// screen-shares included, and the dashboard already carries the totals.
//
// Two reads: the positions table (one row per account and ticker, small) and one MAX
// over the snapshot dates.

import { daysBetweenIsoDates, describeDaysAgo, formatCount } from "../shared/glance";
import type { DailySnapshotRepository } from "../stock-daily-snapshot/ports";
import type { StockPositionRepository } from "./ports";

export interface InvestmentsGlance {
  holdingCount: number;
  /** The newest snapshot's date, "YYYY-MM-DD". Absent when none was ever taken. */
  lastCapturedDate?: string;
  /** Whole days from `lastCapturedDate` to today. Absent with the date. */
  daysSinceLastCaptured?: number;
}

/** `today` is "YYYY-MM-DD" (`todayIsoLocal()`), injected so tests don't read the clock. */
export function getInvestmentsGlance(
  positionRepo: Pick<StockPositionRepository, "listPositions">,
  snapshotRepo: Pick<DailySnapshotRepository, "getLatestSnapshotDate">,
  today: string,
): InvestmentsGlance {
  const held = new Set(
    positionRepo
      .listPositions()
      .filter((position) => position.quantity > 0)
      .map((position) => position.ticker.toUpperCase()),
  );
  const lastCapturedDate = snapshotRepo.getLatestSnapshotDate();
  if (lastCapturedDate === undefined) return { holdingCount: held.size };
  return {
    holdingCount: held.size,
    lastCapturedDate,
    daysSinceLastCaptured: daysBetweenIsoDates(lastCapturedDate, today),
  };
}

export function describeInvestmentsGlance(glance: InvestmentsGlance): string {
  const holdings = glance.holdingCount === 0 ? "No holdings" : formatCount(glance.holdingCount, "holding", "holdings");
  const ago = glance.daysSinceLastCaptured === undefined ? undefined : describeDaysAgo(glance.daysSinceLastCaptured);
  if (ago) return `${holdings} · last captured ${ago}`;
  // Never captured is worth saying; a future-dated capture (a clock set back) is not.
  return glance.lastCapturedDate === undefined ? `${holdings} · nothing captured yet` : holdings;
}
