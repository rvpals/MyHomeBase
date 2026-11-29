import { describe, expect, it } from "vitest";
import {
  defaultAnchorMonth,
  monthsBefore,
  monthsEndingAt,
  parseAnalysisRequest,
  resolveAnalysisPeriod,
} from "./analysis-period";
import { analysisRequestSchema } from "./schema";

describe("parseAnalysisRequest", () => {
  it("reads a valid timeframe and month", () => {
    expect(parseAnalysisRequest({ timeframe: "6M", anchorMonth: "2026-10" })).toEqual({
      timeframe: "6M",
      anchorMonth: "2026-10",
    });
  });

  it("is case-insensitive on the timeframe and takes the month out of a full date", () => {
    expect(parseAnalysisRequest({ timeframe: "ytd", anchorMonth: "2026-03-15" })).toEqual({
      timeframe: "YTD",
      anchorMonth: "2026-03",
    });
  });

  it("drops each invalid part on its own rather than rejecting the request", () => {
    expect(parseAnalysisRequest({ timeframe: "5Y", anchorMonth: "2026-10" })).toEqual({
      timeframe: "1M",
      anchorMonth: "2026-10",
    });
    expect(parseAnalysisRequest({ timeframe: "3M", anchorMonth: "2026-13" })).toEqual({
      timeframe: "3M",
      anchorMonth: undefined,
    });
    expect(parseAnalysisRequest({})).toEqual({ timeframe: "1M", anchorMonth: undefined });
  });
});

describe("analysisRequestSchema", () => {
  it("accepts a well-formed request and defaults the timeframe", () => {
    expect(analysisRequestSchema.parse({ anchorMonth: "2026-01" })).toEqual({
      timeframe: "1M",
      anchorMonth: "2026-01",
    });
  });

  it("rejects an unknown timeframe and a malformed month", () => {
    expect(analysisRequestSchema.safeParse({ timeframe: "2W" }).success).toBe(false);
    expect(analysisRequestSchema.safeParse({ anchorMonth: "2026-1" }).success).toBe(false);
  });
});

describe("defaultAnchorMonth", () => {
  it("is the last complete month, not the partial current one", () => {
    expect(defaultAnchorMonth("2026-11", "2026-11")).toBe("2026-10");
  });

  it("rolls back over a year boundary", () => {
    expect(defaultAnchorMonth("2026-01", "2026-01")).toBe("2025-12");
  });

  it("falls back to the newest data when nothing was imported lately", () => {
    expect(defaultAnchorMonth("2026-11", "2026-06")).toBe("2026-06");
  });

  it("still names a month when there is no data at all", () => {
    expect(defaultAnchorMonth("2026-11", undefined)).toBe("2026-10");
  });
});

describe("monthsEndingAt / monthsBefore", () => {
  it("counts back across a year boundary, oldest first", () => {
    expect(monthsEndingAt("2026-02", 3)).toEqual(["2025-12", "2026-01", "2026-02"]);
    expect(monthsBefore("2026-02", 2)).toEqual(["2025-12", "2026-01"]);
  });

  it("returns nothing for a zero count", () => {
    expect(monthsBefore("2026-02", 0)).toEqual([]);
  });
});

describe("resolveAnalysisPeriod", () => {
  const context = { currentMonth: "2026-11", latestDataMonth: "2026-11" };

  it("resolves a single month with its trailing windows", () => {
    const period = resolveAnalysisPeriod({ timeframe: "1M" }, context);
    expect(period.anchorMonth).toBe("2026-10");
    expect(period.months).toEqual(["2026-10"]);
    expect(period.trailing3Months).toEqual(["2026-07", "2026-08", "2026-09"]);
    expect(period.trailing6Months).toHaveLength(6);
    expect(period.trailing6Months[0]).toBe("2026-04");
    expect(period.label).toBe("Oct 2026");
  });

  it("puts the trailing windows before the whole multi-month period", () => {
    const period = resolveAnalysisPeriod({ timeframe: "3M", anchorMonth: "2026-10" }, context);
    expect(period.months).toEqual(["2026-08", "2026-09", "2026-10"]);
    expect(period.trailing3Months).toEqual(["2026-05", "2026-06", "2026-07"]);
    expect(period.label).toBe("Aug 2026 – Oct 2026");
  });

  it("runs YTD from January of the anchor's year", () => {
    const period = resolveAnalysisPeriod({ timeframe: "YTD", anchorMonth: "2026-03" }, context);
    expect(period.months).toEqual(["2026-01", "2026-02", "2026-03"]);
  });

  it("gives a January YTD a single month", () => {
    const period = resolveAnalysisPeriod({ timeframe: "YTD", anchorMonth: "2026-01" }, context);
    expect(period.months).toEqual(["2026-01"]);
    expect(period.label).toBe("Jan 2026");
  });

  it("spans 12 months for 12M", () => {
    const period = resolveAnalysisPeriod({ timeframe: "12M", anchorMonth: "2026-10" }, context);
    expect(period.months).toHaveLength(12);
    expect(period.months[0]).toBe("2025-11");
  });
});
