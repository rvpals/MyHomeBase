"use client";

// OnePageUiTab (1PAGE_UI_TAB): the tab strip of a one-page screen.
//
// A small blue dot that goes back to the application home screen, then the screen's
// tabs drawn as raised buttons (opaque, bordered, lifted, so a background texture never
// shows through one). On desktop a tab can be dragged sideways to a new place; on a
// phone a sideways swipe scrolls the strip instead, so there is no dragging there.
//
// Pure presentation (components.md, `_component-template.tsx`): the caller owns the
// tab list, decides which tab is active, and applies a close or a move. This file
// only draws the list and raises `onClose` / `onMove`. `ModuleTabBar` is the wrapper
// every one-screen module uses; its list rules live in `@/lib/module-tabs`.
//
// Styles are the `.one-page-ui-tab*` classes in globals.css.

import Link from "next/link";
import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { useIsCompact } from "./viewport-context";

export interface OnePageUiTabItem {
  /** Unique within the strip. Also the React key. */
  key: string;
  label: string;
  /** Where the tab goes. Tabs are links: a one-page screen's tabs are routes. */
  href: string;
  /** Drawn before the label, at the size the caller gives it. */
  icon?: ReactNode;
  /** Tooltip. Defaults to the label. */
  title?: string;
  /** The screen's home tab: no ✕, can't be dragged, and nothing can go in front of it. */
  pinned?: boolean;
}

export interface OnePageUiTabProps {
  tabs: OnePageUiTabItem[];
  activeKey: string;
  /** The application home screen: where the blue dot goes. */
  homeHref: string;
  /** Close a tab (its ✕, or a middle-click). Omit and tabs have no ✕. */
  onClose?: (key: string) => void;
  /**
   * Move a tab so it ends up at `toIndex` in the list (desktop drag). Omit and tabs
   * can't be dragged. The caller applies it; `moveTab` in `@/lib/module-tabs` is the
   * rule the one-screen modules use.
   */
  onMove?: (key: string, toIndex: number) => void;
  /** Names the strip for screen readers. */
  ariaLabel?: string;
  /** Caller-supplied classes on the row, merged last. */
  className?: string;
}

/** How far the pointer must travel before a press becomes a drag, in px. */
const DRAG_THRESHOLD = 5;
/** The gap between tabs (`gap-1.5`), so a dragged tab's neighbours shift by its width plus this. */
const TAB_GAP = 6;
/** How close to the strip's edge the pointer must be to scroll it while dragging, and by how much. */
const EDGE_ZONE = 32;
const EDGE_STEP = 12;

interface DragState {
  key: string;
  from: number;
  pointerId: number;
  /** Where the press started, in the strip's content coordinates. */
  startX: number;
  /** The pointer's travel so far, in content coordinates. */
  dx: number;
  dragging: boolean;
  /** Measured when the press started: each tab's centre and the dragged tab's width. */
  centres: number[];
  width: number;
  to: number;
}

const closeIcon = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    className="h-3.5 w-3.5"
    aria-hidden
  >
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

function sameKeys(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((key, index) => key === right[index]);
}

/** Where the dragged tab lands: past every other tab whose centre it has crossed. */
function dropIndex(drag: DragState): number {
  const centre = drag.centres[drag.from] + drag.dx;
  let to = 0;
  drag.centres.forEach((other, index) => {
    if (index !== drag.from && other < centre) to += 1;
  });
  return Math.max(1, to);
}

export function OnePageUiTab({
  tabs,
  activeKey,
  homeHref,
  onClose,
  onMove,
  ariaLabel = "Open screens",
  className = "",
}: OnePageUiTabProps) {
  const isCompact = useIsCompact();
  const stripRef = useRef<HTMLElement>(null);
  const activeRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef(new Map<string, HTMLDivElement>());
  const suppressClick = useRef(false);
  const [drag, setDrag] = useState<DragState | null>(null);

  // The tabs already there when the strip mounted. A screen change remounts the strip;
  // without this every tab would replay its arrival animation on every click. Only a
  // tab opened since mount animates (`data-new`).
  const [mountedKeys] = useState(() => new Set(tabs.map((tab) => tab.key)));

  // The order the reader just dropped, shown until the caller's list catches up: the
  // caller may apply the move a render later (a storage write), and the strip must not
  // flash back to the old order in between. Dropped once the props agree, or once a tab
  // is opened or closed (the props are the truth again).
  const propKeys = tabs.map((tab) => tab.key);
  const [dropped, setDropped] = useState<string[] | null>(null);
  if (dropped && (sameKeys(dropped, propKeys) || !sameKeys([...dropped].sort(), [...propKeys].sort()))) {
    setDropped(null);
  }
  const ordered = dropped
    ? dropped.map((key) => tabs.find((tab) => tab.key === key)!)
    : tabs;

  // Keep the active tab in view when the strip scrolls sideways (a phone, many tabs).
  // The strip's own scrollLeft, not `scrollIntoView`, which would also scroll the PAGE
  // up to the bar. The strip is `position: relative`, so offsetLeft is measured from it.
  useEffect(() => {
    const tab = activeRef.current;
    const strip = stripRef.current;
    if (!tab || !strip) return;
    const left = tab.offsetLeft;
    const right = left + tab.offsetWidth;
    if (left < strip.scrollLeft) strip.scrollLeft = left;
    else if (right > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = right - strip.clientWidth;
  }, [activeKey]);

  const canDrag = !isCompact && onMove !== undefined;

  /** The pointer's x in the strip's content coordinates (survives the strip scrolling). */
  function contentX(clientX: number): number {
    const strip = stripRef.current;
    if (!strip) return clientX;
    return clientX - strip.getBoundingClientRect().left + strip.scrollLeft;
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>, item: OnePageUiTabItem, index: number) {
    suppressClick.current = false;
    // Mouse and pen only: on a touch screen a sideways swipe is the strip's scroll.
    if (!canDrag || item.pinned || event.button !== 0 || event.pointerType === "touch") return;
    if ((event.target as Element).closest("button")) return; // the ✕
    const centres = ordered.map((tab) => {
      const element = tabRefs.current.get(tab.key);
      return element ? element.offsetLeft + element.offsetWidth / 2 : 0;
    });
    const width = tabRefs.current.get(item.key)?.offsetWidth ?? 0;
    setDrag({
      key: item.key,
      from: index,
      pointerId: event.pointerId,
      startX: contentX(event.clientX),
      dx: 0,
      dragging: false,
      centres,
      width,
      to: index,
    });
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const strip = stripRef.current;
    // Near an edge, scroll the strip so a tab can be dragged past what's in view. Only
    // while the pointer moves: the simple version, no timer.
    if (drag.dragging && strip) {
      const rect = strip.getBoundingClientRect();
      if (event.clientX < rect.left + EDGE_ZONE) strip.scrollLeft -= EDGE_STEP;
      else if (event.clientX > rect.right - EDGE_ZONE) strip.scrollLeft += EDGE_STEP;
    }
    const dx = contentX(event.clientX) - drag.startX;
    const dragging = drag.dragging || Math.abs(dx) >= DRAG_THRESHOLD;
    // Captured only once it IS a drag: capturing on press would retarget the click,
    // and a plain click must still follow the tab's link.
    if (dragging && !drag.dragging) event.currentTarget.setPointerCapture(event.pointerId);
    const next = { ...drag, dx, dragging };
    setDrag({ ...next, to: dragging ? dropIndex(next) : drag.from });
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (drag.dragging) {
      // The click that follows a drag must not open the tab.
      suppressClick.current = true;
      if (drag.to !== drag.from) {
        const keys = ordered.map((tab) => tab.key);
        const [moving] = keys.splice(drag.from, 1);
        keys.splice(drag.to, 0, moving);
        setDropped(keys);
        onMove?.(drag.key, drag.to);
      }
    }
    setDrag(null);
  }

  function onPointerCancel() {
    setDrag(null);
  }

  /** How far a tab is shifted while another is dragged, in px. */
  function shiftFor(index: number): number {
    if (!drag?.dragging) return 0;
    if (index === drag.from) return drag.dx;
    const room = drag.width + TAB_GAP;
    if (drag.from < drag.to && index > drag.from && index <= drag.to) return -room;
    if (drag.to < drag.from && index >= drag.to && index < drag.from) return room;
    return 0;
  }

  return (
    // The dot sits OUTSIDE the scrolling strip, so on a phone it stays put while the
    // tabs scroll sideways under it. A link, not a tab: it leaves the screen, so it
    // stays out of the tablist.
    <div className={`one-page-ui-tab-row ${className}`}>
      <Link
        href={homeHref}
        aria-label="Home"
        title="Home: back to the application home screen"
        className="one-page-ui-tab-home focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
      >
        <span className="one-page-ui-tab-home-dot" aria-hidden />
      </Link>
      <nav
        ref={stripRef}
        aria-label={ariaLabel}
        className="one-page-ui-tab-strip"
        data-dragging={drag?.dragging ? "" : undefined}
      >
        <div role="tablist" className="flex items-center gap-1.5">
          {ordered.map((item, index) => {
            const active = item.key === activeKey;
            const closable = !item.pinned && onClose !== undefined;
            const shift = shiftFor(index);
            const isDragged = drag?.dragging === true && drag.key === item.key;

            // Middle-click closes, as in a browser. preventDefault stops the link
            // opening in a new browser tab instead.
            const onAuxClick = (event: MouseEvent) => {
              if (event.button !== 1 || !closable) return;
              event.preventDefault();
              onClose?.(item.key);
            };

            return (
              <div
                key={item.key}
                ref={(element) => {
                  if (element) tabRefs.current.set(item.key, element);
                  else tabRefs.current.delete(item.key);
                  if (active) activeRef.current = element;
                }}
                className="one-page-ui-tab card-raised card-raised-hover"
                data-active={active ? "" : undefined}
                data-pinned={item.pinned ? "" : undefined}
                data-new={mountedKeys.has(item.key) ? undefined : ""}
                data-draggable={canDrag && !item.pinned ? "" : undefined}
                data-lifted={isDragged ? "" : undefined}
                style={shift === 0 ? undefined : { transform: `translateX(${shift}px)` }}
                onAuxClick={onAuxClick}
                onPointerDown={(event) => onPointerDown(event, item, index)}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerCancel}
                // The browser's own drag of a link or an icon image would take the
                // pointer away mid-drag (pointercancel).
                onDragStart={(event) => event.preventDefault()}
                onClickCapture={(event) => {
                  if (!suppressClick.current) return;
                  suppressClick.current = false;
                  event.preventDefault();
                  event.stopPropagation();
                }}
              >
                <Link
                  href={item.href}
                  role="tab"
                  aria-selected={active}
                  draggable={false}
                  title={item.title ?? item.label}
                  className="one-page-ui-tab-link focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
                >
                  {item.icon && <span className="one-page-ui-tab-icon">{item.icon}</span>}
                  <span className="truncate">{item.label}</span>
                </Link>
                {closable && (
                  <button
                    type="button"
                    onClick={() => onClose?.(item.key)}
                    aria-label={`Close ${item.label}`}
                    title={`Close ${item.label}`}
                    className="one-page-ui-tab-close focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
                  >
                    {closeIcon}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
