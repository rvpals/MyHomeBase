import path from "node:path";
import { describe, expect, it } from "vitest";
import { ScrapeError } from "@/lib/video-metadata";
import { FakeVideoPrepFileStore, fakeCovers, fakeMovie, fakeSource } from "./fakes";
import { MAX_SOURCE_TROUBLE_IN_A_ROW, VideoPrepError, checkVideoPrepRun, prepareVideos } from "./prepare";
import type { LogLine, VideoPrepReporter } from "./types";

const ROOT = path.resolve("/share");
const INPUT = path.join(ROOT, "in");
const OUTPUT = path.join(ROOT, "out");

function setup(fileNames: string[]) {
  const files = new FakeVideoPrepFileStore([ROOT, INPUT, OUTPUT]);
  for (const name of fileNames) files.addFile(path.join(INPUT, name));
  return files;
}

function recorder(stopAfter?: number) {
  const logs: Omit<LogLine, "at">[] = [];
  let progress: [number, number] = [0, 0];
  const reporter: VideoPrepReporter = {
    log: (level, text) => logs.push({ level, text }),
    progress: (done, total) => (progress = [done, total]),
    shouldStop: () => stopAfter !== undefined && progress[0] >= stopAfter,
  };
  return { reporter, logs, progress: () => progress };
}

const input = (cleanUpInput = false) => ({ inputPath: INPUT, outputPath: OUTPUT, cleanUpInput });

describe("checkVideoPrepRun", () => {
  it("refuses a folder outside the root, a missing folder and an unset root", async () => {
    const files = setup([]);
    await expect(checkVideoPrepRun({ ...input(), inputPath: path.resolve("/elsewhere") }, ROOT, files)).rejects.toThrow(
      /input folder has to be inside/,
    );
    await expect(checkVideoPrepRun({ ...input(), outputPath: path.join(ROOT, "nope") }, ROOT, files)).rejects.toBeInstanceOf(
      VideoPrepError,
    );
    await expect(checkVideoPrepRun(input(), "", files)).rejects.toThrow(/No root folder/);
  });

  it("resolves both folders", async () => {
    await expect(checkVideoPrepRun(input(), ROOT, setup([]))).resolves.toEqual({ inputPath: INPUT, outputPath: OUTPUT });
  });
});

describe("prepareVideos", () => {
  it("builds the intake-shaped folder: renamed video, fanart.jpg, .nfo with personal_note", async () => {
    const files = setup(["NSIS-0449 (some note).mp4", "readme.txt"]);
    const source = fakeSource({ "NSIS-0449": fakeMovie("NSIS-0449") });
    const { reporter, logs, progress } = recorder();

    const summary = await prepareVideos(input(), ROOT, { files, source, covers: fakeCovers() }, reporter);

    const folder = path.join(OUTPUT, "NSIS-0449");
    expect(await files.isFolder(folder)).toBe(true);
    expect(files.read(path.join(folder, "NSIS-0449.mp4"))).toBeDefined();
    expect(files.read(path.join(folder, "fanart.jpg"))).toBeInstanceOf(Uint8Array);
    const nfo = String(files.read(path.join(folder, "NSIS-0449.nfo")));
    expect(nfo).toContain("<title>Title of NSIS-0449</title>");
    expect(nfo).toContain("<personal_note>some note</personal_note>");
    // Clean-up off: the input is untouched.
    expect(files.read(path.join(INPUT, "NSIS-0449 (some note).mp4"))).toBeDefined();
    expect(summary).toMatchObject({ total: 1, prepared: 1, skipped: 0, failed: 0, cleanedUp: 0, stopped: false });
    expect(progress()).toEqual([1, 1]);
    expect(logs[0].text).toContain("1 other file left alone");
  });

  it("erases the input file only after its folder is complete, when clean-up is on", async () => {
    const files = setup(["ABP-073 (x).mp4", "XYZ-100.mp4"]);
    const source = fakeSource({ "ABP-073": fakeMovie("ABP-073") }); // XYZ-100 is not found
    const summary = await prepareVideos(input(true), ROOT, { files, source, covers: fakeCovers() }, recorder().reporter);

    expect(files.read(path.join(INPUT, "ABP-073 (x).mp4"))).toBeUndefined();
    expect(files.read(path.join(INPUT, "XYZ-100.mp4"))).toBeDefined(); // skipped: kept
    expect(summary).toMatchObject({ prepared: 1, skipped: 1, cleanedUp: 1 });
  });

  it("still counts the folder as prepared when the clean-up delete fails", async () => {
    const files = setup(["ABP-073.mp4"]);
    files.failDeletes = true;
    const { reporter, logs } = recorder();
    const summary = await prepareVideos(input(true), ROOT, { files, source: fakeSource({ "ABP-073": fakeMovie("ABP-073") }), covers: fakeCovers() }, reporter);
    expect(summary).toMatchObject({ prepared: 1, cleanedUp: 0 });
    expect(logs.some((line) => line.level === "warn" && line.text.includes("Could not erase"))).toBe(true);
  });

  it("skips a repeated ID, a name with no ID, an existing output folder and a video r18.dev lacks", async () => {
    const files = setup(["ABP-073 (a).mp4", "ABP-073 (b).mp4", "holiday.mp4", "XYZ-100.mp4", "IPX-535.mp4"]);
    files.folders.add(path.join(OUTPUT, "XYZ-100"));
    const source = fakeSource({ "ABP-073": fakeMovie("ABP-073"), "XYZ-100": fakeMovie("XYZ-100") });

    const summary = await prepareVideos(input(true), ROOT, { files, source, covers: fakeCovers() }, recorder().reporter);

    expect(summary).toMatchObject({ total: 5, prepared: 1, skipped: 4, failed: 0, cleanedUp: 1 });
    expect(source.asked).toEqual(["ABP-073", "IPX-535"]); // XYZ-100's folder exists: never looked up
    for (const kept of ["ABP-073 (b).mp4", "holiday.mp4", "XYZ-100.mp4", "IPX-535.mp4"]) {
      expect(files.read(path.join(INPUT, kept))).toBeDefined();
    }
  });

  it("builds the folder without fanart.jpg when there is no usable cover", async () => {
    const files = setup(["ABP-073.mp4"]);
    const { reporter, logs } = recorder();
    const summary = await prepareVideos(input(), ROOT, { files, source: fakeSource({ "ABP-073": fakeMovie("ABP-073") }), covers: fakeCovers(true) }, reporter);
    expect(summary.prepared).toBe(1);
    expect(files.read(path.join(OUTPUT, "ABP-073", "fanart.jpg"))).toBeUndefined();
    expect(files.read(path.join(OUTPUT, "ABP-073", "ABP-073.nfo"))).toBeDefined();
    expect(logs.some((line) => line.text.includes("No fanart.jpg"))).toBe(true);
  });

  it("removes a half-built folder and keeps the input when the copy fails", async () => {
    const files = setup(["ABP-073.mp4"]);
    files.failCopyTo = "ABP-073.mp4";
    const summary = await prepareVideos(input(true), ROOT, { files, source: fakeSource({ "ABP-073": fakeMovie("ABP-073") }), covers: fakeCovers() }, recorder().reporter);
    expect(summary).toMatchObject({ prepared: 0, failed: 1, cleanedUp: 0 });
    expect(await files.exists(path.join(OUTPUT, "ABP-073"))).toBe(false);
    expect(files.read(path.join(INPUT, "ABP-073.mp4"))).toBeDefined();
  });

  it("stops between files when Stop is pressed", async () => {
    const files = setup(["AAA-001.mp4", "BBB-002.mp4", "CCC-003.mp4"]);
    const source = fakeSource({
      "AAA-001": fakeMovie("AAA-001"),
      "BBB-002": fakeMovie("BBB-002"),
      "CCC-003": fakeMovie("CCC-003"),
    });
    const summary = await prepareVideos(input(), ROOT, { files, source, covers: fakeCovers() }, recorder(1).reporter);
    expect(summary).toMatchObject({ prepared: 1, stopped: true, notReached: 2 });
    expect(source.asked).toEqual(["AAA-001"]);
  });

  it(`gives up after ${MAX_SOURCE_TROUBLE_IN_A_ROW} refusals from the source in a row`, async () => {
    const names = ["AAA-001.mp4", "BBB-002.mp4", "CCC-003.mp4", "DDD-004.mp4", "EEE-005.mp4"];
    const files = setup(names);
    const source = fakeSource({}, () => new ScrapeError("rate_limited", "r18.dev is limiting requests (HTTP 429).", 429));
    const summary = await prepareVideos(input(true), ROOT, { files, source, covers: fakeCovers() }, recorder().reporter);
    expect(summary).toMatchObject({ skipped: 3, notReached: 2 });
    expect(summary.gaveUp).toMatch(/refused 3 lookups in a row/);
    expect(source.asked).toHaveLength(3);
    for (const name of names) expect(files.read(path.join(INPUT, name))).toBeDefined();
  });
});
