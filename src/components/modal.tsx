"use client";

// Reusable modal shell: the dimmed overlay, the centred panel, a title, and the
// keyboard/focus behaviour every dialog needs. Promoted from three hand-rolled
// overlays that each had to re-solve Escape-to-close and focus handling (the
// DataGrid "Show SQL" dialog, the DataGrid record view, and the Expense
// bulk-edit dialog) — see components.md before hand-rolling a fourth.
//
// Pure presentation: it owns no open/closed state. The caller decides whether to
// render it at all and supplies `onClose`; the body and the footer actions are
// children.

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";

import { useIsCompact } from "@/components/viewport-context";
import { useBodyScrollLock } from "@/components/body-scroll-lock";

type Size = "sm" | "md" | "lg" | "full" | "window" | "sheet";

/**
 * How much of a dragged panel must stay on screen, in pixels.
 *
 * A window dragged fully past an edge can't be dragged back — the handle goes
 * with it — so the header is always kept reachable. Horizontally that's a strip
 * wide enough to grab; vertically the header's own height, and never above the
 * top edge at all.
 */
const KEEP_VISIBLE_X = 140;
const KEEP_VISIBLE_Y = 52;

export interface ModalProps {
  /** Heading text, announced as the dialog's accessible name. */
  title: string;
  /**
   * Optional glyph shown left of the title, for a dialog that *is* a place — the
   * Arcade's game boards badge themselves with the game's icon.
   *
   * Deliberately separate from `title`, which stays a `string` because it is the
   * dialog's accessible name via `aria-labelledby`. Letting a caller pass a node there
   * would have put the icon's markup inside the accessible name instead of beside it.
   */
  titleIcon?: ReactNode;
  /** Optional sub-heading under the title — context, not actions. */
  description?: ReactNode;
  /**
   * Optional control in the header, sitting between the title block and the
   * `_ ▢ ✕` window chrome — for an affordance that acts on *this dialog* rather
   * than confirming it (the Arcade's Bridge board carries a "Rules" button here).
   *
   * Deliberately not `footer`: a `size="full"` game renders no footer at all, and
   * growing one back for a single button would return the row of chrome under the
   * board that full-bleed exists to drop. Keep it to one or two small controls —
   * this is a title bar, not a toolbar, and it shares its row with the chrome.
   */
  titleAction?: ReactNode;
  /**
   * Optional replacement for the whole title block (title, icon and description),
   * for a dialog whose header *is* the content — the Ticker Viewer's symbol, name
   * and price. It fills the header row up to the window chrome, which stays.
   *
   * `title` is still required and still the accessible name: it renders as a
   * visually hidden heading, so `aria-labelledby` keeps working. `titleIcon` and
   * `description` are ignored when this is set. Use it sparingly — a dialog that
   * only needs a sub-heading wants `description`, not this.
   */
  header?: ReactNode;
  /** The dialog body. */
  children: ReactNode;
  /**
   * Buttons for the bottom-right action bar (Cancel / Save …). Rendered in a
   * row, so pass `Button`s in the order they should read.
   */
  footer?: ReactNode;
  /**
   * Called on Escape, on an overlay click, and from the close button. The caller
   * stops rendering the modal — this component never closes itself.
   */
  onClose: () => void;
  /**
   * Panel size. Defaults to "md".
   *
   * `"window"` is the floating variant: **sized to its content** (capped at 56rem
   * wide and 85vh tall), draggable by its header, with a maximize button that swaps
   * it to the full-bleed treatment and back. Still a dialog — the overlay, Escape,
   * the focus trap and the scroll lock all behave exactly as they do at every other
   * size, unless `isNonModal` lifts them.
   *
   * `"sheet"` is a **bottom sheet on compact**: full width, anchored to the bottom
   * edge, top corners rounded, at most 85vh tall. On full it is exactly `"md"` — a
   * centred dialog — because a panel glued to the bottom of a 27" monitor is
   * nowhere near the pointer. For a phone form that opens a group of fields over
   * the page (the phone entry form's Details chips).
   */
  size?: Size;
  /**
   * Set while an action is in flight to suppress the casual dismissals
   * (Escape, overlay click, the ✕) so a half-finished write can't be orphaned.
   * The footer's own buttons stay the caller's responsibility.
   */
  isBusy?: boolean;
  /**
   * Set to `false` so a click on the dimmed overlay does nothing. For a dialog
   * holding a lot of unsaved input (Journal's bulk overwrite), where one stray
   * click outside the panel would throw all of it away. Escape and the ✕ still
   * close it. Defaults to `true`.
   */
  closeOnOverlayClick?: boolean;
  /**
   * When supplied, the header grows a `_` button left of maximize, giving the
   * window-chrome trio `_ ▢ ✕`. For a dialog that shrinks to a puck rather than
   * closing — see [`FloatingWindow`](components.md#floatinglayer).
   *
   * Optional because minimizing is meaningless for most dialogs: a confirmation
   * you can park is one you can lose. A modal without it keeps exactly the header
   * it has today.
   */
  onMinimize?: () => void;
  /**
   * Drops the dimmed overlay, so the page behind stays visible *and* usable.
   *
   * For the floating layer only. A floating clock is not a dialog you answer and
   * dismiss — it sits over your work while you keep working, so scrimming the page
   * and trapping focus would make it a modal interruption instead of an accessory.
   * With this set the scroll lock and the focus trap are lifted too, and the panel
   * is announced as a non-modal dialog. Escape and the ✕ still close it.
   */
  isNonModal?: boolean;
  /** Caller-supplied classes for the panel, merged last so they win. */
  className?: string;
}

// Width/height per size. These carry the whole box, rather than sharing a
// `w-full` on the panel — two competing width utilities in one class string
// resolve by stylesheet order, not by the order they're written, which is not
// something to leave to chance.
const sizeClasses: Record<Size, string> = {
  sm: "max-h-full w-full max-w-md",
  md: "max-h-full w-full max-w-2xl",
  lg: "max-h-full w-full max-w-4xl",
  // Edge to edge: no width cap, no rounding, and the overlay drops its gutter
  // below so nothing of the page shows around it. Still a dialog — Escape, the
  // ✕ and the focus trap all behave the same, so it returns you to the screen
  // underneath rather than being a route you have to navigate back from.
  full: "h-full max-h-full w-full max-w-none rounded-none",
  // A floating window **sizes to its content**, capped so it can never outgrow the
  // viewport. Deliberately not `h-[80vh] w-[80vw]`, which is what it used to be: a
  // fixed 80% box left a clock with four lines of content sitting in an acre of empty
  // panel, because nothing about the content could shrink it. The cap is what a
  // *reading* surface wants and the floor stops a one-word window collapsing to its
  // title bar; between the two, the content decides.
  //
  // A caller that genuinely wants a different shape still passes `className` — it is
  // merged last, so `lg:w-[22rem]` wins over this.
  window: "h-auto max-h-[85vh] w-auto min-w-[20rem] max-w-[min(56rem,92vw)]",
  // Compact only (full resolves "sheet" to "md" before this table is read). The
  // bottom padding clears the home indicator on an installed PWA.
  sheet: "max-h-[85vh] w-full max-w-none rounded-b-none pb-[env(safe-area-inset-bottom)]",
};

/** Elements that can hold focus inside the panel, for the focus trap. */
const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Every modal panel currently mounted, oldest first.
 *
 * A module-level stack for the same reason `body-scroll-lock.ts` keeps a
 * module-level count: dialogs nest. `JournalEntriesGrid` brings seven dialogs of
 * its own, so any screen that renders it inside a `Modal` — the Calendar's
 * Today in history dialog is the first — has two panels up at once.
 *
 * Without this, **every** open dialog closed on one Escape. The handler below is
 * registered on `document` in the capture phase, and `stopPropagation` does not
 * stop other listeners on that same node, so pressing Escape in a nested bulk
 * edit closed the bulk edit *and* the dialog hosting it. Only the panel on top
 * answers the key now, and only it traps Tab.
 *
 * Membership is by identity, not position: when a dialog and a dialog inside it
 * unmount together React runs the **outer** cleanup first, so a `pop()` would
 * remove the wrong token.
 */
const MODAL_STACK: symbol[] = [];

export function Modal({
  title,
  titleIcon,
  description,
  titleAction,
  header,
  children,
  footer,
  onClose,
  size = "md",
  isBusy = false,
  closeOnOverlayClick = true,
  onMinimize,
  isNonModal = false,
  className = "",
}: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  // Whether the current press began on the overlay itself. A `click` fires on the
  // nearest common ancestor of the press and the release, so a text-selection drag
  // that starts in an input and is released over the scrim delivers a click whose
  // target *is* the overlay — `target === currentTarget` alone can't tell that apart
  // from a real scrim click. Only a press that also started on the scrim dismisses.
  const pressStartedOnOverlay = useRef(false);
  const titleId = useId();
  const descriptionId = useId();

  // Both reset every time the dialog mounts: the host keys the viewer by ticker,
  // and a window that reopened where you last shoved it — possibly maximized —
  // would be a surprise rather than a convenience.
  const [isMaximized, setIsMaximized] = useState(false);
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  const isFloating = size === "window";
  // Every dialog is draggable, not just the floating variant — the drag was
  // already built here and gated to `window` for no reason that survived use.
  // Two exceptions, both because there is nowhere to drag *to*:
  //   - `full` (and a maximized window) fills the viewport edge to edge.
  //   - compact, below 1024px, where a panel is near enough full-width that the
  //     clamp bites immediately, and `touch-none` on the header would eat the
  //     scroll a phone reader expects. This is the component fork design.md
  //     sanctions: a restyle can't remove a drag.
  const isCompact = useIsCompact();
  const isDraggable = size !== "full" && !isMaximized && !isCompact;
  // A maximized floating window *is* the full-bleed treatment, reusing it rather
  // than approximating it.
  // A sheet is a compact shape; on full it is the ordinary centred dialog.
  const effectiveSize: Size =
    isFloating && isMaximized ? "full" : size === "sheet" && !isCompact ? "md" : size;
  const isSheet = effectiveSize === "sheet";

  /**
   * Where the panel would sit with no offset, plus the pointer's grab point.
   * Captured once per drag: reading the rect mid-drag would compound the
   * transform that's already applied.
   */
  const drag = useRef<{
    pointerId: number;
    pointerX: number;
    pointerY: number;
    originX: number;
    originY: number;
    baseLeft: number;
    baseTop: number;
    width: number;
    height: number;
  } | null>(null);

  const clamp = useCallback(
    (x: number, y: number, base: { baseLeft: number; baseTop: number; width: number; height: number }) => ({
      x: Math.min(
        Math.max(x, -(base.baseLeft + base.width - KEEP_VISIBLE_X)),
        window.innerWidth - KEEP_VISIBLE_X - base.baseLeft,
      ),
      // Never above the viewport top — the header is the only handle, so losing
      // it upward is unrecoverable in a way losing the bottom edge is not.
      y: Math.min(
        Math.max(y, -base.baseTop),
        window.innerHeight - KEEP_VISIBLE_Y - base.baseTop,
      ),
    }),
    [],
  );

  function handleDragStart(event: React.PointerEvent<HTMLDivElement>) {
    if (!isDraggable) return;
    // The header carries the close and maximize buttons; a press on either is a
    // click, not the start of a drag.
    if ((event.target as HTMLElement).closest("button, a, input, select, textarea")) return;

    const rect = panelRef.current?.getBoundingClientRect();
    if (!rect) return;

    drag.current = {
      pointerId: event.pointerId,
      pointerX: event.clientX,
      pointerY: event.clientY,
      originX: offset.x,
      originY: offset.y,
      baseLeft: rect.left - offset.x,
      baseTop: rect.top - offset.y,
      width: rect.width,
      height: rect.height,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleDragMove(event: React.PointerEvent<HTMLDivElement>) {
    const state = drag.current;
    if (!state || state.pointerId !== event.pointerId) return;

    setOffset(
      clamp(
        state.originX + (event.clientX - state.pointerX),
        state.originY + (event.clientY - state.pointerY),
        state,
      ),
    );
  }

  function handleDragEnd(event: React.PointerEvent<HTMLDivElement>) {
    if (drag.current?.pointerId !== event.pointerId) return;
    drag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  // A window parked near an edge can end up off-screen when the viewport shrinks.
  // Re-centring is blunt but always recoverable, which clamping to a rect that
  // may itself have changed size is not.
  useEffect(() => {
    // Not `isDraggable`: a panel dragged aside and *then* maximized still holds
    // a stale offset, and crossing into compact mid-session must drop it too.
    if (size === "full") return;
    function recentre() {
      setOffset({ x: 0, y: 0 });
    }
    window.addEventListener("resize", recentre);
    return () => window.removeEventListener("resize", recentre);
  }, [size]);

  /**
   * This panel's identity in `MODAL_STACK`. A `Symbol` in a ref rather than
   * `useId`: the push and the pop match on identity, and it has to survive every
   * re-render while never colliding with another panel's.
   */
  const stackToken = useRef<symbol | undefined>(undefined);
  if (stackToken.current === undefined) stackToken.current = Symbol("modal");

  // Joins the stack while mounted. `isNonModal` panels stay out of it: a
  // floating accessory is not a dialog you answer, so it must not out-rank a
  // real dialog opened over it.
  useEffect(() => {
    if (isNonModal) return;
    const token = stackToken.current as symbol;
    MODAL_STACK.push(token);
    return () => {
      const at = MODAL_STACK.lastIndexOf(token);
      if (at !== -1) MODAL_STACK.splice(at, 1);
    };
  }, [isNonModal]);

  /**
   * Whether this panel is the one a key press belongs to.
   *
   * Read at event time, not at mount, because the panel above may have opened
   * since. A non-modal accessory answers only when no dialog is up at all —
   * Escape over a dialog belongs to the dialog.
   */
  const isTopmost = useCallback(
    () =>
      isNonModal
        ? MODAL_STACK.length === 0
        : MODAL_STACK[MODAL_STACK.length - 1] === stackToken.current,
    [isNonModal],
  );

  // Move focus into the panel on open and put it back where it was on close —
  // without this, dismissing a dialog drops the caret at the top of the page.
  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const firstFocusable = panelRef.current?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
    (firstFocusable ?? panelRef.current)?.focus();
    return () => previouslyFocused?.focus?.();
  }, []);

  // Escape closes; Tab cycles within the panel rather than escaping to the page
  // behind, which is still fully rendered underneath.
  //
  // Only the panel on top of MODAL_STACK acts. Every mounted dialog listens on
  // the same node in the same phase, so without that check one Escape closed the
  // lot — see the note on MODAL_STACK. It also means a busy panel swallows the
  // key rather than letting the dialog underneath close while a write is in
  // flight.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (!isTopmost()) return;
      if (event.key === "Escape" && !isBusy) {
        event.stopPropagation();
        onClose();
        return;
      }
      // A non-modal panel does not trap Tab: the page behind is still usable, so
      // holding focus inside would strand a keyboard reader in a clock they can't
      // tab out of.
      if (event.key !== "Tab" || isNonModal) return;

      const focusable = [...(panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ?? [])];
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown, true);
    return () => document.removeEventListener("keydown", handleKeyDown, true);
  }, [onClose, isBusy, isNonModal, isTopmost]);

  // The page behind must not scroll while a modal is up, or the overlay slides
  // off the viewport on a short screen. A non-modal panel has no overlay and the
  // page behind is meant to stay usable, so it leaves the scroll alone.
  // Shared and counted (see body-scroll-lock.ts), so stacked dialogs closing in
  // any order can't leave the page stuck without a scrollbar.
  useBodyScrollLock(!isNonModal);

  return (
    <div
      // `modal-layer` is the hook globals.css uses on compact to start the
      // overlay below the shell's top bar and end it above the bottom bar.
      className={`modal-layer fixed inset-0 z-50 flex justify-center ${
        // A sheet sits on the bottom edge; everything else is centred.
        isSheet ? "items-end" : "items-center"
      } ${
        // No scrim and no pointer capture when non-modal: the container still spans
        // the viewport so the panel can be centred, but clicks fall through to the
        // page, which stays usable. The panel itself takes pointer events back.
        isNonModal ? "pointer-events-none" : "bg-black/60"
      } ${effectiveSize === "full" || isSheet ? "p-0" : "p-4"}`}
      // A click that starts inside the panel and ends on the overlay (a drag off
      // a text selection) shouldn't dismiss. The browser targets that click at the
      // overlay (the common ancestor), so the press start is recorded here and both
      // ends have to be on the overlay itself.
      onPointerDown={(event) => {
        pressStartedOnOverlay.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        const startedOnOverlay = pressStartedOnOverlay.current;
        pressStartedOnOverlay.current = false;
        // A non-modal panel has no overlay to click, so there is nothing to dismiss
        // on: the reader is expected to keep using the page behind it.
        if (isNonModal || !closeOnOverlayClick) return;
        if (startedOnOverlay && event.target === event.currentTarget && !isBusy) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal={isNonModal ? undefined : "true"}
        aria-labelledby={titleId}
        // A custom `header` drops the description element, so pointing at it
        // would name an id that doesn't exist.
        aria-describedby={description && !header ? descriptionId : undefined}
        tabIndex={-1}
        // The offset is a transform rather than left/top so dragging never
        // triggers layout — the panel holds tables and a chart, and reflowing
        // those on every pointer move would crawl.
        style={
          isDraggable && (offset.x !== 0 || offset.y !== 0)
            ? { transform: `translate(${offset.x}px, ${offset.y}px)` }
            : undefined
        }
        className={`flex ${sizeClasses[effectiveSize]} flex-col overflow-hidden rounded-xl border border-line bg-paper-raised focus-visible:outline-none ${
          // The window frame: a slightly thicker edge and a deeper cast, so a
          // panel you can pick up looks like one. Decoration only — the geometry
          // above is untouched, so this can't shift the layout.
          //
          // Full-bleed is the one size that doesn't take it: it has no rounding
          // and no gutter, so a frame would draw a ring hard against the viewport
          // edge, and there is nothing behind it to lift away from.
          effectiveSize === "full" ? "" : isNonModal ? "dialog-frame-floating" : "dialog-frame"
        } ${
          // The panel takes pointer events back from the see-through container.
          isNonModal ? "pointer-events-auto" : ""
        } ${className}`}
      >
        <div
          onPointerDown={handleDragStart}
          onPointerMove={handleDragMove}
          onPointerUp={handleDragEnd}
          onPointerCancel={handleDragEnd}
          className={`flex items-start justify-between gap-3 border-b border-line px-4 py-3 ${
            isDraggable
              ? // `touch-none` stops a drag from scrolling the page on a
                // touchscreen; `select-none` stops it selecting the title text.
                "cursor-grab touch-none select-none active:cursor-grabbing"
              : ""
          }`}
        >
          {header ? (
            <div className="min-w-0 flex-1">
              <h3 id={titleId} className="sr-only">
                {title}
              </h3>
              {header}
            </div>
          ) : (
            <div>
              <h3 id={titleId} className="flex items-center gap-2 font-display text-lg text-ink">
                {titleIcon}
                {title}
              </h3>
              {description && (
                <p id={descriptionId} className="mt-1 text-sm text-muted">
                  {description}
                </p>
              )}
            </div>
          )}
          <div className="flex shrink-0 items-center gap-1">
            {/* Left of the chrome, with a gap after it: an action that belongs to the
                dialog's content should not read as a fourth window button. */}
            {titleAction && <div className="mr-2 flex items-center gap-2">{titleAction}</div>}
            {/* Window-chrome order, `_ ▢ ✕`, matching MusicPlayerBar's two buttons
                and every desktop window the reader has ever used. Minimize first
                because it is the least destructive of the three. */}
            {onMinimize && (
              <button
                type="button"
                onClick={onMinimize}
                aria-label="Minimize"
                title="Minimize"
                className="rounded-md p-1 text-muted transition-colors hover:bg-brass-soft hover:text-brass-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  className="h-4 w-4"
                  aria-hidden="true"
                >
                  {/* A low underscore, the universal minimize mark. */}
                  <path d="M6 18h12" />
                </svg>
              </button>
            )}
            {isFloating && (
              <button
                type="button"
                onClick={() => {
                  // Dropping the offset matters: a maximized panel fills the
                  // viewport, so a leftover translate would push it off-screen.
                  setOffset({ x: 0, y: 0 });
                  setIsMaximized((maximized) => !maximized);
                }}
                aria-pressed={isMaximized}
                aria-label={isMaximized ? "Restore down" : "Maximize"}
                title={isMaximized ? "Restore down" : "Maximize"}
                className="rounded-md p-1 text-muted transition-colors hover:bg-brass-soft hover:text-brass-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
              >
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
                  {isMaximized ? (
                    // Arrows pointing in — "make this smaller again".
                    <path d="M10 4v6H4M14 20v-6h6M10 10L3 3M14 14l7 7" />
                  ) : (
                    <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
                  )}
                </svg>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              disabled={isBusy}
              aria-label="Close"
              title="Close"
              className="rounded-md p-1 text-muted transition-colors hover:bg-brass-soft hover:text-brass-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass disabled:opacity-40"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                className="h-4 w-4"
                aria-hidden="true"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
        </div>

        {/* Only the body scrolls, so the title and the actions stay reachable
            however long the content is. */}
        <div className="flex-1 overflow-auto px-4 py-4">{children}</div>

        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-4 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
