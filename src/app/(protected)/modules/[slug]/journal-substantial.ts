import { DEFAULT_SUBSTANTIAL_MIN_WORDS, resolveJournalPreferences } from "@/lib/journal";
import { listModuleSettingsFor } from "@/lib/module-settings";
import { getModuleBySlug } from "@/lib/modules";
import { deps } from "@/lib/wiring";

// The Journal's "substantial entry" threshold, for every server-side caller that needs
// it: the Entries browser's Substantial Entries tab, the home screen's Random Journal
// card and its reroll. A plain module for the reason `journal-photo-root.ts` is one —
// `"use server"` files may only export async functions — and so all three read the same
// setting the same way, and the tab and the card can never disagree about what counts.

const JOURNAL_MODULE_SLUG = "journal";

/** Journal → Preferences → "Substantial entry", or the shipped default of ten. */
export function configuredSubstantialMinWords(): number {
  const journalModule = getModuleBySlug(deps.moduleRepo, JOURNAL_MODULE_SLUG);
  if (!journalModule) return DEFAULT_SUBSTANTIAL_MIN_WORDS;
  return resolveJournalPreferences(
    listModuleSettingsFor(deps.moduleSettingsRepo, journalModule.id),
  ).substantialMinWords;
}
