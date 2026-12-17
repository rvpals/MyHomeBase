import { describe, expect, it } from "vitest";
import { cleanUpDuplicateFile, groupPossibleDuplicates, planDuplicateCleanup, reviewVideoLibrary } from "./review";
import { FakeVideoLibraryRepository, LIBRARY, fakeFiles } from "./test-fakes";
import { testVideo } from "./test-videos";

describe("planDuplicateCleanup", () => {
  const same = { fileSizeBytes: 1000, durationSeconds: 60 };

  it("keeps the lowest id and removes the other single-part copies", () => {
    const groups = groupPossibleDuplicates([testVideo(3, { parts: [same] }), testVideo(1, { parts: [same] }), testVideo(2, { parts: [same] })]);
    const plan = planDuplicateCleanup(groups);
    expect(plan.map((entry) => entry.videoId).sort()).toEqual([2, 3]);
    expect(plan.every((entry) => entry.keptVideoId === 1)).toBe(true);
  });

  it("never removes a part of a multi-part video, but may keep one", () => {
    const groups = groupPossibleDuplicates([
      testVideo(1, { parts: [same, { fileSizeBytes: 5, durationSeconds: 5 }] }),
      testVideo(2, { parts: [same] }),
      testVideo(3, { parts: [{ fileSizeBytes: 5, durationSeconds: 5 }, same] }),
    ]);
    expect(planDuplicateCleanup(groups).map((entry) => [entry.videoId, entry.keptVideoId])).toEqual([[2, 1]]);
  });

  it("skips a group whose kept copy is missing on disk", () => {
    const groups = groupPossibleDuplicates([testVideo(1, { parts: [same] }), testVideo(2, { parts: [same] })]);
    expect(planDuplicateCleanup(groups, new Set([100]))).toEqual([]);
  });
});

describe("cleanUpDuplicateFile", () => {
  function seed(paths: string[]) {
    const repo = new FakeVideoLibraryRepository();
    const files = fakeFiles();
    const videos = paths.map((relativePath) => {
      files.store.put(LIBRARY, relativePath);
      return repo.createVideo({
        videoCode: "",
        title: relativePath,
        description: "",
        durationSeconds: 60,
        isVr: false,
        language: "japanese",
        hasCaptions: false,
        categories: [],
        tags: [],
        actors: [],
        createdBy: null,
        files: [{ relativePath, originalFileName: relativePath, fileSizeBytes: 1000, durationSeconds: 60 }],
      });
    });
    return { repo, files, videos };
  }

  it("deletes the spare copy for good and leaves the kept one", async () => {
    const { repo, files, videos } = seed(["MISC/a.mp4", "MISC/b.mp4"]);
    const result = await cleanUpDuplicateFile(repo, files, videos[1].files[0].id);
    expect(result).toMatchObject({ removal: { videoId: videos[1].id, keptVideoId: videos[0].id }, leftBehind: [] });
    expect(repo.getVideoById(videos[1].id)).toBeUndefined();
    expect(files.store.has(LIBRARY, "MISC/b.mp4")).toBe(false);
    expect(files.store.has(LIBRARY, "MISC/a.mp4")).toBe(true);
  });

  it("refuses the kept copy itself", async () => {
    const { repo, files, videos } = seed(["MISC/a.mp4", "MISC/b.mp4"]);
    await expect(cleanUpDuplicateFile(repo, files, videos[0].files[0].id)).rejects.toThrow("no longer a spare copy");
    expect(repo.getVideoById(videos[0].id)).toBeDefined();
  });

  it("leaves the copy alone when the kept one is missing on disk", async () => {
    const { repo, files, videos } = seed(["MISC/a.mp4", "MISC/b.mp4"]);
    await files.store.deleteFile(LIBRARY, "MISC/a.mp4");
    await expect(cleanUpDuplicateFile(repo, files, videos[1].files[0].id)).rejects.toThrow("missing on disk");
    expect(repo.getVideoById(videos[1].id)).toBeDefined();
  });
});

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
