import path from "node:path";
import { describe, expect, it } from "vitest";
import { createConcurrencyLimit } from "../shared/concurrency";
import { FakeCameraRollFileStore } from "./fakes";
import type { CameraRollReporter, LogLine } from "./types";
import { verifyCopies } from "./verify";

const SOURCE = path.resolve("/nas/photo/inbox");
const PHOTO = path.resolve("/nas/photo/sorted/PHOTO");

function recorder() {
  const logs: LogLine[] = [];
  const reporter: CameraRollReporter = { log: (level, text) => logs.push({ level, text }), progress: () => {}, thumbnail: () => {} };
  return { reporter, logs, errors: () => logs.filter((line) => line.level === "error").map((line) => line.text) };
}

function pair(original: string, copy: string) {
  return { originalPath: path.join(SOURCE, original), copyPath: path.join(PHOTO, copy) };
}

describe("verifyCopies", () => {
  it("counts identical copies as verified, one step and one log line each", async () => {
    const files = new FakeCameraRollFileStore();
    files.addFile(path.join(SOURCE, "a.jpg"), new Uint8Array([1, 2, 3]));
    files.addFile(path.join(PHOTO, "20261006_135030.jpg"), new Uint8Array([1, 2, 3]));
    files.addFile(path.join(SOURCE, "b.jpg"), new Uint8Array([4]));
    files.addFile(path.join(PHOTO, "20261006_135031.jpg"), new Uint8Array([4]));
    const run = recorder();
    let steps = 0;

    const result = await verifyCopies(
      [pair("a.jpg", "20261006_135030.jpg"), pair("b.jpg", "20261006_135031.jpg")],
      files,
      createConcurrencyLimit(5),
      run.reporter,
      () => (steps += 1),
    );

    expect(result).toEqual({ verified: 2, mismatched: 0 });
    expect(steps).toBe(2);
    expect(run.logs[0].text).toBe("Starting verification of the files after processing...");
    expect(run.logs.map((line) => line.text)).toContain("Verified a.jpg = PHOTO/20261006_135030.jpg");
    expect(run.logs.at(-1)?.text).toBe("Verification finished: 2 of 2 files match their original.");
  });

  it("reports a copy of a different size without hashing", async () => {
    const files = new FakeCameraRollFileStore();
    files.addFile(path.join(SOURCE, "a.jpg"), new Uint8Array([1, 2, 3]));
    files.addFile(path.join(PHOTO, "x.jpg"), new Uint8Array([1, 2]));
    let hashed = 0;
    const hashFile = files.hashFile.bind(files);
    files.hashFile = async (file) => ((hashed += 1), hashFile(file));
    const run = recorder();

    const result = await verifyCopies([pair("a.jpg", "x.jpg")], files, createConcurrencyLimit(5), run.reporter, () => {});

    expect(result).toEqual({ verified: 0, mismatched: 1 });
    expect(hashed).toBe(0);
    expect(run.errors()[0]).toContain("the sizes differ (3 vs 2 bytes)");
    expect(run.logs.at(-1)).toMatchObject({ level: "warn", text: expect.stringContaining("1 DO NOT") });
  });

  it("reports a copy of the same size with different contents", async () => {
    const files = new FakeCameraRollFileStore();
    files.addFile(path.join(SOURCE, "a.jpg"), new Uint8Array([1, 2, 3]));
    files.addFile(path.join(PHOTO, "x.jpg"), new Uint8Array([1, 2, 4]));
    const run = recorder();
    const result = await verifyCopies([pair("a.jpg", "x.jpg")], files, createConcurrencyLimit(5), run.reporter, () => {});
    expect(result).toEqual({ verified: 0, mismatched: 1 });
    expect(run.errors()[0]).toContain("MISMATCH: PHOTO/x.jpg is not the same as a.jpg");
  });

  it("counts a file it cannot read as a mismatch and carries on", async () => {
    const files = new FakeCameraRollFileStore();
    files.addFile(path.join(PHOTO, "x.jpg"), new Uint8Array([1]));
    files.addFile(path.join(SOURCE, "b.jpg"), new Uint8Array([9]));
    files.addFile(path.join(PHOTO, "y.jpg"), new Uint8Array([9]));
    const run = recorder();
    let steps = 0;
    const result = await verifyCopies(
      [pair("gone.jpg", "x.jpg"), pair("b.jpg", "y.jpg")],
      files,
      createConcurrencyLimit(5),
      run.reporter,
      () => (steps += 1),
    );
    expect(result).toEqual({ verified: 1, mismatched: 1 });
    expect(steps).toBe(2);
    expect(run.errors()[0]).toContain("Could not verify PHOTO/x.jpg against gone.jpg");
  });

  it("does nothing, and logs nothing, with no pairs", async () => {
    const run = recorder();
    const result = await verifyCopies([], new FakeCameraRollFileStore(), createConcurrencyLimit(5), run.reporter, () => {});
    expect(result).toEqual({ verified: 0, mismatched: 0 });
    expect(run.logs).toEqual([]);
  });
});
