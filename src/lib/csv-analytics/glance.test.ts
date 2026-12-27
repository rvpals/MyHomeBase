import { describe, expect, it } from "vitest";
import { describeCsvAnalysisGlance, getCsvAnalysisGlance } from "./glance";
import type { CsvAnalyticsRepository } from "./ports";
import type { CsvAnalyticEntry } from "./types";

function repoWith(rowCounts: number[]) {
  const entries = rowCounts.map((rowCount, index) => ({ id: index + 1, rowCount }) as CsvAnalyticEntry);
  return { listEntries: () => entries } as Pick<CsvAnalyticsRepository, "listEntries">;
}

describe("getCsvAnalysisGlance", () => {
  it("counts datasets and adds up their rows", () => {
    expect(getCsvAnalysisGlance(repoWith([100_000, 82_000, 340, 0]))).toEqual({ datasetCount: 4, rowCount: 182_340 });
  });

  it("is all zeros with no datasets", () => {
    expect(getCsvAnalysisGlance(repoWith([]))).toEqual({ datasetCount: 0, rowCount: 0 });
  });
});

describe("describeCsvAnalysisGlance", () => {
  it("says datasets and rows, grouped and pluralised", () => {
    expect(describeCsvAnalysisGlance({ datasetCount: 4, rowCount: 182_340 })).toBe("4 datasets · 182,340 rows");
    expect(describeCsvAnalysisGlance({ datasetCount: 1, rowCount: 1 })).toBe("1 dataset · 1 row");
  });

  it("says so when there are no datasets", () => {
    expect(describeCsvAnalysisGlance({ datasetCount: 0, rowCount: 0 })).toBe("No datasets yet");
  });
});
