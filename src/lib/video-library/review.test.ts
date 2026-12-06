import { describe, expect, it } from "vitest";
import { groupPossibleDuplicates, reviewVideoLibrary } from "./review";
import { LIBRARY, fakeFiles } from "./test-fakes";
import { testVideo } from "./test-videos";

describe("groupPossibleDuplicates", () => {
  it("groups files with the same size and length — across videos — and never an unknown length", () => {
    const groups = groupPossibleDuplicates([
      testVideo(1, { parts: [{ fileSizeBytes: 1000, durationSeconds: 60 }, { fileSizeBytes: 7, durationSeconds: 7 }] }),
      testVideo(2, { parts: [{ fileSizeBytes: 1000, durationSeconds: 60 }] }),
      testVideo(3, { parts: [{ fileSizeBytes: 1000, durationSeconds: 61 }] }),
      testVideo(4, { parts: [{ fileSizeBytes: 500, durationSeconds: 0 }] }),
      testVideo(5, { parts: [{ fileSizeBytes: 500, durationSeconds: 0 }] }),
    ]);
    expect(groups.map((group) => group.map((entry) => entry.video.id))).toEqual([[1, 2]]);
  });
});

describe("reviewVideoLibrary", () => {
  it("reports each part whose file is gone, naming its video", async () => {
    const files = fakeFiles();
    files.store.put(LIBRARY, "MISC/1-1.mp4");
    const review = await reviewVideoLibrary([testVideo(1, { parts: [{}, {}] })], files);
    expect(review.missingFiles.map((entry) => [entry.video.id, entry.file.partNumber])).toEqual([[1, 2]]);
    expect(review.isLibraryConfigured).toBe(true);
  });

  it("skips the file check with no library folder, and says so", async () => {
    const review = await reviewVideoLibrary([testVideo(1)], { ...fakeFiles(), libraryRoot: "" });
    expect(review).toMatchObject({ missingFiles: [], isLibraryConfigured: false });
  });
});
