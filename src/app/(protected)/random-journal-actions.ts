"use server";

// The home Random Journal card's one action: pick another entry.
//
// Guarded by the Journal's own slug, not `requireUser()`, for the reason
// `todo-widget-actions.ts` gives: a home-screen card drawing a module's data does not
// make that data the home screen's. Someone without the Journal can't read an entry
// through this card any more than through the module.
//
// The threshold is read here from Preferences, never taken from the client — the card
// only says which entry it is showing, so the reroll can avoid repeating it.

import { z } from "zod";
import { pickRandomSubstantialEntry } from "@/lib/journal";
import { deps } from "@/lib/wiring";
import { configuredSubstantialMinWords } from "./modules/[slug]/journal-substantial";
import { toRandomJournalCard, type RandomJournalCard } from "./random-journal-card";
import { requireModuleAccess } from "./require-access";

/** The module these rows belong to, matched exactly by `requireModuleAccess`. */
const ACCESS_MODULE_SLUG = "journal";

const currentIdSchema = z.number().int().positive().optional();

export type RandomJournalResult =
  | { ok: true; card: RandomJournalCard | null }
  | { ok: false; error: string };

export async function pickAnotherRandomJournalAction(
  currentId?: number,
): Promise<RandomJournalResult> {
  try {
    // Inside the `try`, as in todo-widget-actions.ts, so a denial renders in the card
    // rather than as an unhandled rejection.
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    const excludeId = currentIdSchema.parse(currentId);
    const entry = pickRandomSubstantialEntry(
      deps.journalRepo,
      configuredSubstantialMinWords(),
      excludeId,
    );
    return { ok: true, card: entry ? toRandomJournalCard(entry) : null };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Could not pick another entry.",
    };
  }
}
