import { discardJournalDraft, getJournalDraft, journalDraftPreview } from "@/lib/journal";
import { deps } from "@/lib/wiring";
import { parseFlags } from "./parse-flags";

/**
 * A user's unsaved New Entry draft as the server keeps it (migration 0219), by the
 * same library calls the Journal's "continue writing?" prompt makes. Only the server
 * copy: a browser's own copy is out of the terminal's reach.
 *
 *   journal-draft --user 1            show it
 *   journal-draft --user 1 --discard  remove it
 */
export async function journalDraftCommand(args: string[]): Promise<void> {
  const flags = parseFlags(args);
  const userId = Number(flags.user);
  if (!Number.isInteger(userId) || userId < 1) {
    console.error("Whose draft? Pass --user <id>. `npm run cli -- list-users` shows them.");
    process.exitCode = 1;
    return;
  }

  if ("discard" in flags) {
    discardJournalDraft(deps.journalDraftRepo, userId);
    console.log(`Removed user ${userId}'s journal draft, if there was one.`);
    return;
  }

  const draft = getJournalDraft(deps.journalDraftRepo, userId);
  if (!draft) {
    console.log(`User ${userId} has no journal draft on the server.`);
    return;
  }
  console.log(`Last edited: ${draft.savedAt}`);
  console.log(`Entry date:  ${draft.date || "(none)"}`);
  console.log(`Preview:     ${journalDraftPreview(draft) || "(no title or content)"}`);
  if (draft.categories.length > 0) console.log(`Categories:  ${draft.categories.join(", ")}`);
  if (draft.tags.length > 0) console.log(`Tags:        ${draft.tags.join(", ")}`);
  console.log("");
  console.log(draft.content);
}
