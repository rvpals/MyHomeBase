// The in-memory twin of `SqliteTaxonomyComboStore`, for tests.
//
// Moved from the Document Library's and Video Library's `test-fakes.ts`, which carried
// the same eighty lines apiece. Each module's fake repository holds one and delegates,
// exactly as its real repository delegates to the SQLite store.

import type { DecodedImage } from "@/lib/shared/image-upload";
import {
  withComboNamesReplaced,
  withoutComboName,
  type TaxonomyCombo,
  type TaxonomyComboGroup,
  type TaxonomyComboGroupWriteData,
  type TaxonomyComboWriteData,
} from "@/lib/shared/taxonomy-combos";
import type { ComboNameField, TaxonomyComboRepository } from "./ports";

const lower = (value: string) => value.toLowerCase();

interface StoredCombo {
  id: number;
  name: string;
  description: string;
  categories: string[];
  tags: string[];
  groupId: number | null;
}

/**
 * Stored with a bare group id; the group is joined on read, as the SQL does, so a
 * deleted group reads as Ungrouped.
 */
export class FakeTaxonomyComboStore implements TaxonomyComboRepository {
  combos = new Map<number, StoredCombo>();
  comboGroups = new Map<number, TaxonomyComboGroup & { icon: DecodedImage | null }>();
  private nextComboId = 1;
  private nextComboGroupId = 1;

  /** `stamp` fills `createdAt`/`updatedAt` — each module's fakes use their own fixed one. */
  constructor(private readonly stamp: string) {}

  private toCombo(id: number): TaxonomyCombo | undefined {
    const stored = this.combos.get(id);
    if (!stored) return undefined;
    const group = stored.groupId === null ? undefined : this.comboGroups.get(stored.groupId);
    return {
      id: stored.id,
      name: stored.name,
      description: stored.description,
      categories: [...stored.categories],
      tags: [...stored.tags],
      group: group ? { id: group.id, name: group.name, iconMimeType: group.iconMimeType, updatedAt: group.updatedAt } : null,
      createdAt: this.stamp,
      updatedAt: this.stamp,
    };
  }

  listCombos(): TaxonomyCombo[] {
    return [...this.combos.keys()].map((id) => this.toCombo(id)!).sort((a, b) => a.name.localeCompare(b.name));
  }

  getComboById(id: number): TaxonomyCombo | undefined {
    return this.toCombo(id);
  }

  getComboByName(name: string): TaxonomyCombo | undefined {
    const found = [...this.combos.values()].find((combo) => lower(combo.name) === lower(name));
    return found ? this.toCombo(found.id) : undefined;
  }

  saveCombo(input: TaxonomyComboWriteData): TaxonomyCombo {
    const id = input.id ?? this.nextComboId++;
    const previous = this.combos.get(id);
    this.combos.set(id, {
      id,
      name: input.name,
      description: input.description,
      categories: [...input.categories],
      tags: [...input.tags],
      groupId: input.groupId === undefined ? (previous?.groupId ?? null) : input.groupId,
    });
    return this.toCombo(id)!;
  }

  deleteCombo(id: number): void {
    this.combos.delete(id);
  }

  private toGroup(stored: TaxonomyComboGroup & { icon: DecodedImage | null }): TaxonomyComboGroup {
    return {
      id: stored.id,
      name: stored.name,
      description: stored.description,
      iconMimeType: stored.icon?.mimeType,
      createdAt: stored.createdAt,
      updatedAt: stored.updatedAt,
    };
  }

  listComboGroups(): TaxonomyComboGroup[] {
    return [...this.comboGroups.values()].map((group) => this.toGroup(group)).sort((a, b) => a.name.localeCompare(b.name));
  }

  getComboGroupById(id: number): TaxonomyComboGroup | undefined {
    const stored = this.comboGroups.get(id);
    return stored ? this.toGroup(stored) : undefined;
  }

  getComboGroupByName(name: string): TaxonomyComboGroup | undefined {
    const stored = [...this.comboGroups.values()].find((group) => lower(group.name) === lower(name));
    return stored ? this.toGroup(stored) : undefined;
  }

  saveComboGroup(input: TaxonomyComboGroupWriteData): TaxonomyComboGroup {
    const id = input.id ?? this.nextComboGroupId++;
    const previous = this.comboGroups.get(id);
    this.comboGroups.set(id, {
      id,
      name: input.name,
      description: input.description,
      icon: previous?.icon ?? null,
      iconMimeType: previous?.icon?.mimeType,
      createdAt: this.stamp,
      updatedAt: this.stamp,
    });
    return this.getComboGroupById(id)!;
  }

  deleteComboGroup(id: number): void {
    for (const combo of this.combos.values()) if (combo.groupId === id) combo.groupId = null;
    this.comboGroups.delete(id);
  }

  getComboGroupIcon(id: number): DecodedImage | undefined {
    return this.comboGroups.get(id)?.icon ?? undefined;
  }

  setComboGroupIcon(id: number, image: DecodedImage | null): void {
    const stored = this.comboGroups.get(id);
    if (stored) stored.icon = image;
  }

  /** What the module fake's `deleteCategory` / `deleteTag` call, as the SQL store's twin. */
  stripName(field: ComboNameField, name: string): void {
    for (const combo of this.combos.values()) combo[field] = withoutComboName(combo[field], name);
  }

  /** The SQL store's `replaceNames` twin, for a module fake's merge. */
  replaceNames(field: ComboNameField, removed: readonly string[], replacement: string): void {
    for (const combo of this.combos.values()) combo[field] = withComboNamesReplaced(combo[field], removed, replacement);
  }
}
