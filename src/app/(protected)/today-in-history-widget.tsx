"use client";

// One-off home-screen widget (not a registered shared component), mirroring
// daily-quote-widget.tsx. Moved here from MyJournal's main section so it's
// visible on the landing page without opening the module.

import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { CollapsibleCard } from "@/components/collapsible-card";
import { DataGrid, type DataGridColumn } from "@/components/data-grid";
import { ModuleIcon } from "@/components/module-icons";
import { PopUpHint } from "@/components/popup-hint";
import { TreeIcon } from "@/components/tree-icons";
import type { TodayInHistoryEntry } from "@/lib/journal";

function yearsAgoLabel(yearsAgo: number): string {
  return yearsAgo === 1 ? "1 year ago" : `${yearsAgo} years ago`;
}

const TODAY_IN_HISTORY_COLUMNS: DataGridColumn<TodayInHistoryEntry>[] = [
  {
    key: "yearsAgo", compact: "trailing",
    header: "When",
    value: (item) => item.yearsAgo,
    render: (item) => yearsAgoLabel(item.yearsAgo),
  },
  { key: "date", header: "Date", value: (item) => item.entry.date, render: (item) => item.entry.date },
  { key: "title", compact: "title", header: "Title", value: (item) => item.entry.title, render: (item) => item.entry.title },
  {
    key: "categories", compact: "meta",
    header: "Categories",
    value: (item) => item.entry.categories.join(", "),
    render: (item) => item.entry.categories.join(", "),
  },
];

export function TodayInHistoryWidget({
  todayInHistory,
  icon,
  className,
}: {
  todayInHistory: TodayInHistoryEntry[];
  /**
   * The journal module's own icon name — these entries are journal entries, and
   * the rows link into that module. Passed in because the icon is a DB column an
   * admin can change.
   */
  icon?: string;
  className?: string;
}) {
  const router = useRouter();

  return (
    <CollapsibleCard
      title="Today In History"
      // Badged with the module the entries come from, matching Daily Glance.
      titleIcon={icon && <ModuleIcon slug="journal" name={icon} className="h-4 w-4" />}
      className={className}
      // Both controls sit beside the title rather than out at the card's right edge in
      // `headerAction`: the launch button acts on the card's name — "open the module
      // these entries came from" — and reads as another card control if it drifts away
      // from it, and the About note belongs with them. `href` makes the launch button a
      // real link, so it middle-clicks and ⌘-clicks like the rows do. No icon slot:
      // `rocket` is a button and lives in `ALWAYS_CLASSIC`.
      titleAction={
        <div className="flex items-center gap-2">
          {/* Beside the title rather than out at the right edge: the card starts
              collapsed when there's nothing from earlier years, which is exactly when
              a reader is most likely to wonder what it's for — so the note sits where
              the eye already is, ahead of the launch button. */}
          <PopUpHint
            title="About"
            content="This card displays what happened # number of years ago on the same month and date of today. Click any entry to open it — the entry page also shows the pictures taken on that date."
          />
          <Button
            size="sm"
            variant="secondary"
            href="/modules/journal"
            title="Launch My Journal"
            ariaLabel="Launch My Journal"
          >
            <TreeIcon name="rocket" className="h-4 w-4" />
          </Button>
        </div>
      }
      defaultOpen={todayInHistory.length > 0}
    >
      <DataGrid
        compactLayout="list"
        columns={TODAY_IN_HISTORY_COLUMNS}
        rows={todayInHistory}
        getRowKey={(item) => item.entry.id}
        emptyMessage="No entries from earlier years on today's date."
        enableExport
        exportFileName="journal-today-in-history"
        showStatusBar={false}
        // A handful of rows on a dashboard card: search, filters, column picker
        // and density are all chrome here.
        showToolbar={false}
        onRowClick={(item) => router.push(`/modules/journal/entries/${item.entry.id}`)}
      />
    </CollapsibleCard>
  );
}
