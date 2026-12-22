"use client";

// A hint parked next to a feature: a small glossy green dot whose text pops up
// while the pointer rests on it and disappears the moment the pointer leaves.
// The hover twin of `Comments` — same props, same place beside a heading — for
// text short enough to read at a glance, where a dialog to close would be more
// ceremony than the hint deserves.
//
// Three ways in, because hover alone excludes two kinds of reader:
//   mouse     enter opens, leave closes. Leaving the dot closes it even when the
//             pointer moves onto the bubble — the bubble ignores the pointer.
//   keyboard  focus (only when :focus-visible) opens, blur closes.
//   touch     there is no hover, so a tap toggles; a tap outside, Escape or a
//             scroll closes (`useDismissable` for the first two).
//
// Too long to fit: the bubble's text is capped at a fixed height. When it
// overflows, the bubble ends in a "More…" link that opens the whole text in a
// `Modal`, and the bubble becomes reachable — it stays open while the pointer
// crosses from the dot onto it (a short grace period), and closes when the
// pointer leaves the bubble. Pressing the dot itself also opens the dialog,
// which is how a keyboard reaches it. A hint that fits keeps the strict
// "leave the dot, it's gone" behaviour.
//
// The bubble is portalled to <body> and placed with `position: fixed` from the
// dot's rect, so an `overflow-hidden`/`overflow-auto` ancestor (DataGrid's frame
// and scroller) can't clip it. It opens below the dot, flips above when there's
// no room, and is clamped inside the viewport's side edges.
//
// Pure presentation; the state is whether the bubble or dialog is showing, and where.

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { Modal } from "@/components/modal";
import { useDismissable } from "@/components/use-dismissable";

type Align = "start" | "end";

export interface PopUpHintProps {
  /**
   * The bubble's heading, the dialog's heading when the text is too long, and the
   * dot's accessible name. "About", "Hint", "How this works".
   */
  title: string;
  /** The hint itself. A plain string is the common case; `ReactNode` allows a list. */
  content: ReactNode;
  /**
   * Which way the bubble extends from the dot. Default `"start"`: its left edge
   * lines up with the dot and it grows rightward, which suits a dot beside a
   * heading on the left. Use `"end"` for a dot near the right edge. Either way
   * the bubble is kept on screen.
   */
  align?: Align;
  /** Width of the "More…" dialog, forwarded to `Modal`. Default `"sm"`. */
  size?: "sm" | "md";
  /** Caller-supplied classes for the wrapper, merged last so they win. */
  className?: string;
}

/** Gap between dot and bubble, and the minimum margin to the viewport edge. */
const GAP = 8;
/** How long a cut-off bubble waits for the pointer to cross the gap onto it. */
const CROSSING_MS = 200;

// The 3D look: a highlight up and to the left, falling off to a deep rim.
// Green is literal rather than a theme token, like design.md's semantic
// red/green: the reader asked for a green dot, and no theme has a green token.
const DOT_STYLE = {
  backgroundImage:
    "radial-gradient(circle at 35% 30%, #ecfdf5 0%, #6ee7b7 22%, #10b981 55%, #047857 100%)",
};

interface Placement {
  top: number;
  left: number;
}

export function PopUpHint({
  title,
  content,
  align = "start",
  size = "sm",
  className = "",
}: PopUpHintProps) {
  const [isOpen, setIsOpen] = useState(false);
  // Null until measured: the bubble renders hidden for one layout pass so its
  // size is known before it's placed.
  const [placement, setPlacement] = useState<Placement | null>(null);
  // Whether the text overflows the bubble's capped height — measured, not guessed.
  const [isTruncated, setIsTruncated] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const wrapperRef = useRef<HTMLSpanElement>(null);
  const bubbleRef = useRef<HTMLSpanElement>(null);
  const contentRef = useRef<HTMLSpanElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The pointer type of the last press, so a mouse click (which already opened
  // the bubble on enter) doesn't toggle it shut again.
  const lastPointer = useRef<string>("");

  function cancelClose() {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = null;
  }

  function close() {
    cancelClose();
    setIsOpen(false);
    setPlacement(null);
    setIsTruncated(false);
  }

  function openDialog() {
    close();
    setIsDialogOpen(true);
  }

  useDismissable(wrapperRef, isOpen, close, { also: bubbleRef });

  useEffect(() => cancelClose, []);

  // Measure overflow first, then place: placing depends on the final height,
  // which grows by the "More…" line once overflow is known. Both run before paint.
  useLayoutEffect(() => {
    if (!isOpen) return;
    const el = contentRef.current;
    if (el) setIsTruncated(el.scrollHeight > el.clientHeight + 1);
  }, [isOpen]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    const anchor = wrapperRef.current?.getBoundingClientRect();
    const bubble = bubbleRef.current?.getBoundingClientRect();
    if (!anchor || !bubble) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const preferredLeft = align === "end" ? anchor.right - bubble.width : anchor.left;
    const left = Math.min(Math.max(preferredLeft, GAP), Math.max(GAP, vw - bubble.width - GAP));

    const below = anchor.bottom + GAP;
    const above = anchor.top - GAP - bubble.height;
    const top = below + bubble.height > vh - GAP && above >= GAP ? above : below;

    setPlacement({ top, left });
  }, [isOpen, align, isTruncated]);

  // A fixed bubble would drift away from a dot that scrolls; closing is simpler
  // than tracking, and a mouse reader re-opens it just by being on the dot.
  useLayoutEffect(() => {
    if (!isOpen) return;
    function onMove() {
      setIsOpen(false);
      setPlacement(null);
      setIsTruncated(false);
    }
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    return () => {
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
    };
  }, [isOpen]);

  return (
    <span ref={wrapperRef} className={`relative inline-flex shrink-0 ${className}`}>
      <button
        type="button"
        aria-label={title}
        aria-expanded={isOpen}
        aria-haspopup={isTruncated ? "dialog" : undefined}
        onPointerEnter={(e) => {
          if (e.pointerType !== "mouse") return;
          cancelClose();
          setIsOpen(true);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType !== "mouse") return;
          // A cut-off bubble has a link to reach, so give the pointer time to
          // cross onto it; one that fits closes at once.
          if (isTruncated) closeTimer.current = setTimeout(close, CROSSING_MS);
          else close();
        }}
        onPointerDown={(e) => {
          lastPointer.current = e.pointerType;
        }}
        onKeyDown={() => {
          lastPointer.current = "keyboard";
        }}
        onClick={() => {
          if (isTruncated) return openDialog();
          if (lastPointer.current === "mouse") return;
          if (isOpen) close();
          else setIsOpen(true);
        }}
        onFocus={(e) => {
          if (e.currentTarget.matches(":focus-visible")) setIsOpen(true);
        }}
        onBlur={(e) => {
          // Focus moving onto the bubble's own "More…" must not close it first.
          if (bubbleRef.current?.contains(e.relatedTarget as Node | null)) return;
          close();
        }}
        // The visible dot is 12px. As in `Comments`, the `after:` overlay gives
        // touch a 44px hit area without taking 44px of layout, and is dropped
        // for a pointer so it can't swallow clicks meant for the neighbours.
        className="relative inline-flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass focus-visible:ring-offset-2 focus-visible:ring-offset-paper after:absolute after:left-1/2 after:top-1/2 after:h-11 after:w-11 after:-translate-x-1/2 after:-translate-y-1/2 after:content-[''] lg:after:hidden"
      >
        <span
          aria-hidden="true"
          style={DOT_STYLE}
          className="block h-3 w-3 rounded-full shadow-[0_1px_2px_rgba(0,0,0,0.45),inset_0_-1px_1px_rgba(0,0,0,0.25)] transition-transform duration-150 hover:scale-110"
        />
      </button>

      {isOpen &&
        createPortal(
          <span
            ref={bubbleRef}
            role="tooltip"
            onPointerEnter={(e) => {
              if (e.pointerType === "mouse") cancelClose();
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse") close();
            }}
            style={{
              top: placement?.top ?? 0,
              left: placement?.left ?? 0,
              visibility: placement ? "visible" : "hidden",
            }}
            // A bubble that fits ignores the pointer, so it can never hold itself
            // open; only a cut-off one, with its "More…" to press, takes it.
            // z-[60] clears `Modal`'s z-50, so a hint inside a dialog still shows.
            className={`popup-hint-surface fixed z-[60] flex w-max max-w-72 flex-col gap-1 rounded-md border border-line px-3 py-2 text-left text-xs font-normal normal-case tracking-normal shadow-xl max-lg:max-w-[calc(100vw-1rem)] ${
              isTruncated ? "" : "pointer-events-none"
            }`}
          >
            <span className="font-medium text-ink">{title}</span>
            {/* pre-line: string hints separate paragraphs with "\n\n". Capped at
                15rem; anything past it is what "More…" is for. */}
            <span
              ref={contentRef}
              className="flex max-h-60 flex-col gap-1.5 overflow-hidden whitespace-pre-line text-muted"
            >
              {content}
            </span>
            {isTruncated && (
              <button
                type="button"
                onClick={openDialog}
                className="self-start rounded-sm font-medium text-brass underline-offset-2 hover:text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
              >
                More…
              </button>
            )}
          </span>,
          document.body,
        )}

      {isDialogOpen && (
        <Modal title={title} size={size} onClose={() => setIsDialogOpen(false)}>
          <div className="flex flex-col gap-2 whitespace-pre-line text-sm text-muted">{content}</div>
        </Modal>
      )}
    </span>
  );
}
