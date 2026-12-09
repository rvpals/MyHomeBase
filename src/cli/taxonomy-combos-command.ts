import { readFileSync } from "node:fs";
import {
  UNGROUPED_COMBO_LABEL,
  applyTaxonomyCombo,
  describeTaxonomyCombo,
  groupTaxonomyCombos,
  searchTaxonomyCombos,
  type TaxonomyCombo,
  type TaxonomyComboGroup,
} from "@/lib/shared/taxonomy-combos";
import {
  clearTaxonomyComboGroupIcon,
  deleteTaxonomyCombo,
  deleteTaxonomyComboGroup,
  getTaxonomyComboByName,
  getTaxonomyComboGroupByName,
  listTaxonomyComboGroups,
  listTaxonomyCombos,
  saveTaxonomyCombo,
  saveTaxonomyComboGroup,
  setTaxonomyComboGroupIcon,
  type TaxonomyComboRepository,
} from "@/lib/taxonomy-combo-store";
import { mimeTypeForFile } from "./journal-templates";
import { parseFlags } from "./parse-flags";
import { messageOf } from "./error-message";

/**
 * The taxonomy-combo subcommands, once, for every module whose combos live in
 * `@/lib/taxonomy-combo-store` — `documents-combos` and `video-library-combos`, which
 * were the same 235 lines apiece. Each of those files now passes its own repository and
 * list splitter; everything they print is unchanged, word for word.
 *
 *   <command> list [--search …]
 *   <command> show   --name "…"
 *   <command> apply  --name "…"
 *   <command> set    --name "…" --categories "…" --tags "a,b" [--description "…"]
 *   <command> set    --name "…" --group "…"   (--group "" = Ungrouped)
 *   <command> delete --name "…"
 *
 *   <command> groups
 *   <command> group-set        --name "…" [--description "…"] [--rename "…"]
 *   <command> group-delete     --name "…"   (its combos move to Ungrouped)
 *   <command> group-set-icon   --name "…" --file ./icon.png
 *   <command> group-clear-icon --name "…"
 *
 * Lists are COMMA-separated (not whitespace, unlike journal-combos): a tag may hold a
 * space. An omitted list flag keeps the stored list; `--tags ""` clears it.
 */
export interface TaxonomyCombosCommandConfig {
  repo: TaxonomyComboRepository;
  /** The module's own comma splitter, so a module's list rule stays its own. */
  splitList: (value: string) => string[];
}

export async function runTaxonomyCombosCommand(
  args: string[],
  config: TaxonomyCombosCommandConfig,
): Promise<void> {
  const [subcommand, ...rest] = args;
  const flags = parseFlags(rest);
  const commands = new CombosCommands(config);

  try {
    switch (subcommand) {
      case "list":
        return commands.printList(flags.search);
      case "show":
        return commands.printOne(flags.name);
      case "apply":
        return commands.printApplied(flags.name);
      case "set":
        return commands.setCombo(flags);
      case "delete":
        return commands.removeCombo(flags.name);
      case "groups":
        return commands.printGroups();
      case "group-set":
        return commands.setGroup(flags);
      case "group-delete":
        return commands.removeGroup(flags.name);
      case "group-set-icon":
        return commands.setGroupIcon(flags.name, flags.file);
      case "group-clear-icon":
        return commands.clearGroupIcon(flags.name);
      default:
        fail(
          `Unknown subcommand "${subcommand ?? "(none)"}". Use: list | show | apply | set | delete | groups | group-set | group-delete | group-set-icon | group-clear-icon`,
        );
    }
  } catch (error) {
    fail(messageOf(error));
  }
}

function fail(message: string): void {
  console.error(message);
  process.exitCode = 1;
}

function printCombo(combo: TaxonomyCombo): void {
  console.log(`${combo.name}  [${combo.group?.name ?? UNGROUPED_COMBO_LABEL}]`);
  if (combo.description !== "") console.log(`  ${combo.description}`);
  console.log(`  ${describeTaxonomyCombo(combo)}`);
}

class CombosCommands {
  private readonly repo: TaxonomyComboRepository;
  private readonly splitList: (value: string) => string[];

  constructor(config: TaxonomyCombosCommandConfig) {
    this.repo = config.repo;
    this.splitList = config.splitList;
  }

  printList(search: string | undefined): void {
    const all = listTaxonomyCombos(this.repo);
    const combos = search ? searchTaxonomyCombos(all, search) : all;
    if (combos.length === 0) {
      console.log(search ? `No combo matches "${search}".` : "No combos.");
      return;
    }
    for (const combo of combos) {
      printCombo(combo);
      console.log("");
    }
  }

  private mustFindCombo(name: string | undefined): TaxonomyCombo | undefined {
    if (!name) {
      fail("Pass --name.");
      return undefined;
    }
    const combo = getTaxonomyComboByName(this.repo, name);
    if (!combo) fail(`No combo named "${name}".`);
    return combo;
  }

  printOne(name: string | undefined): void {
    const combo = this.mustFindCombo(name);
    if (combo) printCombo(combo);
  }

  /** The two lists a record would end up with — the replace rule lives in lib; this prints. */
  printApplied(name: string | undefined): void {
    const combo = this.mustFindCombo(name);
    if (!combo) return;
    const next = applyTaxonomyCombo(combo);
    console.log(`Categories   ${next.categories.join(", ") || "(cleared)"}`);
    console.log(`Tags         ${next.tags.join(", ") || "(cleared)"}`);
  }

  setCombo(flags: Record<string, string>): void {
    if (!flags.name) return fail("Pass --name.");
    const existing = getTaxonomyComboByName(this.repo, flags.name);

    // Presence of the key, not its truthiness: `--tags ""` clears, an omitted flag keeps.
    const categories = "categories" in flags ? this.splitList(flags.categories ?? "") : (existing?.categories ?? []);
    const tags = "tags" in flags ? this.splitList(flags.tags ?? "") : (existing?.tags ?? []);

    let groupId: number | null | undefined;
    if ("group" in flags) {
      const groupName = (flags.group ?? "").trim();
      if (groupName === "") groupId = null;
      else {
        const group = getTaxonomyComboGroupByName(this.repo, groupName);
        if (!group) return fail(`No group named "${groupName}". Create it with group-set.`);
        groupId = group.id;
      }
    }

    const saved = saveTaxonomyCombo(this.repo, {
      id: existing?.id,
      name: existing?.name ?? flags.name,
      description: flags.description ?? existing?.description ?? "",
      categories,
      tags,
      groupId,
    });
    console.log(`Saved "${saved.name}".`);
    console.log(`  ${describeTaxonomyCombo(saved)}`);
  }

  removeCombo(name: string | undefined): void {
    const combo = this.mustFindCombo(name);
    if (!combo) return;
    deleteTaxonomyCombo(this.repo, combo.id);
    console.log(`Deleted "${combo.name}".`);
  }

  /** Each group with its combos, Ungrouped last — the picker's two steps, flattened. */
  printGroups(): void {
    const groups = listTaxonomyComboGroups(this.repo);
    const sections = groupTaxonomyCombos(listTaxonomyCombos(this.repo), groups);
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

  private mustFindGroup(name: string | undefined): TaxonomyComboGroup | undefined {
    if (!name) {
      fail("Pass --name.");
      return undefined;
    }
    const group = getTaxonomyComboGroupByName(this.repo, name);
    if (!group) fail(`No group named "${name}".`);
    return group;
  }

  setGroup(flags: Record<string, string>): void {
    if (!flags.name) return fail("Pass --name.");
    const existing = getTaxonomyComboGroupByName(this.repo, flags.name);
    const saved = saveTaxonomyComboGroup(this.repo, {
      id: existing?.id,
      name: flags.rename ?? existing?.name ?? flags.name,
      description: flags.description ?? existing?.description ?? "",
    });
    console.log(`Saved the group "${saved.name}".`);
  }

  removeGroup(name: string | undefined): void {
    const group = this.mustFindGroup(name);
    if (!group) return;
    const moved = deleteTaxonomyComboGroup(this.repo, group.id);
    console.log(`Deleted the group "${group.name}"; ${moved} combo(s) moved to ${UNGROUPED_COMBO_LABEL}.`);
  }

  setGroupIcon(name: string | undefined, file: string | undefined): void {
    const group = this.mustFindGroup(name);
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
    setTaxonomyComboGroupIcon(this.repo, group.id, { mimeType, base64Data });
    console.log(`Set the icon for "${group.name}" from ${file}.`);
  }

  clearGroupIcon(name: string | undefined): void {
    const group = this.mustFindGroup(name);
    if (!group) return;
    clearTaxonomyComboGroupIcon(this.repo, group.id);
    console.log(`Cleared the icon for "${group.name}".`);
  }
}
