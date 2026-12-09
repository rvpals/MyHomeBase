"use client";

// The end-of-game panel the board games show under the board: a heading, one line
// saying how it went, and "Play again".
//
// A plain bordered box, deliberately NOT a Modal. The games already sit inside the
// arcade's Modal, and two Modals nested both register their Escape handler on
// `document` in the capture phase, so the outer one wins and Escape would close the
// whole game instead of this panel — and the two focus traps would fight over one
// tree. modules.md records this.

import { type ReactNode } from "react";
import { Button } from "@/components/button";

export interface GameOverPanelProps {
  /** "Game over", "Solved", "Victory" — the outcome. */
  title: ReactNode;
  /** The summary line: how the game went, and the score. Inline content. */
  children: ReactNode;
  /** An optional smaller line under the summary, e.g. whether the score was saved. */
  note?: ReactNode;
  onPlayAgain: () => void;
}

export function GameOverPanel({ title, children, note, onPlayAgain }: GameOverPanelProps) {
  return (
    <div className="mx-auto max-w-sm rounded-xl border border-line bg-paper-raised p-4 text-center">
      <h3 className="font-display text-base text-ink">{title}</h3>
      <p className="mt-1 text-sm text-muted">{children}</p>
      {note && <p className="mt-1 text-xs text-muted">{note}</p>}
      <Button onClick={onPlayAgain} size="sm" className="mt-3">
        Play again
      </Button>
    </div>
  );
}
