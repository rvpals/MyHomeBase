"use server";

// Server actions for the New Entry form's unsaved draft (migration 0219): the form
// saves it while the writer types and removes it on Save/Clear/Discard, and the
// "continue writing?" prompt removes it on request. Each action authorises first and
// only ever touches the signed-in reader's own row: the user id comes from the
// session, never from the caller.
//
// No revalidatePath: the save fires every few seconds while typing, and nothing on
// the screen reads the stored draft mid-session. The next page load reads it fresh.

import { discardJournalDraft, saveJournalDraft } from "@/lib/journal";
import { deps } from "@/lib/wiring";
import { requireModuleAccess } from "../../require-access";

const JOURNAL_MODULE_SLUG = "journal";

export interface JournalDraftActionResult {
  ok: boolean;
  error?: string;
}

/** Replaces the reader's server draft. `draft` is checked by the library, not trusted. */
export async function saveJournalDraftAction(draft: unknown): Promise<JournalDraftActionResult> {
  const reader = await requireModuleAccess(JOURNAL_MODULE_SLUG);
  try {
    saveJournalDraft(deps.journalDraftRepo, reader.id, draft);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Failed to keep the draft." };
  }
}

/** Removes the reader's server draft. Nothing happens when there is none. */
export async function discardJournalDraftAction(): Promise<JournalDraftActionResult> {
  const reader = await requireModuleAccess(JOURNAL_MODULE_SLUG);
  try {
    discardJournalDraft(deps.journalDraftRepo, reader.id);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Failed to remove the draft." };
  }
}
