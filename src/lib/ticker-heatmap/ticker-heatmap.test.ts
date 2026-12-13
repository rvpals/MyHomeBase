import { describe, expect, it, vi } from "vitest";
import type { MarketDataClient, PricePoint } from "@/lib/market-data";
import {
  buildHeatMap,
  cellTone,
  collectHeatMapTickers,
  heatScaleMax,
  heatMapRequestSchema,
  rankMovers,
  sortHeatMapRows,
  type HeatMapRow,
} from "./index";

/** Epoch seconds for an ISO instant. December is EST, so 9:30 New York is 14:30Z. */
const at = (iso: string) => Date.parse(iso) / 1000;

function fakeClient(series: Record<string, PricePoint[] | Error>): MarketDataClient & {
  getHistory: ReturnType<typeof vi.fn>;
} {
  return {
    getQuote: vi.fn(),
    getHistory: vi.fn(async (ticker: string) => {
      const entry = series[ticker];
      if (entry instanceof Error) throw entry;
      return entry ?? [];
    }),
  };
}

function row(ticker: string, change: number | null, relVolume: number | null): HeatMapRow {
  return {
    ticker,
    sources: ["position"],
    cells: [],
    windowChangePct: change,
    windowRelVolume: relVolume,
    windowInterest: change !== null && relVolume !== null ? change * relVolume : null,
  };
}

describe("collectHeatMapTickers", () => {
  it("merges positions, watch lists and favorites into one entry per symbol", () => {
    const tickers = collectHeatMapTickers({
      positions: [
        { ticker: "AAPL", name: "Apple", type: "Stock", quantity: 10 },
        { ticker: "AAPL", name: "Apple", type: "Stock", quantity: 5 },
        { ticker: "912797XX1", name: "T-Bill", type: "Bond", quantity: 1 },
        { ticker: "GONE", name: "Sold", type: "Stock", quantity: 0 },
      ],
      watchTickers: ["aapl", " nvda "],
      favoriteTickers: ["NVDA", "", "BTC-USD"],
    });

    expect(tickers.map((ticker) => ticker.ticker)).toEqual(["AAPL", "NVDA", "BTC-USD"]);
    expect(tickers[0]).toMatchObject({ name: "Apple", type: "Stock", sources: ["position", "watch"] });
    expect(tickers[1].sources).toEqual(["watch", "favorite"]);
  });
});

describe("heatMapRequestSchema", () => {
  it("accepts the three granularities and rejects anything else", () => {
    expect(heatMapRequestSchema.safeParse({ granularity: "month" }).success).toBe(true);
    expect(heatMapRequestSchema.safeParse({ granularity: "week" }).success).toBe(false);
  });
});

describe("buildHeatMap — by month", () => {
  // One bar mid-month, Jan 2025 through Dec 2026: flat at $100 on 1,000 shares,
  // then December 2026 jumps to $110 on 4,000.
  const monthly: PricePoint[] = [];
  for (let index = 0; index < 24; index += 1) {
    const year = 2025 + Math.floor(index / 12);
    const month = String((index % 12) + 1).padStart(2, "0");
    const last = index === 23;
    monthly.push({
      timestamp: at(`${year}-${month}-15T15:00:00Z`),
      closeCents: last ? 11000 : 10000,
      volume: last ? 4000 : 1000,
    });
  }

  it("shows the last twelve months and scores the jump on its volume", async () => {
    const map = await buildHeatMap(
      fakeClient({ AAPL: monthly }),
      [{ ticker: "AAPL", sources: ["position"] }],
      "month",
      { now: new Date("2026-12-12T12:00:00Z") },
    );

    expect(map.columns).toHaveLength(12);
    expect(map.columns[0]).toEqual({ key: "2026-01", label: "Jan", group: "2026" });
    expect(map.columns[11].key).toBe("2026-12");

    const cell = map.rows[0].cells[11]!;
    expect(cell.changePct).toBeCloseTo(10);
    expect(cell.relVolume).toBeCloseTo(4000 / 1125);
    expect(cell.interest).toBeCloseTo(10 * (4000 / 1125));
    expect(map.rows[0].cells[0]!.changePct).toBeCloseTo(0);
    expect(map.rows[0].windowChangePct).toBeCloseTo(10);
    expect(map.gainers.map((entry) => entry.ticker)).toEqual(["AAPL"]);
    expect(map.losers).toEqual([]);
  });

  it("lists a ticker that fails or returns nothing without failing the map", async () => {
    const map = await buildHeatMap(
      fakeClient({ AAPL: monthly, BAD: new Error("404 Not Found"), EMPTY: [] }),
      [
        { ticker: "AAPL", sources: ["position"] },
        { ticker: "BAD", sources: ["watch"] },
        { ticker: "EMPTY", sources: ["favorite"] },
      ],
      "month",
    );

    expect(map.rows.map((entry) => entry.ticker)).toEqual(["AAPL"]);
    expect(map.failures).toEqual([
      { ticker: "BAD", reason: "404 Not Found" },
      { ticker: "EMPTY", reason: "No price history came back." },
    ]);
  });

  it("returns an empty map, not an error, when there are no tickers", async () => {
    const map = await buildHeatMap(fakeClient({}), [], "month");
    expect(map.rows).toEqual([]);
    expect(map.columns).toEqual([]);
  });
});

describe("buildHeatMap — by hour", () => {
  // Seven session bars (9:30 … 15:30 New York) on Fri 12/04 and Mon 12/07 … Fri 12/11.
  const sessionDays = ["2026-12-04", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11"];
  const hourly: PricePoint[] = sessionDays.flatMap((day, dayIndex) =>
    [14, 15, 16, 17, 18, 19, 20].map((utcHour, hourIndex) => ({
      timestamp: at(`${day}T${utcHour}:30:00Z`),
      closeCents: 10000 + dayIndex * 10 + hourIndex,
      // The opening hour always trades heavy — relative volume must not flag it.
      volume: hourIndex === 0 ? 5000 : 1000,
    })),
  );
  // Crypto: the same bars plus a Saturday one, which must not become a column.
  const crypto: PricePoint[] = [
    ...hourly,
    { timestamp: at("2026-12-12T15:00:00Z"), closeCents: 12000, volume: 1000 },
  ];

  it("keeps the session hours of the last five weekdays and skips mutual funds without a call", async () => {
    const client = fakeClient({ AAPL: hourly, "BTC-USD": crypto, MUTUAL: [] });
    const map = await buildHeatMap(
      client,
      [
        { ticker: "AAPL", type: "Stock", sources: ["position"] },
        { ticker: "BTC-USD", sources: ["favorite"] },
        { ticker: "VFIAX", type: "MutualFund", sources: ["position"] },
      ],
      "hour",
    );

    expect(client.getHistory).toHaveBeenCalledTimes(2);
    expect(client.getHistory).toHaveBeenCalledWith("AAPL", "1mo", "60m");
    expect(map.skipped).toEqual([{ ticker: "VFIAX", reason: "Mutual funds have no hourly prices." }]);

    expect(map.columns).toHaveLength(35);
    expect(map.columns[0]).toEqual({ key: "2026-12-07 09", label: "9a", group: "Mon 12/07" });
    expect(map.columns[34]).toEqual({ key: "2026-12-11 15", label: "3p", group: "Fri 12/11" });
    expect(map.columns.some((column) => column.group?.startsWith("Sat"))).toBe(false);

    const aapl = map.rows.find((entry) => entry.ticker === "AAPL")!;
    // The 9:30 bar compares against other 9:30 bars, so it reads as normal.
    expect(aapl.cells[0]!.relVolume).toBeCloseTo(1);
  });

  it("files a symbol with no bars inside the window as skipped, not failed", async () => {
    const old: PricePoint[] = [{ timestamp: at("2026-11-02T15:30:00Z"), closeCents: 5000, volume: 10 }];
    const map = await buildHeatMap(
      fakeClient({ AAPL: hourly, STALE: old }),
      [
        { ticker: "AAPL", sources: ["position"] },
        { ticker: "STALE", sources: ["watch"] },
      ],
      "hour",
    );
    expect(map.skipped.map((entry) => entry.ticker)).toEqual(["STALE"]);
    expect(map.failures).toEqual([]);
  });
});

describe("buildHeatMap — by year", () => {
  it("labels an unfinished year as YTD", async () => {
    const weekly: PricePoint[] = [2020, 2021, 2022, 2023, 2024, 2025, 2026].map((year, index) => ({
      timestamp: at(`${year}-06-01T15:00:00Z`),
      closeCents: 10000 + index * 1000,
      volume: 100,
    }));
    const map = await buildHeatMap(
      fakeClient({ SPY: weekly }),
      [{ ticker: "SPY", sources: ["watch"] }],
      "year",
      { now: new Date("2026-12-12T12:00:00Z") },
    );
    expect(map.columns.map((column) => column.label)).toEqual(["2022", "2023", "2024", "2025", "2026 YTD"]);
    // The window starts from 2021's close, the bucket before the first column.
    expect(map.rows[0].windowChangePct).toBeCloseTo((16000 / 11000 - 1) * 100);
  });
});

describe("sortHeatMapRows and rankMovers", () => {
  const rows = [row("A", 5, 1), row("B", -8, 3), row("C", null, null), row("D", 2, 0.5), row("E", -1, 1)];

  it("puts rows with no figure last in every numeric order", () => {
    expect(sortHeatMapRows(rows, "change").map((entry) => entry.ticker)).toEqual(["A", "D", "E", "B", "C"]);
    expect(sortHeatMapRows(rows, "interest").map((entry) => entry.ticker)).toEqual(["B", "A", "D", "E", "C"]);
    expect(sortHeatMapRows(rows, "ticker").map((entry) => entry.ticker)).toEqual(["A", "B", "C", "D", "E"]);
  });

  it("ranks losers biggest drop first and activity by size either way", () => {
    const movers = rankMovers(rows);
    expect(movers.gainers.map((entry) => entry.ticker)).toEqual(["A", "D"]);
    expect(movers.losers.map((entry) => entry.ticker)).toEqual(["B", "E"]);
    expect(movers.mostActive[0].ticker).toBe("B");
  });
});

describe("cellTone and heatScaleMax", () => {
  const cell = (changePct: number, relVolume: number) => ({
    changePct,
    swingPct: 1,
    volume: 1,
    relVolume,
    interest: changePct * relVolume,
  });

  it("clamps to -1…1 for change and 0…1 for volume", () => {
    expect(cellTone(cell(-6, 1), "change", 3)).toBe(-1);
    expect(cellTone(cell(1.5, 1), "change", 3)).toBeCloseTo(0.5);
    expect(cellTone(cell(1, 0.25), "volume", 1)).toBe(0);
    expect(cellTone(cell(1, 2), "volume", 2)).toBeCloseTo(0.5);
    expect(cellTone(null, "change", 3)).toBeNull();
  });

  it("floors the scale so a quiet map is not painted at full strength", () => {
    const quiet = { ...row("Q", 0.1, 1), cells: [cell(0.1, 1), cell(-0.2, 1)] };
    expect(heatScaleMax([quiet], "change")).toBe(1);
    const loud = { ...row("L", 4, 1), cells: [cell(4, 1), cell(-3, 1)] };
    expect(heatScaleMax([loud], "change")).toBe(4);
  });
});
