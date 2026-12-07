import { describe, expect, it } from "vitest";
import {
  clearDocumentComboGroupIcon,
  deleteDocumentCombo,
  deleteDocumentComboGroup,
  getDocumentComboByName,
  getDocumentComboGroupIcon,
  listDocumentComboGroups,
  listDocumentCombos,
  saveDocumentCombo,
  saveDocumentComboGroup,
  setDocumentComboGroupIcon,
} from "./taxonomy-combos";
import { deleteCategory, deleteTag, saveCategory, saveTag } from "./documents";
import { FakeRepository } from "./test-fakes";

// A 1x1 PNG, the fixture the Video Library tests use.
const PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

describe("saveDocumentCombo", () => {
  it("creates a combo, finds it by name ignoring case, and edits it", () => {
    const repo = new FakeRepository();
    const created = saveDocumentCombo(repo, { name: "Surf", categories: ["Sport"], tags: ["Beach"] });
    expect(getDocumentComboByName(repo, " surf ")?.id).toBe(created.id);
    const edited = saveDocumentCombo(repo, { id: created.id, name: "Surf", tags: [] });
    expect(edited).toMatchObject({ categories: [], tags: [] });
  });

  it("refuses a clashing name, a vanished combo and a vanished group", () => {
    const repo = new FakeRepository();
    saveDocumentCombo(repo, { name: "Surf" });
    expect(() => saveDocumentCombo(repo, { name: "SURF" })).toThrow('A combo named "Surf" already exists.');
    expect(() => saveDocumentCombo(repo, { id: 99, name: "Other" })).toThrow("Combo 99 no longer exists.");
    expect(() => saveDocumentCombo(repo, { name: "Other", groupId: 7 })).toThrow("Group 7 no longer exists.");
  });

  it("keeps the stored group when groupId is omitted, and ungroups on null", () => {
    const repo = new FakeRepository();
    const group = saveDocumentComboGroup(repo, { name: "Sport" });
    const combo = saveDocumentCombo(repo, { name: "Surf", groupId: group.id });
    expect(saveDocumentCombo(repo, { id: combo.id, name: "Surf" }).group?.name).toBe("Sport");
    expect(saveDocumentCombo(repo, { id: combo.id, name: "Surf", groupId: null }).group).toBeNull();
  });
});

describe("deleteDocumentCombo", () => {
  it("deletes, and refuses a non-positive id", () => {
    const repo = new FakeRepository();
    const combo = saveDocumentCombo(repo, { name: "Surf" });
    deleteDocumentCombo(repo, combo.id);
    expect(listDocumentCombos(repo)).toEqual([]);
    expect(() => deleteDocumentCombo(repo, 0)).toThrow("positive whole number");
  });
});

describe("combo groups", () => {
  it("refuses a clashing group name", () => {
    const repo = new FakeRepository();
    saveDocumentComboGroup(repo, { name: "Sport" });
    expect(() => saveDocumentComboGroup(repo, { name: "sport" })).toThrow('A group named "Sport" already exists.');
  });

  it("deleting a group moves its combos to Ungrouped and says how many", () => {
    const repo = new FakeRepository();
    const group = saveDocumentComboGroup(repo, { name: "Sport" });
    saveDocumentCombo(repo, { name: "Surf", groupId: group.id });
    saveDocumentCombo(repo, { name: "Ski", groupId: group.id });
    saveDocumentCombo(repo, { name: "Art" });
    expect(deleteDocumentComboGroup(repo, group.id)).toBe(2);
    expect(listDocumentComboGroups(repo)).toEqual([]);
    expect(listDocumentCombos(repo).every((combo) => combo.group === null)).toBe(true);
  });

  it("sets and clears a group icon, and refuses one for a missing group", () => {
    const repo = new FakeRepository();
    const group = saveDocumentComboGroup(repo, { name: "Sport" });
    setDocumentComboGroupIcon(repo, group.id, { mimeType: "image/png", base64Data: PNG_BASE64 });
    expect(getDocumentComboGroupIcon(repo, group.id)?.mimeType).toBe("image/png");
    clearDocumentComboGroupIcon(repo, group.id);
    expect(getDocumentComboGroupIcon(repo, group.id)).toBeUndefined();
    expect(() => setDocumentComboGroupIcon(repo, 99, { mimeType: "image/png", base64Data: PNG_BASE64 })).toThrow(
      "Group 99 no longer exists.",
    );
  });
});

describe("deleting a category or tag", () => {
  it("strips it from every combo, ignoring case, and leaves the rest", () => {
    const repo = new FakeRepository();
    saveCategory(repo, { name: "Drama" });
    saveTag(repo, { name: "Beach" });
    saveDocumentCombo(repo, { name: "Surf", categories: ["Drama", "Sport"], tags: ["Beach", "Sea"] });
    deleteCategory(repo, "drama");
    deleteTag(repo, "BEACH");
    expect(getDocumentComboByName(repo, "Surf")).toMatchObject({ categories: ["Sport"], tags: ["Sea"] });
  });
});
