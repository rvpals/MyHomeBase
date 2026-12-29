"use client";

// The compact **list** layout for `DataGrid` (`compactLayout="list"`). One two-line
// summary row per record instead of a card listing every field.
//
// Why a third compact layout: `DataGridCompact` prints every column on every card,
// so an eight-column grid gives ~300px per record and two records per phone screen.
// That is right for reading one record and wrong for scanning forty, which is what
// a list is mostly for. Here a row is a title, a trailing value and a muted meta
// line (~60px, about eight per screen), and every other field is one tap away in
// an in-place expansion. Mockup: docs/mockups/compact-data-grid-mockup.html.
//
// Which column fills which slot is the caller's `compact` role on each column, with
// a guessed fallback — `resolveCompactRoles` in `@/lib/shared/table`. The mechanics
// (search, filter, sort, totals, grouping) are all lib functions; this file holds
// view state only.
//
// What it adds over the cards: sort **direction**, per-column **filters** (in a
// bottom sheet, same operators as the desktop filter row), the **footer total** on
// the summary line, sticky **group headers**, and a **selection mode** entered by
// the Select button or a long-press. Bulk actions open in a sheet from the
// selection bar — not a bottom bar, because the bottom edge belongs to the shared
// nav bar and the music player (design.md, "Adding a UI element to the shell").
//
// Not here, deliberately: column reorder/resize, density, CSV export and Show SQL
// (they need a pointer and a wide screen), and the record-view modal (no caller of
// this layout uses it yet).

import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Button } from "@/components/button";
import { Comments } from "@/components/comments";
import { PopUpHint } from "@/components/popup-hint";
import { SelectModeHelp, isInteractiveTarget } from "@/components/data-grid-select-help";
import { Modal } from "@/components/modal";
import {
  aggregate,
  groupConsecutive,
  matchesFilter,
  matchesSearch,
  resolveCompactRoles,
  sortRows,
  type CellValue,
  type SortDirection,
} from "@/lib/shared/table";
// Types only: `data-grid` imports this file in turn, and `import type` is erased, so
// the cycle never reaches runtime. Keep it that way — see `data-grid-select-help`.
import type { DataGridColumn } from "./data-grid";

export interface CompactDataGridProps<T> {
  columns: DataGridColumn<T>[];
  rows: T[];
  getRowKey: (row: T) => string | number;
  emptyMessage?: string;
  /** The search / sort / filter / select toolbar. Default true. */
  showToolbar?: boolean;
  /** The count-and-total line under the toolbar. Default true. */
  showStatusBar?: boolean;
  enableSearch?: boolean;
  /** Offer per-column filters in the sort & filter sheet. Default true. */
  enableColumnFilters?: boolean;
  /** A tap on a row opens it. Without it, a tap expands the row instead. */
  onRowClick?: (row: T) => void;
  enableSelection?: boolean;
  /** The caller's bulk actions, shown in a sheet from the selection bar. */
  renderSelectionActions?: (selectedRows: T[], clearSelection: () => void) => ReactNode;
  className?: string;
}

/** Rows rendered before "Show more" — same cap and reason as `DataGridCompact`. */
const PAGE_STEP = 50;
/** How long a press must be held to enter selection mode. */
const LONG_PRESS_MS = 500;
/** A finger that moves further than this is scrolling, not long-pressing. */
const LONG_PRESS_SLOP_PX = 10;

type SortState = { key: string; direction: SortDirection };

const INPUT_CLASS =
  "w-full rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";

/** Toolbar glyphs. Controls, not places, so no icon slot — same as the grid's eye. */
function Glyph({ name, className = "h-[18px] w-[18px]" }: { name: GlyphName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {GLYPH_PATHS[name]}
    </svg>
  );
}

type GlyphName = "search" | "sort" | "filter" | "select" | "chevron" | "close" | "up" | "down";

const GLYPH_PATHS: Record<GlyphName, ReactNode> = {
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
  sort: <path d="M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4" />,
  filter: <path d="M4 6h16M7 12h10M10 18h4" />,
  select: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="m8 12 3 3 5-6" />
    </>
  ),
  chevron: <path d="m6 9 6 6 6-6" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  up: <path d="M12 19V5M6 11l6-6 6 6" />,
  down: <path d="M12 5v14M6 13l6 6 6-6" />,
};

/** True when a column's raw value is blank, so the meta line can skip it. */
function isBlank(value: CellValue | undefined): boolean {
  return value === null || value === undefined || String(value).trim() === "";
}

export function CompactDataGrid<T>({
  columns,
  rows,
  getRowKey,
  emptyMessage = "Nothing to show.",
  showToolbar = true,
  showStatusBar = true,
  enableSearch = true,
  enableColumnFilters = true,
  onRowClick,
  enableSelection = false,
  renderSelectionActions,
  className = "",
}: CompactDataGridProps<T>) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortState | undefined>(undefined);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [limit, setLimit] = useState(PAGE_STEP);
  const [expandedKey, setExpandedKey] = useState<string | number | undefined>(undefined);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [isActionsOpen, setIsActionsOpen] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<Set<string | number>>(new Set());
  // Not persisted, same as both other layouts' Select toggle.
  const [selectMode, setSelectMode] = useState(false);
  // The sticky toolbar's height, so group headers can stick just below it. It
  // changes as the filter chips come and go, hence the observer.
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [toolbarHeight, setToolbarHeight] = useState(0);
  useEffect(() => {
    const element = toolbarRef.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setToolbarHeight(element.offsetHeight));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const byKey = useMemo(() => new Map(columns.map((column) => [column.key, column])), [columns]);
  const roles = useMemo(
    () =>
      resolveCompactRoles(
        columns.map((column) => ({
          key: column.key,
          compact: column.compact,
          hasValue: column.value !== undefined,
          hasAggregate: column.aggregate !== undefined && column.value !== undefined,
        })),
      ),
    [columns],
  );
  const leadingColumn = roles.leading ? byKey.get(roles.leading) : undefined;
  const titleColumn = roles.title ? byKey.get(roles.title) : undefined;
  const trailingColumn = roles.trailing ? byKey.get(roles.trailing) : undefined;
  const groupColumn = roles.group ? byKey.get(roles.group) : undefined;
  const metaColumns = roles.meta.map((key) => byKey.get(key)!).filter(Boolean);
  const previewColumn = roles.preview ? byKey.get(roles.preview) : undefined;
  const detailColumns = roles.detail.map((key) => byKey.get(key)!).filter(Boolean);
  // The column whose total the summary line, the group headers and the selection
  // bar show: the trailing column when it carries an aggregate — it is the number
  // each row is about — else the first column that does. Without the preference a
  // tax-lot list whose first aggregate is Adj. Shares would total shares while its
  // rows lead with Current Value.
  const totalColumn =
    trailingColumn?.aggregate && trailingColumn.value
      ? trailingColumn
      : columns.find((column) => column.aggregate && column.value);

  const sortableColumns = columns.filter((column) => column.value && column.sortable !== false);
  const filterableColumns = enableColumnFilters ? columns.filter((column) => column.value) : [];
  const activeFilters = Object.entries(filters).filter(([, text]) => text.trim() !== "");

  const visible = useMemo(() => {
    const searched = query.trim()
      ? rows.filter((row) =>
          matchesSearch(
            columns.flatMap((column) => [
              column.value?.(row) ?? null,
              column.searchValue?.(row) ?? null,
            ]),
            query,
          ),
        )
      : rows;
    const filtered = searched.filter((row) =>
      Object.entries(filters).every(([key, text]) => {
        const column = byKey.get(key);
        return !column?.value || matchesFilter(column.value(row), text);
      }),
    );
    const sortColumn = sort ? byKey.get(sort.key) : undefined;
    return sortColumn?.value && sort
      ? sortRows(filtered, sortColumn.value, sort.direction)
      : filtered;
  }, [rows, columns, byKey, query, filters, sort]);

  // Selection is always a subset of what is visible, so the count equals what a
  // bulk action will touch — the contract both other layouts keep.
  const selectedRows = visible.filter((row) => selectedKeys.has(getRowKey(row)));
  const allVisibleSelected = visible.length > 0 && selectedRows.length === visible.length;
  const clearSelection = () => {
    setSelectedKeys(new Set());
    setSelectMode(false);
    setIsActionsOpen(false);
  };

  function toggleRowSelection(row: T) {
    const key = getRowKey(row);
    setSelectedKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleSelectAll() {
    setSelectedKeys((current) => {
      const next = new Set(current);
      if (allVisibleSelected) for (const row of visible) next.delete(getRowKey(row));
      else for (const row of visible) next.add(getRowKey(row));
      return next;
    });
  }

  function formatTotal(subset: T[]): ReactNode | undefined {
    if (!totalColumn?.value || !totalColumn.aggregate) return undefined;
    const result = aggregate(subset.map(totalColumn.value), totalColumn.aggregate);
    if (result === null) return undefined;
    return totalColumn.formatAggregate ? totalColumn.formatAggregate(result) : result.toLocaleString();
  }

  // Group headers only while the list is in the group column's order (or the
  // caller's original order) — sorted by Amount, a date header over every row
  // would be noise, so the list goes flat instead.
  const isGrouped =
    groupColumn?.value !== undefined && (sort === undefined || sort.key === groupColumn.key);
  const shownRows = visible.slice(0, limit);
  const groups = isGrouped
    ? groupConsecutive(shownRows, groupColumn!.value!)
    : [{ key: null as CellValue, rows: shownRows }];

  const showSearch = showToolbar && enableSearch;
  const hasSheet = showToolbar && (sortableColumns.length > 0 || filterableColumns.length > 0);
  const total = formatTotal(visible);
  // "Value total", but "Period total" rather than "Period total total": a header
  // that already says total isn't told so twice. Done here rather than by renaming
  // the column, which would change the desktop header too. Only a *sum* is a total:
  // a max, min, average or count shows the bare header, and the column's own
  // `formatAggregate` says which ("Score best 1,234", not "Score total best …").
  const totalHeader = totalColumn?.header ?? "";
  const totalLabel =
    totalColumn?.aggregate !== "sum" || /\btotal$/i.test(totalHeader.trim())
      ? totalHeader
      : `${totalHeader} total`;
  const sortLabel = sort
    ? `${byKey.get(sort.key)?.header ?? sort.key} ${sort.direction === "asc" ? "↑" : "↓"}`
    : undefined;

  if (!titleColumn) return null;

  // The count-and-total line. Drawn inside the sticky toolbar when there is one,
  // and on its own above the rows when there isn't — it answers to `showStatusBar`,
  // not to `showToolbar`.
  const statusLine =
    showStatusBar && visible.length > 0 ? (
      <div className="flex items-baseline justify-between gap-2 text-xs text-muted">
        <span>
          <span className="mr-1 rounded-full bg-brass-soft px-2 py-0.5 font-semibold tabular-nums text-brass-dark">
            {visible.length === rows.length
              ? visible.length.toLocaleString()
              : `${visible.length.toLocaleString()} of ${rows.length.toLocaleString()}`}
          </span>
          {rows.length === 1 ? "record" : "records"}
          {sortLabel && <> · {sortLabel}</>}
        </span>
        {total !== undefined && (
          // Names the column: the total can come from a column other than the
          // trailing one, and a bare "Total" beside a Day G/L sum misleads.
          <span className="min-w-0 truncate">
            {totalLabel}{" "}
            <span className="font-semibold tabular-nums text-ink">{total}</span>
          </span>
        )}
      </div>
    ) : undefined;

  return (
    <div className={className}>
      {/* Toolbar, or the selection bar in its place while selecting. Sticky so the
          count and the controls stay in reach down a long list. */}
      {showToolbar && (
        <div
          ref={toolbarRef}
          // `--shell-sticky-top`: 0, or clear of the one-screen shell's floating
          // cluster (globals.css).
          className="sticky top-[var(--shell-sticky-top,0px)] z-10 -mx-1 mb-1 border-b border-line bg-paper px-1 pb-2 pt-1"
        >
          {selectMode ? (
            <div className="flex min-h-11 items-center gap-2">
              <button
                type="button"
                onClick={clearSelection}
                aria-label="Clear selection and stop selecting"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-brass-dark text-brass focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
              >
                <Glyph name="close" />
              </button>
              <div className="min-w-0 flex-1">
                <div className="font-display text-base text-ink">
                  {selectedRows.length} selected
                </div>
                <div className="truncate text-xs text-muted">
                  {selectedRows.length > 0 && formatTotal(selectedRows) !== undefined ? (
                    <>
                      {totalLabel} {formatTotal(selectedRows)}
                    </>
                  ) : (
                    "Tap rows to add them"
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={toggleSelectAll}
                className="h-9 shrink-0 rounded-full border border-line px-3 text-xs text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
              >
                {allVisibleSelected ? "Select none" : `Select all ${visible.length.toLocaleString()}`}
              </button>
              {renderSelectionActions && (
                <Button
                  size="sm"
                  disabled={selectedRows.length === 0}
                  onClick={() => setIsActionsOpen(true)}
                >
                  Actions
                </Button>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              {showSearch && (
                <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-full border border-line bg-paper-raised px-3 text-muted focus-within:ring-2 focus-within:ring-brass">
                  <Glyph name="search" className="h-4 w-4 shrink-0" />
                  <input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder={`Search ${rows.length.toLocaleString()}`}
                    aria-label="Search"
                    className="min-w-0 flex-1 bg-transparent text-sm text-ink placeholder:text-muted focus:outline-none"
                  />
                </label>
              )}
              {hasSheet && (
                <ToolbarButton
                  label="Sort and filter"
                  isOn={sort !== undefined || activeFilters.length > 0}
                  badge={activeFilters.length > 0 ? activeFilters.length : undefined}
                  onClick={() => setIsSheetOpen(true)}
                >
                  <Glyph name={activeFilters.length > 0 ? "filter" : "sort"} />
                </ToolbarButton>
              )}
              {enableSelection && (
                <span className="flex items-center">
                  <ToolbarButton label="Select rows" isOn={false} onClick={() => setSelectMode(true)}>
                    <Glyph name="select" />
                  </ToolbarButton>
                  <Comments title="Select" content={<SelectModeHelp />} />
                </span>
              )}
            </div>
          )}

          {!selectMode && (sort || activeFilters.length > 0) && (
            // The view's state as chips, so "why am I only seeing six?" answers itself.
            <div className="mt-2 flex gap-1.5 overflow-x-auto whitespace-nowrap [scrollbar-width:none]">
              {sort && (
                <Chip tone="sort" onClick={() => setIsSheetOpen(true)}>
                  <Glyph name={sort.direction === "asc" ? "up" : "down"} className="h-3.5 w-3.5" />
                  {byKey.get(sort.key)?.header}
                </Chip>
              )}
              {activeFilters.map(([key, text]) => (
                <Chip
                  key={key}
                  tone="filter"
                  onClick={() => setFilters((current) => ({ ...current, [key]: "" }))}
                  ariaLabel={`Remove the ${byKey.get(key)?.header} filter`}
                >
                  {byKey.get(key)?.header}: {text}
                  <span className="text-muted">✕</span>
                </Chip>
              ))}
              <Chip
                tone="plain"
                onClick={() => {
                  setSort(undefined);
                  setFilters({});
                }}
              >
                Clear all
              </Chip>
            </div>
          )}

          {statusLine && !selectMode && <div className="mt-2">{statusLine}</div>}
        </div>
      )}

      {/* No toolbar, but the count and total still belong on screen — on desktop
          `showToolbar={false}` hides only the controls and keeps the footer, so the
          phone shouldn't drop more than that (Expense → Analysis, Simulation). Not
          sticky: these are short lists inside cards. Selection mode needs the
          toolbar, so it can't be on here. */}
      {!showToolbar && statusLine && <div className="mb-2">{statusLine}</div>}

      {visible.length === 0 ? (
        <p className="mt-2 rounded-lg border border-dashed border-line p-6 text-center text-sm text-muted">
          {rows.length === 0 ? emptyMessage : "Nothing matches that search or filter."}
        </p>
      ) : (
        // No `overflow-hidden` (and so no rounded clip) here: it would make this
        // element the group headers' scroll container and they would never stick.
        <div className="border-y border-line">
          {groups.map((group, groupIndex) => (
            <section key={`${String(group.key)}-${groupIndex}`}>
              {isGrouped && group.rows[0] !== undefined && (
                // Sticks just under the toolbar, whose height is measured, so the
                // two sticky layers stack instead of one sliding under the other.
                <div
                  style={{
                    top: `calc(var(--shell-sticky-top, 0px) + ${showToolbar ? toolbarHeight : 0}px)`,
                  }}
                  className="sticky z-[5] flex items-baseline justify-between gap-2 border-b border-line bg-paper-raised px-3 py-1.5 text-[11px] uppercase tracking-wide text-muted"
                >
                  {/* `renderCompact` when set: a cell that says something about one
                      row ("1 of 3") is wrong on a header over the whole run. */}
                  <span className="min-w-0 truncate">{renderSummary(groupColumn!, group.rows[0])}</span>
                  <span className="shrink-0 normal-case tabular-nums tracking-normal">
                    {formatTotal(group.rows) ?? group.rows.length.toLocaleString()}
                  </span>
                </div>
              )}
              <ul>
                {group.rows.map((row) => {
                  const key = getRowKey(row);
                  return (
                    <ListRow
                      key={key}
                      row={row}
                      leadingColumn={leadingColumn}
                      titleColumn={titleColumn}
                      trailingColumn={trailingColumn}
                      metaColumns={metaColumns}
                      previewColumn={previewColumn}
                      detailColumns={detailColumns}
                      isExpanded={expandedKey === key}
                      onToggleExpanded={() =>
                        setExpandedKey((current) => (current === key ? undefined : key))
                      }
                      onRowClick={onRowClick}
                      isSelectable={enableSelection}
                      selectMode={selectMode}
                      isSelected={selectedKeys.has(key)}
                      onToggleSelected={() => toggleRowSelection(row)}
                      onLongPress={() => {
                        setSelectMode(true);
                        toggleRowSelection(row);
                      }}
                    />
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      {visible.length > limit && (
        <button
          type="button"
          onClick={() => setLimit((current) => current + PAGE_STEP)}
          className="mt-3 w-full rounded-lg border border-line px-3 py-2.5 text-sm font-medium text-brass-dark hover:bg-paper-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
        >
          Show {Math.min(PAGE_STEP, visible.length - limit)} more · {shownRows.length.toLocaleString()}{" "}
          of {visible.length.toLocaleString()}
        </button>
      )}

      {isSheetOpen && (
        <Modal
          title="Sort & filter"
          size="sheet"
          onClose={() => setIsSheetOpen(false)}
          footer={
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  setSort(undefined);
                  setFilters({});
                }}
              >
                Reset
              </Button>
              <Button onClick={() => setIsSheetOpen(false)}>
                Show {visible.length.toLocaleString()} {visible.length === 1 ? "result" : "results"}
              </Button>
            </>
          }
        >
          {sortableColumns.length > 0 && (
            <>
              <div className="mb-2 text-[11px] uppercase tracking-wide text-muted">Sort by</div>
              <div className="flex flex-wrap gap-1.5">
                <Chip tone={sort === undefined ? "on" : "plain"} onClick={() => setSort(undefined)}>
                  Original order
                </Chip>
                {sortableColumns.map((column) => (
                  <Chip
                    key={column.key}
                    tone={sort?.key === column.key ? "on" : "plain"}
                    onClick={() =>
                      setSort((current) => ({
                        key: column.key,
                        direction: current?.direction ?? "asc",
                      }))
                    }
                  >
                    {column.header}
                  </Chip>
                ))}
              </div>
              {sort && (
                <div className="mt-2 flex overflow-hidden rounded-lg border border-line text-sm">
                  {(["asc", "desc"] as const).map((direction) => (
                    <button
                      key={direction}
                      type="button"
                      aria-pressed={sort.direction === direction}
                      onClick={() => setSort({ key: sort.key, direction })}
                      className={`flex-1 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brass ${
                        sort.direction === direction
                          ? "bg-brass-soft font-semibold text-brass-dark"
                          : "text-ink"
                      } ${direction === "asc" ? "border-r border-line" : ""}`}
                    >
                      {direction === "asc" ? "Low → high" : "High → low"}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}

          {filterableColumns.length > 0 && (
            <>
              <div className="mb-2 mt-4 text-[11px] uppercase tracking-wide text-muted">Filters</div>
              <div className="flex flex-col gap-2">
                {filterableColumns.map((column) => (
                  <label key={column.key} className="flex flex-col gap-1 text-xs text-muted">
                    {column.header}
                    <input
                      type="text"
                      value={filters[column.key] ?? ""}
                      onChange={(event) =>
                        setFilters((current) => ({ ...current, [column.key]: event.target.value }))
                      }
                      placeholder="Any"
                      className={INPUT_CLASS}
                    />
                  </label>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted">
                Same as the desktop filter row: text matches anywhere, and{" "}
                <code>&gt;100</code>, <code>!=new</code>, <code>=new</code> and{" "}
                <code>2026-07-01..2026-07-31</code> work too.
              </p>
            </>
          )}
        </Modal>
      )}

      {isActionsOpen && renderSelectionActions && (
        <Modal
          title={`${selectedRows.length} selected`}
          size="sheet"
          onClose={() => setIsActionsOpen(false)}
        >
          {/* The caller's buttons, stacked. A tap on any of them closes this sheet so
              the dialog that action raises isn't sitting over a second sheet. A
              disabled button never fires a click, so it doesn't close it. */}
          <div
            className="flex flex-col gap-2 [&>button]:w-full [&>button]:justify-center"
            onClick={(event) => {
              if (isInteractiveTarget(event.target, event.currentTarget)) setIsActionsOpen(false);
            }}
          >
            {renderSelectionActions(selectedRows, clearSelection)}
          </div>
        </Modal>
      )}
    </div>
  );
}

function ToolbarButton({
  label,
  isOn,
  badge,
  onClick,
  children,
}: {
  label: string;
  isOn: boolean;
  badge?: number;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`relative grid h-10 w-10 shrink-0 place-items-center rounded-full border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass ${
        isOn ? "border-brass-dark bg-brass-soft text-brass" : "border-line bg-paper-raised text-ink"
      }`}
    >
      {children}
      {badge !== undefined && (
        <span className="absolute -right-1 -top-1 grid h-[17px] min-w-[17px] place-items-center rounded-full bg-brass px-1 text-[10px] font-bold text-paper">
          {badge}
        </span>
      )}
    </button>
  );
}

function Chip({
  tone,
  onClick,
  ariaLabel,
  children,
}: {
  tone: "plain" | "on" | "sort" | "filter";
  onClick: () => void;
  ariaLabel?: string;
  children: ReactNode;
}) {
  const toneClass = {
    plain: "border-line bg-paper-raised text-ink",
    on: "border-brass-dark bg-brass-soft text-brass-dark font-semibold",
    sort: "border-brass-dark bg-transparent text-brass-dark",
    filter: "border-brass-dark bg-brass-soft text-ink",
  }[tone];
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass ${toneClass}`}
    >
      {children}
    </button>
  );
}

/** A column's summary-row drawing: its `renderCompact` when it has one. */
function renderSummary<T>(column: DataGridColumn<T>, row: T): ReactNode {
  return column.renderCompact ? column.renderCompact(row) : column.render(row);
}

function ListRow<T>({
  row,
  leadingColumn,
  titleColumn,
  trailingColumn,
  metaColumns,
  previewColumn,
  detailColumns,
  isExpanded,
  onToggleExpanded,
  onRowClick,
  isSelectable,
  selectMode,
  isSelected,
  onToggleSelected,
  onLongPress,
}: {
  row: T;
  leadingColumn?: DataGridColumn<T>;
  titleColumn: DataGridColumn<T>;
  trailingColumn?: DataGridColumn<T>;
  metaColumns: DataGridColumn<T>[];
  previewColumn?: DataGridColumn<T>;
  detailColumns: DataGridColumn<T>[];
  isExpanded: boolean;
  onToggleExpanded: () => void;
  onRowClick?: (row: T) => void;
  isSelectable: boolean;
  selectMode: boolean;
  isSelected: boolean;
  onToggleSelected: () => void;
  onLongPress: () => void;
}) {
  const pressTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pressStart = useRef<{ x: number; y: number } | undefined>(undefined);
  // A long-press ends in a click; this swallows it so the row doesn't also open.
  const suppressClick = useRef(false);

  // Summary columns drawn differently on the summary line (`renderCompact`) keep
  // their full cell — a description, an action bar, a skip reason — for the
  // expansion, so the row must expand even with no detail columns, or what was
  // left off the summary would be unreachable. The title is always repeated there
  // (the summary truncates it); the others only when they were abbreviated. The
  // preview is repeated too — its line is truncated by design — but it only makes
  // a row expandable when a tap doesn't already open the record, where it is read
  // in full anyway; otherwise every row of a Journal list would grow a chevron.
  const abbreviatedColumns = [leadingColumn, trailingColumn, ...metaColumns].filter(
    (column): column is DataGridColumn<T> => column?.renderCompact !== undefined,
  );
  const expansionColumns = [
    titleColumn,
    ...abbreviatedColumns,
    ...(previewColumn ? [previewColumn] : []),
    ...detailColumns,
  ];
  const canExpand =
    detailColumns.length > 0 ||
    (previewColumn !== undefined && !onRowClick) ||
    titleColumn.renderCompact !== undefined ||
    abbreviatedColumns.length > 0;
  const shownMeta = metaColumns.filter((column) => !column.value || !isBlank(column.value(row)));
  const showPreview =
    previewColumn !== undefined && (!previewColumn.value || !isBlank(previewColumn.value(row)));
  // What a plain tap does: tick in select mode, else open, else expand.
  const tapAction = selectMode
    ? onToggleSelected
    : onRowClick
      ? () => onRowClick(row)
      : canExpand
        ? onToggleExpanded
        : undefined;

  function cancelPress() {
    if (pressTimer.current) clearTimeout(pressTimer.current);
    pressTimer.current = undefined;
    pressStart.current = undefined;
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    // Some phones raise no click at all after a long-press; reset here so a stale
    // flag can't swallow the next real tap.
    suppressClick.current = false;
    if (!isSelectable || selectMode) return;
    if (isInteractiveTarget(event.target, event.currentTarget)) return;
    pressStart.current = { x: event.clientX, y: event.clientY };
    pressTimer.current = setTimeout(() => {
      pressTimer.current = undefined;
      suppressClick.current = true;
      onLongPress();
    }, LONG_PRESS_MS);
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const start = pressStart.current;
    if (!start) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > LONG_PRESS_SLOP_PX) {
      cancelPress();
    }
  }

  return (
    <li className="border-b border-line last:border-b-0">
      {/* A `div` acting as a button, not a `<button>`: a cell may hold its own
          control (the journal title's paperclip), and a button inside a button is
          invalid HTML. `isInteractiveTarget` keeps those controls working. */}
      <div
        data-compact-row
        role={tapAction ? "button" : undefined}
        tabIndex={tapAction ? 0 : undefined}
        aria-pressed={selectMode ? isSelected : undefined}
        onClick={(event) => {
          if (suppressClick.current) {
            suppressClick.current = false;
            return;
          }
          if (isInteractiveTarget(event.target, event.currentTarget)) return;
          tapAction?.();
        }}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return;
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            tapAction?.();
          }
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={cancelPress}
        onPointerCancel={cancelPress}
        onPointerLeave={cancelPress}
        // A long-press on a phone would otherwise raise the browser's own menu.
        onContextMenu={(event) => {
          if (isSelectable) event.preventDefault();
        }}
        className={`flex min-h-[60px] select-none items-center gap-3 py-2 pl-3 pr-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brass ${
          isSelected && selectMode
            ? "bg-[color-mix(in_srgb,var(--brass-soft)_70%,var(--paper))]"
            : isExpanded
              ? "bg-paper-raised"
              : "bg-paper"
        } ${tapAction ? "cursor-pointer active:bg-paper-raised" : ""}`}
      >
        {selectMode && (
          <span
            aria-hidden="true"
            className={`grid h-6 w-6 shrink-0 place-items-center rounded-md border-2 ${
              isSelected ? "border-brass bg-brass text-paper" : "border-muted"
            }`}
          >
            {isSelected && (
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="m5 12 5 5 9-10" />
              </svg>
            )}
          </span>
        )}
        {leadingColumn && (
          // A fixed box whatever the cell draws: an image inside is cropped to fill
          // it, so a list of thumbnails lines up regardless of the caller's sizing.
          <span className="h-11 w-11 shrink-0 overflow-hidden rounded-md bg-paper-raised [&_img]:h-11 [&_img]:w-11 [&_img]:max-w-none [&_img]:object-cover">
            {renderSummary(leadingColumn, row)}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-ink">
              {renderSummary(titleColumn, row)}
            </span>
            {trailingColumn && (
              <span className="shrink-0 text-[15px] font-semibold tabular-nums text-ink">
                {renderSummary(trailingColumn, row)}
              </span>
            )}
          </div>
          {shownMeta.length > 0 && (
            // A flex row, not inline text: a cell that renders its own `flex` span
            // (Expense's category pill with its icon) would otherwise become a block
            // and break onto a line of its own. Items shrink rather than wrap.
            <div className="mt-0.5 flex min-w-0 items-center overflow-hidden whitespace-nowrap text-xs text-muted">
              {shownMeta.map((column, index) => (
                <span key={column.key} className="flex min-w-0 shrink items-center">
                  {index > 0 && <span className="shrink-0 px-1 opacity-60">·</span>}
                  <span className="flex min-w-0 items-center overflow-hidden">
                    {renderSummary(column, row)}
                  </span>
                </span>
              ))}
            </div>
          )}
          {showPreview && (
            // Line three: one truncated line, a shade brighter than the meta line so
            // the two read as different things. The expansion shows it in full.
            <div className="mt-px truncate text-[12.5px] text-[color-mix(in_srgb,var(--muted)_80%,var(--ink))]">
              {renderSummary(previewColumn!, row)}
            </div>
          )}
        </div>
        {canExpand && !selectMode ? (
          <button
            type="button"
            onClick={onToggleExpanded}
            aria-expanded={isExpanded}
            aria-label={isExpanded ? "Hide details" : "Show details"}
            className={`grid h-11 w-9 shrink-0 place-items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass ${
              isExpanded ? "text-brass" : "text-muted"
            }`}
          >
            <Glyph
              name="chevron"
              className={`h-[18px] w-[18px] transition-transform ${isExpanded ? "rotate-180" : ""}`}
            />
          </button>
        ) : (
          <span className="w-2 shrink-0" />
        )}
      </div>

      {isExpanded && canExpand && !selectMode && (
        <div className="bg-paper-raised px-3 pb-3">
          {/* The title again, in full — the summary line truncates it. Then every
              field not already on the summary, unclamped. Grid lines as in the
              cards layout: a hairline above each pair, a seam between them. */}
          <dl className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            {expansionColumns.map((column) => (
              <div key={column.key} className="col-span-2 grid grid-cols-subgrid border-t border-line">
                <dt className="border-r border-line py-1.5 pr-3 text-[11px] uppercase tracking-wide text-muted [overflow-wrap:anywhere]">
                  {column.header}
                  {column.hint && (
                    <span className="ml-1 normal-case">
                      <PopUpHint title={column.header} content={column.hint} />
                    </span>
                  )}
                </dt>
                <dd className="py-1.5 pl-3 text-sm text-ink [overflow-wrap:anywhere]">
                  {column.render(row)}
                </dd>
              </div>
            ))}
          </dl>
          {onRowClick && (
            <div className="mt-2">
              <Button size="sm" onClick={() => onRowClick(row)}>
                Open
              </Button>
            </div>
          )}
        </div>
      )}
    </li>
  );
}
