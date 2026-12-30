"use client";

// The end-of-game panel the board games show under the board: a heading, one line
// saying how it went, and "Play again".
//
// A plain bordered box, deliberately NOT a Modal. The games already sit inside the
// arcade's Modal, and two Modals nested both register their Escape handler on
// `document` in the capture phase, so the outer one wins and Escape would close the
// whole game instead of this panel — and the two focus traps would fight over one
// tree. modules.md records this.
//
// On a win (`won`), the panel glows brass and, given the `cheer` that `WinCelebration`
// shouted over the board, repeats its headline and line once the overlay has faded.

import { type ReactNode } from "react";
import { Button } from "@/components/button";
import { type WinCheer } from "@/components/win-celebration";

export interface GameOverPanelProps {
  /** "Game over", "Solved", "Victory" — the outcome. */
  title: ReactNode;
  /** The summary line: how the game went, and the score. Inline content. */
  children: ReactNode;
  /** An optional smaller line under the summary, e.g. whether the score was saved. */
  note?: ReactNode;
  /** The game was won: the panel glows and shows `cheer`, if given. */
  won?: boolean;
  /** The win's headline and praise line, from `useWinCelebration`. Shown only when `won`. */
  cheer?: WinCheer;
  onPlayAgain: () => void;
}

export function GameOverPanel({ title, children, note, won = false, cheer, onPlayAgain }: GameOverPanelProps) {
  const shown = won ? cheer : undefined;
  return (
    <div
      className={`mx-auto max-w-sm rounded-xl border bg-paper-raised p-4 text-center ${
        won ? "animate-celebration-glow border-brass" : "border-line"
      }`}
    >
      {shown?.stars && <div className="text-sm tracking-[0.4em] text-brass">★ ★ ★</div>}
      <h3 className={`font-display text-ink ${shown ? "text-xl" : "text-base"}`}>{shown?.title ?? title}</h3>
      {shown && <p className="mt-0.5 text-sm text-ink">{shown.line}</p>}
      <p className="mt-1 text-sm text-muted">{children}</p>
      {note && <p className="mt-1 text-xs text-muted">{note}</p>}
      <Button onClick={onPlayAgain} size="sm" className="mt-3">
        Play again
      </Button>
    </div>
  );
}
