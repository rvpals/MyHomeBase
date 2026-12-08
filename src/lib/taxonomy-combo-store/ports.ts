import type { DecodedImage } from "@/lib/shared/image-upload";
import type {
  TaxonomyCombo,
  TaxonomyComboGroup,
  TaxonomyComboGroupWriteData,
  TaxonomyComboWriteData,
} from "@/lib/shared/taxonomy-combos";

/**
 * Storage for one module's taxonomy combos and their groups.
 *
 * The Document Library (migration 0199) and the Video Library (0198) each have this
 * pair of tables, identical but for the prefix. Each module's own repository port
 * extends this interface, so the module keeps one repository and its existing names.
 * The SQL lives once, in `SqliteTaxonomyComboStore`.
 */
export interface TaxonomyComboRepository {
  /** By name, each with its group joined. */
  listCombos(): TaxonomyCombo[];
  getComboById(id: number): TaxonomyCombo | undefined;
  /** NOCASE, matching the unique index. */
  getComboByName(name: string): TaxonomyCombo | undefined;
  /** Inserts (no id) or replaces (id). An omitted `groupId` leaves the stored group. */
  saveCombo(input: TaxonomyComboWriteData): TaxonomyCombo;
  deleteCombo(id: number): void;
  listComboGroups(): TaxonomyComboGroup[];
  getComboGroupById(id: number): TaxonomyComboGroup | undefined;
  getComboGroupByName(name: string): TaxonomyComboGroup | undefined;
  saveComboGroup(input: TaxonomyComboGroupWriteData): TaxonomyComboGroup;
  /** Deletes the group and moves its combos to Ungrouped, in one transaction. */
  deleteComboGroup(id: number): void;
  getComboGroupIcon(id: number): DecodedImage | undefined;
  setComboGroupIcon(id: number, image: DecodedImage | null): void;
}

/** Which list a deleted category or tag is stripped from. */
export type ComboNameField = "categories" | "tags";
