// CSV Analysis on the ONE-SCREEN shell (new_module_ui.md), converted 2026-12-25.
//
// One screen: the module name with the spin-out menu beside it, the description, and
// every section opening as a closable tab. No navigation tree and no compact bottom
// bar for this module. The `SECTION_BUILDERS` entry in `module-sections.ts` stays,
// because the tree on OTHER modules still lists these sections.
//
// Flat: four sections besides the Dashboard. No editor or record routes. The slot
// namespace is `csv`, not the slug (coding-guide.md's namespace table). The reader,
// texture and module reads the old hand-built `TwoTierShell` did are
// `OneScreenShell`'s now.
//
// The hero row (2026-12-26, new_module_ui.md §1c): "4 datasets · 182,340 rows" and
// "+ New entry", which opens the Dashboard's New CSV Analytic Entry form (`?new=1`, read
// and then dropped by the view). No hero search: nothing searches across datasets.

import type { ReactNode } from "react";
import { Button } from "@/components/button";
import { describeCsvAnalysisGlance, getCsvAnalysisGlance } from "@/lib/csv-analytics";
import { deps } from "@/lib/wiring";
import { toSectionNodes } from "../../module-shell";
import { OneScreenShell } from "../../one-screen-shell";
import { CSV_SECTIONS, CSV_SECTION_ICONS, CSV_SECTION_INFO, csvSectionHref } from "./csv-sections";

const CSV_ANALYSIS_MODULE_SLUG = "csv-analysis";

export function CsvShell({ children }: { children: ReactNode }) {
  const glance = getCsvAnalysisGlance(deps.csvAnalyticsRepo);
  return (
    <OneScreenShell
      slug={CSV_ANALYSIS_MODULE_SLUG}
      fallbackName="CSV Analysis"
      fallbackIcon="folder"
      iconNamespace="csv"
      sections={() => toSectionNodes(CSV_SECTIONS, CSV_SECTION_INFO, CSV_SECTION_ICONS, csvSectionHref)}
      heroSummary={describeCsvAnalysisGlance(glance)}
      heroPrimaryAction={
        // The label hides on a phone; the "+" stays, and title/aria-label say what it does.
        <Button
          href={`${csvSectionHref("main")}?new=1`}
          size="sm"
          title="New CSV Analytic entry"
          ariaLabel="New CSV Analytic entry"
        >
          +<span className="max-lg:hidden"> New entry</span>
        </Button>
      }
    >
      {children}
    </OneScreenShell>
  );
}
