import { describe, expect, it } from "vitest";
import type { VideoEntryFilter } from "./entry-filter";
import {
  deleteSavedVideoFilter,
  findVideosByFilter,
  listSavedVideoFilters,
  resolveVideoEntriesFilter,
  saveSavedVideoFilter,
} from "./saved-filters";
import { FakeVideoLibraryRepository, INTAKE, fakeFiles } from "./test-fakes";
import { fileVideoFromIntake } from "./video-library";

const VR_ONLY: VideoEntryFilter = { join: "AND", groups: [{ join: "AND", conditions: [{ field: "vr", operator: "is", value: "true" }] }] };

describe("saved video filters", () => {
  it("saves, lists by category then name, edits in place and deletes", () => {
    const repo = new FakeVideoLibraryRepository();
    const vr = saveSavedVideoFilter(repo, { name: " VR only ", category: "Kind", filter: VR_ONLY });
    saveSavedVideoFilter(repo, { name: "Anything", filter: { join: "AND", groups: [] } });
    expect(vr.name).toBe("VR only");
    expect(listSavedVideoFilters(repo).map((filter) => filter.name)).toEqual(["Anything", "VR only"]);

    const edited = saveSavedVideoFilter(repo, { id: vr.id, name: "VR", description: "Headset night", filter: VR_ONLY });
    expect(edited).toMatchObject({ id: vr.id, name: "VR", category: "", description: "Headset night" });

    deleteSavedVideoFilter(repo, vr.id);
    expect(listSavedVideoFilters(repo).map((filter) => filter.name)).toEqual(["Anything"]);
  });

  it("refuses a clashing name, a vanished id, a blank name and a bad delete id", () => {
    const repo = new FakeVideoLibraryRepository();
    const first = saveSavedVideoFilter(repo, { name: "Drama", filter: VR_ONLY });
    expect(() => saveSavedVideoFilter(repo, { name: "drama", filter: VR_ONLY })).toThrow('A filter named "Drama" already exists.');
    expect(saveSavedVideoFilter(repo, { id: first.id, name: "DRAMA", filter: VR_ONLY }).name).toBe("DRAMA");
    expect(() => saveSavedVideoFilter(repo, { id: 99, name: "Other", filter: VR_ONLY })).toThrow("no longer exists");
    expect(() => saveSavedVideoFilter(repo, { name: "  ", filter: VR_ONLY })).toThrow("Give the filter a name.");
    expect(() => deleteSavedVideoFilter(repo, 0)).toThrow("positive whole number");
  });
});

describe("findVideosByFilter and resolveVideoEntriesFilter", () => {
  async function setup() {
    const repo = new FakeVideoLibraryRepository();
    const files = fakeFiles();
    files.store.put(INTAKE, "a.mp4");
    files.store.put(INTAKE, "b.mp4");
    const flat = await fileVideoFromIntake(repo, files, { intakeFileNames: ["a.mp4"], title: "Flat one", isVr: false }, null);
    const vr = await fileVideoFromIntake(repo, files, { intakeFileNames: ["b.mp4"], title: "VR one", isVr: true }, null);
    return { repo, flat, vr };
  }

  it("lists only the matching videos", async () => {
    const { repo, vr } = await setup();
    expect(findVideosByFilter(repo, VR_ONLY).map((video) => video.id)).toEqual([vr.id]);
  });

  it("prefers a saved filter, applies query text, and reports what it can't use", async () => {
    const { repo } = await setup();
    const saved = saveSavedVideoFilter(repo, { name: "VR", filter: VR_ONLY });

    expect(resolveVideoEntriesFilter(repo, { savedId: saved.id, query: "vr = no" })).toMatchObject({ saved: { id: saved.id }, filter: VR_ONLY });
    expect(resolveVideoEntriesFilter(repo, { query: "vr = yes" })).toMatchObject({ query: "vr = yes", filter: VR_ONLY });
    expect(resolveVideoEntriesFilter(repo, {})).toEqual({ filter: { join: "AND", groups: [{ join: "AND", conditions: [] }] } });

    const missing = resolveVideoEntriesFilter(repo, { savedId: 999 });
    expect(missing.error).toContain("no longer exists");
    const bad = resolveVideoEntriesFilter(repo, { query: "colour = red" });
    expect(bad.error).toContain('Unknown field "colour"');
    expect(bad.filter.groups[0].conditions).toEqual([]);
  });
});
