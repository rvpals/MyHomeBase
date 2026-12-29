"use client";

// Reusable tabular grid. Pure presentation: props in, events out. No data
// fetching, no business logic — the page that fetched the rows passes them in,
// and each column's `render` decides how to draw a cell.
//
// Features: search + per-column filters (with >, <, !=, = and range operators),
// click-to-sort headers, a sticky header, show/hide/reorder/resize columns, a
// row-density control, an optional per-column footer total, optional row
// selection with a caller-supplied action bar, a single-record modal showing
// every field (including hidden columns), and a status-bar footer with a record
// count, page-size selection + pagination, an optional "Export CSV" action, and
// an optional "Show SQL" dialog that lets the caller re-run an edited query (the
// caller owns execution via `onRunSql`).
//
// Sorting, filtering, search, CSV export and footer totals operate on a column's
// raw `value(row)` primitive, not its rendered ReactNode — a column participates
// in those only when it supplies `value`. The mechanics themselves live in
// `@/lib/shared/table` so they can be unit-tested; this file holds view state.

import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Button } from "@/components/button";
import { Comments } from "@/components/comments";
import { PopUpHint } from "@/components/popup-hint";
import { SelectModeHelp, isInteractiveTarget } from "@/components/data-grid-select-help";
import { CompactDataGrid } from "@/components/compact-data-grid";
import { DataGridCompact } from "@/components/data-grid-compact";
import { DataGridCompact2 } from "@/components/data-grid-compact-2";
import { Modal } from "@/components/modal";
import { useIsCompact } from "@/components/viewport-context";
import {
  aggregate,
  computePageSlice,
  computeRowBands,
  matchesFilter,
  matchesSearch,
  sortRows,
  toCsv,
  type AggregateKind,
  type CellValue,
  type CompactRole,
  type SortDirection,
} from "@/lib/shared/table";

export type { CellValue, AggregateKind, CompactRole };
// Lives in the leaf module so the compact layouts can use it without importing a
// value from this file — see `data-grid-select-help`. Re-exported so existing
// imports of it from here keep working.
export { isInteractiveTarget };

export interface DataGridColumn<T> {
  /** Unique key for this column, used as the React key and sort identity. */
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  /**
   * Raw primitive for this cell, used for sorting, searching, filtering, CSV
   * export, and the footer total. A column participates in those only when this
   * is provided.
   */
  value?: (row: T) => CellValue;
  /**
   * Extra text this column contributes to the **search box only**. Use it when a
   * cell renders more than `value` carries — a title with a description under it,
   * a name with a subtitle — so the search finds what the eye can read.
   *
   * Deliberately separate from `value`: that one is also the sort identity, the
   * per-column filter and the CSV cell, so folding a subtitle into it would make
   * the column sort and export as "title description". A column may set this
   * without setting `value`, which makes it searchable but not sortable.
   */
  searchValue?: (row: T) => string;
  /** Disable sorting for this column even when `value` is set. */
  sortable?: boolean;
  /**
   * A note about what this column *means* — a unit, a sign convention, where the
   * value comes from. Rendered as a `PopUpHint` dot — hover (or tap, on a phone)
   * shows the text — on the wide header and beside the field label in both compact
   * layouts, so a hint is reachable on a phone, where the wide header is never
   * drawn. The single-record view prints it inline instead, as it did when the
   * mark was a `Comments` dialog; there is room for the words there.
   *
   * For the column's meaning, not its formatting: "a charge is positive, a
   * refund negative" earns a hint; "currency" does not.
   */
  hint?: string;
  /** Extra classes for both the header and body cells in this column. */
  className?: string;
  /**
   * Show a rollup of this column in the table footer, over the filtered set
   * across all pages. Requires `value`.
   */
  aggregate?: AggregateKind;
  /** Formats the footer total, e.g. as currency. Defaults to `toLocaleString()`. */
  formatAggregate?: (result: number) => ReactNode;
  /** Smallest width in pixels this column may be dragged to. Defaults to 64. */
  minWidth?: number;
  /**
   * Keep this column out of the single-record modal. Set it on action columns —
   * a row's Edit/Delete buttons don't belong in a read-out of the record.
   */
  excludeFromRecordView?: boolean;
  /**
   * Draw this column differently in the single-record modal, instead of `render`.
   *
   * `excludeFromRecordView` is the answer when a column is *only* actions. This is
   * for the column that carries real content **and** a control — a title cell with
   * a hover action bar docked in its corner. Dropping the whole column would lose
   * the title; rendering it as-is would put Edit and Delete inside a modal whose
   * whole job is reading one record. So the column keeps its content here and
   * leaves the control behind.
   *
   * Unset means the modal uses `render`, which is what every existing column does.
   */
  renderRecord?: (row: T) => ReactNode;
  /**
   * The part this column plays in the compact **list** layout
   * (`compactLayout="list"`, `CompactDataGrid`), where a row is a two-line
   * summary: `title` and `trailing` on line one, `meta` columns on a muted line
   * two, `preview` as an optional muted third line truncated to one line (the
   * start of an entry's text — opt-in, never guessed), `group` as a sticky header
   * over each run of rows sharing its value, `detail` only when the row is
   * expanded, `hidden` nowhere. Ignored by the table and by the other compact
   * layouts.
   *
   * Optional: with no roles on any column the list guesses a summary — see
   * `resolveCompactRoles` in `@/lib/shared/table`.
   */
  compact?: CompactRole;
  /**
   * What this column draws on the compact list's **summary row** (its title,
   * trailing, meta or leading slot), instead of `render`. For a cell that is too
   * much for one line — a title with its description stacked underneath, or with
   * an action bar docked in it. The row's expansion still draws `render`, so
   * nothing is lost; a title with this set always gets the expand chevron.
   * Ignored by the table and by the other compact layouts.
   */
  renderCompact?: (row: T) => ReactNode;
  /**
   * Draw this column **only** in the compact list layout (`compactLayout="list"`).
   * The table, the other compact layouts, CSV export and the record modal never
   * see it. For a phone-list slot whose text the table already shows some other
   * way (a description drawn inside the Title cell) or deliberately doesn't (a
   * journal body excerpt) — usually with `compact: "preview"`.
   */
  compactOnly?: boolean;
}

export type PageSize = number | "ALL";

/** Row height / padding. Persisted with the column layout. */
export type Density = "compact" | "normal" | "comfortable";

const PAGE_SIZE_OPTIONS: readonly number[] = [10, 25, 50, 100, 200, 500, 1000];
const DEFAULT_PAGE_SIZE = 100;
const DEFAULT_MIN_COLUMN_WIDTH = 64;

type SortState = { columnKey: string; direction: SortDirection };

const densityClasses: Record<Density, { header: string; cell: string }> = {
  compact: { header: "px-2 py-1.5", cell: "px-2 py-1" },
  normal: { header: "px-4 py-2.5", cell: "px-4 py-2.5" },
  comfortable: { header: "px-5 py-3.5", cell: "px-5 py-4" },
};

/** Short label shown beside a footer total, so "136.83" reads as a sum. */
const aggregateLabels: Record<AggregateKind, string> = {
  sum: "Σ",
  avg: "avg",
  min: "min",
  max: "max",
  count: "n",
};

/**
 * The view state remembered per `storageKey`. Version 1 stored only `order` and
 * `hidden`; those entries are still read, with everything else defaulted, so
 * nobody loses their column arrangement to this upgrade.
 */
interface StoredView {
  version?: number;
  order: string[];
  hidden: string[];
  widths?: Record<string, number>;
  density?: Density;
  sort?: SortState;
  pageSize?: PageSize;
}

/** The parts of the view this component keeps together and persists. */
interface ColumnLayout {
  order: string[];
  hidden: string[];
  /** Pixel widths by column key. Empty means "let the browser size the table". */
  widths: Record<string, number>;
}

export interface DataGridProps<T> {
  columns: DataGridColumn<T>[];
  rows: T[];
  /** Stable identity for each row, used as the React key and selection identity. */
  getRowKey: (row: T) => string | number;
  /**
   * Opt in to banding the zebra stripe by group instead of by row.
   *
   * Without it, the stripe alternates every row — the default, and what every
   * grid in the app gets. With it, the stripe only flips when this key changes
   * from one visible row to the next, so a run of rows sharing a key (a date's
   * journal entries, say) shares one shade and the next run takes the other.
   *
   * The banding follows the order on screen, not the order in `rows`: sort by a
   * column that scatters a group and its rows are no longer adjacent, so the
   * bands correctly go back to reading one-per-row. It marks runs that are
   * actually visible rather than claiming a grouping that isn't.
   */
  getRowGroupKey?: (row: T) => string | number;
  /**
   * Overrides the background of striped (odd) rows and cards.
   *
   * The default stripe is deliberately faint — it separates one row from the
   * next in a long list. A grid that bands by group (`getRowGroupKey`) is asking
   * the stripe to do more work: it marks where one *block* ends, across rows
   * that may be several deep, so it can want more contrast than per-row zebra.
   *
   * Pass a Tailwind background utility built from theme tokens, not a literal
   * color — `bg-[color-mix(in_srgb,var(--paper-raised)_88%,var(--ink))]` mixes
   * toward the theme's contrasting tone, which lightens a dark theme and darkens
   * a light one. A fixed grey reads correctly on one theme and wrong on the rest
   * (design.md, "The token system, not literal colors").
   *
   * Note the two layouts stripe from different bases: the table's unstriped rows
   * are `bg-paper`, the compact cards are `bg-paper-raised`. This replaces the
   * stripe class in whichever layout is on screen, so a value chosen for one can
   * look wrong in the other — the Review Data grid passes a mix that works from
   * both, and it is applied over the card's own `bg-paper-raised`.
   */
  stripeClassName?: string;
  /** Shown instead of the table body when `rows` is empty. */
  emptyMessage?: string;
  /** Caller-supplied classes, merged last so they win. */
  className?: string;
  /** Rows per page. Defaults to 100. Pagination appears once rows exceed it. */
  defaultPageSize?: PageSize;
  /** Show the "Export CSV" button (only appears when a column supplies `value`). Default true. */
  enableExport?: boolean;
  /**
   * Show the status bar (record count, per-page selector, pagination, Export CSV
   * and Show SQL). Default true. Set false for a bare grid with no footer bar.
   */
  showStatusBar?: boolean;
  /** Base filename (without extension) for the exported CSV. Defaults to "export". */
  exportFileName?: string;
  /**
   * Show the toolbar row (search box, Filters, Columns, Rows). Default true. Set
   * false for a bare grid — one switch instead of turning off each control, for
   * places like a dashboard card where the row is all chrome and no use.
   */
  showToolbar?: boolean;
  /** Show the search box. Default true (needs at least one column with `value`). */
  enableSearch?: boolean;
  /** Offer the per-column filter row (hidden until the user opens it). Default true. */
  enableColumnFilters?: boolean;
  /** Offer the show/hide/reorder columns panel. Default true. */
  enableColumnPicker?: boolean;
  /** Allow dragging column edges to resize. Default true. */
  enableColumnResize?: boolean;
  /** Offer the compact/normal/comfortable control. Default true. */
  enableDensity?: boolean;
  /** Starting density, until the user changes it. Defaults to "normal". */
  defaultDensity?: Density;
  /** Keep the header visible while the table body scrolls. Default true. */
  stickyHeader?: boolean;
  /** Max height of the scroll area, e.g. "70vh". Pass "" to remove the cap. */
  maxHeight?: string;
  /** Add a checkbox column. Default false. */
  enableSelection?: boolean;
  /** Rendered in the toolbar while rows are selected — put bulk actions here. */
  renderSelectionActions?: (selectedRows: T[], clearSelection: () => void) => ReactNode;
  /**
   * Add a per-row button that opens the record in a modal, listing every column
   * including the ones currently hidden. Default true.
   */
  enableRecordView?: boolean;
  /** Heading for the record modal. Defaults to "Record". */
  recordViewTitle?: (row: T) => string;
  /**
   * When set, the view (column order, hidden columns, widths, density, sort and
   * page size) is remembered in localStorage under this key. Search and column
   * filters are deliberately *not* persisted — reopening a page to a
   * mysteriously near-empty grid is worse than retyping a filter.
   */
  storageKey?: string;
  /**
   * When set, each row becomes clickable (and keyboard-focusable) and this is
   * called with the row. Use for "open this record" navigation.
   */
  onRowClick?: (row: T) => void;
  /**
   * Which compact layout to use below 1024px. Defaults to `"cards"`.
   *
   * - `"cards"` — `DataGridCompact`: one card per row, a stack you scroll. Better
   *   for **scanning** ("which of these forty rows do I want?"), and the only one
   *   that supports bulk selection.
   * - `"record"` — `DataGridCompact2`: one record per tab, read in full with every
   *   field wrapped, not truncated. Better for **reading** ("what does this one
   *   record say?"). No search or selection.
   *
   * - `"list"` — `CompactDataGrid`: one two-line summary row per record, expanded
   *   in place for the rest, with sort direction, column filters, footer totals,
   *   group headers and a selection mode. Tune it with each column's `compact`
   *   role. Opt-in while it is being tried out (Journal → Entries first).
   *
   * Callers still don't choose *whether* to go compact — only which shape suits
   * the grid. Leave it unset unless the grid is one people read rather than scan.
   */
  compactLayout?: "cards" | "record" | "list";
  /** The SQL that produced these rows. With `onRunSql`, a "Show SQL" button appears. */
  sql?: string;
  /** Called with the edited SQL when the user runs it from the "Show SQL" dialog. */
  onRunSql?: (sql: string) => void | Promise<void>;
}

const CONTROL_CLASS =
  "rounded-md border border-line bg-paper px-2 py-1 text-xs text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";

function storageEntryKey(storageKey: string): string {
  return `datagrid:${storageKey}`;
}

function readStoredView(storageKey: string | undefined): StoredView | undefined {
  if (!storageKey || typeof window === "undefined") return undefined;
  try {
    const raw = window.localStorage.getItem(storageEntryKey(storageKey));
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as Partial<StoredView>;
    if (!Array.isArray(parsed.order) || !Array.isArray(parsed.hidden)) return undefined;
    return parsed as StoredView;
  } catch {
    // A corrupt or unreadable entry just means "no saved view" — the grid still
    // renders with its default arrangement.
    return undefined;
  }
}

/** Row-view glyph. Local to the grid: nothing else renders it. */
function RecordViewIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="2.75" />
    </svg>
  );
}

/**
 * Picks the table or the card list, by layout.
 *
 * A thin dispatcher rather than an early return inside the implementation
 * below: that one calls fifteen-odd hooks, and returning before them would
 * change the hook count when the viewport flips (which it does, once, when the
 * width corrector overrules the User-Agent guess) — React would throw. Two
 * sibling components mount and unmount cleanly instead.
 *
 * Callers never choose. Every grid in the app gets the compact treatment
 * without touching a single call site.
 */
export function DataGrid<T>(props: DataGridProps<T>) {
  const isCompact = useIsCompact();
  // `compactOnly` columns exist for the phone list alone; every other layout —
  // the table, the cards, the record panel — gets the set without them, so a
  // grid that adds one provably keeps its desktop shape. Memoized so a grid with
  // none keeps its own array reference.
  const otherColumns = useMemo(
    () =>
      props.columns.some((column) => column.compactOnly)
        ? props.columns.filter((column) => !column.compactOnly)
        : props.columns,
    [props.columns],
  );

  if (isCompact && props.compactLayout === "record") {
    // The reading layout. Takes a smaller subset again: it has its own sort, and
    // no search or selection — a one-record-at-a-time panel is the wrong host for
    // ticking boxes across a long list, so grids with bulk actions stay on cards.
    return (
      <DataGridCompact2
        columns={otherColumns}
        rows={props.rows}
        getRowKey={props.getRowKey}
        emptyMessage={props.emptyMessage}
        onRowClick={props.onRowClick}
        enableSort={props.showToolbar}
        className={props.className}
      />
    );
  }

  if (isCompact && props.compactLayout === "list") {
    // Forwards more than the cards do: column filters and footer totals have a
    // phone-sized form here (a bottom sheet, the summary line).
    return (
      <CompactDataGrid
        columns={props.columns}
        rows={props.rows}
        getRowKey={props.getRowKey}
        emptyMessage={props.emptyMessage}
        showToolbar={props.showToolbar}
        showStatusBar={props.showStatusBar}
        enableSearch={props.enableSearch}
        enableColumnFilters={props.enableColumnFilters}
        onRowClick={props.onRowClick}
        enableSelection={props.enableSelection}
        renderSelectionActions={props.renderSelectionActions}
        className={props.className}
      />
    );
  }

  if (isCompact) {
    return (
      <DataGridCompact
        columns={otherColumns}
        rows={props.rows}
        getRowKey={props.getRowKey}
        emptyMessage={props.emptyMessage}
        showToolbar={props.showToolbar}
        showStatusBar={props.showStatusBar}
        enableSearch={props.enableSearch}
        onRowClick={props.onRowClick}
        // Forwarded, unlike the other wide-screen affordances: a bulk action is the
        // reason the caller enabled selection, and dropping it below 1024px meant a
        // phone could read the list but not act on it.
        enableSelection={props.enableSelection}
        renderSelectionActions={props.renderSelectionActions}
        getRowGroupKey={props.getRowGroupKey}
        stripeClassName={props.stripeClassName}
        className={props.className}
      />
    );
  }

  return <DataGridFull {...props} columns={otherColumns} />;
}

function DataGridFull<T>({
  columns,
  rows,
  getRowKey,
  getRowGroupKey,
  stripeClassName = "bg-paper-raised",
  emptyMessage = "No rows to show.",
  className = "",
  defaultPageSize = DEFAULT_PAGE_SIZE,
  enableExport = true,
  showStatusBar = true,
  exportFileName = "export",
  showToolbar = true,
  enableSearch = true,
  enableColumnFilters = true,
  enableColumnPicker = true,
  enableColumnResize = true,
  enableDensity = true,
  defaultDensity = "normal",
  stickyHeader = true,
  maxHeight = "70vh",
  enableSelection = false,
  renderSelectionActions,
  enableRecordView = true,
  recordViewTitle,
  storageKey,
  onRowClick,
  sql,
  onRunSql,
}: DataGridProps<T>) {
  const [sort, setSort] = useState<SortState | undefined>(undefined);
  const [pageSize, setPageSize] = useState<PageSize>(defaultPageSize);
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>({});
  const [showFilterRow, setShowFilterRow] = useState(false);
  const [showColumnPanel, setShowColumnPanel] = useState(false);
  const [layout, setLayout] = useState<ColumnLayout>({ order: [], hidden: [], widths: {} });
  const [density, setDensity] = useState<Density>(defaultDensity);
  const [selectedKeys, setSelectedKeys] = useState<Set<string | number>>(new Set());
  // Click-anywhere-to-tick. Deliberately NOT persisted with the column layout: it's
  // a transient "I'm about to bulk-edit" mode like the open filter row, not a view
  // preference, and a grid that silently swallowed row clicks after a reload would
  // read as broken.
  const [selectMode, setSelectMode] = useState(false);
  const [showSqlDialog, setShowSqlDialog] = useState(false);
  const [sqlDraft, setSqlDraft] = useState(sql ?? "");
  const [isRunningSql, setIsRunningSql] = useState(false);
  const [recordIndex, setRecordIndex] = useState<number | undefined>(undefined);
  const [resizingKey, setResizingKey] = useState<string | undefined>(undefined);

  const tableRef = useRef<HTMLTableElement>(null);
  // Set once the saved view has been read, so the persist effect below doesn't
  // write defaults over a stored view before it has been restored.
  const hasHydrated = useRef(false);
  const resizeStart = useRef<{ key: string; startX: number; baseWidths: Record<string, number> } | null>(
    null,
  );

  // Restored after mount rather than in the initial state so server and client
  // render the same markup (localStorage isn't available during SSR).
  useEffect(() => {
    const stored = readStoredView(storageKey);
    /* eslint-disable react-hooks/set-state-in-effect --
       Syncing from an external system (localStorage) on mount, not reacting to React state. */
    if (stored) {
      setLayout({
        order: stored.order,
        hidden: stored.hidden,
        widths: stored.widths ?? {},
      });
      if (stored.density) setDensity(stored.density);
      if (stored.sort) setSort(stored.sort);
      if (stored.pageSize !== undefined) setPageSize(stored.pageSize);
    }
    /* eslint-enable react-hooks/set-state-in-effect */
    hasHydrated.current = true;
  }, [storageKey]);

  // One place that writes the view back, rather than a persist call threaded
  // through every control that can change it.
  useEffect(() => {
    if (!hasHydrated.current || !storageKey || typeof window === "undefined") return;
    // A drag fires a width change per pointer-move; waiting for the drag to end
    // turns hundreds of localStorage writes into one. `resizingKey` becoming
    // undefined re-runs this effect, so the final widths are still saved.
    if (resizingKey) return;
    const view: StoredView = {
      version: 2,
      order: layout.order,
      hidden: layout.hidden,
      widths: layout.widths,
      density,
      sort,
      pageSize,
    };
    try {
      window.localStorage.setItem(storageEntryKey(storageKey), JSON.stringify(view));
    } catch {
      // Storage can be full or blocked (private mode); the view still applies for
      // this session, so there's nothing to recover from here.
    }
  }, [storageKey, layout, density, sort, pageSize, resizingKey]);

  // Columns in their display order, with unknown/stale keys from a saved layout
  // ignored and newly-added columns appended.
  const orderedColumns = useMemo(() => {
    if (layout.order.length === 0) return columns;
    const byKey = new Map(columns.map((column) => [column.key, column]));
    const ordered = layout.order
      .map((key) => byKey.get(key))
      .filter((column): column is DataGridColumn<T> => column !== undefined);
    const seen = new Set(ordered.map((column) => column.key));
    return [...ordered, ...columns.filter((column) => !seen.has(column.key))];
  }, [columns, layout.order]);

  const hiddenKeys = useMemo(() => new Set(layout.hidden), [layout.hidden]);
  const visibleColumns = useMemo(
    () => orderedColumns.filter((column) => !hiddenKeys.has(column.key)),
    [orderedColumns, hiddenKeys],
  );

  const searchableColumns = useMemo(
    () => visibleColumns.filter((column) => column.value !== undefined || column.searchValue !== undefined),
    [visibleColumns],
  );

  const filteredRows = useMemo(() => {
    const activeFilters = Object.entries(columnFilters).filter(([, filter]) => filter.trim() !== "");
    const hasSearch = search.trim() !== "";
    if (!hasSearch && activeFilters.length === 0) return rows;

    // Resolved once rather than per row — this runs for every row on every
    // keystroke, so a find() per row per filter is worth avoiding.
    const columnsByKey = new Map(visibleColumns.map((column) => [column.key, column]));

    return rows.filter((row) => {
      if (hasSearch) {
        // A column can offer a sortable `value`, extra `searchValue` text, or both;
        // every piece it offers is a separate haystack, so a term may land in any.
        const values = searchableColumns.flatMap((column) => [
          ...(column.value ? [column.value(row)] : []),
          ...(column.searchValue ? [column.searchValue(row)] : []),
        ]);
        if (!matchesSearch(values, search)) return false;
      }
      return activeFilters.every(([key, filter]) => {
        const column = columnsByKey.get(key);
        if (!column?.value) return true;
        return matchesFilter(column.value(row), filter);
      });
    });
  }, [rows, search, columnFilters, searchableColumns, visibleColumns]);

  const sortedRows = useMemo(() => {
    if (!sort) return filteredRows;
    const column = visibleColumns.find((candidate) => candidate.key === sort.columnKey);
    if (!column?.value) return filteredRows;
    return sortRows(filteredRows, column.value, sort.direction);
  }, [filteredRows, sort, visibleColumns]);

  const total = sortedRows.length;
  const slice = computePageSlice(total, pageSize, page);
  const visibleRows = sortedRows.slice(slice.startIndex, slice.endIndex);

  // The zebra stripe's index per visible row. Plain alternation unless the caller
  // opted into group banding, in which case a run of rows sharing a key shares a
  // shade — see `getRowGroupKey`. Computed over the page's rows, so a group split
  // across a page boundary restarts on the next page.
  // Not memoised: `visibleRows` is a fresh slice every render, so a `useMemo` on
  // it would recompute regardless while costing an extra dependency check. The
  // walk is one pass over at most a page of rows.
  const rowBands = getRowGroupKey ? computeRowBands(visibleRows, getRowGroupKey) : undefined;

  // Selection is always a subset of what the current search/filters show, so the
  // "12 selected" count always equals what a bulk action will touch. Rows that
  // drop out of the filtered set (or out of `rows` entirely, after a delete)
  // lose their tick.
  //
  // Adjusted during render rather than in an effect: this is React's documented
  // "reset state when a prop changes" pattern, so the discarded render is thrown
  // away before it commits — an effect would paint the stale count first, then
  // immediately re-render.
  const [lastFilteredRows, setLastFilteredRows] = useState(filteredRows);
  if (lastFilteredRows !== filteredRows) {
    setLastFilteredRows(filteredRows);
    if (selectedKeys.size > 0) {
      const available = new Set(filteredRows.map(getRowKey));
      const pruned = new Set([...selectedKeys].filter((key) => available.has(key)));
      if (pruned.size !== selectedKeys.size) setSelectedKeys(pruned);
    }
  }

  const hasExportableColumns = visibleColumns.some((column) => column.value !== undefined);
  const showExport = enableExport && hasExportableColumns;
  const showSql = sql !== undefined && onRunSql !== undefined;
  const showSearch = enableSearch && searchableColumns.length > 0;
  const isFiltered = search.trim() !== "" || Object.values(columnFilters).some((f) => f.trim() !== "");

  const selectedRows = useMemo(
    () => filteredRows.filter((row) => selectedKeys.has(getRowKey(row))),
    [filteredRows, selectedKeys, getRowKey],
  );
  // Select-all acts on the filtered set, not just the current page, so it means
  // "everything you're currently looking at".
  const allFilteredSelected =
    sortedRows.length > 0 && sortedRows.every((row) => selectedKeys.has(getRowKey(row)));
  const someFilteredSelected =
    !allFilteredSelected && sortedRows.some((row) => selectedKeys.has(getRowKey(row)));

  // Includes whatever the grid is currently paged to, so a stored page size that
  // isn't one of the standard options still shows in the select.
  const pageSizeOptions = useMemo(() => {
    const options = new Set<number>(PAGE_SIZE_OPTIONS);
    if (typeof pageSize === "number") options.add(pageSize);
    if (typeof defaultPageSize === "number") options.add(defaultPageSize);
    return [...options].sort((a, b) => a - b);
  }, [pageSize, defaultPageSize]);

  // Totals by column key, computed once per (filtered) result set rather than
  // once per render — this walks every row, and the grid re-renders on every
  // keystroke in the search box.
  const footerResults = useMemo(() => {
    const results = new Map<string, number | null>();
    for (const column of visibleColumns) {
      if (!column.aggregate || !column.value) continue;
      results.set(column.key, aggregate(sortedRows.map((row) => column.value!(row)), column.aggregate));
    }
    return results;
  }, [visibleColumns, sortedRows]);
  const showFooterRow = footerResults.size > 0;

  function toggleSort(column: DataGridColumn<T>) {
    if (!column.value || column.sortable === false) return;
    setPage(0);
    setSort((current) => {
      if (!current || current.columnKey !== column.key) return { columnKey: column.key, direction: "asc" };
      if (current.direction === "asc") return { columnKey: column.key, direction: "desc" };
      return undefined; // third click clears the sort
    });
  }

  function updateColumnFilter(key: string, filter: string) {
    setPage(0);
    setColumnFilters((current) => ({ ...current, [key]: filter }));
  }

  function toggleColumnVisibility(key: string) {
    const hidden = new Set(layout.hidden);
    if (hidden.has(key)) hidden.delete(key);
    // Never hide the last visible column — an all-hidden grid shows nothing and
    // offers no way back except the panel it just emptied.
    else if (visibleColumns.length > 1) hidden.add(key);
    setLayout((current) => ({
      ...current,
      order: orderedColumns.map((column) => column.key),
      hidden: [...hidden],
    }));
  }

  function moveColumn(key: string, offset: -1 | 1) {
    const order = orderedColumns.map((column) => column.key);
    const index = order.indexOf(key);
    const target = index + offset;
    if (index === -1 || target < 0 || target >= order.length) return;
    [order[index], order[target]] = [order[target], order[index]];
    setLayout((current) => ({ ...current, order }));
  }

  /** Back to auto-sized, default-ordered, all-visible columns. */
  function resetColumns() {
    setLayout({ order: [], hidden: [], widths: {} });
  }

  /**
   * Current rendered width of every column, read from the DOM. Captured when a
   * drag starts so the whole table switches to fixed widths at exactly the sizes
   * it already had — without this, pinning one column would visibly re-flow the
   * others.
   */
  function measureColumnWidths(): Record<string, number> {
    const widths: Record<string, number> = {};
    const headers = tableRef.current?.querySelectorAll<HTMLTableCellElement>("th[data-column-key]");
    headers?.forEach((header) => {
      const key = header.dataset.columnKey;
      if (key) widths[key] = header.offsetWidth;
    });
    return widths;
  }

  function beginResize(event: ReactPointerEvent<HTMLElement>, column: DataGridColumn<T>) {
    // Stop the header's own click handler from also sorting the column.
    event.preventDefault();
    event.stopPropagation();
    const measured = measureColumnWidths();
    resizeStart.current = {
      key: column.key,
      startX: event.clientX,
      baseWidths: { ...measured, ...layout.widths },
    };
    setResizingKey(column.key);
  }

  useEffect(() => {
    if (!resizingKey) return;

    function handleMove(event: PointerEvent) {
      const start = resizeStart.current;
      if (!start) return;
      const column = columns.find((candidate) => candidate.key === start.key);
      const minWidth = column?.minWidth ?? DEFAULT_MIN_COLUMN_WIDTH;
      const nextWidth = Math.max(minWidth, (start.baseWidths[start.key] ?? minWidth) + (event.clientX - start.startX));
      setLayout((current) => ({
        ...current,
        widths: { ...start.baseWidths, ...current.widths, [start.key]: nextWidth },
      }));
    }

    function handleUp() {
      resizeStart.current = null;
      setResizingKey(undefined);
    }

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
    };
  }, [resizingKey, columns]);

  /** Double-clicking a resize handle releases that column back to auto width. */
  function clearColumnWidth(key: string) {
    setLayout((current) => {
      if (current.widths[key] === undefined) return current;
      const widths = { ...current.widths };
      delete widths[key];
      return { ...current, widths };
    });
  }

  function toggleRowSelection(row: T) {
    const key = getRowKey(row);
    setSelectedKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  // Clearing the selection ends the job select mode was turned on for, so the mode
  // goes with it — including when a caller's bulk action finishes and calls the
  // `clearSelection` it was handed. Leaving it on would quietly keep swallowing row
  // clicks after the rows it was collecting are gone.
  function clearSelection() {
    setSelectedKeys(new Set());
    setSelectMode(false);
  }

  function toggleSelectAll() {
    setSelectedKeys((current) => {
      const next = new Set(current);
      if (allFilteredSelected) for (const row of sortedRows) next.delete(getRowKey(row));
      else for (const row of sortedRows) next.add(getRowKey(row));
      return next;
    });
  }

  function handleExport() {
    const exportColumns = visibleColumns.filter((column) => column.value !== undefined);
    if (exportColumns.length === 0) return;
    // Exports what's on screen: current filters and sort, all pages.
    const csv = toCsv(
      exportColumns.map((column) => column.header),
      sortedRows.map((row) => exportColumns.map((column) => column.value!(row))),
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${exportFileName}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  }

  async function handleRunSql() {
    if (!onRunSql) return;
    setIsRunningSql(true);
    try {
      await onRunSql(sqlDraft);
      setShowSqlDialog(false);
    } finally {
      setIsRunningSql(false);
    }
  }

  // The count is the status bar's one hard number, so it reads as a badge rather
  // than as more muted prose: the figure goes in a `bg-brass-soft` chip (design.md's
  // low-emphasis chip/badge token) and the noun stays plain text beside it. When the
  // grid is paginated the badge carries the range *and* the total, because splitting
  // "1–100" from "of 1,234" across a chip boundary reads as two unrelated numbers.
  const countBadge =
    total === 0
      ? "0"
      : slice.totalPages > 1
        ? `${(slice.startIndex + 1).toLocaleString()}–${slice.endIndex.toLocaleString()} of ${total.toLocaleString()}`
        : total.toLocaleString();
  const countNoun = total === 1 && slice.totalPages <= 1 ? "record" : "records";
  const filteredNote = isFiltered ? `filtered from ${rows.length.toLocaleString()}` : "";

  const leadingColumnCount = (enableSelection ? 1 : 0) + (enableRecordView ? 1 : 0);
  const columnCount = visibleColumns.length + leadingColumnCount;
  const pad = densityClasses[density];
  // `chrome-slab` is the decoration hook and carries the raised bevel; everything
  // else here is layout (position, z-index, padding, sticky). Keep them separate —
  // hanging the bevel on the layout classes is what `style-hooks` warns against.
  //
  // This replaced a `shadow-[a,b,c,d]` arbitrary value. Tailwind can't parse the
  // bare commas between layers, so that class generated no `box-shadow` at all and
  // the header had been rendering flat. `chrome-slab` also follows the user's
  // Chrome Style setting (inset / outset / emboss) instead of hardcoding one look.
  const headerCellClass = `chrome-slab relative z-10 border border-line bg-brass-soft ${pad.header} text-center font-bold text-brass-dark ${
    stickyHeader ? "sticky top-0" : ""
  }`;

  // Fixed layout only once something has actually been resized, so grids nobody
  // has dragged keep sizing themselves to their content exactly as before.
  const hasCustomWidths = Object.keys(layout.widths).length > 0;

  // The filter row and the column panel are only reachable from the toolbar, so
  // hiding it hides them too — otherwise one left open would have no way back.
  //
  // `enableSelection` is deliberately NOT in this list. Bulk actions are not a
  // toolbar control: a grid can hide the search/filter strip and still need its
  // "3 selected — Delete" bar, which is exactly what `showToolbar={false}` plus
  // `enableSelection` means. Counting selection here made the whole strip exist
  // only when the toolbar did, so Admin → Security → Visit ticked rows and got no
  // actions at all — the selection bar had nowhere to render.
  const hasToolbar =
    showToolbar && (showSearch || enableColumnFilters || enableColumnPicker || enableDensity);
  // Its own strip when the toolbar is hidden, so the actions survive either way.
  // This flag is only about the *bulk-action* half of that strip — the Select toggle
  // shows whenever `enableSelection` does, ticked rows or not.
  const hasSelectionBar = enableSelection && selectedRows.length > 0;
  // While this is on, a row click ticks the box instead of running `onRowClick` —
  // the seven grids that pass both get bulk-select for the price of suspending
  // open-the-record until the mode is switched back off.
  const rowSelectMode = enableSelection && selectMode;
  const showFilters = hasToolbar && enableColumnFilters;
  const showColumnPicker = hasToolbar && enableColumnPicker;

  // Turns the whole row into a hit target, so ticking twenty rows doesn't mean twenty
  // trips to a 13px box at the left edge. Toggling it off leaves `selectedKeys` alone —
  // the point is to collect a selection and then go back to reading the table with it
  // still held.
  //
  // The mark rides next to it rather than in a `title=`: the mode changes what a click
  // on the table *does*, which is worth a sentence a reader can actually open, and a
  // hover hint is invisible on a touch screen.
  //
  // One definition, two homes: the toolbar when there is one, the standalone selection
  // strip when there isn't. Written out twice, the two copies drift.
  const selectToggle = enableSelection ? (
    <span className="flex items-center gap-1">
      <Button
        size="sm"
        variant={selectMode ? "primary" : "secondary"}
        onClick={() => setSelectMode((on) => !on)}
        ariaPressed={selectMode}
      >
        Select
      </Button>
      <Comments title="Select" content={<SelectModeHelp />} />
    </span>
  ) : null;

  const recordRow = recordIndex !== undefined ? sortedRows[recordIndex] : undefined;
  const recordColumns = orderedColumns.filter((column) => !column.excludeFromRecordView);

  return (
    // overflow-hidden keeps the toolbar/status-bar backgrounds inside the rounded
    // corners; the inner scroll container is what the sticky header sticks to, so
    // this doesn't interfere with it.
    <div className={`overflow-hidden rounded-xl border border-line ${className}`}>
      {hasToolbar && (
        <div className="flex flex-wrap items-center gap-2 border-b border-line bg-paper-raised px-3 py-2">
          {showSearch && (
            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(0);
              }}
              placeholder="Search…"
              aria-label="Search rows"
              className={`${CONTROL_CLASS} w-48`}
            />
          )}
          {showFilters && (
            <Button size="sm" variant="secondary" onClick={() => setShowFilterRow((open) => !open)}>
              {showFilterRow ? "Hide filters" : "Filters"}
            </Button>
          )}
          {showColumnPicker && (
            <Button size="sm" variant="secondary" onClick={() => setShowColumnPanel((open) => !open)}>
              Columns
            </Button>
          )}
          {selectToggle}
          {enableDensity && (
            <label className="flex items-center gap-1 text-xs text-muted">
              <span>Rows</span>
              <select
                value={density}
                onChange={(event) => setDensity(event.target.value as Density)}
                aria-label="Row height"
                className={CONTROL_CLASS}
              >
                <option value="compact">Compact</option>
                <option value="normal">Normal</option>
                <option value="comfortable">Comfortable</option>
              </select>
            </label>
          )}
          {isFiltered && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setColumnFilters({});
                setPage(0);
              }}
              className="text-xs text-brass-dark hover:underline"
            >
              Clear filters
            </button>
          )}
          {hasSelectionBar && (
            <span className="ml-auto flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted">{selectedRows.length} selected</span>
              {renderSelectionActions?.(selectedRows, clearSelection)}
              <button
                type="button"
                onClick={clearSelection}
                className="text-xs text-brass-dark hover:underline"
              >
                Clear selection
              </button>
            </span>
          )}
        </div>
      )}

      {/* The same bar, on its own, when there is no toolbar to sit in. Styled to
          match the toolbar strip so a grid with `showToolbar={false}` reads as one
          surface rather than growing a differently-shaped header.

          It renders for the Select toggle as well as for the bulk actions, which is
          why the condition is `enableSelection` and not just "something is ticked".
          Gating the toggle on a selection would have been backwards: you'd have to
          tick the first row the hard way before the control that makes ticking easy
          appeared. Admin → Security → Visits is the grid this exists for — bare by
          choice (`showToolbar={false}`), but still a long list someone bulk-deletes
          from. */}
      {!hasToolbar && enableSelection && (
        <div className="flex flex-wrap items-center gap-2 border-b border-line bg-paper-raised px-3 py-2">
          {selectToggle}
          {hasSelectionBar && (
            <>
              <span className="text-xs text-muted">{selectedRows.length} selected</span>
              {renderSelectionActions?.(selectedRows, clearSelection)}
              <button
                type="button"
                onClick={clearSelection}
                className="text-xs text-brass-dark hover:underline"
              >
                Clear selection
              </button>
            </>
          )}
        </div>
      )}

      {showColumnPanel && showColumnPicker && (
        <div className="border-b border-line bg-paper px-3 py-2">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted">Columns</p>
            <button type="button" onClick={resetColumns} className="text-xs text-brass-dark hover:underline">
              Reset
            </button>
          </div>
          <ul className="flex flex-col gap-1">
            {orderedColumns.map((column, index) => (
              <li key={column.key} className="flex items-center gap-2 text-xs text-ink">
                <label className="flex flex-1 items-center gap-2">
                  <input
                    type="checkbox"
                    checked={!hiddenKeys.has(column.key)}
                    onChange={() => toggleColumnVisibility(column.key)}
                  />
                  {column.header}
                </label>
                <button
                  type="button"
                  onClick={() => moveColumn(column.key, -1)}
                  disabled={index === 0}
                  aria-label={`Move ${column.header} earlier`}
                  className="rounded-md border border-line px-1.5 text-ink disabled:opacity-40"
                >
                  ↑
                </button>
                <button
                  type="button"
                  onClick={() => moveColumn(column.key, 1)}
                  disabled={index === orderedColumns.length - 1}
                  aria-label={`Move ${column.header} later`}
                  className="rounded-md border border-line px-1.5 text-ink disabled:opacity-40"
                >
                  ↓
                </button>
              </li>
            ))}
          </ul>
          {enableColumnResize && (
            <p className="mt-2 text-xs text-muted">
              Drag a column&apos;s right edge to resize it; double-click the edge to size it to
              content again.
            </p>
          )}
        </div>
      )}

      <div className="overflow-auto" style={maxHeight ? { maxHeight } : undefined}>
        <table
          ref={tableRef}
          className={`w-full border-collapse text-sm ${hasCustomWidths ? "table-fixed" : ""}`}
        >
          {hasCustomWidths && (
            <colgroup>
              {enableSelection && <col style={{ width: "2.5rem" }} />}
              {enableRecordView && <col style={{ width: "2.5rem" }} />}
              {visibleColumns.map((column) => (
                <col
                  key={column.key}
                  style={layout.widths[column.key] ? { width: `${layout.widths[column.key]}px` } : undefined}
                />
              ))}
            </colgroup>
          )}
          <thead>
            <tr>
              {enableSelection && (
                <th className={`${headerCellClass} w-10`}>
                  <input
                    type="checkbox"
                    checked={allFilteredSelected}
                    ref={(node) => {
                      if (node) node.indeterminate = someFilteredSelected;
                    }}
                    onChange={toggleSelectAll}
                    aria-label="Select all rows"
                  />
                </th>
              )}
              {enableRecordView && (
                <th className={`${headerCellClass} w-10`}>
                  <span className="sr-only">View record</span>
                </th>
              )}
              {visibleColumns.map((column) => {
                const isSortable = column.value !== undefined && column.sortable !== false;
                const activeSort = sort?.columnKey === column.key ? sort.direction : undefined;
                return (
                  <th
                    key={column.key}
                    data-column-key={column.key}
                    onClick={isSortable ? () => toggleSort(column) : undefined}
                    aria-sort={activeSort ? (activeSort === "asc" ? "ascending" : "descending") : undefined}
                    className={`${headerCellClass} ${
                      isSortable ? "cursor-pointer select-none hover:text-brass" : ""
                    } ${column.className ?? ""}`}
                  >
                    <span className="inline-flex items-center justify-center gap-1">
                      {column.header}
                      {column.hint && (
                        // `PopUpHint` rather than a title tooltip: a hint can run
                        // to a couple of sentences, and a phone has no hover at
                        // all (the dot opens on a tap there). `stopPropagation`
                        // keeps that tap from also re-sorting the column it sits in.
                        <span
                          onClick={(event) => event.stopPropagation()}
                          className="font-normal normal-case"
                        >
                          <PopUpHint title={column.header} content={column.hint} />
                        </span>
                      )}
                      {activeSort && <span aria-hidden>{activeSort === "asc" ? "▲" : "▼"}</span>}
                    </span>
                    {enableColumnResize && (
                      // Sits on the column's right edge, above the header's own
                      // click-to-sort target. `tabIndex={-1}` keeps it out of the
                      // tab order — tabbing through one of these per column would
                      // bury the controls that matter — while still being a real
                      // button rather than a div with handlers on it.
                      <button
                        type="button"
                        tabIndex={-1}
                        aria-label={`Resize ${column.header}`}
                        title={`Drag to resize ${column.header}; double-click to fit content`}
                        onPointerDown={(event) => beginResize(event, column)}
                        onClick={(event) => event.stopPropagation()}
                        onDoubleClick={(event) => {
                          event.stopPropagation();
                          clearColumnWidth(column.key);
                        }}
                        className={`absolute inset-y-0 right-0 z-20 w-1.5 cursor-col-resize touch-none hover:bg-brass/40 ${
                          resizingKey === column.key ? "bg-brass/60" : ""
                        }`}
                      />
                    )}
                  </th>
                );
              })}
            </tr>
            {showFilterRow && showFilters && (
              <tr>
                {enableSelection && <th className="border border-line bg-paper px-2 py-1" />}
                {enableRecordView && <th className="border border-line bg-paper px-2 py-1" />}
                {visibleColumns.map((column) => (
                  <th key={column.key} className="border border-line bg-paper px-2 py-1">
                    {column.value ? (
                      <input
                        type="text"
                        value={columnFilters[column.key] ?? ""}
                        onChange={(event) => updateColumnFilter(column.key, event.target.value)}
                        placeholder="Filter…"
                        aria-label={`Filter by ${column.header}`}
                        title="Contains by default. Also: >100, <=50, 100..200, =exact, !=exclude"
                        className={`${CONTROL_CLASS} w-full font-normal`}
                      />
                    ) : null}
                  </th>
                ))}
              </tr>
            )}
          </thead>
          <tbody>
            {visibleRows.length === 0 ? (
              <tr>
                <td colSpan={columnCount} className="border border-line px-4 py-8 text-center text-muted">
                  {isFiltered ? "No rows match the current search or filters." : emptyMessage}
                </td>
              </tr>
            ) : (
              visibleRows.map((row, index) => {
                const key = getRowKey(row);
                return (
                  // A clickable row keeps its native <tr> semantics (role="button" on a
                  // table row would break the grid for screen readers); it gains
                  // tabIndex + Enter/Space handling so it's still keyboard-reachable.
                  <tr
                    key={key}
                    onClick={
                      rowSelectMode
                        ? (event) => {
                            // A click on the row's own Edit/Delete button is that
                            // button's, not the checkbox's.
                            if (isInteractiveTarget(event.target, event.currentTarget)) return;
                            toggleRowSelection(row);
                          }
                        : onRowClick
                          ? () => onRowClick(row)
                          : undefined
                    }
                    onKeyDown={
                      rowSelectMode
                        ? (event) => {
                            if (event.target !== event.currentTarget) return;
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              toggleRowSelection(row);
                            }
                          }
                        : onRowClick
                          ? (event) => {
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                onRowClick(row);
                              }
                            }
                          : undefined
                    }
                    tabIndex={rowSelectMode || onRowClick ? 0 : undefined}
                    className={`${(rowBands?.[index] ?? index) % 2 === 1 ? stripeClassName : "bg-paper"} ${
                      selectedKeys.has(key) ? "outline outline-1 -outline-offset-1 outline-brass/40" : ""
                    } ${
                      rowSelectMode || onRowClick
                        ? "cursor-pointer hover:bg-brass-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brass"
                        : ""
                    }`}
                  >
                    {enableSelection && (
                      // Stops the click from also triggering onRowClick — ticking a
                      // checkbox shouldn't navigate away from the list.
                      <td
                        className={`border border-line ${pad.cell} text-center`}
                        onClick={(event) => event.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={selectedKeys.has(key)}
                          onChange={() => toggleRowSelection(row)}
                          aria-label="Select row"
                        />
                      </td>
                    )}
                    {enableRecordView && (
                      <td
                        className={`border border-line ${pad.cell} text-center`}
                        onClick={(event) => event.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => setRecordIndex(slice.startIndex + index)}
                          aria-label="View this record"
                          title="View this record"
                          className="rounded-md p-1 text-brass-dark transition-colors hover:bg-brass-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
                        >
                          <RecordViewIcon />
                        </button>
                      </td>
                    )}
                    {visibleColumns.map((column) => (
                      <td
                        key={column.key}
                        className={`border border-line ${pad.cell} text-ink ${column.className ?? ""}`}
                      >
                        {column.render(row)}
                      </td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
          {showFooterRow && (
            // Totals cover the filtered set across every page, matching what
            // Export CSV writes out — not just the page on screen.
            <tfoot>
              <tr>
                {enableSelection && (
                  <td className={`border border-line bg-brass-soft ${pad.cell}`} />
                )}
                {enableRecordView && (
                  <td className={`border border-line bg-brass-soft ${pad.cell}`} />
                )}
                {visibleColumns.map((column) => {
                  const kind = column.aggregate;
                  const result = footerResults.get(column.key) ?? null;
                  return (
                    <td
                      key={column.key}
                      className={`border border-line bg-brass-soft ${pad.cell} font-semibold text-brass-dark ${
                        column.className ?? ""
                      }`}
                    >
                      {kind && (
                        <span className="inline-flex items-baseline gap-1">
                          <span className="text-xs font-normal opacity-70">{aggregateLabels[kind]}</span>
                          {result === null
                            ? "—"
                            : (column.formatAggregate?.(result) ?? result.toLocaleString())}
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {showStatusBar && (
        /* Raised status bar: a top highlight plus a cast shadow lifts it off the
           table, the same bevel mechanic the header bar uses (rather than the
           recessed inset it had before). */
        <div className="relative z-10 border-t border-line bg-paper-raised px-4 py-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_-3px_6px_-2px_rgba(0,0,0,0.5)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
              <span className="flex items-center gap-1.5">
                <span className="rounded-full bg-brass-soft px-2 py-0.5 font-semibold tabular-nums text-brass-dark">
                  {countBadge}
                </span>
                <span>{countNoun}</span>
                {filteredNote && <span>({filteredNote})</span>}
              </span>
              <label className="flex items-center gap-1">
                <span>Per page</span>
                <select
                  value={String(pageSize)}
                  onChange={(event) => {
                    setPageSize(event.target.value === "ALL" ? "ALL" : Number(event.target.value));
                    setPage(0);
                  }}
                  className={CONTROL_CLASS}
                >
                  {pageSizeOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                  <option value="ALL">ALL</option>
                </select>
              </label>
              {slice.totalPages > 1 && (
                <span className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={slice.page === 0}
                    onClick={() => setPage((current) => Math.max(0, current - 1))}
                    className="rounded-md border border-line px-2 py-1 text-ink disabled:opacity-40"
                  >
                    Prev
                  </button>
                  <span>
                    Page {slice.page + 1} of {slice.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={slice.page >= slice.totalPages - 1}
                    onClick={() => setPage((current) => Math.min(slice.totalPages - 1, current + 1))}
                    className="rounded-md border border-line px-2 py-1 text-ink disabled:opacity-40"
                  >
                    Next
                  </button>
                </span>
              )}
            </div>
            {(showExport || showSql) && (
              <div className="flex items-center gap-2">
                {showExport && (
                  <Button size="sm" variant="secondary" onClick={handleExport}>
                    Export CSV
                  </Button>
                )}
                {showSql && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setSqlDraft(sql ?? "");
                      setShowSqlDialog(true);
                    }}
                  >
                    Show SQL
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {recordRow !== undefined && recordIndex !== undefined && (
        <Modal
          title={recordViewTitle?.(recordRow) ?? "Record"}
          description={`Record ${recordIndex + 1} of ${total.toLocaleString()}`}
          onClose={() => setRecordIndex(undefined)}
          footer={
            <>
              <Button
                size="sm"
                variant="secondary"
                disabled={recordIndex === 0}
                onClick={() => setRecordIndex((current) => Math.max(0, (current ?? 0) - 1))}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={recordIndex >= total - 1}
                onClick={() => setRecordIndex((current) => Math.min(total - 1, (current ?? 0) + 1))}
              >
                Next
              </Button>
              <Button size="sm" onClick={() => setRecordIndex(undefined)}>
                Close
              </Button>
            </>
          }
        >
          {/* Every column, including ones hidden in the grid — the point of the
              record view is to see the whole record without unhiding anything. */}
          <dl className="flex flex-col gap-px">
            {recordColumns.map((column) => (
              <div
                key={column.key}
                className="grid grid-cols-1 gap-1 border-b border-line py-2 last:border-b-0 sm:grid-cols-[12rem_1fr] sm:gap-3"
              >
                <dt className="text-xs font-medium uppercase tracking-wide text-muted">
                  {column.header}
                  {hiddenKeys.has(column.key) && (
                    <span className="ml-1 normal-case opacity-70">(hidden)</span>
                  )}
                  {/* Spelled out inline, not a `Comments` chip: this view is
                      already a `Modal`, and `Comments` opens its own — both are
                      z-50 with no portal, so nesting them is the trap
                      components.md calls out for the encrypt dialog. There is
                      room for the words here anyway. */}
                  {column.hint && (
                    <span className="mt-0.5 block text-[0.7rem] font-normal normal-case tracking-normal opacity-70">
                      {column.hint}
                    </span>
                  )}
                </dt>
                {/* `renderRecord` when the column has one — a title cell whose
                    hover action bar belongs on the list, not in a read-out of one
                    record. Falls through to `render` for every other column. */}
                <dd className="break-words text-sm text-ink">
                  {(column.renderRecord ?? column.render)(recordRow)}
                </dd>
              </div>
            ))}
          </dl>
        </Modal>
      )}

      {showSqlDialog && (
        <Modal
          title="SQL Query"
          onClose={() => setShowSqlDialog(false)}
          isBusy={isRunningSql}
          footer={
            <>
              <Button variant="secondary" onClick={() => setShowSqlDialog(false)} disabled={isRunningSql}>
                Cancel
              </Button>
              <Button onClick={handleRunSql} disabled={isRunningSql || sqlDraft.trim() === ""}>
                {isRunningSql ? "Running…" : "OK"}
              </Button>
            </>
          }
        >
          <textarea
            value={sqlDraft}
            onChange={(event) => setSqlDraft(event.target.value)}
            rows={10}
            aria-label="SQL query"
            className="w-full rounded-md border border-line bg-paper px-3 py-2 font-mono text-xs text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
          />
        </Modal>
      )}
    </div>
  );
}
