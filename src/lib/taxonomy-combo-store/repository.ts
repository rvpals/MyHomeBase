// The SQL for a module's taxonomy combos and their groups, once.
//
// The Document Library (`doc_`, migration 0199) and the Video Library (`vid_`, 0198)
// have identical pairs of tables. Each module's repository holds one of these and
// delegates its combo methods to it, so both keep their port and their name. Moved
// verbatim from the two repositories: same statements, same NOCASE ordering, same
// "omitted groupId leaves the stored group" rule.
//
// TABLE NAMES COME FROM `COMBO_TABLES` ONLY. The prefix is a closed union and is never
// a caller-supplied string, so the interpolation below can only ever produce the four
// literal table names listed there.

import type Database from "better-sqlite3";
import type { DecodedImage } from "@/lib/shared/image-upload";
import {
  parseStoredComboNames,
  withComboNamesReplaced,
  withoutComboName,
  type TaxonomyCombo,
  type TaxonomyComboGroup,
  type TaxonomyComboGroupWriteData,
  type TaxonomyComboWriteData,
} from "@/lib/shared/taxonomy-combos";
import type { ComboNameField, TaxonomyComboRepository } from "./ports";

/** Every module that stores combos this way, and its two tables. Add a row, not a string. */
const COMBO_TABLES = {
  doc: { combos: "doc_taxonomy_combos", groups: "doc_taxonomy_combo_groups" },
  vid: { combos: "vid_taxonomy_combos", groups: "vid_taxonomy_combo_groups" },
} as const;

export type TaxonomyComboTablePrefix = keyof typeof COMBO_TABLES;

/** The JSON column each field is stored in. Two literals, never caller input. */
const NAME_COLUMNS: Record<ComboNameField, "categories_json" | "tags_json"> = {
  categories: "categories_json",
  tags: "tags_json",
};

interface ComboRow {
  id: number;
  name: string;
  description: string;
  categories_json: string;
  tags_json: string;
  created_at: string;
  updated_at: string;
  group_id: number | null;
  group_name: string | null;
  group_icon_mime_type: string | null;
  group_updated_at: string | null;
}

interface ComboGroupRow {
  id: number;
  name: string;
  description: string;
  icon_image_mime_type: string | null;
  created_at: string;
  updated_at: string;
}

function toCombo(row: ComboRow): TaxonomyCombo {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    categories: parseStoredComboNames(row.categories_json),
    tags: parseStoredComboNames(row.tags_json),
    group:
      row.group_id !== null && row.group_name !== null
        ? {
            id: row.group_id,
            name: row.group_name,
            iconMimeType: row.group_icon_mime_type ?? undefined,
            updatedAt: row.group_updated_at ?? "",
          }
        : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toComboGroup(row: ComboGroupRow): TaxonomyComboGroup {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    iconMimeType: row.icon_image_mime_type ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class SqliteTaxonomyComboStore implements TaxonomyComboRepository {
  private readonly combosTable: string;
  private readonly groupsTable: string;
  /** Spelled out, no SELECT *: the group's icon bytes are never read by a list. A
   *  group_id naming a group that no longer exists reads as Ungrouped. */
  private readonly comboSelect: string;
  private readonly groupSelect: string;

  constructor(
    private readonly db: Database.Database,
    prefix: TaxonomyComboTablePrefix,
  ) {
    this.combosTable = COMBO_TABLES[prefix].combos;
    this.groupsTable = COMBO_TABLES[prefix].groups;
    this.comboSelect = `SELECT c.id, c.name, c.description, c.categories_json, c.tags_json,
       c.created_at, c.updated_at,
       g.id AS group_id, g.name AS group_name,
       g.icon_image_mime_type AS group_icon_mime_type, g.updated_at AS group_updated_at
  FROM ${this.combosTable} c
  LEFT JOIN ${this.groupsTable} g ON g.id = c.group_id`;
    this.groupSelect = `SELECT id, name, description, icon_image_mime_type, created_at, updated_at
  FROM ${this.groupsTable}`;
  }

  listCombos(): TaxonomyCombo[] {
    const rows = this.db.prepare(`${this.comboSelect} ORDER BY c.name COLLATE NOCASE ASC`).all() as ComboRow[];
    return rows.map(toCombo);
  }

  getComboById(id: number): TaxonomyCombo | undefined {
    const row = this.db.prepare(`${this.comboSelect} WHERE c.id = ?`).get(id) as ComboRow | undefined;
    return row ? toCombo(row) : undefined;
  }

  getComboByName(name: string): TaxonomyCombo | undefined {
    const row = this.db.prepare(`${this.comboSelect} WHERE c.name = ? COLLATE NOCASE`).get(name) as
      | ComboRow
      | undefined;
    return row ? toCombo(row) : undefined;
  }

  saveCombo(input: TaxonomyComboWriteData): TaxonomyCombo {
    const values = {
      name: input.name,
      description: input.description,
      categoriesJson: JSON.stringify(input.categories),
      tagsJson: JSON.stringify(input.tags),
    };
    if (input.id !== undefined) {
      // An omitted groupId leaves the stored group alone (see the schema).
      const setGroup = input.groupId !== undefined;
      this.db
        .prepare(
          `UPDATE ${this.combosTable}
              SET name = @name, description = @description,
                  categories_json = @categoriesJson, tags_json = @tagsJson
                  ${setGroup ? ", group_id = @groupId" : ""}
            WHERE id = @id`,
        )
        .run(setGroup ? { ...values, groupId: input.groupId ?? null, id: input.id } : { ...values, id: input.id });
      const updated = this.getComboById(input.id);
      if (!updated) throw new Error(`Combo ${input.id} no longer exists.`);
      return updated;
    }
    const result = this.db
      .prepare(
        `INSERT INTO ${this.combosTable} (name, description, categories_json, tags_json, group_id)
         VALUES (@name, @description, @categoriesJson, @tagsJson, @groupId)`,
      )
      .run({ ...values, groupId: input.groupId ?? null });
    return this.getComboById(Number(result.lastInsertRowid))!;
  }

  deleteCombo(id: number): void {
    this.db.prepare(`DELETE FROM ${this.combosTable} WHERE id = ?`).run(id);
  }

  listComboGroups(): TaxonomyComboGroup[] {
    const rows = this.db
      .prepare(`${this.groupSelect} ORDER BY name COLLATE NOCASE ASC`)
      .all() as ComboGroupRow[];
    return rows.map(toComboGroup);
  }

  getComboGroupById(id: number): TaxonomyComboGroup | undefined {
    const row = this.db.prepare(`${this.groupSelect} WHERE id = ?`).get(id) as ComboGroupRow | undefined;
    return row ? toComboGroup(row) : undefined;
  }

  getComboGroupByName(name: string): TaxonomyComboGroup | undefined {
    const row = this.db.prepare(`${this.groupSelect} WHERE name = ? COLLATE NOCASE`).get(name) as
      | ComboGroupRow
      | undefined;
    return row ? toComboGroup(row) : undefined;
  }

  saveComboGroup(input: TaxonomyComboGroupWriteData): TaxonomyComboGroup {
    if (input.id !== undefined) {
      this.db
        .prepare(`UPDATE ${this.groupsTable} SET name = @name, description = @description WHERE id = @id`)
        .run({ name: input.name, description: input.description, id: input.id });
      const updated = this.getComboGroupById(input.id);
      if (!updated) throw new Error(`Group ${input.id} no longer exists.`);
      return updated;
    }
    const result = this.db
      .prepare(`INSERT INTO ${this.groupsTable} (name, description) VALUES (@name, @description)`)
      .run({ name: input.name, description: input.description });
    return this.getComboGroupById(Number(result.lastInsertRowid))!;
  }

  deleteComboGroup(id: number): void {
    this.db.transaction(() => {
      this.db.prepare(`UPDATE ${this.combosTable} SET group_id = NULL WHERE group_id = ?`).run(id);
      this.db.prepare(`DELETE FROM ${this.groupsTable} WHERE id = ?`).run(id);
    })();
  }

  getComboGroupIcon(id: number): DecodedImage | undefined {
    const row = this.db
      .prepare(`SELECT icon_image, icon_image_mime_type FROM ${this.groupsTable} WHERE id = ?`)
      .get(id) as { icon_image: Buffer | null; icon_image_mime_type: string | null } | undefined;
    if (!row?.icon_image || !row.icon_image_mime_type) return undefined;
    return { data: row.icon_image, mimeType: row.icon_image_mime_type };
  }

  setComboGroupIcon(id: number, image: DecodedImage | null): void {
    this.db
      .prepare(`UPDATE ${this.groupsTable} SET icon_image = @data, icon_image_mime_type = @mimeType WHERE id = @id`)
      .run({ id, data: image?.data ?? null, mimeType: image?.mimeType ?? null });
  }

  /**
   * Removes a deleted category or tag from every combo naming it — otherwise applying
   * the combo and saving would re-create it. **Not a transaction of its own:** the
   * module's repository calls it inside the category/tag delete's transaction, on the
   * same connection, so the two land together or not at all.
   */
  stripName(field: ComboNameField, name: string): void {
    const column = NAME_COLUMNS[field];
    const rows = this.db.prepare(`SELECT id, ${column} AS names FROM ${this.combosTable}`).all() as {
      id: number;
      names: string;
    }[];
    const update = this.db.prepare(`UPDATE ${this.combosTable} SET ${column} = ? WHERE id = ?`);
    for (const row of rows) {
      const before = parseStoredComboNames(row.names);
      const after = withoutComboName(before, name);
      if (after.length !== before.length) update.run(JSON.stringify(after), row.id);
    }
  }

  /**
   * Swaps merged categories or tags for their replacement in every combo naming any of
   * them. Like `stripName`, **not a transaction of its own** — the merge's transaction
   * covers it.
   */
  replaceNames(field: ComboNameField, removed: readonly string[], replacement: string): void {
    const column = NAME_COLUMNS[field];
    const rows = this.db.prepare(`SELECT id, ${column} AS names FROM ${this.combosTable}`).all() as {
      id: number;
      names: string;
    }[];
    const update = this.db.prepare(`UPDATE ${this.combosTable} SET ${column} = ? WHERE id = ?`);
    for (const row of rows) {
      const before = parseStoredComboNames(row.names);
      const after = withComboNamesReplaced(before, removed, replacement);
      if (JSON.stringify(after) !== JSON.stringify(before)) update.run(JSON.stringify(after), row.id);
    }
  }
}
