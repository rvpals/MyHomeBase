"use client";

// CoverFlow — a 3D carousel of covers, one centred and facing the reader, the rest
// turned away either side, every one standing on a mirror floor.
//
// Two shapes, picked by `useIsCompact()` (callers don't choose, as `ModuleCarousel`):
//   - full: the long iPod-style row. Side covers turn ~60° and pack behind each other.
//     Drag (with a velocity throw), sideways trackpad scroll or Shift+wheel, ← / →,
//     click a side cover to centre it, or the slider underneath.
//   - compact: a stack of cards. The top card follows the finger and tilts; let go past
//     a quarter of its width (or flick) and it flies off to show the next. The next few
//     peek out behind, smaller and lower.
//
// Only the centre cover is a link (a real `<Link>`, so middle- and ⌘-click work). Side
// covers are buttons that only move the selection; they're `tabIndex={-1}` because the
// arrow keys, the prev/next buttons and the slider already cover keyboard selection.
//
// Rendering is windowed: only the covers within a few places of the centre exist, so a
// library of thousands stays smooth. A cover entering the window arrives at opacity 0 at
// the far edge and fades in, so nothing pops.
//
// The geometry is presentation, not business logic, so it lives here rather than in
// `src/lib` (the same call `ModuleCarousel` made for its ring maths).

import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { Button } from "@/components/button";
import { useIsCompact } from "@/components/viewport-context";

/** `portrait` is 3:4, for people cards (Video Library → Performers). */
type CoverAspect = "video" | "square" | "portrait";

export interface CoverFlowProps<T> {
  items: readonly T[];
  getKey: (item: T) => string | number;
  /**
   * The cover's picture. It fills a box of the chosen aspect, and is drawn **twice**:
   * once as the cover and once, flipped and faded, as its reflection. Keep it to the
   * picture and badges on it — no buttons, no links.
   */
  renderCover: (item: T) => ReactNode;
  /** Shown under the stage for the centred item only. May hold buttons. */
  renderCaption?: (item: T) => ReactNode;
  /** Where clicking the centre cover goes. Give this or `onActivate`. */
  getHref?: (item: T) => string;
  /**
   * Instead of a link: what clicking the centre cover does (Video Library → Performers
   * plays the video). Runs inside the click, so it may start playback. Wins over `getHref`.
   */
  onActivate?: (item: T) => void;
  /** The first word of the `onActivate` cover's accessible label. Default `Play`. */
  activateVerb?: string;
  /**
   * The caption shows the cover the mouse last rested on, not only the centred one
   * (Performers, 2026-12-14). It sticks once the mouse leaves, so the reader can move down
   * into the caption; moving the selection resets it to the centre. Touch never hovers.
   */
  captionFollowsHover?: boolean;
  /** The item's name, for the cover's accessible label. */
  getLabel: (item: T) => string;
  /** Cover shape: 16:9 or square. Default `video`. */
  aspect?: CoverAspect;
  /**
   * A smaller flow (Home's screenshots under Play, 2026-12-17): the full layout's cover
   * width in px, and the cap on the compact one. Default 320 (300 for `portrait`).
   */
  coverWidth?: number;
  /** Accessible name of the whole carousel. */
  label: string;
  /** Which starts centred. Clamped. Defaults to the first. */
  initialIndex?: number;
  className?: string;
}

/** A pointer must travel this far before a press becomes a drag (and stops being a click). */
const DRAG_THRESHOLD_PX = 6;
const FULL_COVER_WIDTH = 320;
const COMPACT_MAX_COVER_WIDTH = 360;
const PORTRAIT_COVER_WIDTH = 300;
/** How many covers either side of the centre are drawn. */
const FULL_WINDOW = 7;
const COMPACT_WINDOW = 3;
const SIDE_ANGLE_DEG = 60;
/** Compact: how far down each card behind the top one sits. */
const STACK_STEP_PX = 14;
/** Wheel delta that moves one cover. A trackpad sends many small deltas; a wheel notch is ~100. */
const WHEEL_STEP = 60;
/** Reflection height as a share of the cover's. */
const REFLECTION_SHARE = 0.45;

function clampIndex(index: number, count: number): number {
  if (count <= 0) return 0;
  return Math.min(Math.max(Math.round(index), 0), count - 1);
}

interface Slot {
  transform: string;
  zIndex: number;
  opacity: number;
  /** Darkening over the face, 0..1: covers turned away catch less light. */
  shade: number;
  isInteractive: boolean;
  showReflection: boolean;
}

/** Full: `distance` is how many places this cover sits right (+) or left (-) of the centre; fractional mid-drag. */
function fullSlot(distance: number, width: number): Slot {
  const magnitude = Math.abs(distance);
  const reach = Math.min(magnitude, 1);
  const sign = Math.sign(distance);
  const beyond = Math.max(magnitude - 1, 0);
  // The first step clears the centre cover; every one after packs in tight behind.
  const x = sign * (reach * width * 0.62 + beyond * width * 0.2);
  const z = -reach * width * 0.55;
  // Turned to face the centre.
  const angle = -sign * reach * SIDE_ANGLE_DEG;
  return {
    transform: `translate3d(${x}px, 0, ${z}px) rotateY(${angle}deg)`,
    zIndex: 1000 - Math.round(magnitude * 10),
    opacity: magnitude > FULL_WINDOW - 0.5 ? 0 : 1,
    shade: reach * 0.45,
    isInteractive: true,
    showReflection: true,
  };
}

/** Compact: negative distance is a card swiped off (or being swiped back); positive is the stack behind. */
function compactSlot(distance: number, width: number, index: number): Slot {
  if (distance < 0) {
    // Follows the finger exactly: the drag offset is measured in these same units.
    const x = distance * width * 1.15;
    return {
      transform: `translate3d(${x}px, 0, 0) rotateZ(${distance * 14}deg)`,
      zIndex: 1001,
      opacity: distance <= -1 ? 0 : 1,
      shade: 0,
      isInteractive: distance > -0.5,
      showReflection: distance > -1,
    };
  }
  const depth = Math.min(distance, COMPACT_WINDOW);
  // A slight alternating skew so the stack reads as loose cards, not one thick block.
  const tilt = (index % 2 === 0 ? 1 : -1) * Math.min(distance, 1) * 2.5;
  return {
    transform: `translate3d(0, ${depth * STACK_STEP_PX}px, ${-depth * 30}px) scale(${1 - depth * 0.06}) rotateZ(${tilt}deg)`,
    zIndex: 1000 - Math.round(distance * 10),
    opacity: distance > COMPACT_WINDOW - 0.5 ? 0 : 1,
    shade: Math.min(distance, 1) * 0.3,
    isInteractive: distance < 0.5,
    showReflection: distance < 1,
  };
}

interface DragState {
  pointerId: number;
  startX: number;
  startY: number;
  lastX: number;
  lastTime: number;
  /** px per ms, smoothed; positive is the finger moving right. */
  velocity: number;
  isActive: boolean;
}

function ArrowGlyph({ direction }: { direction: "left" | "right" }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
      <path d={direction === "left" ? "M12.5 4.5 7 10l5.5 5.5" : "M7.5 4.5 13 10l-5.5 5.5"} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function CoverFlow<T>({
  items,
  getKey,
  renderCover,
  renderCaption,
  getHref,
  onActivate,
  activateVerb = "Play",
  captionFollowsHover = false,
  getLabel,
  aspect = "video",
  coverWidth: coverWidthOverride,
  label,
  initialIndex = 0,
  className = "",
}: CoverFlowProps<T>) {
  const isCompact = useIsCompact();
  const count = items.length;
  const [storedIndex, setStoredIndex] = useState(() => clampIndex(initialIndex, count));
  /** The live drag offset, in covers (positive moves toward later items). */
  const [offset, setOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [stageWidth, setStageWidth] = useState(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | undefined>(undefined);
  const offsetRef = useRef(0);
  /** Set when a press turned into a drag, so the click that follows doesn't open the cover. */
  const suppressClickRef = useRef(false);
  /** `captionFollowsHover`: the cover the mouse last rested on, until the selection moves. */
  const [hoveredIndex, setHoveredIndex] = useState<number>();

  // A narrower filter can leave the stored index past the end; clamp on read, not in an effect.
  const current = clampIndex(storedIndex, count);

  function select(next: number) {
    setStoredIndex(clampIndex(next, count));
    setHoveredIndex(undefined);
  }

  // Portrait covers are a little narrower, so a 3:4 card is 300×400 — the size headshots
  // are stored at — and its height doesn't swamp the page.
  const fullWidth = coverWidthOverride ?? (aspect === "portrait" ? PORTRAIT_COVER_WIDTH : FULL_COVER_WIDTH);
  const compactMax = coverWidthOverride ?? (aspect === "portrait" ? PORTRAIT_COVER_WIDTH : COMPACT_MAX_COVER_WIDTH);
  const coverWidth = isCompact ? Math.max(Math.min((stageWidth || 320) - 48, compactMax), 160) : fullWidth;
  const coverHeight =
    aspect === "square"
      ? coverWidth
      : aspect === "portrait"
        ? Math.round((coverWidth * 4) / 3)
        : Math.round((coverWidth * 9) / 16);
  const reflectionHeight = Math.round(coverHeight * REFLECTION_SHARE);
  /** Pixels of drag per cover moved. */
  const pixelsPerCover = isCompact ? coverWidth * 1.15 : coverWidth * 0.32;

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const observer = new ResizeObserver((entries) => setStageWidth(entries[0]?.contentRect.width ?? 0));
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  // Sideways scroll moves the covers; an ordinary vertical wheel is left to scroll the page.
  // Native and non-passive: React's onWheel is passive, so it can't stop the page scrolling.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    let accumulated = 0;
    let idleTimer: number | undefined;
    function onWheel(event: WheelEvent) {
      const isSideways = Math.abs(event.deltaX) > Math.abs(event.deltaY);
      const delta = isSideways ? event.deltaX : event.shiftKey ? event.deltaY : 0;
      if (delta === 0) return;
      event.preventDefault();
      accumulated += delta;
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => (accumulated = 0), 200);
      let steps = 0;
      while (Math.abs(accumulated) >= WHEEL_STEP) {
        const direction = Math.sign(accumulated);
        steps += direction;
        accumulated -= direction * WHEEL_STEP;
      }
      if (steps !== 0) {
        setStoredIndex((previous) => clampIndex(clampIndex(previous, count) + steps, count));
        setHoveredIndex(undefined);
      }
    }
    stage.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      stage.removeEventListener("wheel", onWheel);
      window.clearTimeout(idleTimer);
    };
  }, [count]);

  /** Drag past either end resists, like a rubber band, instead of stopping dead. */
  function resisted(rawOffset: number): number {
    let position = current + rawOffset;
    if (position < 0) position *= 0.3;
    else if (position > count - 1) position = count - 1 + (position - (count - 1)) * 0.3;
    return position - current;
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    suppressClickRef.current = false;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastTime: event.timeStamp,
      velocity: 0,
      isActive: false,
    };
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    if (!drag.isActive) {
      const dy = event.clientY - drag.startY;
      if (Math.abs(dx) < DRAG_THRESHOLD_PX && Math.abs(dy) < DRAG_THRESHOLD_PX) return;
      // A mostly vertical move is the page scrolling (touch-action: pan-y lets it): let go.
      if (Math.abs(dy) > Math.abs(dx)) {
        dragRef.current = undefined;
        return;
      }
      drag.isActive = true;
      setIsDragging(true);
      // Captured only once it's a drag: capturing on press would retarget the click.
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    const elapsed = Math.max(event.timeStamp - drag.lastTime, 1);
    drag.velocity = drag.velocity * 0.6 + ((event.clientX - drag.lastX) / elapsed) * 0.4;
    drag.lastX = event.clientX;
    drag.lastTime = event.timeStamp;
    const next = resisted(-dx / pixelsPerCover);
    offsetRef.current = next;
    setOffset(next);
  }

  function endDrag(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    dragRef.current = undefined;
    if (!drag || drag.pointerId !== event.pointerId || !drag.isActive) return;
    suppressClickRef.current = true;
    const live = offsetRef.current;
    let target: number;
    if (isCompact) {
      // One card per swipe: a quarter of the way across, or a flick.
      if (live > 0.25 || drag.velocity < -0.45) target = current + 1;
      else if (live < -0.25 || drag.velocity > 0.45) target = current - 1;
      else target = current;
    } else {
      // Throw: carry on for ~250ms at the release speed, then land on the nearest cover.
      target = Math.round(current + live - (drag.velocity * 250) / pixelsPerCover);
    }
    offsetRef.current = 0;
    setOffset(0);
    setIsDragging(false);
    select(target);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const moves: Record<string, number> = {
      ArrowLeft: current - 1,
      ArrowRight: current + 1,
      PageUp: current - 5,
      PageDown: current + 5,
      Home: 0,
      End: count - 1,
    };
    const next = moves[event.key];
    if (next === undefined) return;
    event.preventDefault();
    select(next);
  }

  if (count === 0) return null;

  const position = current + offset;
  const windowSize = isCompact ? COMPACT_WINDOW : FULL_WINDOW;
  const first = Math.max(0, Math.floor(position) - windowSize);
  const last = Math.min(count - 1, Math.ceil(position) + windowSize);
  const top = isCompact ? 16 : 28;
  const stageHeight = isCompact
    ? top + coverHeight + COMPACT_WINDOW * STACK_STEP_PX + reflectionHeight * 0.7
    : top + coverHeight + reflectionHeight + 12;
  const centred = items[current];
  const shown =
    captionFollowsHover && hoveredIndex !== undefined && hoveredIndex < count ? items[hoveredIndex] : centred;

  const slots: ReactNode[] = [];
  for (let index = first; index <= last; index++) {
    const item = items[index];
    const distance = index - position;
    const slot = isCompact ? compactSlot(distance, coverWidth, index) : fullSlot(distance, coverWidth);
    const name = getLabel(item);
    const face = (
      <>
        {renderCover(item)}
        <span aria-hidden="true" className="coverflow-shade" style={{ opacity: slot.shade }} />
      </>
    );
    slots.push(
      <div
        key={getKey(item)}
        className="coverflow-slot"
        data-active={index === current || undefined}
        style={{
          width: coverWidth,
          height: coverHeight,
          marginLeft: -coverWidth / 2,
          top,
          transform: slot.transform,
          zIndex: slot.zIndex,
          opacity: slot.opacity,
          pointerEvents: slot.isInteractive ? undefined : "none",
        }}
        onPointerEnter={
          captionFollowsHover
            ? (event) => {
                if (event.pointerType === "mouse" && !dragRef.current?.isActive) setHoveredIndex(index);
              }
            : undefined
        }
      >
        {index === current && onActivate ? (
          <button
            type="button"
            className="coverflow-cover"
            aria-label={`${activateVerb} ${name}`}
            onClick={() => onActivate(item)}
          >
            {face}
          </button>
        ) : index === current && getHref ? (
          <Link href={getHref(item)} className="coverflow-cover" aria-label={`Open ${name}`} draggable={false}>
            {face}
          </Link>
        ) : index === current ? (
          <div className="coverflow-cover">{face}</div>
        ) : (
          <button
            type="button"
            tabIndex={-1}
            className="coverflow-cover"
            aria-label={`Show ${name}`}
            onClick={() => select(index)}
          >
            {face}
          </button>
        )}
        {slot.showReflection && (
          <div aria-hidden="true" className="coverflow-reflection" style={{ height: coverHeight }}>
            {renderCover(item)}
          </div>
        )}
      </div>,
    );
  }

  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      <div
        ref={stageRef}
        role="region"
        aria-roledescription="carousel"
        aria-label={label}
        tabIndex={0}
        data-dragging={isDragging || undefined}
        data-layout={isCompact ? "compact" : "full"}
        className="coverflow-stage"
        style={{ height: stageHeight }}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDragStart={(event) => event.preventDefault()}
        onClickCapture={(event) => {
          if (!suppressClickRef.current) return;
          suppressClickRef.current = false;
          event.preventDefault();
          event.stopPropagation();
        }}
      >
        {slots}
      </div>

      <div className="flex items-center justify-center gap-3">
        <Button
          variant="secondary"
          size="sm"
          ariaLabel="Previous"
          disabled={current === 0}
          onClick={() => select(current - 1)}
        >
          <ArrowGlyph direction="left" />
        </Button>
        {isCompact || count < 2 ? (
          <span className="min-w-[5rem] text-center text-xs tabular-nums text-muted">
            {current + 1} / {count}
          </span>
        ) : (
          <label className="flex w-full max-w-md items-center gap-3">
            <span className="sr-only">Scroll through {label}</span>
            <input
              type="range"
              min={0}
              max={count - 1}
              value={current}
              onChange={(event) => select(Number(event.target.value))}
              className="flex-1 accent-[var(--brass)]"
            />
            <span className="min-w-[4.5rem] text-right text-xs tabular-nums text-muted">
              {current + 1} / {count}
            </span>
          </label>
        )}
        <Button
          variant="secondary"
          size="sm"
          ariaLabel="Next"
          disabled={current === count - 1}
          onClick={() => select(current + 1)}
        >
          <ArrowGlyph direction="right" />
        </Button>
      </div>

      {renderCaption && shown !== undefined && (
        <div aria-live="polite" className="mx-auto w-full max-w-2xl">
          {renderCaption(shown)}
        </div>
      )}
    </div>
  );
}
