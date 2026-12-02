import { clampSubstantialMinWords } from "./body-length";
import type { JournalEntry } from "./types";

// The home screen's Random Journal card: one entry, picked at random, from the
// population the Entries browser's Substantial Entries tab lists.

/**
 * The one read the card needs.
 *
 * A narrow port of its own rather than a new member of `JournalRepository`:
 * that interface is implemented in full by several test fakes, and none of them
 * has any business knowing about a home-screen card. `SqliteJournalRepository`
 * implements both, which is what `deps.journalRepo` is.
 */
export interface RandomJournalEntryReader {
  /**
   * One random entry whose body runs past `minWords` words (the Substantial
   * Entries rule: not encrypted, strictly more than `minWords`), excluding Log
   * entries and the entry `excludeId` if given. `undefined` when nothing qualifies.
   */
  pickRandomSubstantialEntry(minWords: number, excludeId?: number): JournalEntry | undefined;
}

/**
 * A random substantial entry, or `undefined` when the journal has none.
 *
 * `minWords` is the Preferences threshold (`substantialMinWords`); it is clamped
 * here too, so a caller handing in a raw number can't ask for "more than zero
 * words" and get every scrap of text back.
 *
 * `excludeId` is the entry already on the card, so "pick another" never hands
 * back the same one. When it is the *only* substantial entry, the exclusion is
 * dropped and that entry comes back again — a card that went blank on reroll
 * would read as broken rather than as "there's only one".
 */
export function pickRandomSubstantialEntry(
  repo: RandomJournalEntryReader,
  minWords: number,
  excludeId?: number,
): JournalEntry | undefined {
  const threshold = clampSubstantialMinWords(minWords);
  if (excludeId === undefined) return repo.pickRandomSubstantialEntry(threshold);
  return (
    repo.pickRandomSubstantialEntry(threshold, excludeId) ??
    repo.pickRandomSubstantialEntry(threshold)
  );
}
