// Journal taxonomy combo groups (migration 0197): a named, optionally iconned
// bucket of combos, so the entry editors' combo picker can open on "Medical",
// "Sport", … before listing combos.
//
// One group per combo; a group is optional, and a combo without one lists under
// Ungrouped. Deleting a group moves its combos to Ungrouped.

import { decodeImageUpload, type ImageUploadInput } from "@/lib/shared/image-upload";
import type { JournalRepository } from "./ports";
import { MAX_JOURNAL_ICON_BYTES, saveTaxonomyComboGroupSchema } from "./schema";
import type { SaveTaxonomyComboGroupInput } from "./schema";
import type {
  JournalTaxonomyCombo,
  JournalTaxonomyComboGroup,
  JournalTaxonomyComboGroupRef,
  JournalTaxonomyComboSection,
  JournalTaxonomyIcon,
} from "./types";

/** What the picker and the Meta Data tab call combos with no group. */
export const UNGROUPED_COMBO_LABEL = "Ungrouped";

// --- Pure --------------------------------------------------------------------

/**
 * Splits combos into one section per group, groups by name (case-insensitive),
 * Ungrouped last. Combos keep their incoming order inside a section.
 *
 * `groups` is optional: the entry editors pass none, and get only the groups that
 * hold a combo (a tile with nothing behind it is a dead end). The Meta Data tab
 * passes the full list, so an empty group still shows and can be filled.
 *
 * The Ungrouped section appears only when some combo has no group.
 */
export function groupTaxonomyCombos(
  combos: readonly JournalTaxonomyCombo[],
  groups?: readonly JournalTaxonomyComboGroupRef[],
): JournalTaxonomyComboSection[] {
  const byId = new Map<number, JournalTaxonomyComboSection>();
  for (const group of groups ?? []) byId.set(group.id, { group, combos: [] });

  const ungrouped: JournalTaxonomyCombo[] = [];
  for (const combo of combos) {
    if (!combo.group) {
      ungrouped.push(combo);
      continue;
    }
    const section = byId.get(combo.group.id);
    if (section) section.combos.push(combo);
    else byId.set(combo.group.id, { group: combo.group, combos: [combo] });
  }

  const sections = [...byId.values()].sort((a, b) =>
    (a.group?.name ?? "").localeCompare(b.group?.name ?? "", undefined, { sensitivity: "base" }),
  );
  if (ungrouped.length > 0) sections.push({ group: null, combos: ungrouped });
  return sections;
}

/**
 * Whether the picker should show its group step at all. With no group in play —
 * every combo Ungrouped — a single "Ungrouped" tile would only add a click, so the
 * picker goes straight to the flat list it always had.
 */
export function comboPickerNeedsGroupStep(
  sections: readonly JournalTaxonomyComboSection[],
): boolean {
  return sections.some((section) => section.group !== null);
}

// --- Use-cases ---------------------------------------------------------------

export function listTaxonomyComboGroups(repo: JournalRepository): JournalTaxonomyComboGroup[] {
  return repo.listTaxonomyComboGroups();
}

/** By name, case-insensitively — how the CLI addresses a group. */
export function getTaxonomyComboGroupByName(
  repo: JournalRepository,
  name: string,
): JournalTaxonomyComboGroup | undefined {
  return repo.getTaxonomyComboGroupByName(name.trim());
}

/**
 * Creates or updates a group; the optional `id` decides which. The name clash is
 * checked here so the caller gets a sentence rather than SQLITE_CONSTRAINT — the
 * same rule `saveTaxonomyCombo` follows.
 */
export function saveTaxonomyComboGroup(
  repo: JournalRepository,
  input: SaveTaxonomyComboGroupInput,
): JournalTaxonomyComboGroup {
  const parsed = saveTaxonomyComboGroupSchema.parse(input);

  const clash = repo.getTaxonomyComboGroupByName(parsed.name);
  if (clash && clash.id !== parsed.id) {
    throw new Error(`A group named "${clash.name}" already exists.`);
  }
  if (parsed.id !== undefined && !repo.getTaxonomyComboGroupById(parsed.id)) {
    throw new Error(`Group ${parsed.id} no longer exists.`);
  }
  return repo.saveTaxonomyComboGroup(parsed);
}

/**
 * Deletes a group. Its combos are kept and move to Ungrouped (Min, 2026-12-06);
 * returns how many moved, so the caller can say so.
 */
export function deleteTaxonomyComboGroup(repo: JournalRepository, id: number): number {
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error(`deleteTaxonomyComboGroup: id must be a positive integer, got ${id}.`);
  }
  const moved = repo.listTaxonomyCombos().filter((combo) => combo.group?.id === id).length;
  repo.deleteTaxonomyComboGroup(id);
  return moved;
}

/** Stores a group's icon, through the same gate and 128 KB cap as every journal icon. */
export function setTaxonomyComboGroupIcon(
  repo: JournalRepository,
  id: number,
  input: ImageUploadInput,
): void {
  if (!repo.getTaxonomyComboGroupById(id)) throw new Error(`Group ${id} no longer exists.`);
  repo.setTaxonomyComboGroupIcon(id, decodeImageUpload(input, MAX_JOURNAL_ICON_BYTES));
}

/** Removes a group's icon, leaving the group itself untouched. */
export function clearTaxonomyComboGroupIcon(repo: JournalRepository, id: number): void {
  if (!repo.getTaxonomyComboGroupById(id)) throw new Error(`Group ${id} no longer exists.`);
  repo.setTaxonomyComboGroupIcon(id, undefined);
}

/** Used only by the icon-serving route and the metadata backup. */
export function getTaxonomyComboGroupIcon(
  repo: JournalRepository,
  id: number,
): JournalTaxonomyIcon | undefined {
  return repo.getTaxonomyComboGroupIcon(id);
}
