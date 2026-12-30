"use client";

// The arcade's win party: an overlay laid over a game's board the moment it is won —
// a burst of glyphs flying out from the centre, a shockwave ring, falling confetti, and
// a big headline with a line of praise under it. It fades itself out after
// WIN_CELEBRATION_MS, or straight away when tapped.
//
// Pure presentation. A game decides *when* it has been won; `useWinCelebration` holds the
// party's state and rolls its randomness (in the game's event handler or effect, never in
// render), and `<WinCelebration>` draws it.
//
// Placement: render it as a child of the board's wrapper, and give that wrapper
// `relative`. The overlay is `absolute inset-0`, so it covers exactly the board at any
// size — phone or desktop — with no layout of its own. It is not a fixed layer and adds
// no surface to the shell's floating list.
//
// Reduced motion: the burst, shockwave and confetti are hidden and the headline appears
// without the bounce — see `.celebration-motion` in globals.css.

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";

/** How long the overlay stays over the board, in ms. */
export const WIN_CELEBRATION_MS = 4200;

/** A pool of headlines and praise lines; one of each is picked per win. */
export interface CheerPool {
  titles: readonly string[];
  lines: readonly string[];
}

/** One confetti scrap, its randomness rolled once per win. */
interface ConfettiPiece {
  left: number;
  delayMs: number;
  durationMs: number;
  drift: number;
  spin: number;
  width: number;
  colour: string;
}

/** What a win shouts, and the confetti it throws. */
export interface WinCheer {
  title: string;
  line: string;
  /** Show the ★ ★ ★ row over the headline — for a flawless or best-grade win. */
  stars: boolean;
  confetti: ConfettiPiece[];
}

/** The glyph the centre burst throws: the arcade default, or Arrow Clearing's arrows. */
type Burst = "star" | "arrow";

/** Theme-aware confetti colours: the brass accent and its family, plus a few brights. */
const CONFETTI_COLOURS = [
  "bg-brass",
  "bg-brass-dark",
  "bg-ink",
  "bg-amber-400",
  "bg-rose-400",
  "bg-sky-400",
  "bg-emerald-400",
  "bg-violet-400",
] as const;

function pickFrom<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

/** Rolls a win: a headline and line from `pool`, and the confetti layout. */
export function rollWinCheer(pool: CheerPool, stars = false): WinCheer {
  return {
    title: pickFrom(pool.titles),
    line: pickFrom(pool.lines),
    stars,
    confetti: Array.from({ length: 70 }, () => ({
      left: Math.random() * 100,
      delayMs: Math.random() * 900,
      durationMs: 1800 + Math.random() * 1600,
      drift: (Math.random() - 0.5) * 160,
      spin: (Math.random() < 0.5 ? -1 : 1) * (360 + Math.random() * 720),
      width: 5 + Math.random() * 6,
      colour: pickFrom(CONFETTI_COLOURS),
    })),
  };
}

/**
 * The party's state for one game.
 *
 * Call `celebrate(pool)` where the game already knows it has just been won (usually
 * beside its win sound). `cheer` is the last win's headline, kept after the overlay
 * fades so the end panel can repeat it; gate it on the game's own "won" flag, so a new
 * game never shows a stale one. `showing` is whether the overlay is up.
 */
export function useWinCelebration(durationMs = WIN_CELEBRATION_MS) {
  const [cheer, setCheer] = useState<WinCheer | undefined>(undefined);
  const [showing, setShowing] = useState(false);
  const timerRef = useRef<number | undefined>(undefined);

  const dismiss = useCallback(() => {
    if (timerRef.current !== undefined) window.clearTimeout(timerRef.current);
    timerRef.current = undefined;
    setShowing(false);
  }, []);

  const celebrate = useCallback(
    (pool: CheerPool, stars = false) => {
      if (timerRef.current !== undefined) window.clearTimeout(timerRef.current);
      setCheer(rollWinCheer(pool, stars));
      setShowing(true);
      timerRef.current = window.setTimeout(() => {
        timerRef.current = undefined;
        setShowing(false);
      }, durationMs);
    },
    [durationMs],
  );

  useEffect(
    () => () => {
      if (timerRef.current !== undefined) window.clearTimeout(timerRef.current);
    },
    [],
  );

  return { cheer, showing, celebrate, dismiss };
}

export interface WinCelebrationProps {
  cheer: WinCheer;
  /** Tapping the overlay skips the rest of the party. */
  onDismiss: () => void;
  /** The glyph the centre burst throws. Defaults to stars. */
  burst?: Burst;
  /** Must match the duration given to `useWinCelebration`, so the fade lands on time. */
  durationMs?: number;
  /** Caller-supplied classes, merged last — e.g. a rounding that matches the board. */
  className?: string;
}

function BurstGlyph({ burst, delayMs }: { burst: Burst; delayMs: number }) {
  if (burst === "arrow") {
    return (
      <svg
        viewBox="0 0 40 10"
        className="celebration-burst absolute -top-[0.4rem] left-0 h-[0.8rem] w-16 text-brass"
        style={{ animationDelay: `${delayMs}ms` }}
        aria-hidden="true"
      >
        <polyline points="2,5 36,5" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" />
        <polyline
          points="30,1 37,5 30,9"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 20 20"
      className="celebration-burst absolute -top-[0.6rem] left-0 h-5 w-5 text-brass"
      style={{ animationDelay: `${delayMs}ms` }}
      aria-hidden="true"
    >
      <polygon
        points="10,1 12.6,7.2 19.2,7.6 14.1,11.8 15.7,18.3 10,14.7 4.3,18.3 5.9,11.8 0.8,7.6 7.4,7.2"
        fill="currentColor"
      />
    </svg>
  );
}

export function WinCelebration({
  cheer,
  onDismiss,
  burst = "star",
  durationMs = WIN_CELEBRATION_MS,
  className = "",
}: WinCelebrationProps) {
  const wave = (index: number) =>
    Array.from({ length: 16 }, (_, spoke) => (
      <div
        key={`${index}-${spoke}`}
        className="celebration-motion absolute left-1/2 top-1/2 h-0 w-0"
        style={{ transform: `rotate(${(360 / 16) * spoke + index * 11.25}deg)` }}
      >
        <BurstGlyph burst={burst} delayMs={index * 380} />
      </div>
    ));

  return (
    <div
      className={`celebration absolute inset-0 z-10 cursor-pointer overflow-hidden rounded-xl ${className}`}
      style={{ animationDuration: `${durationMs}ms` }}
      onClick={onDismiss}
      role="status"
      aria-label={`${cheer.title} ${cheer.line}`}
    >
      {/* A soft brass glow behind everything, so the board lights up. */}
      <div className="absolute inset-0 bg-[radial-gradient(circle,var(--brass-soft)_0%,transparent_70%)]" />

      <div className="celebration-motion celebration-shockwave absolute left-1/2 top-1/2 h-24 w-24 rounded-full border-4 border-brass" />
      {wave(0)}
      {wave(1)}

      {cheer.confetti.map((piece, index) => (
        <span
          key={index}
          className={`celebration-motion celebration-confetti absolute -top-4 rounded-[1px] ${piece.colour}`}
          style={
            {
              left: `${piece.left}%`,
              width: `${piece.width}px`,
              height: `${piece.width * 0.45}px`,
              animationDelay: `${piece.delayMs}ms`,
              animationDuration: `${piece.durationMs}ms`,
              "--drift": `${piece.drift}px`,
              "--spin": `${piece.spin}deg`,
            } as CSSProperties
          }
        />
      ))}

      <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
        <div className="celebration-banner-pop">
          {cheer.stars && (
            <div className="mb-1 text-lg tracking-[0.4em] text-brass max-lg:text-sm">★ ★ ★</div>
          )}
          <div className="celebration-banner-shine font-display text-[clamp(1.5rem,11cqmin,3.75rem)] font-bold leading-none tracking-tight">
            {cheer.title}
          </div>
          <div className="mt-3 rounded-full bg-paper-raised/80 px-4 py-1.5 text-base text-ink shadow-lg max-lg:text-sm">
            {cheer.line}
          </div>
        </div>
      </div>
    </div>
  );
}
