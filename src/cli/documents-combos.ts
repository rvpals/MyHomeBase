import { readFileSync } from "node:fs";
import {
  UNGROUPED_DOCUMENT_COMBO_LABEL,
  applyDocumentCombo,
  clearDocumentComboGroupIcon,
  deleteDocumentCombo,
  deleteDocumentComboGroup,
  describeDocumentCombo,
  getDocumentComboByName,
  getDocumentComboGroupByName,
  groupDocumentCombos,
  listDocumentComboGroups,
  listDocumentCombos,
  saveDocumentCombo,
  saveDocumentComboGroup,
  searchDocumentCombos,
  setDocumentComboGroupIcon,
  splitPrefillList,
  type DocumentComboGroup,
  type DocumentTaxonomyCombo,
} from "@/lib/documents";
import { deps } from "@/lib/wiring";
import { mimeTypeForFile } from "./journal-templates";
import { parseFlags } from "./parse-flags";

/**
 * Document Library taxonomy combos (migration 0199) from the terminal — the same use-cases
 * the Meta Data screen's "Prefill Tags & Category Combo" tab drives.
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

function printCombo(combo: DocumentTaxonomyCombo): void {
  console.log(`${combo.name}  [${combo.group?.name ?? UNGROUPED_DOCUMENT_COMBO_LABEL}]`);
  if (combo.description !== "") console.log(`  ${combo.description}`);
  console.log(`  ${describeDocumentCombo(combo)}`);
}

function printList(search: string | undefined): void {
  const all = listDocumentCombos(deps.documentsRepo);
  const combos = search ? searchDocumentCombos(all, search) : all;
  if (combos.length === 0) {
    console.log(search ? `No combo matches "${search}".` : "No combos.");
    return;
  }
  for (const combo of combos) {
    printCombo(combo);
    console.log("");
  }
}

function mustFindCombo(name: string | undefined): DocumentTaxonomyCombo | undefined {
  if (!name) {
    fail("Pass --name.");
    return undefined;
  }
  const combo = getDocumentComboByName(deps.documentsRepo, name);
  if (!combo) fail(`No combo named "${name}".`);
  return combo;
}

function printOne(name: string | undefined): void {
  const combo = mustFindCombo(name);
  if (combo) printCombo(combo);
}

/** The two lists a document would end up with — the replace rule lives in lib; this prints. */
function printApplied(name: string | undefined): void {
  const combo = mustFindCombo(name);
  if (!combo) return;
  const next = applyDocumentCombo(combo);
  console.log(`Categories   ${next.categories.join(", ") || "(cleared)"}`);
  console.log(`Tags         ${next.tags.join(", ") || "(cleared)"}`);
}

function setCombo(flags: Record<string, string>): void {
  if (!flags.name) return fail("Pass --name.");
  const existing = getDocumentComboByName(deps.documentsRepo, flags.name);

  // Presence of the key, not its truthiness: `--tags ""` clears, an omitted flag keeps.
  const categories = "categories" in flags ? splitPrefillList(flags.categories ?? "") : (existing?.categories ?? []);
  const tags = "tags" in flags ? splitPrefillList(flags.tags ?? "") : (existing?.tags ?? []);

  let groupId: number | null | undefined;
  if ("group" in flags) {
    const groupName = (flags.group ?? "").trim();
    if (groupName === "") groupId = null;
    else {
      const group = getDocumentComboGroupByName(deps.documentsRepo, groupName);
      if (!group) return fail(`No group named "${groupName}". Create it with group-set.`);
      groupId = group.id;
    }
  }

  const saved = saveDocumentCombo(deps.documentsRepo, {
    id: existing?.id,
    name: existing?.name ?? flags.name,
    description: flags.description ?? existing?.description ?? "",
    categories,
    tags,
    groupId,
  });
  console.log(`Saved "${saved.name}".`);
  console.log(`  ${describeDocumentCombo(saved)}`);
}

function removeCombo(name: string | undefined): void {
  const combo = mustFindCombo(name);
  if (!combo) return;
  deleteDocumentCombo(deps.documentsRepo, combo.id);
  console.log(`Deleted "${combo.name}".`);
}

/** Each group with its combos, Ungrouped last — the picker's two steps, flattened. */
function printGroups(): void {
  const groups = listDocumentComboGroups(deps.documentsRepo);
  const sections = groupDocumentCombos(listDocumentCombos(deps.documentsRepo), groups);
  if (sections.length === 0) {
    console.log("No groups and no combos.");
    return;
  }
  for (const section of sections) {
    const full = groups.find((group) => group.id === section.group?.id);
    const icon = section.group?.iconMimeType ? " [icon]" : "";
    console.log(`${section.group?.name ?? UNGROUPED_DOCUMENT_COMBO_LABEL}${icon} (${section.combos.length})`);
    if (full && full.description !== "") console.log(`  ${full.description}`);
    for (const combo of section.combos) console.log(`  - ${combo.name}`);
    console.log("");
  }
}

function mustFindGroup(name: string | undefined): DocumentComboGroup | undefined {
  if (!name) {
    fail("Pass --name.");
    return undefined;
  }
  const group = getDocumentComboGroupByName(deps.documentsRepo, name);
  if (!group) fail(`No group named "${name}".`);
  return group;
}

function setGroup(flags: Record<string, string>): void {
  if (!flags.name) return fail("Pass --name.");
  const existing = getDocumentComboGroupByName(deps.documentsRepo, flags.name);
  const saved = saveDocumentComboGroup(deps.documentsRepo, {
    id: existing?.id,
    name: flags.rename ?? existing?.name ?? flags.name,
    description: flags.description ?? existing?.description ?? "",
  });
  console.log(`Saved the group "${saved.name}".`);
}

function removeGroup(name: string | undefined): void {
  const group = mustFindGroup(name);
  if (!group) return;
  const moved = deleteDocumentComboGroup(deps.documentsRepo, group.id);
  console.log(`Deleted the group "${group.name}"; ${moved} combo(s) moved to ${UNGROUPED_DOCUMENT_COMBO_LABEL}.`);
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
  setDocumentComboGroupIcon(deps.documentsRepo, group.id, { mimeType, base64Data });
  console.log(`Set the icon for "${group.name}" from ${file}.`);
}

function clearGroupIcon(name: string | undefined): void {
  const group = mustFindGroup(name);
  if (!group) return;
  clearDocumentComboGroupIcon(deps.documentsRepo, group.id);
  console.log(`Cleared the icon for "${group.name}".`);
}
