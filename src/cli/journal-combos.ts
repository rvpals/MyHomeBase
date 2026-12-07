import { readFileSync } from "node:fs";
import {
  UNGROUPED_COMBO_LABEL,
  applyTaxonomyCombo,
  clearTaxonomyComboGroupIcon,
  deleteTaxonomyCombo,
  deleteTaxonomyComboGroup,
  describeTaxonomyCombo,
  getTaxonomyComboByName,
  getTaxonomyComboGroupByName,
  groupTaxonomyCombos,
  listTaxonomyComboGroups,
  listTaxonomyCombos,
  saveTaxonomyCombo,
  saveTaxonomyComboGroup,
  searchTaxonomyCombos,
  setTaxonomyComboGroupIcon,
  type JournalTaxonomyCombo,
  type JournalTaxonomyComboGroup,
} from "@/lib/journal";
import { deps } from "@/lib/wiring";
import { mimeTypeForFile } from "./journal-templates";
import { parseFlags } from "./parse-flags";

/**
 * Journal taxonomy combos from the terminal — the same use-cases the Meta Data
 * screen's "Prefill Tags & Category Combo" tab drives.
 *
 *   journal-combos list
 *   journal-combos list --search gym
 *   journal-combos show   --name "Gym"
 *   journal-combos apply  --name "Gym"
 *   journal-combos set    --name "Gym" --categories "HEALTH,SPORT" --tags "gym weights"
 *   journal-combos set    --name "Gym" --description "Weights day."
 *   journal-combos delete --name "Gym"
 *   journal-combos set    --name "Dentist" --group "Medical"   (--group "" = Ungrouped)
 *
 * Groups (migration 0197):
 *   journal-combos groups
 *   journal-combos group-set        --name "Medical" [--description "…"] [--rename "Health"]
 *   journal-combos group-delete     --name "Medical"    (its combos move to Ungrouped)
 *   journal-combos group-set-icon   --name "Medical" --file ./medical.png
 *   journal-combos group-clear-icon --name "Medical"
 *
 * An omitted `--group` on `set` leaves the combo's group as it was.
 *
 * `apply` prints the two lists an entry would end up with — which is the proof
 * that the replace really lives in `src/lib/`, since this file only prints.
 *
 * `set` is an upsert of the whole combo, creating it if it does not exist. Unlike
 * `journal-templates set` (one field per invocation, because a template's field
 * list is unbounded) a combo has only four fields, so taking them all at once is
 * the shorter road. An omitted `--categories` or `--tags` leaves that list as it
 * was; `--categories ""` clears it, which is a real value — applying a combo with
 * an empty list clears that field on the entry (migration 0177).
 */
export async function journalCombosCommand(args: string[]): Promise<void> {
  const [subcommand, ...rest] = args;
  const flags = parseFlags(rest);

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
      return remove(flags.name);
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
      console.error(`Unknown subcommand "${subcommand ?? "(none)"}".`);
      console.error(
        "Use: list | show | apply | set | delete | groups | group-set | group-delete | group-set-icon | group-clear-icon",
      );
      process.exitCode = 1;
  }
}

function fail(message: string): void {
  console.error(message);
  process.exitCode = 1;
}

/** Each group with its combos, Ungrouped last — the picker's two steps, flattened. */
function printGroups(): void {
  const groups = listTaxonomyComboGroups(deps.journalRepo);
  const sections = groupTaxonomyCombos(listTaxonomyCombos(deps.journalRepo), groups);
  if (sections.length === 0) {
    console.log("No groups and no combos.");
    return;
  }
  for (const section of sections) {
    const full = groups.find((group) => group.id === section.group?.id);
    const icon = section.group?.iconMimeType ? " [icon]" : "";
    console.log(`${section.group?.name ?? UNGROUPED_COMBO_LABEL}${icon} (${section.combos.length})`);
    if (full && full.description !== "") console.log(`  ${full.description}`);
    for (const combo of section.combos) console.log(`  - ${combo.name}`);
    console.log("");
  }
}

function mustFindGroup(name: string | undefined): JournalTaxonomyComboGroup | undefined {
  if (!name) {
    fail("Pass --name.");
    return undefined;
  }
  const group = getTaxonomyComboGroupByName(deps.journalRepo, name);
  if (!group) fail(`No group named "${name}".`);
  return group;
}

function setGroup(flags: Record<string, string>): void {
  if (!flags.name) return fail("Pass --name.");
  const existing = getTaxonomyComboGroupByName(deps.journalRepo, flags.name);
  try {
    const saved = saveTaxonomyComboGroup(deps.journalRepo, {
      id: existing?.id,
      name: flags.rename ?? existing?.name ?? flags.name,
      description: flags.description ?? existing?.description ?? "",
    });
    console.log(`Saved the group "${saved.name}".`);
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error));
  }
}

function removeGroup(name: string | undefined): void {
  const group = mustFindGroup(name);
  if (!group) return;
  const moved = deleteTaxonomyComboGroup(deps.journalRepo, group.id);
  console.log(`Deleted the group "${group.name}"; ${moved} combo(s) moved to ${UNGROUPED_COMBO_LABEL}.`);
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
  try {
    setTaxonomyComboGroupIcon(deps.journalRepo, group.id, { mimeType, base64Data });
    console.log(`Set the icon for "${group.name}" from ${file}.`);
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error));
  }
}

function clearGroupIcon(name: string | undefined): void {
  const group = mustFindGroup(name);
  if (!group) return;
  clearTaxonomyComboGroupIcon(deps.journalRepo, group.id);
  console.log(`Cleared the icon for "${group.name}".`);
}

function printOneTo(combo: JournalTaxonomyCombo): void {
  console.log(`${combo.name}  [${combo.group?.name ?? UNGROUPED_COMBO_LABEL}]`);
  if (combo.description !== "") console.log(`  ${combo.description}`);
  console.log(`  ${describeTaxonomyCombo(combo)}`);
}

function printList(search: string | undefined): void {
  const all = listTaxonomyCombos(deps.journalRepo);
  // The same matching rule the picker's search box applies — see
  // searchTaxonomyCombos on why that lives in lib rather than in either caller.
  const combos = search ? searchTaxonomyCombos(all, search) : all;
  if (combos.length === 0) {
    console.log(search ? `No combo matches "${search}".` : "No combos.");
    return;
  }
  for (const combo of combos) {
    printOneTo(combo);
    console.log("");
  }
}

/** Looks a combo up, reporting and exiting non-zero when it isn't found. */
function mustFind(name: string | undefined): JournalTaxonomyCombo | undefined {
  if (!name) {
    console.error("Pass --name.");
    process.exitCode = 1;
    return undefined;
  }
  const combo = getTaxonomyComboByName(deps.journalRepo, name);
  if (!combo) {
    console.error(`No combo named "${name}".`);
    process.exitCode = 1;
    return undefined;
  }
  return combo;
}

function printOne(name: string | undefined): void {
  const combo = mustFind(name);
  if (!combo) return;
  printOneTo(combo);
}

function printApplied(name: string | undefined): void {
  const combo = mustFind(name);
  if (!combo) return;
  const selection = applyTaxonomyCombo(combo);
  // Printed as "(cleared)" rather than as a blank line, because an empty list is
  // a real instruction here and a blank line would read as a bug.
  console.log(`Categories   ${selection.categories.join(", ") || "(cleared)"}`);
  console.log(`Tags         ${selection.tags.join(", ") || "(cleared)"}`);
}

/**
 * Splits a flag's value into names.
 *
 * Comma **or** whitespace, for both lists, because a shell makes quoting commas
 * awkward and the two separators cannot be confused here — no category or tag
 * name in this journal contains either. (The web form has no such problem: it
 * collects chips.)
 */
function splitNames(value: string): string[] {
  return value
    .split(/[,\s]+/)
    .map((name) => name.trim())
    .filter((name) => name !== "");
}

function setCombo(flags: Record<string, string>): void {
  const name = flags.name;
  if (!name) {
    console.error("Pass --name.");
    process.exitCode = 1;
    return;
  }

  const existing = getTaxonomyComboByName(deps.journalRepo, name);

  // Presence of the key, not truthiness of the value: `--categories ""` must
  // clear the list, and an omitted flag must leave it alone. Those are different
  // instructions and `flags.categories || existing` would conflate them.
  const categories =
    "categories" in flags ? splitNames(flags.categories ?? "") : (existing?.categories ?? []);
  const tags = "tags" in flags ? splitNames(flags.tags ?? "") : (existing?.tags ?? []);

  // Same presence rule: omitted keeps the group, `--group ""` ungroups.
  let groupId: number | null | undefined;
  if ("group" in flags) {
    const groupName = (flags.group ?? "").trim();
    if (groupName === "") groupId = null;
    else {
      const group = getTaxonomyComboGroupByName(deps.journalRepo, groupName);
      if (!group) return fail(`No group named "${groupName}". Create it with group-set.`);
      groupId = group.id;
    }
  }

  try {
    const saved = saveTaxonomyCombo(deps.journalRepo, {
      id: existing?.id,
      name: existing?.name ?? name,
      description: flags.description ?? existing?.description ?? "",
      categories,
      tags,
      groupId,
    });
    console.log(`Saved "${saved.name}".`);
    console.log(`  ${describeTaxonomyCombo(saved)}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

function remove(name: string | undefined): void {
  const combo = mustFind(name);
  if (!combo) return;
  deleteTaxonomyCombo(deps.journalRepo, combo.id);
  console.log(`Deleted "${combo.name}".`);
}
