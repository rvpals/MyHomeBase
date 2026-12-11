// The combo SQL, against the real tables. Until H3 nothing tested these statements
// directly — the use-case tests run on the fakes — and the same SQL now serves two
// modules, so every case runs once per prefix.

import path from "node:path";
import { readFileSync } from "node:fs";
import Database from "better-sqlite3";
import { describe, expect, it } from "vitest";
import { SqliteTaxonomyComboStore, type TaxonomyComboTablePrefix } from "./repository";
import { deleteTaxonomyComboGroup, saveTaxonomyCombo, saveTaxonomyComboGroup } from "./use-cases";

/** The migration that creates each prefix's two tables. Both are standalone. */
const MIGRATIONS: Record<TaxonomyComboTablePrefix, string> = {
  vid: "0198_video_library_taxonomy_combos.sql",
  doc: "0199_document_taxonomy_combos.sql",
};

function storeFor(prefix: TaxonomyComboTablePrefix) {
  const db = new Database(":memory:");
  db.exec(readFileSync(path.join(process.cwd(), "migrations", MIGRATIONS[prefix]), "utf8"));
  return { db, store: new SqliteTaxonomyComboStore(db, prefix) };
}

const PNG = { data: Buffer.from([0x89, 0x50, 0x4e, 0x47]), mimeType: "image/png" };

describe.each(["doc", "vid"] as const)("SqliteTaxonomyComboStore (%s)", (prefix) => {
  it("inserts, reads back by id and by name ignoring case, and lists by name", () => {
    const { store } = storeFor(prefix);
    const surf = store.saveCombo({ name: "Surf", description: "", categories: ["Sport"], tags: ["Beach", "Sea"] });
    store.saveCombo({ name: "art", description: "", categories: [], tags: [] });

    expect(store.getComboById(surf.id)).toMatchObject({ name: "Surf", categories: ["Sport"], tags: ["Beach", "Sea"], group: null });
    expect(store.getComboByName("SURF")?.id).toBe(surf.id);
    // NOCASE ordering: "art" before "Surf" although "S" < "a" in binary.
    expect(store.listCombos().map((combo) => combo.name)).toEqual(["art", "Surf"]);
  });

  it("keeps the stored group when groupId is omitted, and ungroups on null", () => {
    const { store } = storeFor(prefix);
    const group = store.saveComboGroup({ name: "Travel", description: "" });
    const combo = store.saveCombo({ name: "Surf", description: "", categories: [], tags: [], groupId: group.id });

    const kept = store.saveCombo({ id: combo.id, name: "Surf", description: "edited", categories: [], tags: [] });
    expect(kept.group?.name).toBe("Travel");

    const ungrouped = store.saveCombo({ id: combo.id, name: "Surf", description: "", categories: [], tags: [], groupId: null });
    expect(ungrouped.group).toBeNull();
  });

  it("refuses a second combo of the same name ignoring case, via the use-case's sentence", () => {
    const { store } = storeFor(prefix);
    saveTaxonomyCombo(store, { name: "Surf" });

    expect(() => saveTaxonomyCombo(store, { name: "surf" })).toThrow('A combo named "Surf" already exists.');
  });

  it("deleting a group moves its combos to Ungrouped and reports how many", () => {
    const { store } = storeFor(prefix);
    const group = saveTaxonomyComboGroup(store, { name: "Travel" });
    saveTaxonomyCombo(store, { name: "Surf", groupId: group.id });
    saveTaxonomyCombo(store, { name: "Ski", groupId: group.id });
    saveTaxonomyCombo(store, { name: "Tax" });

    expect(deleteTaxonomyComboGroup(store, group.id)).toBe(2);
    expect(store.getComboGroupById(group.id)).toBeUndefined();
    expect(store.listCombos().every((combo) => combo.group === null)).toBe(true);
  });

  it("stores, reports and clears a group icon without reading the bytes in a list", () => {
    const { store } = storeFor(prefix);
    const group = store.saveComboGroup({ name: "Travel", description: "" });
    store.saveCombo({ name: "Surf", description: "", categories: [], tags: [], groupId: group.id });

    store.setComboGroupIcon(group.id, PNG);
    expect(store.getComboGroupIcon(group.id)?.mimeType).toBe("image/png");
    expect(store.getComboGroupById(group.id)?.iconMimeType).toBe("image/png");
    expect(store.listCombos()[0].group?.iconMimeType).toBe("image/png");

    store.setComboGroupIcon(group.id, null);
    expect(store.getComboGroupIcon(group.id)).toBeUndefined();
  });

  it("strips a deleted name from every combo that names it, and only those", () => {
    const { store } = storeFor(prefix);
    const surf = store.saveCombo({ name: "Surf", description: "", categories: ["Sport"], tags: ["Beach", "Sea"] });
    const tax = store.saveCombo({ name: "Tax", description: "", categories: ["Money"], tags: ["2026"] });

    store.stripName("tags", "beach");
    store.stripName("categories", "Sport");

    expect(store.getComboById(surf.id)).toMatchObject({ categories: [], tags: ["Sea"] });
    expect(store.getComboById(tax.id)).toMatchObject({ categories: ["Money"], tags: ["2026"] });
  });

  it("replaces merged names with one replacement in every combo naming them", () => {
    const { store } = storeFor(prefix);
    const surf = store.saveCombo({ name: "Surf", description: "", categories: [], tags: ["Funny", "Sea", "lol"] });
    const tax = store.saveCombo({ name: "Tax", description: "", categories: [], tags: ["2026"] });

    store.replaceNames("tags", ["funny", "LOL"], "Comedy");

    expect(store.getComboById(surf.id)?.tags).toEqual(["Comedy", "Sea"]);
    expect(store.getComboById(tax.id)?.tags).toEqual(["2026"]);
  });

  it("strips inside a caller's transaction, rolling back with it", () => {
    const { db, store } = storeFor(prefix);
    const surf = store.saveCombo({ name: "Surf", description: "", categories: [], tags: ["Beach"] });

    expect(() =>
      db.transaction(() => {
        store.stripName("tags", "Beach");
        throw new Error("the delete failed");
      })(),
    ).toThrow("the delete failed");

    expect(store.getComboById(surf.id)?.tags).toEqual(["Beach"]);
  });
});
