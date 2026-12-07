// The taxonomy-combo use-cases (migration 0199): the reads and writes, callable
// identically from the web and the CLI. Types, schema and the apply rule are in the
// pure leaf `combos.ts`.

import { decodeImageUpload, type ImageUploadInput } from "@/lib/shared/image-upload";
import {
  MAX_DOCUMENT_COMBO_GROUP_ICON_BYTES,
  saveDocumentComboGroupSchema,
  saveDocumentComboSchema,
  type SaveDocumentComboGroupInput,
  type SaveDocumentComboInput,
  type DocumentComboGroup,
  type DocumentTaxonomyCombo,
} from "./combos";
import type { DocumentsRepository } from "./ports";

// --- Combos ------------------------------------------------------------------

/** Every combo, by name, each carrying its group. */
export function listDocumentCombos(repo: DocumentsRepository): DocumentTaxonomyCombo[] {
  return repo.listCombos();
}

/** By name, case-insensitively — how the CLI addresses a combo. */
export function getDocumentComboByName(repo: DocumentsRepository, name: string): DocumentTaxonomyCombo | undefined {
  return repo.getComboByName(name.trim());
}

/**
 * Creates or updates a combo; the optional `id` decides which. Names are unique ignoring
 * case — checked here so the caller gets a sentence, not SQLITE_CONSTRAINT. A combo that
 * names nothing is allowed: applying it clears both fields.
 */
export function saveDocumentCombo(repo: DocumentsRepository, input: SaveDocumentComboInput): DocumentTaxonomyCombo {
  const parsed = saveDocumentComboSchema.parse(input);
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
export function deleteDocumentCombo(repo: DocumentsRepository, id: number): void {
  if (!Number.isInteger(id) || id <= 0) throw new Error(`A combo id must be a positive whole number, got ${id}.`);
  repo.deleteCombo(id);
}

// --- Groups ------------------------------------------------------------------

/** Every group, empty ones included, by name. */
export function listDocumentComboGroups(repo: DocumentsRepository): DocumentComboGroup[] {
  return repo.listComboGroups();
}

export function getDocumentComboGroupByName(repo: DocumentsRepository, name: string): DocumentComboGroup | undefined {
  return repo.getComboGroupByName(name.trim());
}

/** Creates or updates a group. Names are unique ignoring case. */
export function saveDocumentComboGroup(repo: DocumentsRepository, input: SaveDocumentComboGroupInput): DocumentComboGroup {
  const parsed = saveDocumentComboGroupSchema.parse(input);
  const clash = repo.getComboGroupByName(parsed.name);
  if (clash && clash.id !== parsed.id) throw new Error(`A group named "${clash.name}" already exists.`);
  if (parsed.id !== undefined && !repo.getComboGroupById(parsed.id)) {
    throw new Error(`Group ${parsed.id} no longer exists.`);
  }
  return repo.saveComboGroup(parsed);
}

/** Deletes a group; its combos move to Ungrouped. Returns how many moved. */
export function deleteDocumentComboGroup(repo: DocumentsRepository, id: number): number {
  if (!Number.isInteger(id) || id <= 0) throw new Error(`A group id must be a positive whole number, got ${id}.`);
  const moved = repo.listCombos().filter((combo) => combo.group?.id === id).length;
  repo.deleteComboGroup(id);
  return moved;
}

/** Stores a group's icon, through the same gate and 128 KB cap as the taxonomy icons. */
export function setDocumentComboGroupIcon(repo: DocumentsRepository, id: number, input: ImageUploadInput): void {
  if (!repo.getComboGroupById(id)) throw new Error(`Group ${id} no longer exists.`);
  repo.setComboGroupIcon(id, decodeImageUpload(input, MAX_DOCUMENT_COMBO_GROUP_ICON_BYTES));
}

export function clearDocumentComboGroupIcon(repo: DocumentsRepository, id: number): void {
  if (!repo.getComboGroupById(id)) throw new Error(`Group ${id} no longer exists.`);
  repo.setComboGroupIcon(id, null);
}

/** Only for the icon route. */
export function getDocumentComboGroupIcon(repo: DocumentsRepository, id: number) {
  return repo.getComboGroupIcon(id);
}
