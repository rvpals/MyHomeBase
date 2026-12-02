import { pickRandomSubstantialEntry, resolveJournalPreferences } from "@/lib/journal";
import { listModuleSettingsFor } from "@/lib/module-settings";
import { getModuleBySlug } from "@/lib/modules";
import { deps } from "@/lib/wiring";
import { parseFlags } from "./parse-flags";

/**
 * The home screen's Random Journal card from the terminal: one substantial entry,
 * picked at random by the same library call the card and its reroll make.
 *
 *   journal-random
 *   journal-random --min-words 40
 *   journal-random --exclude 123
 *
 * The threshold is Journal → Preferences → Substantial entry unless `--min-words`
 * overrides it for this run; the override is not saved.
 */
export async function journalRandomCommand(args: string[]): Promise<void> {
  const flags = parseFlags(args);

  const journalModule = getModuleBySlug(deps.moduleRepo, "journal");
  const configured = resolveJournalPreferences(
    journalModule ? listModuleSettingsFor(deps.moduleSettingsRepo, journalModule.id) : [],
  ).substantialMinWords;

  const minWords = flags["min-words"] !== undefined ? Number(flags["min-words"]) : configured;
  const excludeId = flags.exclude !== undefined ? Number(flags.exclude) : undefined;
  if (!Number.isFinite(minWords) || (excludeId !== undefined && !Number.isInteger(excludeId))) {
    console.error("--min-words and --exclude must be numbers.");
    process.exitCode = 1;
    return;
  }

  const entry = pickRandomSubstantialEntry(deps.journalRepo, minWords, excludeId);
  if (!entry) {
    console.log(`No entries longer than ${minWords} words.`);
    return;
  }

  console.log(`#${entry.id}  ${entry.date}  ${entry.title.trim() || "(untitled)"}`);
  if (entry.categories.length > 0) console.log(`Categories: ${entry.categories.join(", ")}`);
  console.log("");
  console.log(entry.content);
}
