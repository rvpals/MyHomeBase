import { splitPrefillList } from "@/lib/documents";
import { deps } from "@/lib/wiring";
import { runTaxonomyCombosCommand } from "./taxonomy-combos-command";

/**
 * Document Library taxonomy combos (migration 0199) from the terminal — the same use-cases
 * the Meta Data screen's "Prefill Tags & Category Combo" tab drives. The subcommands are
 * the shared ones in `taxonomy-combos-command.ts`, identical to `video-library-combos`.
 *
 *   documents-combos list [--search house]
 *   documents-combos show   --name "Tax"
 *   documents-combos apply  --name "Tax"
 *   documents-combos set    --name "Tax" --categories "Tax" --tags "2026,House" [--description "…"]
 *   documents-combos set    --name "Tax" --group "Finance"   (--group "" = Ungrouped)
 *   documents-combos delete --name "Tax"
 *
 *   documents-combos groups
 *   documents-combos group-set        --name "Finance" [--description "…"] [--rename "Money"]
 *   documents-combos group-delete     --name "Finance"   (its combos move to Ungrouped)
 *   documents-combos group-set-icon   --name "Finance" --file ./finance.png
 *   documents-combos group-clear-icon --name "Finance"
 *
 * Lists are COMMA-separated (not whitespace, unlike journal-combos): a document tag may hold
 * a space. An omitted list flag keeps the stored list; `--tags ""` clears it.
 */
export async function documentsCombosCommand(args: string[]): Promise<void> {
  return runTaxonomyCombosCommand(args, { repo: deps.documentsRepo, splitList: splitPrefillList });
}
