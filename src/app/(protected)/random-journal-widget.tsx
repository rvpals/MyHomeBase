"use client";

// One-off home-screen widget (not a registered shared component), modelled on
// today-in-history-widget.tsx: same card, same title controls, same module badge.
//
// Narrow screens: nothing changes shape. The card fills the single home column, and the
// body is clamped to eight lines so one long entry can't push every other card off a
// phone screen — the full text is one tap away on the entry page.

import Link from "next/link";
import { useState, useTransition } from "react";
import { Button } from "@/components/button";
import { CollapsibleCard } from "@/components/collapsible-card";
import { PopUpHint } from "@/components/popup-hint";
import { ModuleIcon } from "@/components/module-icons";
import { TreeIcon } from "@/components/tree-icons";
import { pickAnotherRandomJournalAction } from "./random-journal-actions";
import type { RandomJournalCard } from "./random-journal-card";

export function RandomJournalWidget({
  initialCard,
  minWords,
  icon,
  className,
}: {
  initialCard: RandomJournalCard | null;
  /** The Preferences threshold, only so the empty state and About note can name it. */
  minWords: number;
  /** The journal module's own icon name — see TodayInHistoryWidget. */
  icon?: string;
  className?: string;
}) {
  const [card, setCard] = useState(initialCard);
  const [error, setError] = useState<string | undefined>(undefined);
  const [isPending, startTransition] = useTransition();

  function pickAnother() {
    setError(undefined);
    startTransition(async () => {
      const result = await pickAnotherRandomJournalAction(card?.id);
      if (result.ok) setCard(result.card);
      else setError(result.error);
    });
  }

  const entryHref = card ? `/modules/journal/entries/${card.id}` : undefined;

  return (
    <CollapsibleCard
      title="Random Journal"
      titleIcon={icon && <ModuleIcon slug="journal" name={icon} className="h-4 w-4" />}
      className={className}
      // Beside the title, as on Today In History. No icon slots: `refresh` and `rocket`
      // are buttons and live in `ALWAYS_CLASSIC`.
      titleAction={
        <div className="flex items-center gap-2">
          <PopUpHint
            title="About"
            content={`A journal entry picked at random each time you open the home screen. Only entries with more than ${minWords} words are drawn — change the number in Journal → Preferences → Substantial entry. Logged activities and encrypted entries are never picked.`}
          />
          <Button
            size="sm"
            variant="secondary"
            onClick={pickAnother}
            disabled={isPending || !card}
            title="Pick another entry"
            ariaLabel="Pick another entry"
          >
            <TreeIcon name="refresh" className={`h-4 w-4 ${isPending ? "animate-spin" : ""}`} />
          </Button>
          <Button
            size="sm"
            variant="secondary"
            href="/modules/journal"
            title="Launch My Journal"
            ariaLabel="Launch My Journal"
          >
            <TreeIcon name="rocket" className="h-4 w-4" />
          </Button>
        </div>
      }
      defaultOpen={card !== null}
    >
      {error && <p className="mb-2 text-sm text-red-400">{error}</p>}

      {card ? (
        <article className="flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-sm text-muted">{card.date}</span>
            {card.categories.length > 0 && (
              <span className="text-xs text-muted">{card.categories.join(", ")}</span>
            )}
          </div>
          {card.title.trim() !== "" && (
            <Link href={entryHref!} className="font-medium text-ink hover:underline">
              {card.title}
            </Link>
          )}
          <p className="line-clamp-[8] whitespace-pre-line break-words text-sm text-ink">
            {card.content}
          </p>
          <Link href={entryHref!} className="self-start text-sm text-brass hover:underline">
            Open entry →
          </Link>
        </article>
      ) : (
        <p className="text-sm text-muted">
          No entries longer than {minWords} words yet.
        </p>
      )}
    </CollapsibleCard>
  );
}
