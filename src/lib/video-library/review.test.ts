import { describe, expect, it } from "vitest";
import { groupPossibleDuplicates, reviewVideoLibrary } from "./review";
import { LIBRARY, fakeFiles } from "./test-fakes";
import type { Video } from "./types";

function video(id: number, fileSizeBytes: number, durationSeconds: number): Video {
  return {
    id,
    videoCode: "",
    title: `Video ${id}`,
    description: "",
    durationSeconds,
    isVr: false,
    originalFileName: `${id}.mp4`,
    relativePath: `MISC/${id}.mp4`,
    fileSizeBytes,
    language: "japanese",
    hasCaptions: false,
    hasThumbnail: false,
    categories: [],
    tags: [],
    createdBy: null,
    createdAt: "",
    updatedAt: "",
  };
}

describe("groupPossibleDuplicates", () => {
  it("groups same size and same length, and never matches an unknown length", () => {
    const groups = groupPossibleDuplicates([
      video(1, 1000, 60),
      video(2, 1000, 60),
      video(3, 1000, 61),
      video(4, 500, 0),
      video(5, 500, 0),
    ]);
    expect(groups.map((group) => group.map((entry) => entry.id))).toEqual([[1, 2]]);
  });
});

describe("reviewVideoLibrary", () => {
  it("reports entries whose file is gone", async () => {
    const files = fakeFiles();
    files.store.put(LIBRARY, "MISC/1.mp4");
    const review = await reviewVideoLibrary([video(1, 10, 1), video(2, 20, 2)], files);
    expect(review.missingFiles.map((entry) => entry.id)).toEqual([2]);
    expect(review.isLibraryConfigured).toBe(true);
  });

  it("skips the file check with no library folder, and says so", async () => {
    const review = await reviewVideoLibrary([video(1, 10, 1)], { ...fakeFiles(), libraryRoot: "" });
    expect(review).toMatchObject({ missingFiles: [], isLibraryConfigured: false });
  });
});
