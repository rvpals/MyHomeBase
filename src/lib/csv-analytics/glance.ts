// CSV Analysis' at-a-glance line, in the one-screen hero beside the module name
// (new_module_ui.md §1c): "4 datasets · 182,340 rows".
//
// Read from the entry list, which is the metadata table alone (each entry carries its
// own `rowCount`), never the loaded CSV tables, so it stays cheap on every tab. No
// recency: datasets arrive too rarely for "last added" to say anything.

import { formatCount } from "../shared/glance";
import type { CsvAnalyticsRepository } from "./ports";

export interface CsvAnalysisGlance {
  datasetCount: number;
  /** Rows across every dataset, as each entry last recorded it. */
  rowCount: number;
}

export function getCsvAnalysisGlance(repo: Pick<CsvAnalyticsRepository, "listEntries">): CsvAnalysisGlance {
  const entries = repo.listEntries();
  return {
    datasetCount: entries.length,
    rowCount: entries.reduce((sum, entry) => sum + entry.rowCount, 0),
  };
}

export function describeCsvAnalysisGlance(glance: CsvAnalysisGlance): string {
  if (glance.datasetCount === 0) return "No datasets yet";
  return `${formatCount(glance.datasetCount, "dataset", "datasets")} · ${formatCount(glance.rowCount, "row", "rows")}`;
}
