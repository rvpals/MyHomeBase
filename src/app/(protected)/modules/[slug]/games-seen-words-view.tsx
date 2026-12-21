"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { PICTIONARY_TIERS, type PictionarySeenCount, type PictionaryTier } from "@/lib/games";
import { resetSeenWordsAction } from "./games-actions";

// Pictionary's word history, on Games → Configuration: how far through each tier's
// words the household is, and a reset per tier or for all of them.
//
// Counting and the cycle rule live in @/lib/games (`countSeenWords`, `recordDealtWord`);
// this file shows the numbers and calls the reset. Same section card and `Button` as
// `GamesWordsView` beside it.

const TIER_LABEL: Record<PictionaryTier, string> = {
  easy: "Easy",
  medium: "Medium",
  hard: "Hard",
};

export function GamesSeenWordsView({
  counts,
}: {
  counts: Record<PictionaryTier, PictionarySeenCount>;
}) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function reset(tier?: PictionaryTier) {
    const scope = tier ? `the ${TIER_LABEL[tier].toLowerCase()} word history` : "all word history";
    if (!window.confirm(`Forget ${scope}? Every word in it can come up again.`)) return;

    setBusy(true);
    setError(undefined);
    const result = await resetSeenWordsAction(tier);
    setBusy(false);
    if (!result.ok) setError(result.error);
    else router.refresh();
  }

  const anySeen = PICTIONARY_TIERS.some((tier) => counts[tier].seen > 0);

  return (
    <section className="rounded-xl border border-line bg-paper-raised p-5">
      <h2 className="font-display text-base text-ink">Pictionary word history</h2>
      <p className="mt-1 text-sm text-muted">
        Every word dealt is remembered for the whole household, so a new game draws words
        nobody has seen yet. When every word in a tier has come up, that tier starts over
        by itself.
      </p>

      <ul className="mt-4 flex flex-col divide-y divide-line border-t border-line">
        {PICTIONARY_TIERS.map((tier) => (
          <li key={tier} className="flex items-center justify-between gap-3 py-2">
            <span className="text-sm text-ink">{TIER_LABEL[tier]}</span>
            <span className="flex items-center gap-3">
              <span className="whitespace-nowrap text-xs text-muted">
                {counts[tier].seen} of {counts[tier].total} used
              </span>
              <Button
                size="sm"
                variant="secondary"
                disabled={busy || counts[tier].seen === 0}
                onClick={() => reset(tier)}
              >
                Reset
              </Button>
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-3 flex items-center justify-between gap-3">
        {error ? <p className="text-sm text-danger">{error}</p> : <span />}
        <Button size="sm" variant="danger" disabled={busy || !anySeen} onClick={() => reset()}>
          Reset all
        </Button>
      </div>
    </section>
  );
}
