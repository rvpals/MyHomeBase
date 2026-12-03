import path from "node:path";
import { describe, expect, it } from "vitest";
// A test-only fixture from another module: building EXIF by hand a second time would be
// a second copy of the awkward part. Not used by any production code here.
import { buildJpegWithExif } from "../journal-photos/exif.fixture";
import { FakeCameraRollFileStore } from "./fakes";
import { CameraRollError, sortCameraRoll } from "./sort";
import type { CameraRollReporter, LogLine } from "./types";

const ROOT = path.resolve("/nas/photo");
const SOURCE = path.join(ROOT, "inbox");
const TARGET = path.join(ROOT, "sorted");

function recorder() {
  const logs: LogLine[] = [];
  const progress: [number, number][] = [];
  const thumbnails: string[] = [];
  const reporter: CameraRollReporter = {
    log: (level, text) => logs.push({ level, text }),
    progress: (done, total) => progress.push([done, total]),
    thumbnail: (name) => thumbnails.push(name),
  };
  return { reporter, logs, progress, thumbnails, text: () => logs.map((line) => line.text).join("\n") };
}

function setup() {
  const files = new FakeCameraRollFileStore();
  files.addFolder(SOURCE);
  files.addFolder(TARGET);
  return files;
}

const input = (overrides: Partial<Parameters<typeof sortCameraRoll>[0]> = {}) => ({
  sourcePath: SOURCE,
  targetPath: TARGET,
  keepOriginals: true,
  nameFormat: "YYYYMMDD_HHMMSS",
  dryRun: false,
  ...overrides,
});

describe("sortCameraRoll", () => {
  it("copies into PHOTO/VIDEO/MISC, renames from EXIF and file dates, leaves originals", async () => {
    const files = setup();
    files.addFile(path.join(SOURCE, "IMG_1.JPG"), buildJpegWithExif({ dateTimeOriginal: "2026:10:06 13:50:30" }));
    files.addFile(path.join(SOURCE, "VID_1.avi"), new Uint8Array(10), new Date(2026, 9, 6, 13, 4, 30));
    files.addFile(path.join(SOURCE, "IMG_1.AAE"));
    files.addFile(path.join(SOURCE, ".DS_Store"));
    const run = recorder();

    const summary = await sortCameraRoll(input(), ROOT, { files }, run.reporter);

    expect(summary).toMatchObject({ photos: 1, videos: 1, misc: 1, renamed: 2, failed: 0, ignored: 1 });
    expect(files.namesIn(path.join(TARGET, "PHOTO"))).toEqual(["20261006_135030.JPG"]);
    expect(files.namesIn(path.join(TARGET, "VIDEO"))).toEqual(["20261006_130430.avi"]);
    expect(files.namesIn(path.join(TARGET, "MISC"))).toEqual(["IMG_1.AAE"]);
    expect(files.namesIn(SOURCE)).toEqual([".DS_Store", "IMG_1.AAE", "IMG_1.JPG", "VID_1.avi"]);
    expect(run.text()).toContain("Total 1 photos and 1 video files");
    expect(run.text()).toContain("Starting to process the 1 photos...");
    expect(run.text()).toContain("Renaming file IMG_1.JPG to 20261006_135030.JPG");
    expect(run.text()).toContain("Processing total 3 files completed.");
    expect(run.progress.at(-1)).toEqual([5, 5]);
  });

  it("on a dry run, logs the same plan but writes nothing at all", async () => {
    const files = setup();
    const when = new Date(2026, 9, 6, 13, 50, 30);
    files.addFile(path.join(SOURCE, "IMG_1.JPG"), buildJpegWithExif({ dateTimeOriginal: "2026:10:06 13:50:30" }));
    files.addFile(path.join(SOURCE, "b.png"), new Uint8Array(), when);
    files.addFile(path.join(SOURCE, "VID_1.avi"), new Uint8Array(), new Date(2026, 9, 6, 13, 4, 30));
    files.addFile(path.join(SOURCE, "notes.txt"));
    const before = [...files.files.keys()].sort();
    const run = recorder();

    const summary = await sortCameraRoll(input({ dryRun: true, keepOriginals: false }), ROOT, { files }, run.reporter);

    expect([...files.files.keys()].sort()).toEqual(before);
    expect(files.transfers).toEqual([]);
    expect(await files.isFolder(path.join(TARGET, "PHOTO"))).toBe(false);
    expect(summary).toMatchObject({ dryRun: true, photos: 2, videos: 1, misc: 1, renamed: 3, failed: 0 });
    expect(run.text()).toContain("DRY RUN");
    expect(run.text()).toContain("Would rename file IMG_1.JPG to 20261006_135030.JPG");
    // Same second as IMG_1.JPG but a different extension, so no collision.
    expect(run.text()).toContain("Would rename file b.png to 20261006_135030.png");
    expect(run.text()).toContain("Would rename file VID_1.avi to 20261006_130430.avi");
    expect(run.text()).toContain("Dry run: Processing total 4 files completed. Nothing was changed.");
    expect(run.text()).not.toMatch(/^Renaming file/m);
  });

  it("on a dry run, respects names already in the target", async () => {
    const files = setup();
    files.addFile(path.join(TARGET, "PHOTO", "20261006_135030.png"));
    files.addFile(path.join(SOURCE, "a.png"));
    const run = recorder();
    await sortCameraRoll(input({ dryRun: true }), ROOT, { files }, run.reporter);
    expect(run.text()).toContain("Would rename file a.png to 20261006_135030_2.png");
    expect(files.namesIn(path.join(TARGET, "PHOTO"))).toEqual(["20261006_135030.png"]);
  });

  it("moves instead of copying when originals need not be kept", async () => {
    const files = setup();
    files.addFile(path.join(SOURCE, "a.png"));
    await sortCameraRoll(input({ keepOriginals: false }), ROOT, { files }, recorder().reporter);
    expect(files.namesIn(SOURCE)).toEqual([]);
    expect(files.transfers[0].mode).toBe("move");
  });

  it("adds _2 for two photos taken in the same second", async () => {
    const files = setup();
    const when = new Date(2026, 9, 6, 13, 50, 30);
    files.addFile(path.join(SOURCE, "a.png"), new Uint8Array(), when);
    files.addFile(path.join(SOURCE, "b.png"), new Uint8Array(), when);
    await sortCameraRoll(input(), ROOT, { files }, recorder().reporter);
    expect(files.namesIn(path.join(TARGET, "PHOTO"))).toEqual(["20261006_135030.png", "20261006_135030_2.png"]);
  });

  it("falls back to the file date for a JPEG with no EXIF, and says so", async () => {
    const files = setup();
    files.addFile(path.join(SOURCE, "IMG_2.jpg"), new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), new Date(2025, 0, 2, 3, 4, 5));
    const run = recorder();
    await sortCameraRoll(input(), ROOT, { files }, run.reporter);
    expect(files.namesIn(path.join(TARGET, "PHOTO"))).toEqual(["20250102_030405.jpg"]);
    expect(run.logs.some((line) => line.level === "warn" && line.text.includes("No EXIF date in IMG_2.jpg"))).toBe(true);
  });

  it("sorts HEIC into PHOTO but leaves its name", async () => {
    const files = setup();
    files.addFile(path.join(SOURCE, "IMG_3.HEIC"));
    const summary = await sortCameraRoll(input(), ROOT, { files }, recorder().reporter);
    expect(files.namesIn(path.join(TARGET, "PHOTO"))).toEqual(["IMG_3.HEIC"]);
    expect(summary).toMatchObject({ renamed: 0, leftAsIs: 1 });
  });

  it("never overwrites what is already in the target", async () => {
    const files = setup();
    files.addFile(path.join(TARGET, "PHOTO", "a.png"));
    files.addFile(path.join(TARGET, "PHOTO", "20261006_135030.png"));
    files.addFile(path.join(SOURCE, "a.png"));
    await sortCameraRoll(input(), ROOT, { files }, recorder().reporter);
    expect(files.namesIn(path.join(TARGET, "PHOTO"))).toEqual([
      "20261006_135030.png",
      "20261006_135030_2.png",
      "a.png",
    ]);
  });

  it("logs a failed copy, carries on, and still finishes the progress", async () => {
    const files = setup();
    files.addFile(path.join(SOURCE, "bad.png"));
    files.addFile(path.join(SOURCE, "good.png"));
    files.failTransfer.add("bad.png");
    const run = recorder();
    const summary = await sortCameraRoll(input(), ROOT, { files }, run.reporter);
    expect(summary).toMatchObject({ failed: 1, renamed: 1 });
    expect(run.logs.some((line) => line.level === "error" && line.text.includes("bad.png"))).toBe(true);
    expect(run.progress.at(-1)).toEqual([4, 4]);
  });

  it("sends gallery thumbnails of the copies when a renderer is given", async () => {
    const files = setup();
    files.addFile(path.join(SOURCE, "a.png"));
    const run = recorder();
    await sortCameraRoll(
      input(),
      ROOT,
      { files, thumbnails: { render: async () => new Uint8Array([1]) }, random: () => 0 },
      run.reporter,
    );
    expect(run.thumbnails).toEqual(["a.png"]);
  });

  it("verifies every renamed photo and video against its original, not MISC or HEIC", async () => {
    const files = setup();
    files.addFile(path.join(SOURCE, "IMG_1.JPG"), buildJpegWithExif({ dateTimeOriginal: "2026:10:06 13:50:30" }));
    files.addFile(path.join(SOURCE, "VID_1.avi"), new Uint8Array(10), new Date(2026, 9, 6, 13, 4, 30));
    files.addFile(path.join(SOURCE, "IMG_3.HEIC"), new Uint8Array([7]));
    files.addFile(path.join(SOURCE, "notes.txt"), new Uint8Array([8]));
    const run = recorder();

    const summary = await sortCameraRoll(input({ verifyAfter: true }), ROOT, { files }, run.reporter);

    expect(summary).toMatchObject({ renamed: 2, verified: 2, mismatched: 0, failed: 0 });
    expect(run.text()).toContain("Starting verification of the files after processing...");
    expect(run.text()).toContain("Verified IMG_1.JPG = PHOTO/20261006_135030.JPG");
    expect(run.text()).toContain("Verified VID_1.avi = VIDEO/20261006_130430.avi");
    expect(run.text()).not.toContain("IMG_3.HEIC =");
    expect(run.text()).not.toContain("notes.txt =");
    // 4 placed + 3 photos/videos renamed or left + 3 verify steps (one counted off for the HEIC).
    expect(run.progress.at(-1)).toEqual([10, 10]);
  });

  it("reports a damaged copy as a mismatch and leaves it in place", async () => {
    const files = setup();
    files.addFile(path.join(SOURCE, "a.png"), new Uint8Array([1, 2, 3]));
    files.addFile(path.join(SOURCE, "b.png"), new Uint8Array([4, 5]), new Date(2026, 9, 6, 13, 50, 31));
    files.corruptTransfer.add("b.png");
    const run = recorder();

    const summary = await sortCameraRoll(input({ verifyAfter: true }), ROOT, { files }, run.reporter);

    expect(summary).toMatchObject({ renamed: 2, verified: 1, mismatched: 1 });
    expect(run.logs.some((line) => line.level === "error" && line.text.startsWith("MISMATCH: PHOTO/20261006_135031.png"))).toBe(true);
    expect(run.text()).toContain("1 copies DO NOT match their original.");
    expect(files.namesIn(path.join(TARGET, "PHOTO"))).toEqual(["20261006_135030.png", "20261006_135031.png"]);
  });

  it("skips verification on a dry run", async () => {
    const files = setup();
    files.addFile(path.join(SOURCE, "a.png"));
    const run = recorder();
    const summary = await sortCameraRoll(input({ verifyAfter: true, dryRun: true }), ROOT, { files }, run.reporter);
    expect(summary).toMatchObject({ verified: 0, mismatched: 0 });
    expect(run.text()).not.toContain("verification");
    expect(run.progress.at(-1)).toEqual([2, 2]);
  });

  it.each([
    ["verify is asked for without keeping the originals", ROOT, input({ verifyAfter: true, keepOriginals: false }), "needs the original files kept"],
    ["no root is configured", "", input(), "not set up"],
    ["the source is outside the root", ROOT, input({ sourcePath: path.resolve("/etc") }), "has to be inside"],
    ["the target is outside the root", ROOT, input({ targetPath: path.join(ROOT, "..", "x") }), "has to be inside"],
    ["the source does not exist", ROOT, input({ sourcePath: path.join(ROOT, "nope") }), "There is no folder"],
    ["the source is the target's PHOTO", ROOT, input({ sourcePath: path.join(TARGET, "PHOTO") }), "PHOTO folder"],
    ["the format is unusable", ROOT, input({ nameFormat: "HHMMSS" }), "needs at least"],
  ])("refuses before touching anything when %s", async (_label, root, request, message) => {
    const files = setup();
    files.addFolder(path.join(TARGET, "PHOTO"));
    files.addFile(path.join(SOURCE, "a.png"));
    const attempt = sortCameraRoll(request, root, { files }, recorder().reporter);
    await expect(attempt).rejects.toBeInstanceOf(CameraRollError);
    await expect(attempt).rejects.toThrow(message);
    expect(files.transfers).toEqual([]);
  });
});
