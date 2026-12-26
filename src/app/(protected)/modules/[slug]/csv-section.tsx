import {
  listAllCustomViews,
  listEntries as listCsvAnalyticsEntries,
} from "@/lib/csv-analytics";
import { deps } from "@/lib/wiring";
import { CsvAnalyticsView } from "./csv-analytics-view";
import { CsvCompareView } from "./csv-compare-view";
import { CsvConfigurationView } from "./csv-configuration-view";
import { CsvCustomViewsView } from "./csv-custom-views-view";
import { CsvMultiImportView } from "./csv-multi-import-view";
import { CsvShell } from "./csv-shell";
import { CSV_SECTION_INFO, type CsvSection as CsvSectionName } from "./csv-sections";

// Composes one CSV Analysis section: a heading (none on the Home screen), and the section's
// own view. A server component, so it can read `deps` directly and hand plain data
// to the client views. Mirrors music-section.tsx.

export async function CsvSection({ section }: { section: CsvSectionName }) {
  const info = CSV_SECTION_INFO[section];

  return (
    // The one-screen shell: the hero, the spin-out menu and the tab bar, placed by
    // `CsvShell`. See new_module_ui.md.
    <CsvShell>
      <div>
        {/* The Home screen draws no title (the hero names the module) and has no
            controls row. `h2` elsewhere: the hero's module name is the page's `h1`. */}
        {section !== "main" && (
          <header className="mb-4">
            <h2 className="font-display text-2xl text-ink">{info.label}</h2>
            <p className="text-sm text-muted">{info.description}</p>
          </header>
        )}

        {section === "main" && (
          <CsvAnalyticsView
            entries={listCsvAnalyticsEntries(deps.csvAnalyticsRepo)}
            // Enabled views only: the Dashboard's dropdown is the one place a view is
            // "in circulation", which is exactly what disabling takes it out of. The
            // Custom Views screen below reads the full list instead.
            customViews={listAllCustomViews(deps.csvAnalyticsRepo).filter((view) => view.isEnabled)}
          />
        )}
        {section === "import" && (
          <CsvMultiImportView entries={listCsvAnalyticsEntries(deps.csvAnalyticsRepo)} />
        )}
        {section === "compare" && (
          <CsvCompareView entries={listCsvAnalyticsEntries(deps.csvAnalyticsRepo)} />
        )}
        {section === "views" && (
          <CsvCustomViewsView
            entries={listCsvAnalyticsEntries(deps.csvAnalyticsRepo)}
            views={listAllCustomViews(deps.csvAnalyticsRepo)}
          />
        )}
        {section === "configuration" && <CsvConfigurationView />}
      </div>
    </CsvShell>
  );
}
