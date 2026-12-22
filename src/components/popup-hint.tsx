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
//   touch     there is no hover, so a tap toggles; a tap outside or Escape closes
//             (`useDismissable`).
//
// Pure presentation; the only state is whether the bubble is showing.

import { useRef, useState, type ReactNode } from "react";

import { useDismissable } from "@/components/use-dismissable";

type Align = "start" | "end";

export interface PopUpHintProps {
  /**
   * The bubble's heading, and the dot's accessible name. "About", "Hint",
   * "How this works" — whatever names the thing being explained.
   */
  title: string;
  /** The hint itself. A plain string is the common case; `ReactNode` allows a list. */
  content: ReactNode;
  /**
   * Which way the bubble extends from the dot. Default `"start"`: its left edge
   * lines up with the dot and it grows rightward, which suits a dot beside a
   * heading on the left. Use `"end"` for a dot near the right edge.
   */
  align?: Align;
  /** Caller-supplied classes for the wrapper, merged last so they win. */
  className?: string;
}

const alignClasses: Record<Align, string> = {
  start: "left-0",
  end: "right-0",
};

// The 3D look: a highlight up and to the left, falling off to a deep rim.
// Green is literal rather than a theme token, like design.md's semantic
// red/green: the reader asked for a green dot, and no theme has a green token.
const DOT_STYLE = {
  backgroundImage:
    "radial-gradient(circle at 35% 30%, #ecfdf5 0%, #6ee7b7 22%, #10b981 55%, #047857 100%)",
};

export function PopUpHint({ title, content, align = "start", className = "" }: PopUpHintProps) {
  const [isOpen, setIsOpen] = useState(false);
  const wrapperRef = useRef<HTMLSpanElement>(null);
  // The pointer type of the last press, so a mouse click (which already opened
  // the bubble on enter) doesn't toggle it shut again.
  const lastPointer = useRef<string>("");

  useDismissable(wrapperRef, isOpen, () => setIsOpen(false));

  return (
    <span ref={wrapperRef} className={`relative inline-flex shrink-0 ${className}`}>
      <button
        type="button"
        aria-label={title}
        aria-expanded={isOpen}
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse") setIsOpen(true);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") setIsOpen(false);
        }}
        onPointerDown={(e) => {
          lastPointer.current = e.pointerType;
        }}
        onKeyDown={() => {
          lastPointer.current = "keyboard";
        }}
        onClick={() => {
          if (lastPointer.current !== "mouse") setIsOpen((open) => !open);
        }}
        onFocus={(e) => {
          if (e.currentTarget.matches(":focus-visible")) setIsOpen(true);
        }}
        onBlur={() => setIsOpen(false)}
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

      {isOpen && (
        <span
          role="tooltip"
          // pointer-events-none: the bubble must never hold itself open, so
          // leaving the dot always closes it.
          className={`pointer-events-none absolute top-full z-40 mt-2 flex w-max max-w-72 flex-col gap-1 rounded-md border border-line popup-hint-surface px-3 py-2 text-left text-xs font-normal shadow-xl max-lg:max-w-[calc(100vw-2rem)] ${alignClasses[align]}`}
        >
          <span className="font-medium text-ink">{title}</span>
          <span className="text-muted">{content}</span>
        </span>
      )}
    </span>
  );
}
