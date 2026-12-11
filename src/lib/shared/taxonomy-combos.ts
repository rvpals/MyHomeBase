// Pure — no I/O. Taxonomy combos: a named set of categories AND tags that a record's
// editor fills both fields from in one pick, optionally gathered into iconned groups.
//
// One definition for every module that has them — the Video Library (migration 0198)
// and the Document Library (0199) re-export these under their own names; My Journal
// (0177, 0197) keeps its own lib copy, whose types have this exact shape, so the shared
// components in src/components/ take its data as-is (Min, 2026-12-06).
//
// Each module keeps its own tables, repository, use-cases, actions and icon route: only
// the rules live here. The rule that makes a combo not a prefill template: applying one
// REPLACES both lists, where a template fills only blanks — so a combo is also the tool
// for fixing a record that is already tagged wrongly.
//
// No Node imports, so client components import this file directly.

import { z } from "zod";

// --- Types -------------------------------------------------------------------

/** What a combo knows about its group: enough to draw the group's tile. */
export interface TaxonomyComboGroupRef {
  id: number;
  name: string;
  /** Presence only; the bytes come from a route. */
  iconMimeType?: string;
  /** The group's own `updated_at` — the icon URL's cache key. */
  updatedAt: string;
}

export interface TaxonomyComboGroup extends TaxonomyComboGroupRef {
  description: string;
  createdAt: string;
}

export interface TaxonomyCombo {
  id: number;
  name: string;
  description: string;
  /** In chip order. An empty list is a real value: applying it clears the field. */
  categories: string[];
  tags: string[];
  /** Joined at read; `null` for Ungrouped. */
  group: TaxonomyComboGroupRef | null;
  createdAt: string;
  updatedAt: string;
}

/** One group's slice of the combos. `group` is `null` for Ungrouped. */
export interface TaxonomyComboSection {
  group: TaxonomyComboGroupRef | null;
  combos: TaxonomyCombo[];
}

/** What the picker and the Meta Data tab call combos with no group. */
export const UNGROUPED_COMBO_LABEL = "Ungrouped";

/**
 * The ceiling on a group icon: 128 KB, the same as a category or tag icon. Here, in the
 * pure leaf, so the editor can check a file before it uploads it.
 */
export const MAX_COMBO_GROUP_ICON_BYTES = 128 * 1024;

// --- Schema ------------------------------------------------------------------

const comboNameSchema = z.string().trim().min(1, "A combo cannot contain a blank name.");

/** Case-insensitive de-duplication, keeping the first spelling and the order. */
function dedupeNames(names: string[]): string[] {
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const name of names) {
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(name);
  }
  return kept;
}

export const saveTaxonomyComboSchema = z.object({
  /** Omitted when creating; present when editing. */
  id: z.number().int().positive().optional(),
  name: z.string().trim().min(1, "Give the combo a name."),
  description: z.string().trim().default(""),
  categories: z.array(comboNameSchema).default([]).transform(dedupeNames),
  tags: z.array(comboNameSchema).default([]).transform(dedupeNames),
  /**
   * A number: that group. `null`: Ungrouped. Omitted: leave the stored group alone —
   * so a CLI `set` without `--group` never silently ungroups a combo.
   */
  groupId: z.number().int().positive().nullable().optional(),
});

export type SaveTaxonomyComboInput = z.input<typeof saveTaxonomyComboSchema>;
export type TaxonomyComboWriteData = z.output<typeof saveTaxonomyComboSchema>;

export const saveTaxonomyComboGroupSchema = z.object({
  id: z.number().int().positive().optional(),
  name: z.string().trim().min(1, "Give the group a name."),
  description: z.string().trim().default(""),
});

export type SaveTaxonomyComboGroupInput = z.input<typeof saveTaxonomyComboGroupSchema>;
export type TaxonomyComboGroupWriteData = z.output<typeof saveTaxonomyComboGroupSchema>;

/**
 * Reads a stored `categories_json` / `tags_json` back into a name list, forgivingly: a
 * rotted row comes back empty and re-editable rather than failing the screen.
 */
export function parseStoredComboNames(json: string): string[] {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  const names = raw.filter((item): item is string => typeof item === "string" && item.trim() !== "");
  return dedupeNames(names.map((name) => name.trim()));
}

/** `names` without `removed`, matched case-insensitively — what a taxonomy delete does to a combo. */
export function withoutComboName(names: readonly string[], removed: string): string[] {
  const key = removed.trim().toLowerCase();
  return names.filter((name) => name.toLowerCase() !== key);
}

/**
 * `names` with every one of `removed` swapped for `replacement`, matched
 * case-insensitively — what a taxonomy merge does to a combo. The replacement takes
 * the place of the first removed name and appears once, even when the list already
 * held it. A list naming none of `removed` comes back unchanged.
 */
export function withComboNamesReplaced(names: readonly string[], removed: readonly string[], replacement: string): string[] {
  const keys = new Set(removed.map((name) => name.trim().toLowerCase()));
  if (!names.some((name) => keys.has(name.toLowerCase()))) return [...names];
  const target = replacement.trim();
  const out: string[] = [];
  for (const name of names) {
    const next = keys.has(name.toLowerCase()) ? target : name;
    if (!out.some((kept) => kept.toLowerCase() === next.toLowerCase())) out.push(next);
  }
  return out;
}

// --- Rules -------------------------------------------------------------------

/**
 * The two lists a record should hold once a combo is picked. **Replace, not merge**:
 * whatever the record carried is discarded, and an empty list clears that field. The
 * editors apply it straight away, without asking first (Min, 2026-12-06) — nothing is
 * saved until the reader presses Save, so a wrong pick costs only a re-pick.
 * Fresh arrays, so the caller can hand them to `setState` without aliasing the combo.
 */
export function applyTaxonomyCombo(combo: TaxonomyCombo): { categories: string[]; tags: string[] } {
  return { categories: [...combo.categories], tags: [...combo.tags] };
}

/** A one-line summary of a combo, shared by the web list and the CLI. */
export function describeTaxonomyCombo(combo: TaxonomyCombo): string {
  const parts: string[] = [];
  if (combo.categories.length > 0) parts.push(`Categories: ${combo.categories.join(", ")}`);
  if (combo.tags.length > 0) parts.push(`Tags: ${combo.tags.join(", ")}`);
  if (parts.length === 0) return "Clears both categories and tags.";
  return parts.join(" · ");
}

/**
 * The picker's search: name, description, group name, and every member name — a reader
 * may remember a tag rather than what they called the set. Case-insensitive; blank
 * matches everything.
 */
export function searchTaxonomyCombos(combos: readonly TaxonomyCombo[], query: string): TaxonomyCombo[] {
  const needle = query.trim().toLowerCase();
  if (needle === "") return [...combos];
  return combos.filter((combo) =>
    [combo.name, combo.description, combo.group?.name ?? "", ...combo.categories, ...combo.tags].some((text) =>
      text.toLowerCase().includes(needle),
    ),
  );
}

/**
 * One section per group, by name (case-insensitive), Ungrouped last; combos keep their
 * incoming order. Pass `groups` to include empty ones (the Meta Data tab); without it,
 * only groups holding a combo appear (the picker — an empty tile is a dead end).
 */
export function groupTaxonomyCombos(
  combos: readonly TaxonomyCombo[],
  groups?: readonly TaxonomyComboGroupRef[],
): TaxonomyComboSection[] {
  const byId = new Map<number, TaxonomyComboSection>();
  for (const group of groups ?? []) byId.set(group.id, { group, combos: [] });

  const ungrouped: TaxonomyCombo[] = [];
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

/** Whether the picker needs its group step: not when every combo is Ungrouped. */
export function comboPickerNeedsGroupStep(sections: readonly TaxonomyComboSection[]): boolean {
  return sections.some((section) => section.group !== null);
}
