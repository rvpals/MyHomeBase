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

import type { ReactNode } from "react";
import { toSectionNodes } from "../../module-shell";
import { OneScreenShell } from "../../one-screen-shell";
import { CSV_SECTIONS, CSV_SECTION_ICONS, CSV_SECTION_INFO, csvSectionHref } from "./csv-sections";

const CSV_ANALYSIS_MODULE_SLUG = "csv-analysis";

export function CsvShell({ children }: { children: ReactNode }) {
  return (
    <OneScreenShell
      slug={CSV_ANALYSIS_MODULE_SLUG}
      fallbackName="CSV Analysis"
      fallbackIcon="folder"
      iconNamespace="csv"
      sections={() => toSectionNodes(CSV_SECTIONS, CSV_SECTION_INFO, CSV_SECTION_ICONS, csvSectionHref)}
    >
      {children}
    </OneScreenShell>
  );
}
