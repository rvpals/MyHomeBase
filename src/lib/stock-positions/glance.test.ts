import { describe, expect, it } from "vitest";
import type { DailySnapshotRepository } from "../stock-daily-snapshot/ports";
import { describeInvestmentsGlance, getInvestmentsGlance } from "./glance";
import type { StockPositionRepository } from "./ports";
import type { StockPosition } from "./types";

function positions(rows: { ticker: string; quantity: number }[]) {
  return { listPositions: () => rows as StockPosition[] } as Pick<StockPositionRepository, "listPositions">;
}

function snapshots(latest?: string) {
  return { getLatestSnapshotDate: () => latest } as Pick<DailySnapshotRepository, "getLatestSnapshotDate">;
}

describe("getInvestmentsGlance", () => {
  it("counts each held ticker once across accounts and skips sold-out positions", () => {
    const repo = positions([
      { ticker: "AAPL", quantity: 10 },
      { ticker: "aapl", quantity: 5 }, // the same ticker in a second account
      { ticker: "MSFT", quantity: 3 },
      { ticker: "TSLA", quantity: 0 }, // sold out
    ]);
    expect(getInvestmentsGlance(repo, snapshots("2026-12-24"), "2026-12-26")).toEqual({
      holdingCount: 2,
      lastCapturedDate: "2026-12-24",
      daysSinceLastCaptured: 2,
    });
  });

  it("has no date when no snapshot was ever taken", () => {
    expect(getInvestmentsGlance(positions([]), snapshots(), "2026-12-26")).toEqual({ holdingCount: 0 });
  });
});

describe("describeInvestmentsGlance", () => {
  it("says holdings and the last capture", () => {
    expect(describeInvestmentsGlance({ holdingCount: 14, lastCapturedDate: "2026-12-26", daysSinceLastCaptured: 0 })).toBe(
      "14 holdings · last captured today",
    );
    expect(describeInvestmentsGlance({ holdingCount: 1, lastCapturedDate: "2026-12-25", daysSinceLastCaptured: 1 })).toBe(
      "1 holding · last captured yesterday",
    );
  });

  it("says when nothing was ever captured", () => {
    expect(describeInvestmentsGlance({ holdingCount: 3 })).toBe("3 holdings · nothing captured yet");
    expect(describeInvestmentsGlance({ holdingCount: 0 })).toBe("No holdings · nothing captured yet");
  });

  it("drops a future-dated capture", () => {
    expect(describeInvestmentsGlance({ holdingCount: 2, lastCapturedDate: "2026-12-27", daysSinceLastCaptured: -1 })).toBe(
      "2 holdings",
    );
  });
});
