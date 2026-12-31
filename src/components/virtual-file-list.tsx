"use client";

// A file-manager list that stays fast at tens of thousands of rows: only the rows in
// view (plus a margin) are in the DOM, positioned inside a spacer as tall as the whole
// list. Fixed row height is what makes that cheap — a row's position is its index times
// the height, with no measuring.
//
// Pure presentation, like every registered component: the caller sorts, filters,
// formats sizes and dates, and decides what "open" means. The list owns only the
// selection gestures (click, Ctrl/⌘-click, Shift-click, the tick boxes, the keyboard)
// and raises the new selection as a set of ids.
//
// Narrow (below 1024px): rows grow to 48px for touch, the Modified and Type columns
// drop out, and a tap opens the row — there is no double-click on a phone. With
// `showCheckboxes` on, a tap ticks the row instead and only a tap on the name opens it.
//
// Preview (optional, `onItemPreview`, 2026-12-30 for Picture Browser): the list says
// WHEN a row wants a preview and the caller draws it (e.g. `HoverThumbnail`). A mouse
// resting on a row for PREVIEW_REST_MS asks for one; a finger held still on a row for
// PREVIEW_HOLD_MS asks for one and the tap that lifting would make is swallowed, so the
// row doesn't also open. Leaving, lifting, scrolling or a new list ends it. Without the
// prop none of this runs and the list behaves exactly as before.

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { useIsCompact } from "@/components/viewport-context";

export interface VirtualFileListItem {
  /** Stable and unique — a relative path. Selection is kept by id. */
  id: string;
  /** What the Name column shows (a search result shows its sub-path). */
  name: string;
  isFolder: boolean;
  /** A small glyph, already sized by the caller. */
  icon: ReactNode;
  /** Pre-formatted by the caller; the component imports no lib. */
  sizeLabel: string;
  modifiedLabel: string;
  typeLabel: string;
  /** Dimmed — a hidden file the reader asked to see. */
  muted?: boolean;
}

export type VirtualFileListSortKey = "name" | "size" | "modified" | "type";

/** Where a previewed row is, in viewport coordinates, and what summoned the preview. */
export interface VirtualFileListPreviewAnchor {
  /** The pointer's horizontal position. */
  x: number;
  /** The row's top and bottom edges. */
  top: number;
  bottom: number;
  pointer: "mouse" | "touch";
}

export interface VirtualFileListProps {
  items: readonly VirtualFileListItem[];
  selectedIds: ReadonlySet<string>;
  onSelectionChange: (next: Set<string>) => void;
  /** Double-click, Enter, or (narrow) a tap on the name. */
  onOpen: (item: VirtualFileListItem) => void;
  sortKey: VirtualFileListSortKey;
  sortAscending: boolean;
  /** A header was clicked. The caller re-sorts `items`. */
  onSortChange: (key: VirtualFileListSortKey) => void;
  /** Words to mark in names — the filter box's plain words. */
  highlight?: readonly string[];
  /** Shown in place of rows when `items` is empty. */
  emptyText?: ReactNode;
  /** Accessible name for the list. */
  ariaLabel: string;
  /**
   * Shows the tick-box column (default off, 2026-12-18). Off: a click selects one row
   * (Ctrl/Shift and the keyboard still pick several), a double-click opens, and on a
   * phone a tap opens. On: tick boxes appear and a phone tap ticks the row.
   */
  showCheckboxes?: boolean;
  /**
   * Asks the caller to show (`item`, `anchor`) or hide (`undefined`) a preview of a row:
   * after a mouse rests on it, or a finger holds it. Every row is offered — the caller
   * ignores the ones it has nothing to show for. Default: no previews.
   */
  onItemPreview?: (item: VirtualFileListItem | undefined, anchor?: VirtualFileListPreviewAnchor) => void;
  className?: string;
}

const ROW_HEIGHT = 36;
/** How long a mouse rests on a row before it asks for a preview. */
const PREVIEW_REST_MS = 250;
/** How long a finger holds a row before it asks for a preview. */
const PREVIEW_HOLD_MS = 500;
/** A finger that moves further than this is scrolling, not holding. */
const PREVIEW_HOLD_SLOP_PX = 10;
const COMPACT_ROW_HEIGHT = 48;
/** Rows rendered above and below the visible window, so a fast scroll doesn't flash blank. */
const OVERSCAN = 12;

const COLUMNS_WITH_TICKS = "grid-cols-[2.25rem_minmax(12rem,1fr)_7rem_10rem_6rem] max-lg:grid-cols-[2.25rem_minmax(0,1fr)_5.5rem]";
const COLUMNS_NO_TICKS = "grid-cols-[minmax(12rem,1fr)_7rem_10rem_6rem] max-lg:grid-cols-[minmax(0,1fr)_5.5rem]";

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** `name` with each highlight word wrapped in a <mark>. */
function Highlighted({ name, words }: { name: string; words: readonly string[] }) {
  const pattern = useMemo(
    () => (words.length === 0 ? undefined : new RegExp(`(${words.map(escapeRegExp).join("|")})`, "gi")),
    [words],
  );
  if (!pattern) return <>{name}</>;
  return (
    <>
      {name.split(pattern).map((part, index) =>
        index % 2 === 1 ? (
          <mark key={index} className="bg-transparent text-brass">
            {part}
          </mark>
        ) : (
          part
        ),
      )}
    </>
  );
}

export function VirtualFileList({
  items,
  selectedIds,
  onSelectionChange,
  onOpen,
  sortKey,
  sortAscending,
  onSortChange,
  highlight = [],
  emptyText = "Nothing here.",
  ariaLabel,
  showCheckboxes = false,
  onItemPreview,
  className = "",
}: VirtualFileListProps) {
  const isCompact = useIsCompact();
  const COLUMNS = showCheckboxes ? COLUMNS_WITH_TICKS : COLUMNS_NO_TICKS;
  const rowHeight = isCompact ? COMPACT_ROW_HEIGHT : ROW_HEIGHT;
  const viewportRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(600);
  // The keyboard cursor and the Shift-click anchor, as indexes into `items`.
  const [cursor, setCursor] = useState(-1);
  const [anchor, setAnchor] = useState(-1);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    // The observer reports once on `observe`, so it also supplies the first height.
    const observer = new ResizeObserver(() => setViewportHeight(viewport.clientHeight));
    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);

  // A new list (another folder, a new filter) starts at the top with no cursor. Reset
  // while rendering, React's pattern for state derived from a prop — callers must pass a
  // memoised `items`, or every render would count as a new list.
  const [shownItems, setShownItems] = useState(items);
  if (shownItems !== items) {
    setShownItems(items);
    setCursor(-1);
    setAnchor(-1);
    setScrollTop(0);
  }
  // --- Preview: a mouse resting on a row, or a finger holding one. ---------------------
  const previewTimer = useRef<number | undefined>(undefined);
  const previewing = useRef(false);
  // Set once a hold has shown a preview, so the click that lifting makes is swallowed.
  const holdFired = useRef(false);
  const pointerStart = useRef({ x: 0, y: 0 });
  const mouseX = useRef(0);
  // The latest callback, so `endPreview` stays stable whatever the caller passes — the
  // effect below keys on `items`, and must not re-run (scrolling to the top) because a
  // caller handed over a fresh function.
  const onItemPreviewRef = useRef(onItemPreview);
  useEffect(() => {
    onItemPreviewRef.current = onItemPreview;
  }, [onItemPreview]);

  const endPreview = useCallback(() => {
    window.clearTimeout(previewTimer.current);
    previewTimer.current = undefined;
    if (previewing.current) {
      previewing.current = false;
      onItemPreviewRef.current?.(undefined);
    }
  }, []);

  function schedulePreview(item: VirtualFileListItem, row: HTMLElement, pointer: "mouse" | "touch", delay: number) {
    window.clearTimeout(previewTimer.current);
    previewTimer.current = window.setTimeout(() => {
      previewTimer.current = undefined;
      const rect = row.getBoundingClientRect();
      if (pointer === "touch") holdFired.current = true;
      previewing.current = true;
      onItemPreviewRef.current?.(item, { x: pointer === "mouse" ? mouseX.current : pointerStart.current.x, top: rect.top, bottom: rect.bottom, pointer });
    }, delay);
  }

  /** True (once) when the click being handled is the lift at the end of a hold. */
  function consumeHold(): boolean {
    if (!holdFired.current) return false;
    holdFired.current = false;
    return true;
  }

  function previewHandlers(item: VirtualFileListItem) {
    if (!onItemPreview) return {};
    return {
      onPointerEnter: (event: PointerEvent<HTMLDivElement>) => {
        if (event.pointerType !== "mouse") return;
        mouseX.current = event.clientX;
        endPreview();
        schedulePreview(item, event.currentTarget, "mouse", PREVIEW_REST_MS);
      },
      onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
        if (event.pointerType === "mouse") {
          mouseX.current = event.clientX;
          return;
        }
        const moved = Math.hypot(event.clientX - pointerStart.current.x, event.clientY - pointerStart.current.y);
        if (moved > PREVIEW_HOLD_SLOP_PX && !previewing.current) endPreview();
      },
      onPointerLeave: (event: PointerEvent<HTMLDivElement>) => {
        if (event.pointerType === "mouse") endPreview();
      },
      onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
        if (event.pointerType === "mouse") return;
        holdFired.current = false;
        pointerStart.current = { x: event.clientX, y: event.clientY };
        endPreview();
        schedulePreview(item, event.currentTarget, "touch", PREVIEW_HOLD_MS);
      },
      onPointerUp: (event: PointerEvent<HTMLDivElement>) => {
        if (event.pointerType !== "mouse") endPreview();
      },
      onPointerCancel: (event: PointerEvent<HTMLDivElement>) => {
        // The browser took the gesture over (a scroll): no click follows, so nothing to swallow.
        if (event.pointerType !== "mouse") {
          holdFired.current = false;
          endPreview();
        }
      },
      // A held finger would otherwise raise the phone's own long-press menu.
      onContextMenu: (event: MouseEvent<HTMLDivElement>) => {
        if (holdFired.current || previewTimer.current !== undefined) event.preventDefault();
      },
    };
  }

  // A new list (a folder opened from under the pointer) unmounts the row without a
  // `pointerleave`, so the preview is ended here instead; and on unmount.
  useEffect(() => {
    if (viewportRef.current) viewportRef.current.scrollTop = 0;
    endPreview();
  }, [items, endPreview]);
  useEffect(() => () => window.clearTimeout(previewTimer.current), []);

  const first = Math.max(0, Math.floor(scrollTop / rowHeight) - OVERSCAN);
  const last = Math.min(items.length, Math.ceil((scrollTop + viewportHeight) / rowHeight) + OVERSCAN);

  const scrollIntoView = useCallback(
    (index: number) => {
      const viewport = viewportRef.current;
      if (!viewport) return;
      const top = index * rowHeight;
      if (top < viewport.scrollTop) viewport.scrollTop = top;
      else if (top + rowHeight > viewport.scrollTop + viewport.clientHeight) viewport.scrollTop = top + rowHeight - viewport.clientHeight;
    },
    [rowHeight],
  );

  function rangeIds(from: number, to: number): Set<string> {
    const [low, high] = from < to ? [from, to] : [to, from];
    return new Set(items.slice(low, high + 1).map((item) => item.id));
  }

  function toggle(id: string) {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onSelectionChange(next);
  }

  function handleRowClick(event: MouseEvent, index: number) {
    if (consumeHold()) return;
    const item = items[index];
    if (isCompact && !showCheckboxes) {
      // A phone without tick boxes: a tap opens, like the folder picker.
      onOpen(item);
      return;
    }
    if (event.shiftKey && anchor >= 0) {
      onSelectionChange(rangeIds(anchor, index));
    } else if (event.ctrlKey || event.metaKey || isCompact) {
      // On a phone a tap toggles: there is no Ctrl key, and replacing the selection on
      // every tap would make picking several items impossible.
      toggle(item.id);
      setAnchor(index);
    } else {
      onSelectionChange(new Set([item.id]));
      setAnchor(index);
    }
    setCursor(index);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (items.length === 0) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = Math.min(items.length - 1, Math.max(0, cursor + (event.key === "ArrowDown" ? 1 : -1)));
      setCursor(next);
      scrollIntoView(next);
      if (event.shiftKey) {
        const from = anchor >= 0 ? anchor : next;
        setAnchor(from);
        onSelectionChange(rangeIds(from, next));
      } else {
        setAnchor(next);
        onSelectionChange(new Set([items[next].id]));
      }
    } else if (event.key === "Enter" && cursor >= 0) {
      event.preventDefault();
      onOpen(items[cursor]);
    } else if (event.key === " " && cursor >= 0) {
      event.preventDefault();
      toggle(items[cursor].id);
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a") {
      event.preventDefault();
      onSelectionChange(new Set(items.map((item) => item.id)));
    }
  }

  const allSelected = items.length > 0 && items.every((item) => selectedIds.has(item.id));

  function header(key: VirtualFileListSortKey, label: string, extra = "") {
    const active = sortKey === key;
    return (
      <button
        type="button"
        onClick={() => onSortChange(key)}
        aria-label={active ? `${label}, sorted ${sortAscending ? "ascending" : "descending"}` : `Sort by ${label}`}
        className={`truncate text-left uppercase tracking-wider hover:text-ink ${active ? "text-brass" : ""} ${extra}`}
      >
        {label}
        {active ? (sortAscending ? " ▲" : " ▼") : ""}
      </button>
    );
  }

  return (
    <div className={`flex min-h-0 flex-col rounded-lg border border-line bg-paper-raised ${className}`}>
      <div className={`grid ${COLUMNS} items-center gap-2 border-b border-line px-3 py-2 text-xs text-muted`}>
        {showCheckboxes && (
          <input
            type="checkbox"
            aria-label={allSelected ? "Untick all" : "Tick all shown"}
            checked={allSelected}
            onChange={() => onSelectionChange(allSelected ? new Set() : new Set(items.map((item) => item.id)))}
            className="h-4 w-4 accent-brass"
          />
        )}
        {header("name", "Name")}
        {header("size", "Size", "text-right")}
        {header("modified", "Modified", "max-lg:hidden")}
        {header("type", "Type", "max-lg:hidden")}
      </div>

      <div
        ref={viewportRef}
        role="listbox"
        aria-label={ariaLabel}
        aria-multiselectable="true"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onScroll={(event) => {
          setScrollTop(event.currentTarget.scrollTop);
          // The row moved out from under the preview; a no-op when none is showing.
          endPreview();
        }}
        className="relative h-[65vh] overflow-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass max-lg:h-[60vh]"
      >
        {items.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted">{emptyText}</div>
        ) : (
          <div className="relative" style={{ height: items.length * rowHeight }}>
            {items.slice(first, last).map((item, offset) => {
              const index = first + offset;
              const selected = selectedIds.has(item.id);
              return (
                <div
                  key={item.id}
                  role="option"
                  aria-selected={selected}
                  onClick={(event) => handleRowClick(event, index)}
                  onDoubleClick={() => onOpen(item)}
                  {...previewHandlers(item)}
                  style={{ top: index * rowHeight, height: rowHeight }}
                  className={`absolute inset-x-0 grid ${COLUMNS} cursor-default select-none items-center ${onItemPreview ? "[-webkit-touch-callout:none]" : ""} gap-2 border-b border-line/50 px-3 text-sm ${
                    selected ? "bg-brass-soft" : "hover:bg-paper"
                  } ${index === cursor ? "ring-1 ring-inset ring-brass/60" : ""} ${item.muted ? "opacity-60" : ""}`}
                >
                  {showCheckboxes && (
                    <input
                      type="checkbox"
                      aria-label={`Tick ${item.name}`}
                      checked={selected}
                      onClick={(event) => event.stopPropagation()}
                      // A fast double tick must not also open the row.
                      onDoubleClick={(event) => event.stopPropagation()}
                      onChange={() => {
                        toggle(item.id);
                        setAnchor(index);
                      }}
                      className="h-4 w-4 accent-brass max-lg:h-5 max-lg:w-5"
                    />
                  )}
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="flex shrink-0 text-muted" aria-hidden="true">
                      {item.icon}
                    </span>
                    <span
                      className={`truncate text-ink ${isCompact ? "underline-offset-2 active:underline" : ""}`}
                      title={item.name}
                      onClick={
                        isCompact && showCheckboxes
                          ? (event) => {
                              event.stopPropagation();
                              if (consumeHold()) return;
                              onOpen(item);
                            }
                          : undefined
                      }
                    >
                      <Highlighted name={item.name} words={highlight} />
                    </span>
                  </span>
                  <span className="text-right text-xs tabular-nums text-muted">{item.sizeLabel}</span>
                  <span className="truncate text-xs text-muted max-lg:hidden">{item.modifiedLabel}</span>
                  <span className="truncate text-xs text-muted max-lg:hidden">{item.typeLabel}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
