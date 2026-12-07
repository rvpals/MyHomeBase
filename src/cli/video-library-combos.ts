import { readFileSync } from "node:fs";
import {
  UNGROUPED_VIDEO_COMBO_LABEL,
  applyVideoCombo,
  clearVideoComboGroupIcon,
  deleteVideoCombo,
  deleteVideoComboGroup,
  describeVideoCombo,
  getVideoComboByName,
  getVideoComboGroupByName,
  groupVideoCombos,
  listVideoComboGroups,
  listVideoCombos,
  saveVideoCombo,
  saveVideoComboGroup,
  searchVideoCombos,
  setVideoComboGroupIcon,
  splitPrefillList,
  type VideoComboGroup,
  type VideoTaxonomyCombo,
} from "@/lib/video-library";
import { deps } from "@/lib/wiring";
import { mimeTypeForFile } from "./journal-templates";
import { parseFlags } from "./parse-flags";

/**
 * Video Library taxonomy combos (migration 0198) from the terminal — the same use-cases
 * the Meta Data screen's "Prefill Tags & Category Combo" tab drives.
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
  const [subcommand, ...rest] = args;
  const flags = parseFlags(rest);

  try {
    switch (subcommand) {
      case "list":
        return printList(flags.search);
      case "show":
        return printOne(flags.name);
      case "apply":
        return printApplied(flags.name);
      case "set":
        return setCombo(flags);
      case "delete":
        return removeCombo(flags.name);
      case "groups":
        return printGroups();
      case "group-set":
        return setGroup(flags);
      case "group-delete":
        return removeGroup(flags.name);
      case "group-set-icon":
        return setGroupIcon(flags.name, flags.file);
      case "group-clear-icon":
        return clearGroupIcon(flags.name);
      default:
        fail(
          `Unknown subcommand "${subcommand ?? "(none)"}". Use: list | show | apply | set | delete | groups | group-set | group-delete | group-set-icon | group-clear-icon`,
        );
    }
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error));
  }
}

function fail(message: string): void {
  console.error(message);
  process.exitCode = 1;
}

function printCombo(combo: VideoTaxonomyCombo): void {
  console.log(`${combo.name}  [${combo.group?.name ?? UNGROUPED_VIDEO_COMBO_LABEL}]`);
  if (combo.description !== "") console.log(`  ${combo.description}`);
  console.log(`  ${describeVideoCombo(combo)}`);
}

function printList(search: string | undefined): void {
  const all = listVideoCombos(deps.videoLibraryRepo);
  const combos = search ? searchVideoCombos(all, search) : all;
  if (combos.length === 0) {
    console.log(search ? `No combo matches "${search}".` : "No combos.");
    return;
  }
  for (const combo of combos) {
    printCombo(combo);
    console.log("");
  }
}

function mustFindCombo(name: string | undefined): VideoTaxonomyCombo | undefined {
  if (!name) {
    fail("Pass --name.");
    return undefined;
  }
  const combo = getVideoComboByName(deps.videoLibraryRepo, name);
  if (!combo) fail(`No combo named "${name}".`);
  return combo;
}

function printOne(name: string | undefined): void {
  const combo = mustFindCombo(name);
  if (combo) printCombo(combo);
}

/** The two lists a video would end up with — the replace rule lives in lib; this prints. */
function printApplied(name: string | undefined): void {
  const combo = mustFindCombo(name);
  if (!combo) return;
  const next = applyVideoCombo(combo);
  console.log(`Categories   ${next.categories.join(", ") || "(cleared)"}`);
  console.log(`Tags         ${next.tags.join(", ") || "(cleared)"}`);
}

function setCombo(flags: Record<string, string>): void {
  if (!flags.name) return fail("Pass --name.");
  const existing = getVideoComboByName(deps.videoLibraryRepo, flags.name);

  // Presence of the key, not its truthiness: `--tags ""` clears, an omitted flag keeps.
  const categories = "categories" in flags ? splitPrefillList(flags.categories ?? "") : (existing?.categories ?? []);
  const tags = "tags" in flags ? splitPrefillList(flags.tags ?? "") : (existing?.tags ?? []);

  let groupId: number | null | undefined;
  if ("group" in flags) {
    const groupName = (flags.group ?? "").trim();
    if (groupName === "") groupId = null;
    else {
      const group = getVideoComboGroupByName(deps.videoLibraryRepo, groupName);
      if (!group) return fail(`No group named "${groupName}". Create it with group-set.`);
      groupId = group.id;
    }
  }

  const saved = saveVideoCombo(deps.videoLibraryRepo, {
    id: existing?.id,
    name: existing?.name ?? flags.name,
    description: flags.description ?? existing?.description ?? "",
    categories,
    tags,
    groupId,
  });
  console.log(`Saved "${saved.name}".`);
  console.log(`  ${describeVideoCombo(saved)}`);
}

function removeCombo(name: string | undefined): void {
  const combo = mustFindCombo(name);
  if (!combo) return;
  deleteVideoCombo(deps.videoLibraryRepo, combo.id);
  console.log(`Deleted "${combo.name}".`);
}

/** Each group with its combos, Ungrouped last — the picker's two steps, flattened. */
function printGroups(): void {
  const groups = listVideoComboGroups(deps.videoLibraryRepo);
  const sections = groupVideoCombos(listVideoCombos(deps.videoLibraryRepo), groups);
  if (sections.length === 0) {
    console.log("No groups and no combos.");
    return;
  }
  for (const section of sections) {
    const full = groups.find((group) => group.id === section.group?.id);
    const icon = section.group?.iconMimeType ? " [icon]" : "";
    console.log(`${section.group?.name ?? UNGROUPED_VIDEO_COMBO_LABEL}${icon} (${section.combos.length})`);
    if (full && full.description !== "") console.log(`  ${full.description}`);
    for (const combo of section.combos) console.log(`  - ${combo.name}`);
    console.log("");
  }
}

function mustFindGroup(name: string | undefined): VideoComboGroup | undefined {
  if (!name) {
    fail("Pass --name.");
    return undefined;
  }
  const group = getVideoComboGroupByName(deps.videoLibraryRepo, name);
  if (!group) fail(`No group named "${name}".`);
  return group;
}

function setGroup(flags: Record<string, string>): void {
  if (!flags.name) return fail("Pass --name.");
  const existing = getVideoComboGroupByName(deps.videoLibraryRepo, flags.name);
  const saved = saveVideoComboGroup(deps.videoLibraryRepo, {
    id: existing?.id,
    name: flags.rename ?? existing?.name ?? flags.name,
    description: flags.description ?? existing?.description ?? "",
  });
  console.log(`Saved the group "${saved.name}".`);
}

function removeGroup(name: string | undefined): void {
  const group = mustFindGroup(name);
  if (!group) return;
  const moved = deleteVideoComboGroup(deps.videoLibraryRepo, group.id);
  console.log(`Deleted the group "${group.name}"; ${moved} combo(s) moved to ${UNGROUPED_VIDEO_COMBO_LABEL}.`);
}

function setGroupIcon(name: string | undefined, file: string | undefined): void {
  const group = mustFindGroup(name);
  if (!group) return;
  if (!file) return fail("Pass --file with a path to a PNG, JPEG, WebP or GIF.");
  const mimeType = mimeTypeForFile(file);
  if (!mimeType) return fail(`Can't tell the image type of "${file}" — use .png, .jpg, .webp or .gif.`);
  let base64Data: string;
  try {
    base64Data = readFileSync(file).toString("base64");
  } catch {
    return fail(`Couldn't read "${file}".`);
  }
  setVideoComboGroupIcon(deps.videoLibraryRepo, group.id, { mimeType, base64Data });
  console.log(`Set the icon for "${group.name}" from ${file}.`);
}

function clearGroupIcon(name: string | undefined): void {
  const group = mustFindGroup(name);
  if (!group) return;
  clearVideoComboGroupIcon(deps.videoLibraryRepo, group.id);
  console.log(`Cleared the icon for "${group.name}".`);
}
