import { describe, expect, it } from "vitest";
import {
  addVideoPartsFromIntake,
  addVideoScreenshot,
  browseIntakeFiles,
  fileVideoFromPickedFiles,
  fileShortVideos,
  prefillFromPickedFiles,
  deleteVideo,
  discardIntakeUploads,
  eraseIntakeSourceFolder,
  removeVideoPart,
  findMissingVideoParts,
  reorderVideoParts,
  fileVideoFromIntake,
  findExistingVideoForIntake,
  inspectIntakeFolder,
  listIntakeFiles,
  listVideoActors,
  listVideos,
  prefillFromIntake,
  prefillFromIntakeFolder,
  purgeRecycledVideos,
  clearVideoThumbnail,
  getVideoThumbnail,
  relocateLegacyScreenshots,
  relocateLegacyThumbnails,
  removeVideoScreenshot,
  restoreRecycledVideos,
  setVideoThumbnail,
  updateVideo,
  uploadToIntake,
} from "./video-library";
import {
  VIDEO_INTAKE_MAX_UPLOAD_BYTES,
  VIDEO_PERSONAL_NOTE_MAX,
  VIDEO_SCREENSHOT_MAX_EDGE,
  VIDEO_TITLE_MAX_LENGTH,
  VideoUploadTooLargeError,
} from "./schema";
import {
  FakeVideoImageProcessor,
  FakeVideoLibraryRepository,
  INTAKE,
  LIBRARY,
  PNG_BASE64,
  fakeFiles,
} from "./test-fakes";

const png = { mimeType: "image/png" as const, base64Data: PNG_BASE64 };

function setup() {
  const repo = new FakeVideoLibraryRepository();
  const files = fakeFiles();
  return { repo, files, store: files.store };
}

async function fileOne(
  repo: FakeVideoLibraryRepository,
  files: ReturnType<typeof fakeFiles>,
  intakeFileName: string,
  videoCode = "",
) {
  files.store.put(INTAKE, intakeFileName, "video-bytes");
  return fileVideoFromIntake(repo, files, { intakeFileNames: [intakeFileName], videoCode, title: intakeFileName }, 7);
}

/** The single part's path — what the one-part tests below assert on. */
function onlyPath(video: { files: { relativePath: string }[] }): string {
  return video.files[0].relativePath;
}

describe("listIntakeFiles", () => {
  it("lists the top-level .mp4 files and refuses with no intake folder", async () => {
    const { files, store } = setup();
    store.put(INTAKE, "a.mp4");
    store.put(INTAKE, "notes.txt");
    store.put(INTAKE, "sub/b.mp4");
    expect((await listIntakeFiles(files)).map((file) => file.fileName)).toEqual(["a.mp4"]);
    await expect(listIntakeFiles({ ...files, intakeRoot: "" })).rejects.toThrow("No intake folder is set");
  });
});

/** A request body of `size` bytes, in chunks of `chunk`. */
function bodyOf(size: number, chunk = 4): ReadableStream<Uint8Array> {
  let sent = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (sent >= size) {
        controller.close();
        return;
      }
      const length = Math.min(chunk, size - sent);
      sent += length;
      controller.enqueue(new Uint8Array(length).fill(7));
    },
  });
}

describe("uploadToIntake", () => {
  it("puts the file in the intake folder, where the intake listing finds it", async () => {
    const { files, store } = setup();
    const result = await uploadToIntake(files, { fileName: "Trip.mp4", stream: bodyOf(10), declaredBytes: 10 }, 100);
    expect(result).toEqual({ fileName: "Trip.mp4", byteSize: 10 });
    expect(store.has(INTAKE, "Trip.mp4")).toBe(true);
    expect((await listIntakeFiles(files)).map((file) => file.fileName)).toEqual(["trip.mp4"]);
  });

  it("refuses a file over the cap, by its declared size and by its counted bytes", async () => {
    const { files, store } = setup();
    await expect(
      uploadToIntake(files, { fileName: "big.mp4", stream: bodyOf(1), declaredBytes: 101 }, 100),
    ).rejects.toBeInstanceOf(VideoUploadTooLargeError);
    // A sender that understates its size is still stopped as the bytes arrive.
    await expect(
      uploadToIntake(files, { fileName: "big.mp4", stream: bodyOf(101), declaredBytes: 5 }, 100),
    ).rejects.toThrow("upload limit");
    expect(store.has(INTAKE, "big.mp4")).toBe(false);
  });

  it("caps at 500 MB by default", () => {
    expect(VIDEO_INTAKE_MAX_UPLOAD_BYTES).toBe(500 * 1024 * 1024);
  });

  it("refuses a non-video, a path, a dot name, a taken name and a missing intake folder", async () => {
    const { files, store } = setup();
    store.put(INTAKE, "taken.mp4");
    const upload = (fileName: string, target = files) => uploadToIntake(target, { fileName, stream: bodyOf(4) }, 100);
    // Every video container is accepted now (V19 and .avi), so the message lists them all.
    await expect(upload("notes.txt")).rejects.toThrow("files can be filed");
    await expect(upload("../escape.mp4")).rejects.toThrow("not a file in the intake folder");
    await expect(upload(".hidden.mp4")).rejects.toThrow("cannot start with a dot");
    await expect(upload("taken.mp4")).rejects.toThrow("already in the intake folder");
    await expect(upload("a.mp4", { ...files, intakeRoot: "" })).rejects.toThrow("No intake folder is set");
  });

  it("refuses an empty file", async () => {
    const { files } = setup();
    await expect(uploadToIntake(files, { fileName: "empty.mp4", stream: bodyOf(0) }, 100)).rejects.toThrow("empty");
  });
});

describe("discardIntakeUploads", () => {
  it("deletes the named intake files, counts a missing one as deleted, and leaves the rest", async () => {
    const { files, store } = setup();
    store.put(INTAKE, "a.mp4");
    store.put(INTAKE, "b.mp4");
    store.put(INTAKE, "keep.mp4");
    const result = await discardIntakeUploads(files, { fileNames: ["a.mp4", "b.mp4", "gone.mp4"] });
    expect(result).toEqual({ deleted: ["a.mp4", "b.mp4", "gone.mp4"], failed: [] });
    expect(store.has(INTAKE, "a.mp4")).toBe(false);
    expect(store.has(INTAKE, "keep.mp4")).toBe(true);
  });

  it("reports a file it cannot delete and carries on", async () => {
    const { files, store } = setup();
    store.put(INTAKE, "stuck.mp4");
    store.put(INTAKE, "b.mp4");
    store.undeletable.add("stuck.mp4");
    const result = await discardIntakeUploads(files, { fileNames: ["stuck.mp4", "b.mp4"] });
    expect(result.deleted).toEqual(["b.mp4"]);
    expect(result.failed).toEqual([{ fileName: "stuck.mp4", error: "Cannot delete stuck.mp4." }]);
  });

  it("refuses a path, a non-video, an empty list and a missing intake folder", async () => {
    const { files, store } = setup();
    store.put(INTAKE, "sub/a.mp4");
    await expect(discardIntakeUploads(files, { fileNames: ["sub/a.mp4"] })).rejects.toThrow("not a file in the intake folder");
    await expect(discardIntakeUploads(files, { fileNames: ["../x.mp4"] })).rejects.toThrow("not a file in the intake folder");
    await expect(discardIntakeUploads(files, { fileNames: ["notes.txt"] })).rejects.toThrow("files can be filed");
    await expect(discardIntakeUploads(files, { fileNames: [] })).rejects.toThrow("at least one");
    await expect(discardIntakeUploads({ ...files, intakeRoot: "" }, { fileNames: ["a.mp4"] })).rejects.toThrow(
      "No intake folder is set",
    );
    expect(store.has(INTAKE, "sub/a.mp4")).toBe(true);
  });
});

describe("prefillFromIntake", () => {
  it("guesses code, title and VR from the first part, and survives an unreadable header", async () => {
    const { files, store } = setup();
    store.put(INTAKE, "3dvr-344_180_LR.mp4", "not really an mp4");
    store.put(INTAKE, "3dvr-344_part2.mp4", "x");
    const prefill = await prefillFromIntake(files, ["3dvr-344_180_LR.mp4", "3dvr-344_part2.mp4"]);
    expect(prefill).toMatchObject({ videoCode: "3DVR-344", isVr: true, durationSeconds: 0, description: "" });
    expect(prefill.parts.map((part) => [part.fileName, part.byteSize])).toEqual([
      ["3dvr-344_180_LR.mp4", 17],
      ["3dvr-344_part2.mp4", 1],
    ]);
    expect(prefill.parts[0].problems.length).toBeGreaterThan(0);
  });

  it("takes the description from the bracketed words of a single file's name", async () => {
    const { files, store } = setup();
    store.put(INTAKE, "EBODY-0495 (hotel room).mp4", "x");
    const prefill = await prefillFromIntake(files, ["EBODY-0495 (hotel room).mp4"]);
    expect(prefill).toMatchObject({ videoCode: "EBODY-0495", description: "hotel room" });
  });

  it("refuses a file that has left the intake folder, or one picked twice", async () => {
    const { files, store } = setup();
    await expect(prefillFromIntake(files, ["gone.mp4"])).rejects.toThrow("no longer in the intake folder");
    store.put(INTAKE, "a.mp4");
    await expect(prefillFromIntake(files, ["a.mp4", "A.MP4"])).rejects.toThrow("picked twice");
  });
});

describe("findExistingVideoForIntake (Check for duplicate video ID, 2026-12-27)", () => {
  it("finds the video holding the ID, by Save's rule: trimmed and case-blind", async () => {
    const { repo, files } = setup();
    const filed = await fileOne(repo, files, "first.mp4", "ABC-1");
    expect(findExistingVideoForIntake(repo, " abc-1 ")).toEqual({ id: filed.id, videoCode: "ABC-1", title: "first.mp4" });
  });

  it("finds nothing for a free ID, a looser spelling, a blank, or a malformed one", async () => {
    const { repo, files } = setup();
    await fileOne(repo, files, "first.mp4", "ABC-1");
    expect(findExistingVideoForIntake(repo, "ABC-2")).toBeUndefined();
    // Save's rule, not Review's: ABC1 is a different ID to Save, so no warning.
    expect(findExistingVideoForIntake(repo, "ABC1")).toBeUndefined();
    expect(findExistingVideoForIntake(repo, "")).toBeUndefined();
    expect(findExistingVideoForIntake(repo, "ABC 1/x")).toBeUndefined();
    expect(findExistingVideoForIntake(repo, 42)).toBeUndefined();
  });

  it("agrees with Save: a warned ID is refused, an unwarned one is filed", async () => {
    const { repo, files, store } = setup();
    await fileOne(repo, files, "first.mp4", "ABC-1");
    store.put(INTAKE, "second.mp4");
    expect(findExistingVideoForIntake(repo, "abc-1")).toBeDefined();
    await expect(
      fileVideoFromIntake(repo, files, { intakeFileNames: ["second.mp4"], videoCode: "abc-1", title: "Second" }, null),
    ).rejects.toThrow("already used by");
    expect(findExistingVideoForIntake(repo, "ABC-3")).toBeUndefined();
    await expect(
      fileVideoFromIntake(repo, files, { intakeFileNames: ["second.mp4"], videoCode: "ABC-3", title: "Second" }, null),
    ).resolves.toMatchObject({ videoCode: "ABC-3" });
  });
});

describe("fileVideoFromIntake", () => {
  it("moves the file to <CATEGORY>/<PREFIX>/<CODE>.mp4 (MISC when none) and records it", async () => {
    const { repo, files, store } = setup();
    const video = await fileOne(repo, files, "whatever.mp4", "3dvr-344");
    expect(video).toMatchObject({ videoCode: "3DVR-344", fileSizeBytes: 11, createdBy: 7, language: "japanese" });
    expect(video.files).toMatchObject([
      { partNumber: 1, relativePath: "MISC/3DVR/3DVR-344.mp4", originalFileName: "whatever.mp4", fileSizeBytes: 11 },
    ]);
    expect(store.has(INTAKE, "whatever.mp4")).toBe(false);
    expect(store.has(LIBRARY, "MISC/3DVR/3DVR-344.mp4")).toBe(true);
  });

  it("files under the FIRST category, made safe as a folder name", async () => {
    const { repo, files, store } = setup();
    store.put(INTAKE, "a.mp4");
    const video = await fileVideoFromIntake(
      repo,
      files,
      { intakeFileNames: ["a.mp4"], videoCode: "3DVR-9", title: "A", categories: ["Tax/2026", "Drama"] },
      null,
    );
    expect(onlyPath(video)).toBe("Tax_2026/3DVR/3DVR-9.mp4");
    expect(video.categories).toEqual(["Tax/2026", "Drama"]);
  });

  it("saves a video filed with no category as MISC", async () => {
    const { repo, files } = setup();
    const video = await fileOne(repo, files, "a.mp4");
    expect(video.categories).toEqual(["MISC"]);
  });

  it("files several files as one video's parts, named -part1, -part2 in the order given", async () => {
    const { repo, files, store } = setup();
    store.put(INTAKE, "b.mp4", "bb");
    store.put(INTAKE, "a.mp4", "a");
    const video = await fileVideoFromIntake(
      repo,
      files,
      { intakeFileNames: ["b.mp4", "a.mp4"], videoCode: "3DVR-344", title: "Two parts" },
      null,
    );
    expect(video.files.map((file) => [file.partNumber, file.relativePath, file.originalFileName])).toEqual([
      [1, "MISC/3DVR/3DVR-344-part1.mp4", "b.mp4"],
      [2, "MISC/3DVR/3DVR-344-part2.mp4", "a.mp4"],
    ]);
    expect(video.fileSizeBytes).toBe(3);
    expect(store.has(LIBRARY, "MISC/3DVR/3DVR-344-part2.mp4")).toBe(true);
  });

  it("files a video without a code under MISC/MISC with its own name, suffixing a clash", async () => {
    const { repo, files, store } = setup();
    store.put(LIBRARY, "MISC/MISC/holiday.mp4", "someone else's");
    const video = await fileOne(repo, files, "holiday.mp4");
    expect(onlyPath(video)).toBe("MISC/MISC/holiday-2.mp4");
  });

  it("refuses a code another video already holds, and leaves the file in intake", async () => {
    const { repo, files, store } = setup();
    await fileOne(repo, files, "first.mp4", "ABC-1");
    store.put(INTAKE, "second.mp4");
    await expect(
      fileVideoFromIntake(repo, files, { intakeFileNames: ["second.mp4"], videoCode: "abc-1", title: "Second" }, null),
    ).rejects.toThrow("already used by “first.mp4”");
    expect(store.has(INTAKE, "second.mp4")).toBe(true);
  });

  it("moves every file back to intake when the row cannot be written", async () => {
    const { repo, files, store } = setup();
    store.put(INTAKE, "a.mp4");
    store.put(INTAKE, "b.mp4");
    repo.failNextCreate = new Error("disk full");
    await expect(
      fileVideoFromIntake(repo, files, { intakeFileNames: ["a.mp4", "b.mp4"], title: "A" }, null),
    ).rejects.toThrow("disk full");
    expect(store.has(INTAKE, "a.mp4")).toBe(true);
    expect(store.has(INTAKE, "b.mp4")).toBe(true);
    expect(store.has(LIBRARY, "MISC/MISC/a.mp4")).toBe(false);
  });

  it("moves nothing when one of several files has gone", async () => {
    const { repo, files, store } = setup();
    store.put(INTAKE, "a.mp4");
    await expect(
      fileVideoFromIntake(repo, files, { intakeFileNames: ["a.mp4", "gone.mp4"], title: "A" }, null),
    ).rejects.toThrow("no longer in the intake folder");
    expect(store.has(INTAKE, "a.mp4")).toBe(true);
  });

  it("refuses when either folder is unset or the file has gone", async () => {
    const { repo, files } = setup();
    await expect(
      fileVideoFromIntake(repo, { ...files, libraryRoot: "" }, { intakeFileNames: ["a.mp4"], title: "A" }, null),
    ).rejects.toThrow("No library folder is set");
    await expect(
      fileVideoFromIntake(repo, files, { intakeFileNames: ["a.mp4"], title: "A" }, null),
    ).rejects.toThrow("no longer in the intake folder");
  });
});

describe("parts", () => {
  it("adds intake files as the next parts; a one-part video keeps its CODE.mp4 name", async () => {
    const { repo, files, store } = setup();
    const video = await fileOne(repo, files, "a.mp4", "3DVR-1");
    store.put(INTAKE, "b.mp4", "bbb");
    const updated = await addVideoPartsFromIntake(repo, files, { videoId: video.id, intakeFileNames: ["b.mp4"] });
    expect(updated.files.map((file) => [file.partNumber, file.relativePath])).toEqual([
      [1, "MISC/3DVR/3DVR-1.mp4"],
      [2, "MISC/3DVR/3DVR-1-part2.mp4"],
    ]);
    expect(store.has(INTAKE, "b.mp4")).toBe(false);
  });

  it("puts added parts beside the first part, even after its ID changes", async () => {
    const { repo, files, store } = setup();
    const video = await fileOne(repo, files, "a.mp4", "3DVR-1");
    await updateVideo(repo, files, { id: video.id, videoCode: "ABC-9", title: "A" });
    store.put(INTAKE, "b.mp4");
    const updated = await addVideoPartsFromIntake(repo, files, { videoId: video.id, intakeFileNames: ["b.mp4"] });
    expect(updated.files[1].relativePath).toBe("MISC/3DVR/ABC-9-part2.mp4");
  });

  it("puts added parts in the new category folder after a category change", async () => {
    const { repo, files, store } = setup();
    const video = await fileOne(repo, files, "a.mp4", "3DVR-1");
    await updateVideo(repo, files, { id: video.id, videoCode: "3DVR-1", title: "A", categories: ["Drama"] });
    store.put(INTAKE, "b.mp4");
    const updated = await addVideoPartsFromIntake(repo, files, { videoId: video.id, intakeFileNames: ["b.mp4"] });
    expect(updated.files[1].relativePath).toBe("Drama/3DVR/3DVR-1-part2.mp4");
  });

  it("reorders the parts, and refuses an order that is not every part once", async () => {
    const { repo, files, store } = setup();
    store.put(INTAKE, "a.mp4");
    store.put(INTAKE, "b.mp4");
    const video = await fileVideoFromIntake(repo, files, { intakeFileNames: ["a.mp4", "b.mp4"], title: "V" }, null);
    const [first, second] = video.files;
    const reordered = reorderVideoParts(repo, { videoId: video.id, fileIds: [second.id, first.id] });
    expect(reordered.files.map((file) => file.originalFileName)).toEqual(["b.mp4", "a.mp4"]);
    expect(() => reorderVideoParts(repo, { videoId: video.id, fileIds: [first.id] })).toThrow("changed");
  });

  it("removes a part, deleting its file and renumbering the rest — the last part too", async () => {
    const { repo, files, store } = setup();
    store.put(INTAKE, "a.mp4");
    store.put(INTAKE, "b.mp4");
    const video = await fileVideoFromIntake(
      repo,
      files,
      { intakeFileNames: ["a.mp4", "b.mp4"], videoCode: "ABC-1", title: "V" },
      null,
    );
    const [first, second] = video.files;
    await removeVideoPart(repo, files, first.id);
    expect(store.has(LIBRARY, first.relativePath)).toBe(false);
    expect(repo.getVideoById(video.id)!.files.map((file) => [file.id, file.partNumber])).toEqual([[second.id, 1]]);
    await removeVideoPart(repo, files, second.id);
    expect(store.has(LIBRARY, second.relativePath)).toBe(false);
    expect(repo.getVideoById(video.id)!.files).toEqual([]);
    await expect(removeVideoPart(repo, files, second.id)).rejects.toThrow("no longer exists");
  });

  it("removes a part back to the intake folder under its original name, suffixed when taken", async () => {
    const { repo, files, store } = setup();
    store.put(INTAKE, "a.mp4");
    store.put(INTAKE, "b.mp4");
    const video = await fileVideoFromIntake(
      repo,
      files,
      { intakeFileNames: ["a.mp4", "b.mp4"], videoCode: "ABC-1", title: "V" },
      null,
    );
    const [first, second] = video.files;
    const back = await removeVideoPart(repo, files, second.id, { toIntake: true });
    expect(back).toEqual({ leftBehind: [], movedToIntake: "b.mp4" });
    expect(store.has(INTAKE, "b.mp4")).toBe(true);
    expect(store.has(LIBRARY, second.relativePath)).toBe(false);
    expect(repo.getVideoById(video.id)!.files.map((file) => file.id)).toEqual([first.id]);

    store.put(INTAKE, "a.mp4");
    const clash = await removeVideoPart(repo, files, first.id, { toIntake: true });
    expect(clash.movedToIntake).toBe("a-2.mp4");
    expect(store.has(INTAKE, "a-2.mp4")).toBe(true);
    expect(repo.getVideoById(video.id)!.files).toEqual([]);
  });

  it("lists the parts whose files are gone from the library folder", async () => {
    const { repo, files, store } = setup();
    store.put(INTAKE, "a.mp4");
    store.put(INTAKE, "b.mp4");
    const video = await fileVideoFromIntake(
      repo,
      files,
      { intakeFileNames: ["a.mp4", "b.mp4"], videoCode: "ABC-1", title: "V" },
      null,
    );
    expect(await findMissingVideoParts(repo, files, video.id)).toEqual([]);
    const [, second] = video.files;
    await files.store.deleteFile(LIBRARY, second.relativePath);
    expect(await findMissingVideoParts(repo, files, video.id)).toEqual([
      { fileId: second.id, partNumber: 2, relativePath: second.relativePath },
    ]);
    await expect(findMissingVideoParts(repo, files, 9999)).rejects.toThrow("no longer exists");
  });

  it("files one part added to a video with none under the single-file name, in the video's folder", async () => {
    const { repo, files, store } = setup();
    store.put(INTAKE, "a.mp4");
    const video = await fileVideoFromIntake(repo, files, { intakeFileNames: ["a.mp4"], videoCode: "ABC-1", title: "V" }, null);
    const oldPath = video.files[0].relativePath;
    await removeVideoPart(repo, files, video.files[0].id);
    store.put(INTAKE, "new.mp4");
    const added = await addVideoPartsFromIntake(repo, files, { videoId: video.id, intakeFileNames: ["new.mp4"] });
    expect(added.files).toHaveLength(1);
    expect(added.files[0].relativePath).toBe(oldPath);
    expect(store.has(LIBRARY, oldPath)).toBe(true);
  });
});

describe("updateVideo", () => {
  it("saves the fields and creates new taxonomy names; an ID change moves nothing", async () => {
    const { repo, files } = setup();
    const video = await fileOne(repo, files, "a.mp4", "ABC-1");
    const updated = await updateVideo(repo, files, {
      id: video.id,
      videoCode: "xyz-9",
      title: "Renamed",
      isVr: true,
      language: "chinese",
      hasCaptions: true,
      categories: ["MISC", "Drama"],
      tags: [" Beach ", ""],
    });
    expect(updated).toMatchObject({ videoCode: "XYZ-9", language: "chinese", tags: ["Beach"] });
    expect(onlyPath(updated)).toBe("MISC/ABC/ABC-1.mp4");
    expect(repo.listCategories().map((item) => item.name)).toEqual(["MISC", "Drama"]);
  });

  it("refuses a code that belongs to another video", async () => {
    const { repo, files } = setup();
    await fileOne(repo, files, "a.mp4", "ABC-1");
    const second = await fileOne(repo, files, "b.mp4", "ABC-2");
    await expect(updateVideo(repo, files, { id: second.id, videoCode: "ABC-1", title: "B" })).rejects.toThrow(
      "already used",
    );
  });

  it("gives back MISC when every category is removed", async () => {
    const { repo, files } = setup();
    const video = await fileOne(repo, files, "a.mp4", "ABC-1");
    const updated = await updateVideo(repo, files, { id: video.id, videoCode: "ABC-1", title: "A", categories: [] });
    expect(updated.categories).toEqual(["MISC"]);
    expect(onlyPath(updated)).toBe("MISC/ABC/ABC-1.mp4");
  });

  /** A two-part MISC video with a thumbnail, two screenshots and an `.nfo` beside it. */
  async function dressedVideo() {
    const { repo, files, store } = setup();
    store.put(INTAKE, "a.mp4", "part-1");
    store.put(INTAKE, "b.mp4", "part-2");
    const video = await fileVideoFromIntake(
      repo,
      files,
      { intakeFileNames: ["a.mp4", "b.mp4"], videoCode: "ABP-073", title: "A" },
      null,
    );
    const processor = new FakeVideoImageProcessor();
    await setVideoThumbnail(repo, files, processor, { videoId: video.id, image: png });
    await addVideoScreenshot(repo, files, processor, { videoId: video.id, image: png });
    await addVideoScreenshot(repo, files, processor, { videoId: video.id, image: png });
    store.put(LIBRARY, "MISC/ABP/ABP-073.nfo", "<movie/>");
    return { repo, files, store, video };
  }

  it("moves parts, thumbnail, screenshots and .nfo when the first category changes", async () => {
    const { repo, files, store, video } = await dressedVideo();
    const updated = await updateVideo(repo, files, { id: video.id, videoCode: "ABP-073", title: "A", categories: ["JAV"] });

    expect(updated.categories).toEqual(["JAV"]);
    expect(updated.files.map((file) => file.relativePath)).toEqual([
      "JAV/ABP/ABP-073-part1.mp4",
      "JAV/ABP/ABP-073-part2.mp4",
    ]);
    expect(repo.getThumbnailPath(video.id)).toBe("JAV/ABP/ABP-073.jpg");
    expect(repo.listScreenshots(video.id).map((shot) => shot.relativePath)).toEqual([
      "JAV/ABP/ABP-073-01.jpg",
      "JAV/ABP/ABP-073-02.jpg",
    ]);
    for (const name of ["ABP-073-part1.mp4", "ABP-073-part2.mp4", "ABP-073.jpg", "ABP-073-01.jpg", "ABP-073-02.jpg", "ABP-073.nfo"]) {
      expect(store.has(LIBRARY, `JAV/ABP/${name}`)).toBe(true);
      expect(store.has(LIBRARY, `MISC/ABP/${name}`)).toBe(false);
    }
    expect((await store.readFile(LIBRARY, "JAV/ABP/ABP-073-part2.mp4"))?.toString()).toBe("part-2");
    expect(store.removedFolders).toEqual(["MISC/ABP", "MISC"]);
  });

  it("moves nothing when only a later category changes", async () => {
    const { repo, files, store, video } = await dressedVideo();
    const updated = await updateVideo(repo, files, {
      id: video.id,
      videoCode: "ABP-073",
      title: "A",
      categories: ["MISC", "JAV"],
    });
    expect(updated.files[0].relativePath).toBe("MISC/ABP/ABP-073-part1.mp4");
    expect(store.has(LIBRARY, "MISC/ABP/ABP-073.nfo")).toBe(true);
    expect(store.removedFolders).toEqual([]);
  });

  it("refuses the save, moving nothing, when a name is taken in the new folder", async () => {
    const { repo, files, store, video } = await dressedVideo();
    store.put(LIBRARY, "JAV/ABP/ABP-073-02.jpg", "someone else's");
    await expect(
      updateVideo(repo, files, { id: video.id, videoCode: "ABP-073", title: "Renamed", categories: ["JAV"] }),
    ).rejects.toThrow("JAV/ABP/ABP-073-02.jpg is already in the library folder");
    const after = repo.getVideoById(video.id)!;
    expect(after).toMatchObject({ title: "A", categories: ["MISC"] });
    expect(store.has(LIBRARY, "MISC/ABP/ABP-073-part1.mp4")).toBe(true);
    expect(store.has(LIBRARY, "JAV/ABP/ABP-073-part1.mp4")).toBe(false);
  });

  it("puts every file back when a move fails half-way, or the row cannot be saved", async () => {
    const { repo, files, store, video } = await dressedVideo();
    const everything = () => [...store.files.keys()].filter((key) => key.startsWith(`${LIBRARY}|`)).sort();
    const before = everything();
    const edit = { id: video.id, videoCode: "ABP-073", title: "Renamed", categories: ["JAV"] };

    store.unmovable.add("MISC/ABP/ABP-073.jpg");
    await expect(updateVideo(repo, files, edit)).rejects.toThrow("could not be moved, so nothing was saved");
    expect(everything()).toEqual(before);
    expect(repo.getVideoById(video.id)?.title).toBe("A");

    store.unmovable.clear();
    repo.failNextUpdate = new Error("database is locked");
    await expect(updateVideo(repo, files, edit)).rejects.toThrow("database is locked");
    expect(everything()).toEqual(before);
    expect(repo.getVideoById(video.id)?.files[0].relativePath).toBe("MISC/ABP/ABP-073-part1.mp4");
  });

  it("refuses to move a video whose part is missing from the share", async () => {
    const { repo, files, store, video } = await dressedVideo();
    await store.deleteFile(LIBRARY, "MISC/ABP/ABP-073-part2.mp4");
    await expect(
      updateVideo(repo, files, { id: video.id, videoCode: "ABP-073", title: "A", categories: ["JAV"] }),
    ).rejects.toThrow("MISC/ABP/ABP-073-part2.mp4 is not in the library folder");
    expect(store.has(LIBRARY, "MISC/ABP/ABP-073-part1.mp4")).toBe(true);
  });
});

describe("listVideos", () => {
  it("filters by text, VR and taxonomy", async () => {
    const { repo, files } = setup();
    const a = await fileOne(repo, files, "a.mp4", "ABC-1");
    await fileOne(repo, files, "b.mp4", "XYZ-2");
    await updateVideo(repo, files, { id: a.id, videoCode: "ABC-1", title: "Beach", isVr: true, tags: ["Sea"] });
    expect(listVideos(repo, { search: "beach" }).map((video) => video.id)).toEqual([a.id]);
    expect(listVideos(repo, { kind: "vr" }).map((video) => video.id)).toEqual([a.id]);
    expect(listVideos(repo, { tags: ["sea"] }).map((video) => video.id)).toEqual([a.id]);
    expect(listVideos(repo)).toHaveLength(2);
  });
});

describe("actors", () => {
  it("files and edits a video's actors, then filters and lists by them", async () => {
    const { repo, files } = setup();
    files.store.put(INTAKE, "a.mp4", "video-bytes");
    const filed = await fileVideoFromIntake(
      repo,
      files,
      { intakeFileNames: ["a.mp4"], title: "A", actors: [" Ken ", "Ann", "ken", ""] },
      null,
    );
    expect(filed.actors).toEqual(["Ken", "Ann"]);
    const other = await fileOne(repo, files, "b.mp4");
    expect(other.actors).toEqual([]);

    const edited = await updateVideo(repo, files, { id: filed.id, title: "A", actors: ["Mia", "Ken"] });
    expect(edited.actors).toEqual(["Mia", "Ken"]);
    expect(listVideos(repo, { actors: ["mia"] }).map((video) => video.id)).toEqual([filed.id]);
    expect(listVideos(repo, { search: "mia" }).map((video) => video.id)).toEqual([filed.id]);
    expect(listVideoActors(repo).map((entry) => entry.name)).toEqual(["Ken", "Mia"]);
  });

  it("refuses an actor's name over the cap and leaves the video as it was", async () => {
    const { repo, files } = setup();
    const video = await fileOne(repo, files, "a.mp4");
    await expect(updateVideo(repo, files, { id: video.id, title: "A", actors: ["x".repeat(101)] })).rejects.toThrow(
      "under 100",
    );
    expect(repo.getVideoById(video.id)?.actors).toEqual([]);
  });
});

describe("deleteVideo", () => {
  it("unticked: sends the entry to the bin and leaves the file in place", async () => {
    const { repo, files, store } = setup();
    const video = await fileOne(repo, files, "a.mp4", "ABC-1");
    const result = await deleteVideo(repo, files, { id: video.id });
    expect(result.outcome).toBe("recycled");
    expect(repo.getVideoById(video.id)).toBeUndefined();
    expect(repo.listRecycledVideos()).toHaveLength(1);
    expect(store.has(LIBRARY, "MISC/ABC/ABC-1.mp4")).toBe(true);
  });

  it("ticked: removes entry, file and screenshots for good, skipping the bin", async () => {
    const { repo, files, store } = setup();
    const processor = new FakeVideoImageProcessor();
    const video = await fileOne(repo, files, "a.mp4", "ABC-1");
    await addVideoScreenshot(repo, files, processor, { videoId: video.id, image: png });
    await setVideoThumbnail(repo, files, processor, { videoId: video.id, image: png });
    const result = await deleteVideo(repo, files, { id: video.id, deleteFile: true });
    expect(result).toEqual({ outcome: "purged", leftBehind: [] });
    expect(store.has(LIBRARY, "MISC/ABC/ABC-1.mp4")).toBe(false);
    expect(store.has(LIBRARY, "MISC/ABC/ABC-1-01.jpg")).toBe(false);
    expect(store.has(LIBRARY, "MISC/ABC/ABC-1.jpg")).toBe(false);
    expect(store.removedFolders).toEqual([`images/vid_${video.id}`]);
    expect(repo.listRecycledVideos()).toHaveLength(0);
  });

  it("reports a file it could not delete rather than hiding it", async () => {
    const { repo, files, store } = setup();
    const video = await fileOne(repo, files, "a.mp4", "ABC-1");
    store.undeletable.add("MISC/ABC/ABC-1.mp4");
    const result = await deleteVideo(repo, files, { id: video.id, deleteFile: true });
    expect(result.leftBehind).toEqual(["MISC/ABC/ABC-1.mp4"]);
    expect(repo.getVideoById(video.id)).toBeUndefined();
  });

  it("refuses a video that does not exist", async () => {
    const { repo, files } = setup();
    await expect(deleteVideo(repo, files, { id: 99 })).rejects.toThrow("no longer exists");
  });
});

describe("the recycle bin", () => {
  it("restores a binned video at its original id", async () => {
    const { repo, files } = setup();
    const video = await fileOne(repo, files, "a.mp4", "ABC-1");
    await deleteVideo(repo, files, { id: video.id });
    const [binned] = repo.listRecycledVideos();
    const result = restoreRecycledVideos(repo, [binned.id]);
    expect(result.restored.map((restored) => restored.id)).toEqual([video.id]);
    expect(repo.listRecycledVideos()).toHaveLength(0);
  });

  it("refuses a restore whose code has been reused since, and says why", async () => {
    const { repo, files } = setup();
    const video = await fileOne(repo, files, "a.mp4", "ABC-1");
    await deleteVideo(repo, files, { id: video.id });
    await fileOne(repo, files, "again.mp4", "ABC-1");
    const [binned] = repo.listRecycledVideos();
    const result = restoreRecycledVideos(repo, [binned.id]);
    expect(result.restored).toEqual([]);
    expect(result.refused[0].reason).toContain("ABC-1");
  });

  it("a newly filed video never takes a binned video's path", async () => {
    const { repo, files } = setup();
    const video = await fileOne(repo, files, "a.mp4");
    await deleteVideo(repo, files, { id: video.id });
    files.store.files.clear();
    const again = await fileOne(repo, files, "a.mp4");
    expect(onlyPath(again)).toBe("MISC/MISC/a-2.mp4");
  });

  it("purges with or without the files", async () => {
    const { repo, files, store } = setup();
    const kept = await fileOne(repo, files, "a.mp4", "ABC-1");
    const gone = await fileOne(repo, files, "b.mp4", "ABC-2");
    await deleteVideo(repo, files, { id: kept.id });
    await deleteVideo(repo, files, { id: gone.id });
    const [binnedGone, binnedKept] = repo.listRecycledVideos().sort((a, b) => b.videoId - a.videoId);
    await purgeRecycledVideos(repo, files, { recycledIds: [binnedKept.id] });
    expect(store.has(LIBRARY, "MISC/ABC/ABC-1.mp4")).toBe(true);
    const result = await purgeRecycledVideos(repo, files, { recycledIds: [binnedGone.id], deleteFiles: true });
    expect(result.purgedCount).toBe(1);
    expect(store.has(LIBRARY, "MISC/ABC/ABC-2.mp4")).toBe(false);
    expect(repo.listRecycledVideos()).toHaveLength(0);
  });
});

describe("thumbnail and screenshots", () => {
  it("shrinks the thumbnail to 640px and saves it as <ID>.jpg beside the video", async () => {
    const { repo, files, store } = setup();
    const processor = new FakeVideoImageProcessor();
    const video = await fileOne(repo, files, "a.mp4", "ABC-1");
    await setVideoThumbnail(repo, files, processor, { videoId: video.id, image: png });
    expect(processor.calls).toEqual([640]);
    expect(repo.getThumbnailPath(video.id)).toBe("MISC/ABC/ABC-1.jpg");
    expect(store.has(LIBRARY, "MISC/ABC/ABC-1.jpg")).toBe(true);
    expect(repo.getThumbnail(video.id)).toBeUndefined();
    expect(repo.getVideoById(video.id)?.hasThumbnail).toBe(true);
    const served = await getVideoThumbnail(repo, files, video.id);
    expect(served?.mimeType).toBe("image/jpeg");
    expect(served?.data).toEqual(await store.readFile(LIBRARY, "MISC/ABC/ABC-1.jpg"));
  });

  it("names a no-ID video's thumbnail after its entry id", async () => {
    const { repo, files } = setup();
    const processor = new FakeVideoImageProcessor();
    const video = await fileOne(repo, files, "a.mp4");
    await setVideoThumbnail(repo, files, processor, { videoId: video.id, image: png });
    expect(repo.getThumbnailPath(video.id)).toBe(`MISC/MISC/${video.id}.jpg`);
  });

  it("replaces a thumbnail in its own file, and clears the old BLOB", async () => {
    const { repo, files, store } = setup();
    const processor = new FakeVideoImageProcessor();
    const video = await fileOne(repo, files, "a.mp4", "ABC-1");
    repo.setThumbnail(video.id, { data: Buffer.from("old"), mimeType: "image/jpeg" });
    await setVideoThumbnail(repo, files, processor, { videoId: video.id, image: png });
    await setVideoThumbnail(repo, files, processor, { videoId: video.id, image: png });
    expect(repo.getThumbnailPath(video.id)).toBe("MISC/ABC/ABC-1.jpg");
    expect(store.has(LIBRARY, "MISC/ABC/ABC-1-2.jpg")).toBe(false);
    expect(repo.getThumbnail(video.id)).toBeUndefined();
  });

  it("never overwrites a file it does not own: a clash gets -2", async () => {
    const { repo, files, store } = setup();
    const processor = new FakeVideoImageProcessor();
    const video = await fileOne(repo, files, "a.mp4", "ABC-1");
    store.put(LIBRARY, "MISC/ABC/ABC-1.jpg", "someone else's");
    await setVideoThumbnail(repo, files, processor, { videoId: video.id, image: png });
    expect(repo.getThumbnailPath(video.id)).toBe("MISC/ABC/ABC-1-2.jpg");
    expect((await store.readFile(LIBRARY, "MISC/ABC/ABC-1.jpg"))?.toString()).toBe("someone else's");
  });

  it("removes the thumbnail's file and path", async () => {
    const { repo, files, store } = setup();
    const processor = new FakeVideoImageProcessor();
    const video = await fileOne(repo, files, "a.mp4", "ABC-1");
    await setVideoThumbnail(repo, files, processor, { videoId: video.id, image: png });
    await clearVideoThumbnail(repo, files, video.id);
    expect(store.has(LIBRARY, "MISC/ABC/ABC-1.jpg")).toBe(false);
    expect(repo.getVideoById(video.id)?.hasThumbnail).toBe(false);
    expect(await getVideoThumbnail(repo, files, video.id)).toBeUndefined();
  });

  it("still serves an old BLOB thumbnail, and nothing for a missing file", async () => {
    const { repo, files, store } = setup();
    const processor = new FakeVideoImageProcessor();
    const legacy = await fileOne(repo, files, "a.mp4", "ABC-1");
    repo.setThumbnail(legacy.id, { data: Buffer.from("old"), mimeType: "image/jpeg" });
    expect((await getVideoThumbnail(repo, files, legacy.id))?.data.toString()).toBe("old");

    const gone = await fileOne(repo, files, "b.mp4", "ABC-2");
    await setVideoThumbnail(repo, files, processor, { videoId: gone.id, image: png });
    await store.deleteFile(LIBRARY, "MISC/ABC/ABC-2.jpg");
    expect(await getVideoThumbnail(repo, files, gone.id)).toBeUndefined();
  });

  it("files up to three screenshots in the lowest free slot, then refuses", async () => {
    const { repo, files, store } = setup();
    const processor = new FakeVideoImageProcessor();
    const video = await fileOne(repo, files, "a.mp4");
    const upload = { videoId: video.id, image: png };
    const first = await addVideoScreenshot(repo, files, processor, upload);
    await addVideoScreenshot(repo, files, processor, upload);
    await addVideoScreenshot(repo, files, processor, upload);
    await expect(addVideoScreenshot(repo, files, processor, upload)).rejects.toThrow("at most 3 screenshots");
    expect(processor.calls).toEqual([1280, 1280, 1280]);

    expect(first.relativePath).toBe(`MISC/MISC/${video.id}-01.jpg`);
    await removeVideoScreenshot(repo, files, first.id);
    expect(store.has(LIBRARY, `MISC/MISC/${video.id}-01.jpg`)).toBe(false);
    const refilled = await addVideoScreenshot(repo, files, processor, upload);
    expect(refilled.sortOrder).toBe(1);
    expect(refilled.relativePath).toBe(`MISC/MISC/${video.id}-01.jpg`);
  });

  it("names screenshots after the Video ID, beside the video", async () => {
    const { repo, files, store } = setup();
    const processor = new FakeVideoImageProcessor();
    const video = await fileOne(repo, files, "a.mp4", "ABC-1");
    const upload = { videoId: video.id, image: png };
    const first = await addVideoScreenshot(repo, files, processor, upload);
    const second = await addVideoScreenshot(repo, files, processor, upload);
    expect([first.relativePath, second.relativePath]).toEqual(["MISC/ABC/ABC-1-01.jpg", "MISC/ABC/ABC-1-02.jpg"]);
    expect(store.has(LIBRARY, "MISC/ABC/ABC-1-02.jpg")).toBe(true);
  });

  it("puts a several-part video's screenshots beside part 1, without -part1", async () => {
    const { repo, files } = setup();
    const processor = new FakeVideoImageProcessor();
    files.store.put(INTAKE, "x1.mp4", "v1");
    files.store.put(INTAKE, "x2.mp4", "v2");
    const video = await fileVideoFromIntake(
      repo,
      files,
      { intakeFileNames: ["x1.mp4", "x2.mp4"], videoCode: "ABC-9", title: "X" },
      7,
    );
    const shot = await addVideoScreenshot(repo, files, processor, { videoId: video.id, image: png });
    expect(shot.relativePath).toBe("MISC/ABC/ABC-9-01.jpg");
  });

  it("quietly takes the next number when a name is already on disk, never overwriting", async () => {
    const { repo, files, store } = setup();
    const processor = new FakeVideoImageProcessor();
    const video = await fileOne(repo, files, "a.mp4", "ABC-1");
    store.put(LIBRARY, "MISC/ABC/ABC-1-01.jpg", "someone else's");
    const shot = await addVideoScreenshot(repo, files, processor, { videoId: video.id, image: png });
    expect(shot.sortOrder).toBe(1);
    expect(shot.relativePath).toBe("MISC/ABC/ABC-1-02.jpg");
    expect((await store.readFile(LIBRARY, "MISC/ABC/ABC-1-01.jpg"))?.toString()).toBe("someone else's");
    // The next screenshot skips the -02 its neighbour now holds.
    const next = await addVideoScreenshot(repo, files, processor, { videoId: video.id, image: png });
    expect(next.relativePath).toBe("MISC/ABC/ABC-1-03.jpg");
  });

  it("refuses a picture for a video that does not exist, or one too large", async () => {
    const { repo, files } = setup();
    const processor = new FakeVideoImageProcessor();
    await expect(setVideoThumbnail(repo, files, processor, { videoId: 5, image: png })).rejects.toThrow("no longer exists");
    const video = await fileOne(repo, files, "a.mp4");
    const huge = { mimeType: "image/png" as const, base64Data: Buffer.alloc(11 * 1024 * 1024).toString("base64") };
    await expect(setVideoThumbnail(repo, files, processor, { videoId: video.id, image: huge })).rejects.toThrow("too large");
    await expect(
      setVideoThumbnail(repo, { ...files, libraryRoot: "" }, processor, { videoId: video.id, image: png }),
    ).rejects.toThrow("No library folder");
  });
});

describe("intake from a folder that contains meta data", () => {
  const FOLDER = "/volume1/drop/ABP-073 [Prestige] - Some text description";
  const NFO = "<movie><title>Nfo title</title><plot>The plot.</plot><genre>Drama</genre><actor><name>Ann</name></actor></movie>";

  function folderSetup() {
    const { repo, files, store } = setup();
    store.put(FOLDER, "ABP-073.mp4", "video-bytes");
    store.put(FOLDER, "ABP-073.nfo", NFO);
    store.put(FOLDER, "fanart.jpg", "jpeg-bytes");
    return { repo, files, store, processor: new FakeVideoImageProcessor() };
  }

  it("sums up the folder: ID, title, parts, .nfo and fanart", async () => {
    const { files } = folderSetup();
    const summary = await inspectIntakeFolder(files, FOLDER);
    expect(summary).toMatchObject({
      folderName: "ABP-073 [Prestige] - Some text description",
      videoCode: "ABP-073",
      title: "Some text description",
      // The fake share lower-cases names, as SMB ignores case; the real store keeps them.
      nfoFileName: "abp-073.nfo",
      thumbnailFileName: "fanart.jpg",
    });
    expect(summary.mp4Files.map((file) => file.fileName)).toEqual(["abp-073.mp4"]);
  });

  it("prefills the form: title from the folder, description from the .nfo, fanart as thumbnail", async () => {
    const { files, processor } = folderSetup();
    const prefill = await prefillFromIntakeFolder(files, processor, FOLDER);
    expect(prefill).toMatchObject({
      videoCode: "ABP-073",
      title: "Some text description",
      description: "Title = Nfo title\nPlot = The plot.\nGenre = Drama\nActor = Ann",
      // Both: the description keeps its Actor line, and the field is filled (Min, 2026-12-08).
      actors: ["Ann"],
      // The genres become tags too, and the Genre line stays (Min, 2026-12-09).
      tags: ["Drama"],
      sourceFolder: FOLDER,
      notes: [],
    });
    expect(prefill.thumbnail?.mimeType).toBe("image/jpeg");
    expect(processor.calls).toEqual([640]);
  });

  it("takes the folder's <ID>_SS_##.jpg as the form's screenshots, shrunk (2026-12-27)", async () => {
    const { files, store, processor } = folderSetup();
    store.put(FOLDER, "ABP-073_SS_02.jpg", "shot-2");
    store.put(FOLDER, "ABP-073_SS_01.jpg", "shot-1");
    expect((await inspectIntakeFolder(files, FOLDER)).screenshotFileNames).toEqual(["abp-073_ss_01.jpg", "abp-073_ss_02.jpg"]);
    const prefill = await prefillFromIntakeFolder(files, processor, FOLDER);
    expect(prefill.screenshots).toHaveLength(2);
    expect(prefill.screenshots?.[0].mimeType).toBe("image/jpeg");
    // fanart.jpg as the thumbnail (640), then each screenshot at the screenshot size.
    expect(processor.calls).toEqual([640, VIDEO_SCREENSHOT_MAX_EDGE, VIDEO_SCREENSHOT_MAX_EDGE]);
    expect(prefill.notes).toEqual([]);
  });

  it("brings no screenshots when the folder has none", async () => {
    const { files, processor } = folderSetup();
    expect((await prefillFromIntakeFolder(files, processor, FOLDER)).screenshots).toEqual([]);
  });

  it("makes the thumbnail from <ID>.jpg rather than fanart.jpg when both are there", async () => {
    const { files, store, processor } = folderSetup();
    store.put(FOLDER, "ABP-073.jpg", "cover-bytes");
    expect((await inspectIntakeFolder(files, FOLDER)).thumbnailFileName).toBe("abp-073.jpg");
    const prefill = await prefillFromIntakeFolder(files, processor, FOLDER);
    expect(prefill.thumbnail?.mimeType).toBe("image/jpeg");
    expect(prefill.notes).toEqual([]);
  });

  it("opens with notes, not an error, when the .nfo and fanart are missing", async () => {
    const { files, store } = setup();
    const processor = new FakeVideoImageProcessor();
    store.put(FOLDER, "ABP-073.mp4");
    const prefill = await prefillFromIntakeFolder(files, processor, FOLDER);
    expect(prefill.description).toBe("");
    expect(prefill.actors).toEqual([]);
    expect(prefill.tags).toEqual([]);
    expect(prefill.thumbnail).toBeUndefined();
    expect(prefill.notes).toHaveLength(2);
    expect(processor.calls).toEqual([]);
  });

  it("orders several .mp4 files by name as the parts", async () => {
    const { files, store, processor } = folderSetup();
    store.put(FOLDER, "ABP-073-10.mp4");
    store.put(FOLDER, "ABP-073-2.mp4");
    const prefill = await prefillFromIntakeFolder(files, processor, FOLDER);
    // Numeric order (2 before 10); names lower-cased by the fake share.
    expect(prefill.parts.map((part) => part.fileName)).toEqual(["abp-073-2.mp4", "abp-073-10.mp4", "abp-073.mp4"]);
  });

  it("starts the Personal note from the .nfo's <personal_note>, never a description line (2026-12-22)", async () => {
    const { files, store, processor } = folderSetup();
    await store.deleteFile(FOLDER, "ABP-073.nfo");
    store.put(FOLDER, "ABP-073.nfo", "<movie><title>T</title><personal_note>hotel &amp; bar</personal_note></movie>");
    const prefill = await prefillFromIntakeFolder(files, processor, FOLDER);
    expect(prefill.personalNote).toBe("hotel & bar");
    expect(prefill.description).toBe("Title = T");
    expect(prefill.notes).toEqual([]);
  });

  it("starts the Personal note blank with no .nfo, or none in it", async () => {
    const { files, processor } = folderSetup();
    expect((await prefillFromIntakeFolder(files, processor, FOLDER)).personalNote).toBe("");
  });

  it("cuts an over-long note to fit and says so; cuts an over-long title silently", async () => {
    const { files, store, processor } = folderSetup();
    // A folder with no " - title", so the .nfo's title is the one taken.
    const plain = "/volume1/drop/ABP-073";
    store.put(plain, "ABP-073.mp4", "video-bytes");
    const longTitle = "T".repeat(VIDEO_TITLE_MAX_LENGTH + 50);
    const longNote = "n".repeat(VIDEO_PERSONAL_NOTE_MAX + 10);
    store.put(plain, "ABP-073.nfo", `<movie><title>${longTitle}</title><personal_note>${longNote}</personal_note></movie>`);
    const prefill = await prefillFromIntakeFolder(files, processor, plain);
    expect(prefill.title).toHaveLength(VIDEO_TITLE_MAX_LENGTH);
    expect(prefill.personalNote).toHaveLength(VIDEO_PERSONAL_NOTE_MAX);
    expect(prefill.notes?.some((note) => note.includes("personal note is longer than"))).toBe(true);
  });

  it("refuses a folder with no .mp4, a relative path, and the library folder", async () => {
    const { files, store } = setup();
    store.put(FOLDER, "ABP-073.nfo", NFO);
    await expect(prefillFromIntakeFolder(files, new FakeVideoImageProcessor(), FOLDER)).rejects.toThrow(
      "There is no video file",
    );
    await expect(inspectIntakeFolder(files, "drop/ABP-073")).rejects.toThrow("full path");
    await expect(inspectIntakeFolder(files, `${LIBRARY}/Drama`)).rejects.toThrow("inside the library folder");
  });

  it("files from the folder: the video and its .nfo move, named alike; fanart stays", async () => {
    const { repo, files, store, processor } = folderSetup();
    const prefill = await prefillFromIntakeFolder(files, processor, FOLDER);
    const video = await fileVideoFromIntake(
      repo,
      files,
      {
        intakeFileNames: prefill.parts.map((part) => part.fileName),
        sourceFolder: prefill.sourceFolder,
        videoCode: prefill.videoCode,
        title: prefill.title,
        description: prefill.description,
        categories: ["Drama"],
      },
      null,
    );
    expect(onlyPath(video)).toBe("Drama/ABP/ABP-073.mp4");
    expect(store.has(LIBRARY, "Drama/ABP/ABP-073.mp4")).toBe(true);
    expect(store.has(FOLDER, "ABP-073.mp4")).toBe(false);
    expect(store.has(LIBRARY, "Drama/ABP/ABP-073.nfo")).toBe(true);
    expect(store.has(FOLDER, "ABP-073.nfo")).toBe(false);
    expect(store.has(FOLDER, "fanart.jpg")).toBe(true);
  });

  it("moves the file and the .nfo back into the folder when the entry cannot be written", async () => {
    const { repo, files, store } = folderSetup();
    repo.failNextCreate = new Error("disk full");
    await expect(
      fileVideoFromIntake(
        repo,
        files,
        { intakeFileNames: ["ABP-073.mp4"], sourceFolder: FOLDER, videoCode: "ABP-073", title: "A" },
        null,
      ),
    ).rejects.toThrow("disk full");
    expect(store.has(FOLDER, "ABP-073.mp4")).toBe(true);
    expect(store.has(FOLDER, "ABP-073.nfo")).toBe(true);
    expect(store.has(LIBRARY, "MISC/ABP/ABP-073.nfo")).toBe(false);
  });

  it("names the .nfo for the whole video when there are parts, and never overwrites one", async () => {
    const { repo, files, store } = folderSetup();
    store.put(FOLDER, "ABP-073-2.mp4");
    // Something already sits where the .nfo would go.
    store.put(LIBRARY, "Drama/ABP/ABP-073.nfo", "someone else's");

    await fileVideoFromIntake(
      repo,
      files,
      {
        intakeFileNames: ["ABP-073.mp4", "ABP-073-2.mp4"],
        sourceFolder: FOLDER,
        videoCode: "ABP-073",
        title: "A",
        categories: ["Drama"],
      },
      null,
    );

    expect(store.has(LIBRARY, "Drama/ABP/ABP-073-part1.mp4")).toBe(true);
    expect(Buffer.from(await store.readRange(LIBRARY, "Drama/ABP/ABP-073.nfo", 0, 100)).toString()).toBe("someone else's");
    expect(store.has(LIBRARY, "Drama/ABP/ABP-073-2.nfo")).toBe(true);
  });

  it("never moves a .nfo when filing from the plain intake folder", async () => {
    const { repo, files, store } = setup();
    store.put(INTAKE, "ABP-073.mp4");
    store.put(INTAKE, "ABP-073.nfo", NFO);

    await fileVideoFromIntake(repo, files, { intakeFileNames: ["ABP-073.mp4"], videoCode: "ABP-073", title: "A" }, null);

    expect(store.has(INTAKE, "ABP-073.nfo")).toBe(true);
    expect(store.has(LIBRARY, "MISC/ABP/ABP-073.nfo")).toBe(false);
  });

  it("deletes the .nfo with the video for good, and leaves it when the video is only recycled", async () => {
    const { repo, files, store } = folderSetup();
    const video = await fileVideoFromIntake(
      repo,
      files,
      { intakeFileNames: ["ABP-073.mp4"], sourceFolder: FOLDER, videoCode: "ABP-073", title: "A", categories: ["Drama"] },
      null,
    );

    await deleteVideo(repo, files, { id: video.id });
    expect(store.has(LIBRARY, "Drama/ABP/ABP-073.nfo")).toBe(true);

    restoreRecycledVideos(repo, [repo.listRecycledVideos()[0].id]);
    await deleteVideo(repo, files, { id: video.id, deleteFile: true });
    expect(store.has(LIBRARY, "Drama/ABP/ABP-073.mp4")).toBe(false);
    expect(store.has(LIBRARY, "Drama/ABP/ABP-073.nfo")).toBe(false);
  });
});

describe("eraseIntakeSourceFolder (Erase source folder after intake, 2026-12-15)", () => {
  const FOLDER = "/volume1/drop/ABP-073 [Prestige] - Some text description";

  it("erases the folder with everything left in it, sub-folders included", async () => {
    const { files, store } = setup();
    store.put(FOLDER, "fanart.jpg");
    store.put(`${FOLDER}/extras`, "behind.mp4");
    store.put("/volume1/drop/ABP-074", "ABP-074.mp4");

    expect(await eraseIntakeSourceFolder(files, FOLDER)).toBe(FOLDER);
    expect(store.deletedFolders).toEqual([FOLDER]);
    expect(store.has(FOLDER, "fanart.jpg")).toBe(false);
    expect(store.has(`${FOLDER}/extras`, "behind.mp4")).toBe(false);
    // A neighbour is untouched.
    expect(store.has("/volume1/drop/ABP-074", "ABP-074.mp4")).toBe(true);
  });

  it("refuses the intake and library folders, anything holding or inside them, roots and relative paths", async () => {
    const { files, store } = setup();
    await expect(eraseIntakeSourceFolder(files, INTAKE)).rejects.toThrow("intake or library folder");
    await expect(eraseIntakeSourceFolder(files, "//NAS")).rejects.toThrow("intake or library folder");
    await expect(eraseIntakeSourceFolder(files, `${LIBRARY}/Drama`)).rejects.toThrow("inside the library folder");
    await expect(eraseIntakeSourceFolder(files, "/volume1")).rejects.toThrow("root");
    await expect(eraseIntakeSourceFolder(files, "C:/Users")).rejects.toThrow("root");
    await expect(eraseIntakeSourceFolder(files, "//OTHER/share")).rejects.toThrow("root");
    await expect(eraseIntakeSourceFolder(files, "drop/ABP-073")).rejects.toThrow("full path");
    expect(store.deletedFolders).toEqual([]);
  });

  it("allows a release folder inside the intake folder", async () => {
    const { files, store } = setup();
    await eraseIntakeSourceFolder(files, `${INTAKE}/ABP-073`);
    expect(store.deletedFolders).toEqual([`${INTAKE}/ABP-073`]);
  });
});

describe("pick files on the NAS: same-name files move with the video (2026-12-15)", () => {
  const DROP = `${INTAKE}/Drop`;
  const fields = { pickFolder: "Drop", videoCode: "ABP-4444", title: "T", categories: ["Drama"] };

  function companionSetup() {
    const { repo, files, store } = setup();
    store.folders.add(INTAKE);
    store.put(DROP, "ABP-4444.mp4", "video-bytes");
    store.put(DROP, "ABP-4444.srt", "subs");
    store.put(DROP, "ABP-4444.TXT", "notes");
    store.put(DROP, "ABP-4444.nfo", "<movie><title>N</title></movie>");
    store.put(DROP, "ABP-4444.jpg", "jpeg");
    store.put(DROP, "ABP-44445.srt", "someone else's");
    return { repo, files, store };
  }

  it("lists them on the form, less the .nfo and .jpg their own rules handle", async () => {
    const { files } = companionSetup();
    const prefill = await prefillFromPickedFiles(files, new FakeVideoImageProcessor(), "Drop", ["ABP-4444.mp4"]);
    expect(prefill.relatedFiles?.sameNameFileNames).toEqual(["abp-4444.srt", "abp-4444.txt"]);
    expect((await browseIntakeFiles(files, "Drop")).files[0].sameNameFileNames).toEqual(["abp-4444.srt", "abp-4444.txt"]);
  });

  it("moves them beside the video, renamed like it; a near-miss name stays", async () => {
    const { repo, files, store } = companionSetup();
    await fileVideoFromPickedFiles(repo, files, { ...fields, intakeFileNames: ["ABP-4444.mp4"] }, null);
    expect(store.has(LIBRARY, "Drama/ABP/ABP-4444.srt")).toBe(true);
    expect(store.has(LIBRARY, "Drama/ABP/ABP-4444.txt")).toBe(true);
    expect(store.has(LIBRARY, "Drama/ABP/ABP-4444.nfo")).toBe(true);
    expect(store.has(DROP, "ABP-4444.srt")).toBe(false);
    expect(store.has(DROP, "ABP-4444.jpg")).toBe(false);
    expect(store.has(DROP, "ABP-44445.srt")).toBe(true);
  });

  it("takes -2 when the name is already used in the library", async () => {
    const { repo, files, store } = companionSetup();
    store.put(LIBRARY, "Drama/ABP/ABP-4444.srt", "older");
    await fileVideoFromPickedFiles(repo, files, { ...fields, intakeFileNames: ["ABP-4444.mp4"] }, null);
    expect(store.has(LIBRARY, "Drama/ABP/ABP-4444-2.srt")).toBe(true);
    expect(store.files.get(`${LIBRARY}|drama/abp/abp-4444.srt`)?.toString()).toBe("older");
  });

  it("puts every file back when one of them cannot be moved", async () => {
    const { repo, files, store } = companionSetup();
    store.unmovable.add("abp-4444.txt");
    await expect(
      fileVideoFromPickedFiles(repo, files, { ...fields, intakeFileNames: ["ABP-4444.mp4"] }, null),
    ).rejects.toThrow("could not be moved");
    expect(store.has(DROP, "ABP-4444.mp4")).toBe(true);
    expect(store.has(DROP, "ABP-4444.srt")).toBe(true);
    expect(store.has(DROP, "ABP-4444.nfo")).toBe(true);
    expect(store.has(LIBRARY, "Drama/ABP/ABP-4444.srt")).toBe(false);
    expect(listVideos(repo)).toHaveLength(0);
  });

  it("brings each part's own same-name files, beside that part", async () => {
    const { repo, files, store } = setup();
    store.folders.add(INTAKE);
    store.put(DROP, "ABP-4444-1.mp4");
    store.put(DROP, "ABP-4444-1.srt");
    store.put(DROP, "ABP-4444-2.mp4");
    store.put(DROP, "ABP-4444-2.srt");
    const { video } = await fileVideoFromPickedFiles(
      repo,
      files,
      { ...fields, intakeFileNames: ["ABP-4444-1.mp4", "ABP-4444-2.mp4"] },
      null,
    );
    const [first, second] = video.files.map((file) => file.relativePath);
    expect(store.has(LIBRARY, first.replace(/\.mp4$/, ".srt"))).toBe(true);
    expect(store.has(LIBRARY, second.replace(/\.mp4$/, ".srt"))).toBe(true);
  });

  it("a delete for good removes them too, but never another video's file", async () => {
    const { repo, files, store } = companionSetup();
    const { video } = await fileVideoFromPickedFiles(repo, files, { ...fields, intakeFileNames: ["ABP-4444.mp4"] }, null);
    store.put(LIBRARY, "Drama/ABP/ABP-4444.mkv", "a different video");
    store.put(LIBRARY, "Drama/ABP/ABP-4444-01.jpg", "unrelated");

    const result = await deleteVideo(repo, files, { id: video.id, deleteFile: true });
    expect(result.leftBehind).toEqual([]);
    expect(store.has(LIBRARY, "Drama/ABP/ABP-4444.mp4")).toBe(false);
    expect(store.has(LIBRARY, "Drama/ABP/ABP-4444.srt")).toBe(false);
    expect(store.has(LIBRARY, "Drama/ABP/ABP-4444.txt")).toBe(false);
    expect(store.has(LIBRARY, "Drama/ABP/ABP-4444.nfo")).toBe(false);
    expect(store.has(LIBRARY, "Drama/ABP/ABP-4444.mkv")).toBe(true);
    expect(store.has(LIBRARY, "Drama/ABP/ABP-4444-01.jpg")).toBe(true);
  });

  it("recycling leaves them where they are", async () => {
    const { repo, files, store } = companionSetup();
    const { video } = await fileVideoFromPickedFiles(repo, files, { ...fields, intakeFileNames: ["ABP-4444.mp4"] }, null);
    await deleteVideo(repo, files, { id: video.id, deleteFile: false });
    expect(store.has(LIBRARY, "Drama/ABP/ABP-4444.srt")).toBe(true);
  });
});

describe("pick files on the NAS (2026-12-10)", () => {
  const DROP = `${INTAKE}/Drop`;
  const VIDEO = "ABP-4444 (my description for this video file).mp4";
  const NFO = "<movie><title>Nfo title</title><genre>Drama, Romance</genre><actor><name>Ann</name></actor><artist>Bea</artist></movie>";

  /** A folder of two releases side by side, one level inside the intake folder. */
  function pickSetup() {
    const { repo, files, store } = setup();
    store.folders.add(INTAKE);
    store.put(DROP, VIDEO, "video-bytes");
    store.put(DROP, "ABP-4444.nfo", NFO);
    store.put(DROP, "ABP-4444.jpg", "jpeg-bytes");
    store.put(DROP, "ABP-4445 (another).mkv", "other-video");
    store.put(DROP, "ABP-4445.nfo", "<movie><title>Other</title></movie>");
    store.put(DROP, "ABP-4445.jpg", "other-jpeg");
    return { repo, files, store, processor: new FakeVideoImageProcessor() };
  }

  it("browses inside the intake folder: sub-folders, then video files with their related files", async () => {
    const { files } = pickSetup();
    const top = await browseIntakeFiles(files, "");
    expect(top).toMatchObject({ path: "", parent: null, folders: ["Drop"], files: [] });

    const drop = await browseIntakeFiles(files, "Drop");
    expect(drop.path).toBe("Drop");
    expect(drop.parent).toBe("");
    // Video files only, by name; the fake share lower-cases names.
    expect(drop.files.map((file) => [file.videoCode, file.nfoFileName, file.thumbnailFileName])).toEqual([
      ["ABP-4444", "abp-4444.nfo", "abp-4444.jpg"],
      ["ABP-4445", "abp-4445.nfo", "abp-4445.jpg"],
    ]);
  });

  it("never leaves the intake folder", async () => {
    const { files } = pickSetup();
    await expect(browseIntakeFiles(files, "../VIDEO")).rejects.toThrow("inside the intake folder");
    await expect(browseIntakeFiles(files, "C:/Windows")).rejects.toThrow("inside the intake folder");
    // A leading slash is read as relative, so it stays inside too.
    expect((await browseIntakeFiles(files, "/Drop")).path).toBe("Drop");
  });

  it("prefills: ID and ( … ) text from the file name, the .nfo's lines, tags, actors and artists, <ID>.jpg", async () => {
    const { files, processor } = pickSetup();
    const prefill = await prefillFromPickedFiles(files, processor, "Drop", [VIDEO]);
    expect(prefill).toMatchObject({
      videoCode: "ABP-4444",
      title: "Nfo title",
      description:
        "my description for this video file\n\nTitle = Nfo title\nGenre = Drama, Romance\nActor = Ann, Bea",
      tags: ["Drama", "Romance"],
      actors: ["Ann", "Bea"],
      sourceFolder: DROP,
      pickFolder: "Drop",
      relatedFiles: { nfoFileName: "abp-4444.nfo", thumbnailFileName: "abp-4444.jpg" },
      notes: [],
    });
    // No <personal_note> in this .nfo: the Personal note starts blank.
    expect(prefill.personalNote).toBe("");
  });

  it("prefills the Personal note from a picked video's .nfo too (2026-12-22)", async () => {
    const { files, store, processor } = pickSetup();
    store.put(DROP, "ABP-4444.nfo", "<movie><title>Nfo title</title><personal_note> beach day </personal_note></movie>");
    const prefill = await prefillFromPickedFiles(files, processor, "Drop", [VIDEO]);
    expect(prefill.personalNote).toBe("beach day");
    expect(prefill.description).not.toContain("beach day");
    expect(prefill.thumbnail?.mimeType).toBe("image/jpeg");
  });

  it("uses the ( … ) text as the title when there is no .nfo, and says what is missing", async () => {
    const { files, store, processor } = pickSetup();
    await store.deleteFile(DROP, "ABP-4444.nfo");
    await store.deleteFile(DROP, "ABP-4444.jpg");
    const prefill = await prefillFromPickedFiles(files, processor, "Drop", [VIDEO]);
    expect(prefill.title).toBe("my description for this video file");
    expect(prefill.description).toBe("my description for this video file");
    expect(prefill.thumbnail).toBeUndefined();
    expect(prefill.notes).toHaveLength(2);
  });

  it("files: the video and its .nfo move, the .jpg is deleted, the other release is untouched", async () => {
    const { repo, files, store } = pickSetup();
    const { video, warnings } = await fileVideoFromPickedFiles(
      repo,
      files,
      { intakeFileNames: [VIDEO], pickFolder: "Drop", videoCode: "ABP-4444", title: "T", categories: ["Drama"] },
      null,
    );
    expect(warnings).toEqual([]);
    expect(onlyPath(video)).toBe("Drama/ABP/ABP-4444.mp4");
    expect(store.has(DROP, VIDEO)).toBe(false);
    expect(store.has(LIBRARY, "Drama/ABP/ABP-4444.nfo")).toBe(true);
    expect(store.has(DROP, "ABP-4444.nfo")).toBe(false);
    expect(store.has(DROP, "ABP-4444.jpg")).toBe(false);
    expect(store.has(DROP, "ABP-4445 (another).mkv")).toBe(true);
    expect(store.has(DROP, "ABP-4445.nfo")).toBe(true);
    expect(store.has(DROP, "ABP-4445.jpg")).toBe(true);
  });

  it("finds the related files from the file name, not from the ID typed on the form", async () => {
    const { repo, files, store } = pickSetup();
    await fileVideoFromPickedFiles(
      repo,
      files,
      { intakeFileNames: [VIDEO], pickFolder: "Drop", videoCode: "ABP-4445", title: "T" },
      null,
    );
    expect(store.has(DROP, "ABP-4444.jpg")).toBe(false);
    expect(store.has(DROP, "ABP-4445.jpg")).toBe(true);
    expect(store.has(DROP, "ABP-4445.nfo")).toBe(true);
  });

  it("keeps everything, the .jpg included, when the entry cannot be written", async () => {
    const { repo, files, store } = pickSetup();
    repo.failNextCreate = new Error("disk full");
    await expect(
      fileVideoFromPickedFiles(repo, files, { intakeFileNames: [VIDEO], pickFolder: "Drop", videoCode: "ABP-4444", title: "T" }, null),
    ).rejects.toThrow("disk full");
    expect(store.has(DROP, VIDEO)).toBe(true);
    expect(store.has(DROP, "ABP-4444.nfo")).toBe(true);
    expect(store.has(DROP, "ABP-4444.jpg")).toBe(true);
  });

  it("keeps the filing and warns when the .jpg cannot be deleted", async () => {
    const { repo, files, store } = pickSetup();
    store.undeletable.add("abp-4444.jpg");
    const { video, warnings } = await fileVideoFromPickedFiles(
      repo,
      files,
      { intakeFileNames: [VIDEO], pickFolder: "Drop", videoCode: "ABP-4444", title: "T" },
      null,
    );
    expect(repo.getVideoById(video.id)).toBeDefined();
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("abp-4444.jpg");
  });
});

describe("fileShortVideos", () => {
  const SHORTS = `${INTAKE}/Shorts`;

  function shortSetup() {
    const { repo, files, store } = setup();
    store.folders.add(INTAKE);
    store.put(SHORTS, "IMG_0001.mp4", "clip-1");
    store.put(SHORTS, "beach day.mp4", "clip-2");
    store.put(SHORTS, "notes.txt", "not a video");
    return { repo, files, store };
  }

  it("files each picked file as its own video under Short Video, titled by its file name, sharing the tags", async () => {
    const { repo, files, store } = shortSetup();
    const result = await fileShortVideos(
      repo,
      files,
      { pickFolder: "Shorts", intakeFileNames: ["IMG_0001.mp4", "beach day.mp4"], categories: [], tags: ["Funny", "Cat"] },
      7,
    );
    expect(result.failed).toEqual([]);
    expect(result.filed.map((entry) => entry.fileName)).toEqual(["IMG_0001.mp4", "beach day.mp4"]);
    const videos = result.filed.map((entry) => repo.getVideoById(entry.videoId)!);
    expect(videos.map((video) => video.title)).toEqual(["IMG_0001", "beach day"]);
    for (const video of videos) {
      expect(video.videoCode).toBe("");
      expect(video.categories).toEqual(["Short Video"]);
      expect(video.tags).toEqual(["Funny", "Cat"]);
      expect(video.files).toHaveLength(1);
    }
    expect(result.filed[0].relativePath).toBe("Short Video/MISC/IMG_0001.mp4");
    expect(store.has(SHORTS, "IMG_0001.mp4")).toBe(false);
    expect(store.has(LIBRARY, "Short Video/MISC/IMG_0001.mp4")).toBe(true);
    expect(store.has(SHORTS, "notes.txt")).toBe(true);
  });

  it("keeps the batch's own category when one is given", async () => {
    const { repo, files } = shortSetup();
    const result = await fileShortVideos(
      repo,
      files,
      { pickFolder: "Shorts", intakeFileNames: ["IMG_0001.mp4"], categories: ["Pets"], tags: [] },
      null,
    );
    expect(repo.getVideoById(result.filed[0].videoId)!.categories).toEqual(["Pets"]);
    expect(result.filed[0].relativePath).toBe("Pets/MISC/IMG_0001.mp4");
  });

  it("goes on past a file that fails, leaving it in intake and saying why", async () => {
    const { repo, files, store } = shortSetup();
    repo.failNextCreate = new Error("disk full");
    const result = await fileShortVideos(
      repo,
      files,
      { pickFolder: "Shorts", intakeFileNames: ["IMG_0001.mp4", "gone.mp4", "beach day.mp4"], categories: [], tags: [] },
      null,
    );
    expect(result.failed.map((entry) => entry.fileName)).toEqual(["IMG_0001.mp4", "gone.mp4"]);
    expect(result.failed[0].error).toContain("disk full");
    expect(result.failed[1].error).toContain("no longer in the intake folder");
    expect(result.filed.map((entry) => entry.fileName)).toEqual(["beach day.mp4"]);
    // The failed file went back to where it was.
    expect(store.has(SHORTS, "IMG_0001.mp4")).toBe(true);
  });

  it("refuses a batch outside the intake folder, an empty batch and a missing library folder", async () => {
    const { repo, files } = shortSetup();
    await expect(
      fileShortVideos(repo, files, { pickFolder: "../elsewhere", intakeFileNames: ["IMG_0001.mp4"] }, null),
    ).rejects.toThrow();
    await expect(fileShortVideos(repo, files, { pickFolder: "Shorts", intakeFileNames: [] }, null)).rejects.toThrow();
    await expect(
      fileShortVideos(repo, { ...files, libraryRoot: "" }, { pickFolder: "Shorts", intakeFileNames: ["IMG_0001.mp4"] }, null),
    ).rejects.toThrow("No library folder");
  });
});

describe("relocateLegacyScreenshots", () => {
  /** A screenshot where the old layout put it: images/vid_<id>/screenshot-<slot>.jpg. */
  function legacyShot(repo: FakeVideoLibraryRepository, store: ReturnType<typeof fakeFiles>["store"], videoId: number, slot: number) {
    const relativePath = `images/vid_${videoId}/screenshot-${slot}.jpg`;
    store.put(LIBRARY, relativePath, `shot-${slot}`);
    return repo.addScreenshot({ videoId, relativePath, width: 1, height: 1, byteSize: 6, sortOrder: slot });
  }

  it("moves old screenshots beside their video, repoints the rows and removes the old folder", async () => {
    const { repo, files, store } = setup();
    const coded = await fileOne(repo, files, "a.mp4", "ABC-1");
    const uncoded = await fileOne(repo, files, "b.mp4");
    legacyShot(repo, store, coded.id, 1);
    legacyShot(repo, store, coded.id, 3);
    legacyShot(repo, store, uncoded.id, 1);

    const result = await relocateLegacyScreenshots(repo, files);

    expect(result.failed).toEqual([]);
    expect(result.moved.map((entry) => entry.to)).toEqual([
      "MISC/ABC/ABC-1-01.jpg",
      "MISC/ABC/ABC-1-03.jpg",
      `MISC/MISC/${uncoded.id}-01.jpg`,
    ]);
    expect(repo.listScreenshots(coded.id).map((shot) => shot.relativePath)).toEqual([
      "MISC/ABC/ABC-1-01.jpg",
      "MISC/ABC/ABC-1-03.jpg",
    ]);
    expect((await store.readFile(LIBRARY, "MISC/ABC/ABC-1-03.jpg"))?.toString()).toBe("shot-3");
    expect(store.has(LIBRARY, `images/vid_${coded.id}/screenshot-1.jpg`)).toBe(false);
    expect(store.removedFolders).toEqual([`images/vid_${coded.id}`, `images/vid_${uncoded.id}`]);
  });

  it("with dryRun lists the moves and changes nothing", async () => {
    const { repo, files, store } = setup();
    const video = await fileOne(repo, files, "a.mp4", "ABC-1");
    legacyShot(repo, store, video.id, 1);
    legacyShot(repo, store, video.id, 2);
    const result = await relocateLegacyScreenshots(repo, files, { dryRun: true });
    expect(result.moved.map((entry) => entry.to)).toEqual(["MISC/ABC/ABC-1-01.jpg", "MISC/ABC/ABC-1-02.jpg"]);
    expect(store.has(LIBRARY, `images/vid_${video.id}/screenshot-1.jpg`)).toBe(true);
    expect(store.has(LIBRARY, "MISC/ABC/ABC-1-01.jpg")).toBe(false);
    expect(repo.listScreenshots(video.id)[0].relativePath).toBe(`images/vid_${video.id}/screenshot-1.jpg`);
    expect(store.removedFolders).toEqual([]);
  });

  it("takes the next number past a name already on disk, and leaves new-style rows alone", async () => {
    const { repo, files, store } = setup();
    const processor = new FakeVideoImageProcessor();
    const video = await fileOne(repo, files, "a.mp4", "ABC-1");
    store.put(LIBRARY, "MISC/ABC/ABC-1-01.jpg", "someone else's");
    legacyShot(repo, store, video.id, 1);
    const fresh = await addVideoScreenshot(repo, files, processor, { videoId: video.id, image: png });
    expect(fresh.relativePath).toBe("MISC/ABC/ABC-1-02.jpg");

    const result = await relocateLegacyScreenshots(repo, files);
    expect(result.moved).toEqual([
      { videoId: video.id, from: `images/vid_${video.id}/screenshot-1.jpg`, to: "MISC/ABC/ABC-1-03.jpg" },
    ]);
    expect((await store.readFile(LIBRARY, "MISC/ABC/ABC-1-01.jpg"))?.toString()).toBe("someone else's");
  });

  it("reports a screenshot whose file is missing and goes on with the rest", async () => {
    const { repo, files, store } = setup();
    const video = await fileOne(repo, files, "a.mp4", "ABC-1");
    const gone = legacyShot(repo, store, video.id, 1);
    await store.deleteFile(LIBRARY, gone.relativePath);
    legacyShot(repo, store, video.id, 2);
    const result = await relocateLegacyScreenshots(repo, files);
    expect(result.failed).toEqual([{ videoId: video.id, path: gone.relativePath, reason: "The file is not there." }]);
    expect(result.moved.map((entry) => entry.to)).toEqual(["MISC/ABC/ABC-1-02.jpg"]);
    expect(repo.getScreenshotById(gone.id)?.relativePath).toBe(gone.relativePath);
  });

  it("refuses with no library folder", async () => {
    const { repo, files } = setup();
    await expect(relocateLegacyScreenshots(repo, { ...files, libraryRoot: "" })).rejects.toThrow("No library folder");
  });
});

describe("thumbnail files and the bin", () => {
  it("keeps the thumbnail file through the bin, and deletes it when purged with files", async () => {
    const { repo, files, store } = setup();
    const processor = new FakeVideoImageProcessor();
    const video = await fileOne(repo, files, "a.mp4", "ABC-1");
    await setVideoThumbnail(repo, files, processor, { videoId: video.id, image: png });
    await deleteVideo(repo, files, { id: video.id });
    expect(store.has(LIBRARY, "MISC/ABC/ABC-1.jpg")).toBe(true);
    const [binned] = repo.listRecycledVideos();
    const purged = await purgeRecycledVideos(repo, files, { recycledIds: [binned.id], deleteFiles: true });
    expect(purged.leftBehind).toEqual([]);
    expect(store.has(LIBRARY, "MISC/ABC/ABC-1.jpg")).toBe(false);
  });
});

describe("relocateLegacyThumbnails", () => {
  it("writes each old BLOB out as <ID>.jpg beside its video and clears the BLOB", async () => {
    const { repo, files, store } = setup();
    const coded = await fileOne(repo, files, "a.mp4", "ABC-1");
    const uncoded = await fileOne(repo, files, "b.mp4");
    const plain = await fileOne(repo, files, "c.mp4", "ABC-3");
    repo.setThumbnail(coded.id, { data: Buffer.from("one"), mimeType: "image/jpeg" });
    repo.setThumbnail(uncoded.id, { data: Buffer.from("two"), mimeType: "image/jpeg" });

    const result = await relocateLegacyThumbnails(repo, files);

    expect(result.failed).toEqual([]);
    expect(result.moved).toEqual([
      { videoId: coded.id, to: "MISC/ABC/ABC-1.jpg" },
      { videoId: uncoded.id, to: `MISC/MISC/${uncoded.id}.jpg` },
    ]);
    expect((await store.readFile(LIBRARY, "MISC/ABC/ABC-1.jpg"))?.toString()).toBe("one");
    expect(repo.getThumbnail(coded.id)).toBeUndefined();
    expect(repo.getThumbnailPath(coded.id)).toBe("MISC/ABC/ABC-1.jpg");
    expect(repo.getVideoById(coded.id)?.hasThumbnail).toBe(true);
    expect(repo.getThumbnailPath(plain.id)).toBeUndefined();
    // Run again: nothing left to do.
    expect(await relocateLegacyThumbnails(repo, files)).toEqual({ moved: [], failed: [] });
  });

  it("with dryRun lists what would be written and changes nothing", async () => {
    const { repo, files, store } = setup();
    const video = await fileOne(repo, files, "a.mp4", "ABC-1");
    repo.setThumbnail(video.id, { data: Buffer.from("one"), mimeType: "image/jpeg" });
    const result = await relocateLegacyThumbnails(repo, files, { dryRun: true });
    expect(result.moved).toEqual([{ videoId: video.id, to: "MISC/ABC/ABC-1.jpg" }]);
    expect(store.has(LIBRARY, "MISC/ABC/ABC-1.jpg")).toBe(false);
    expect(repo.getThumbnail(video.id)?.data.toString()).toBe("one");
  });

  it("refuses with no library folder", async () => {
    const { repo, files } = setup();
    await expect(relocateLegacyThumbnails(repo, { ...files, libraryRoot: "" })).rejects.toThrow("No library folder");
  });
});
