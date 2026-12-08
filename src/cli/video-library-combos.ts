import { splitPrefillList } from "@/lib/video-library";
import { deps } from "@/lib/wiring";
import { runTaxonomyCombosCommand } from "./taxonomy-combos-command";

/**
 * Video Library taxonomy combos (migration 0198) from the terminal — the same use-cases
 * the Meta Data screen's "Prefill Tags & Category Combo" tab drives. The subcommands are
 * the shared ones in `taxonomy-combos-command.ts`, identical to `documents-combos`.
 *
 *   video-library-combos list [--search beach]
 *   video-library-combos show   --name "Surf"
 *   video-library-combos apply  --name "Surf"
 *   video-library-combos set    --name "Surf" --categories "Sport" --tags "Beach,Sea" [--description "…"]
 *   video-library-combos set    --name "Surf" --group "Travel"   (--group "" = Ungrouped)
 *   video-library-combos delete --name "Surf"
 *
 *   video-library-combos groups
 *   video-library-combos group-set        --name "Travel" [--description "…"] [--rename "Trips"]
 *   video-library-combos group-delete     --name "Travel"   (its combos move to Ungrouped)
 *   video-library-combos group-set-icon   --name "Travel" --file ./travel.png
 *   video-library-combos group-clear-icon --name "Travel"
 *
 * Lists are COMMA-separated (not whitespace, unlike journal-combos): a video tag may hold
 * a space. An omitted list flag keeps the stored list; `--tags ""` clears it.
 */
export async function videoLibraryCombosCommand(args: string[]): Promise<void> {
  return runTaxonomyCombosCommand(args, { repo: deps.videoLibraryRepo, splitList: splitPrefillList });
}
