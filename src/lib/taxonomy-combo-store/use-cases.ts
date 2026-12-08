// The taxonomy-combo use-cases, once, for every module that has combos.
//
// Moved verbatim from `documents/taxonomy-combos.ts` and `video-library/taxonomy-combos.ts`,
// which were identical but for their names. Those files now re-export these under the
// module names (`saveDocumentCombo`, `saveVideoCombo`, ...), so no caller changed.
// Callable identically from the web and the CLI.

import { decodeImageUpload, type ImageUploadInput } from "@/lib/shared/image-upload";
import {
  MAX_COMBO_GROUP_ICON_BYTES,
  saveTaxonomyComboGroupSchema,
  saveTaxonomyComboSchema,
  type SaveTaxonomyComboGroupInput,
  type SaveTaxonomyComboInput,
  type TaxonomyCombo,
  type TaxonomyComboGroup,
} from "@/lib/shared/taxonomy-combos";
import type { TaxonomyComboRepository } from "./ports";

// --- Combos ------------------------------------------------------------------

/** Every combo, by name, each carrying its group. */
export function listTaxonomyCombos(repo: TaxonomyComboRepository): TaxonomyCombo[] {
  return repo.listCombos();
}

/** By name, case-insensitively — how the CLI addresses a combo. */
export function getTaxonomyComboByName(
  repo: TaxonomyComboRepository,
  name: string,
): TaxonomyCombo | undefined {
  return repo.getComboByName(name.trim());
}

/**
 * Creates or updates a combo; the optional `id` decides which. Names are unique ignoring
 * case — checked here so the caller gets a sentence, not SQLITE_CONSTRAINT. A combo that
 * names nothing is allowed: applying it clears both fields.
 */
export function saveTaxonomyCombo(
  repo: TaxonomyComboRepository,
  input: SaveTaxonomyComboInput,
): TaxonomyCombo {
  const parsed = saveTaxonomyComboSchema.parse(input);
  const clash = repo.getComboByName(parsed.name);
  if (clash && clash.id !== parsed.id) throw new Error(`A combo named "${clash.name}" already exists.`);
  if (parsed.id !== undefined && !repo.getComboById(parsed.id)) {
    throw new Error(`Combo ${parsed.id} no longer exists.`);
  }
  // No foreign key, so a stale group id is refused here rather than stored dangling.
  if (parsed.groupId !== undefined && parsed.groupId !== null && !repo.getComboGroupById(parsed.groupId)) {
    throw new Error(`Group ${parsed.groupId} no longer exists.`);
  }
  return repo.saveCombo(parsed);
}

/** Deletes a combo. Safe unconditionally: applying one copies names; nothing links back. */
export function deleteTaxonomyCombo(repo: TaxonomyComboRepository, id: number): void {
  if (!Number.isInteger(id) || id <= 0) throw new Error(`A combo id must be a positive whole number, got ${id}.`);
  repo.deleteCombo(id);
}

// --- Groups ------------------------------------------------------------------

/** Every group, empty ones included, by name. */
export function listTaxonomyComboGroups(repo: TaxonomyComboRepository): TaxonomyComboGroup[] {
  return repo.listComboGroups();
}

export function getTaxonomyComboGroupByName(
  repo: TaxonomyComboRepository,
  name: string,
): TaxonomyComboGroup | undefined {
  return repo.getComboGroupByName(name.trim());
}

/** Creates or updates a group. Names are unique ignoring case. */
export function saveTaxonomyComboGroup(
  repo: TaxonomyComboRepository,
  input: SaveTaxonomyComboGroupInput,
): TaxonomyComboGroup {
  const parsed = saveTaxonomyComboGroupSchema.parse(input);
  const clash = repo.getComboGroupByName(parsed.name);
  if (clash && clash.id !== parsed.id) throw new Error(`A group named "${clash.name}" already exists.`);
  if (parsed.id !== undefined && !repo.getComboGroupById(parsed.id)) {
    throw new Error(`Group ${parsed.id} no longer exists.`);
  }
  return repo.saveComboGroup(parsed);
}

/** Deletes a group; its combos move to Ungrouped. Returns how many moved. */
export function deleteTaxonomyComboGroup(repo: TaxonomyComboRepository, id: number): number {
  if (!Number.isInteger(id) || id <= 0) throw new Error(`A group id must be a positive whole number, got ${id}.`);
  const moved = repo.listCombos().filter((combo) => combo.group?.id === id).length;
  repo.deleteComboGroup(id);
  return moved;
}

/** Stores a group's icon, through the same gate and 128 KB cap as the taxonomy icons. */
export function setTaxonomyComboGroupIcon(
  repo: TaxonomyComboRepository,
  id: number,
  input: ImageUploadInput,
): void {
  if (!repo.getComboGroupById(id)) throw new Error(`Group ${id} no longer exists.`);
  repo.setComboGroupIcon(id, decodeImageUpload(input, MAX_COMBO_GROUP_ICON_BYTES));
}

export function clearTaxonomyComboGroupIcon(repo: TaxonomyComboRepository, id: number): void {
  if (!repo.getComboGroupById(id)) throw new Error(`Group ${id} no longer exists.`);
  repo.setComboGroupIcon(id, null);
}

/** Only for the icon route. */
export function getTaxonomyComboGroupIcon(repo: TaxonomyComboRepository, id: number) {
  return repo.getComboGroupIcon(id);
}
