import { describe, expect, it } from "vitest";
import {
  clearVideoComboGroupIcon,
  deleteVideoCombo,
  deleteVideoComboGroup,
  getVideoComboByName,
  getVideoComboGroupIcon,
  listVideoComboGroups,
  listVideoCombos,
  saveVideoCombo,
  saveVideoComboGroup,
  setVideoComboGroupIcon,
} from "./taxonomy-combos";
import { deleteCategory, deleteTag, saveCategory, saveTag } from "./video-library";
import { FakeVideoLibraryRepository, PNG_BASE64 } from "./test-fakes";

describe("saveVideoCombo", () => {
  it("creates a combo, finds it by name ignoring case, and edits it", () => {
    const repo = new FakeVideoLibraryRepository();
    const created = saveVideoCombo(repo, { name: "Surf", categories: ["Sport"], tags: ["Beach"] });
    expect(getVideoComboByName(repo, " surf ")?.id).toBe(created.id);
    const edited = saveVideoCombo(repo, { id: created.id, name: "Surf", tags: [] });
    expect(edited).toMatchObject({ categories: [], tags: [] });
  });

  it("refuses a clashing name, a vanished combo and a vanished group", () => {
    const repo = new FakeVideoLibraryRepository();
    saveVideoCombo(repo, { name: "Surf" });
    expect(() => saveVideoCombo(repo, { name: "SURF" })).toThrow('A combo named "Surf" already exists.');
    expect(() => saveVideoCombo(repo, { id: 99, name: "Other" })).toThrow("Combo 99 no longer exists.");
    expect(() => saveVideoCombo(repo, { name: "Other", groupId: 7 })).toThrow("Group 7 no longer exists.");
  });

  it("keeps the stored group when groupId is omitted, and ungroups on null", () => {
    const repo = new FakeVideoLibraryRepository();
    const group = saveVideoComboGroup(repo, { name: "Sport" });
    const combo = saveVideoCombo(repo, { name: "Surf", groupId: group.id });
    expect(saveVideoCombo(repo, { id: combo.id, name: "Surf" }).group?.name).toBe("Sport");
    expect(saveVideoCombo(repo, { id: combo.id, name: "Surf", groupId: null }).group).toBeNull();
  });
});

describe("deleteVideoCombo", () => {
  it("deletes, and refuses a non-positive id", () => {
    const repo = new FakeVideoLibraryRepository();
    const combo = saveVideoCombo(repo, { name: "Surf" });
    deleteVideoCombo(repo, combo.id);
    expect(listVideoCombos(repo)).toEqual([]);
    expect(() => deleteVideoCombo(repo, 0)).toThrow("positive whole number");
  });
});

describe("combo groups", () => {
  it("refuses a clashing group name", () => {
    const repo = new FakeVideoLibraryRepository();
    saveVideoComboGroup(repo, { name: "Sport" });
    expect(() => saveVideoComboGroup(repo, { name: "sport" })).toThrow('A group named "Sport" already exists.');
  });

  it("deleting a group moves its combos to Ungrouped and says how many", () => {
    const repo = new FakeVideoLibraryRepository();
    const group = saveVideoComboGroup(repo, { name: "Sport" });
    saveVideoCombo(repo, { name: "Surf", groupId: group.id });
    saveVideoCombo(repo, { name: "Ski", groupId: group.id });
    saveVideoCombo(repo, { name: "Art" });
    expect(deleteVideoComboGroup(repo, group.id)).toBe(2);
    expect(listVideoComboGroups(repo)).toEqual([]);
    expect(listVideoCombos(repo).every((combo) => combo.group === null)).toBe(true);
  });

  it("sets and clears a group icon, and refuses one for a missing group", () => {
    const repo = new FakeVideoLibraryRepository();
    const group = saveVideoComboGroup(repo, { name: "Sport" });
    setVideoComboGroupIcon(repo, group.id, { mimeType: "image/png", base64Data: PNG_BASE64 });
    expect(getVideoComboGroupIcon(repo, group.id)?.mimeType).toBe("image/png");
    clearVideoComboGroupIcon(repo, group.id);
    expect(getVideoComboGroupIcon(repo, group.id)).toBeUndefined();
    expect(() => setVideoComboGroupIcon(repo, 99, { mimeType: "image/png", base64Data: PNG_BASE64 })).toThrow(
      "Group 99 no longer exists.",
    );
  });
});

describe("deleting a category or tag", () => {
  it("strips it from every combo, ignoring case, and leaves the rest", () => {
    const repo = new FakeVideoLibraryRepository();
    saveCategory(repo, { name: "Drama" });
    saveTag(repo, { name: "Beach" });
    saveVideoCombo(repo, { name: "Surf", categories: ["Drama", "Sport"], tags: ["Beach", "Sea"] });
    deleteCategory(repo, "drama");
    deleteTag(repo, "BEACH");
    expect(getVideoComboByName(repo, "Surf")).toMatchObject({ categories: ["Sport"], tags: ["Sea"] });
  });
});
