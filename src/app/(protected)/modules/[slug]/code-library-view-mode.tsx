"use client";

// Board or list, remembered per device.
//
// The same rows in two shapes, so neither is "the real one" — which is why this
// is `ViewModeSwitch` and not `Tabs`: tabs put *different content* in one space
// and read as separate places, and this is one dataset being re-cut.
//
// The choice lives in `localStorage`, not in the URL and not in the database.
// It is a per-device preference about how this screen looks, not state anyone
// should bookmark or share — a link to a filtered library should open in
// whichever shape the person following it prefers. `design.md` keeps genuinely
// shareable state in search params; this is the other kind.

import { type ReactNode } from "react";
import { MasonryBoard } from "@/components/masonry-board";
import { useStoredValue, writeStoredValue } from "@/components/use-stored-value";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { dealIntoColumns } from "@/lib/code-library";

export type CodeLibraryViewMode = "list" | "board";

const VIEW_MODE_KEY = "code-library:view-mode";

const OPTIONS = [
  { key: "list" as const, label: "List", hint: "One snippet per row" },
  { key: "board" as const, label: "Board", hint: "Cards in balanced columns" },
];

export interface CodeLibraryCard {
  id: number;
  /** The card, rendered on the server. */
  node: ReactNode;
  /**
   * Roughly how tall it will render, from `estimateSnippetCardHeight`.
   *
   * Carried alongside the node because the board balances columns by height and
   * a `ReactNode` cannot be measured — by the time the cards reach this
   * component they are opaque, so the estimate has to travel with them.
   */
  weight: number;
}

export interface CodeLibraryBand {
  /** A heading above this group, or `""` for none. */
  label: string;
  /** One pre-rendered card per snippet, keyed. Built on the server. */
  cards: CodeLibraryCard[];
}

export function CodeLibraryViewMode({ bands }: { bands: CodeLibraryBand[] }) {
  // The shared localStorage store: the server (no storage) starts everyone on the
  // list, and the switch follows along in a second window too.
  const mode: CodeLibraryViewMode = useStoredValue(VIEW_MODE_KEY) === "board" ? "board" : "list";

  function choose(next: CodeLibraryViewMode) {
    writeStoredValue(VIEW_MODE_KEY, next);
  }

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <ViewModeSwitch
          options={OPTIONS}
          value={mode}
          onChange={choose}
          label="View"
          // Two short labels, so the segmented row fits a 390px screen with room
          // to spare and a full-width dropdown above every list would be far
          // heavier than the choice deserves.
          compact="segments"
        />
      </div>

      {/* The switch sits above *all* the bands rather than one per band: it is
          one choice about this screen, and two switches on one page would let
          the pinned band and the rest disagree about their own shape. */}
      {bands.map((band) => (
        <div key={band.label} className="space-y-3">
          {band.label !== "" && (
            <h2 className="text-xs uppercase tracking-wide text-muted">{band.label}</h2>
          )}

          {mode === "board" ? (
            // One column on a phone, three on a desktop — the board's own
            // defaults, stated rather than inherited so a change there is a
            // visible change here.
            <MasonryBoard
              items={band.cards}
              itemKey={(card) => card.id}
              renderItem={(card) => card.node}
              // Shortest column first, by the estimate each card carries.
              // Round-robin would keep reading order and ignore height, which
              // is the ragged bottom a board exists to avoid.
              deal={(cards, count) => dealIntoColumns(cards, count, (card) => card.weight)}
              columns={{ compact: 1, wide: 3 }}
            />
          ) : (
            <ul className="space-y-3">
              {band.cards.map((card) => (
                <li key={card.id}>{card.node}</li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}
