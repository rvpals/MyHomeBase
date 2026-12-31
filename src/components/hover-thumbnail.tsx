"use client";

// A small picture popped up beside a list row: "what is this file?" at a glance,
// without opening it. Picture Browser shows one while the pointer rests on an image
// row (desktop) or a finger holds one (phone).
//
// Pure presentation. The caller decides WHEN it shows (VirtualFileList's
// `onItemPreview` does the resting and holding) and WHAT it shows (an image URL); this
// only places the card and covers the moment before the image arrives.
//
// Placement: portalled to <body> with `position: fixed`, the same reason PopUpHint is
// -- the list it sits over scrolls inside `overflow-auto`, which would clip it. It is
// NOT a shell floating surface (design.md → The floating layer): it belongs to one row,
// lives only while that row is pointed at, and ignores the pointer. A mouse gets it
// below the row, beside the pointer; a finger gets it ABOVE, where the hand isn't.
// Either flips when there's no room and is clamped inside the viewport's sides.
//
// Narrow: the same card. The caller only changes how it's summoned (a hold, not a rest).

import { useState } from "react";
import { createPortal } from "react-dom";

/** Where the row is, and where along it the pointer was. Viewport coordinates. */
export interface HoverThumbnailAnchor {
  /** The pointer's horizontal position. */
  x: number;
  /** The row's top and bottom edges. */
  top: number;
  bottom: number;
  /** Which way to prefer: below for a mouse, above for a finger. */
  pointer: "mouse" | "touch";
}

export interface HoverThumbnailProps {
  /** The picture to show — a thumbnail URL, not the full-size original. */
  src: string;
  /** Accessible name; usually the file name. Also shown under the picture. */
  alt: string;
  anchor: HoverThumbnailAnchor;
  /** Edge of the square picture area, in px. Default 200. */
  size?: number;
  /** Caller-supplied classes, merged last so they win. */
  className?: string;
}

/** Gap between the row and the card, and the minimum margin to the viewport edge. */
const GAP = 8;
/** Padding plus the caption line under the picture. */
const CHROME_HEIGHT = 34;
const PADDING = 8;

export function HoverThumbnail({ src, alt, anchor, size = 200, className = "" }: HoverThumbnailProps) {
  // Which src has loaded or failed, rather than a boolean: a new src then starts as
  // "loading" by itself, with no effect resetting state.
  const [loadedSrc, setLoadedSrc] = useState<string>();
  const [failedSrc, setFailedSrc] = useState<string>();
  const loaded = loadedSrc === src;
  const failed = failedSrc === src;

  if (typeof document === "undefined") return null;

  const width = size + PADDING * 2;
  const height = size + CHROME_HEIGHT;
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;

  const below = anchor.bottom + GAP;
  const above = anchor.top - GAP - height;
  const fitsBelow = below + height <= viewportHeight - GAP;
  const fitsAbove = above >= GAP;
  const top =
    anchor.pointer === "touch"
      ? fitsAbove || !fitsBelow ? Math.max(GAP, above) : below
      : fitsBelow || !fitsAbove ? Math.min(below, viewportHeight - GAP - height) : above;
  // A mouse: just right of the pointer. A finger: centred on it, since a thumb covers
  // what's beside it as much as what's below.
  const preferredLeft = anchor.pointer === "touch" ? anchor.x - width / 2 : anchor.x + 16;
  const left = Math.min(Math.max(GAP, preferredLeft), Math.max(GAP, viewportWidth - GAP - width));

  return createPortal(
    <div
      role="tooltip"
      style={{ top, left, width }}
      className={`pointer-events-none fixed z-50 rounded-lg border border-line bg-paper-raised p-2 shadow-lg ${className}`}
    >
      <div className="flex items-center justify-center overflow-hidden rounded bg-paper" style={{ width: size, height: size }}>
        {failed ? (
          <span className="px-2 text-center text-xs text-muted">No preview</span>
        ) : (
          <>
            {!loaded && <span className="text-xs text-muted">Loading…</span>}
            {/* eslint-disable-next-line @next/next/no-img-element -- a session-gated route; next/image would proxy it */}
            <img
              src={src}
              alt={alt}
              onLoad={() => setLoadedSrc(src)}
              onError={() => setFailedSrc(src)}
              className={`max-h-full max-w-full object-contain ${loaded ? "" : "hidden"}`}
            />
          </>
        )}
      </div>
      <p className="mt-1 truncate text-xs text-muted">{alt}</p>
    </div>,
    document.body,
  );
}
