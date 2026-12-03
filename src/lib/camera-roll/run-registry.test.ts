import path from "node:path";
import { describe, expect, it } from "vitest";
import { FakeCameraRollFileStore } from "./fakes";
import { CameraRollRunRegistry, MAX_KEPT_THUMBNAILS, MAX_LOG_LINES } from "./run-registry";
import { startCameraRollRun } from "./run";

describe("CameraRollRunRegistry", () => {
  it("allows one running run at a time", () => {
    const registry = new CameraRollRunRegistry();
    const first = registry.create();
    expect(first).toBe(1);
    expect(registry.create()).toBeUndefined();
    registry.complete(first!, { dryRun: false, photos: 0, videos: 0, misc: 0, renamed: 0, leftAsIs: 0, failed: 0, ignored: 0, verified: 0, mismatched: 0 });
    expect(registry.create()).toBe(2);
  });

  it("returns only the log lines a poll has not seen", () => {
    const registry = new CameraRollRunRegistry();
    const id = registry.create()!;
    const reporter = registry.reporterFor(id);
    reporter.log("info", "one");
    reporter.log("info", "two");
    expect(registry.snapshot(id, 1)).toMatchObject({ logOffset: 1, logs: [{ text: "two" }] });
  });

  it("drops the oldest lines past the cap and reports where the log now starts", () => {
    const registry = new CameraRollRunRegistry();
    const id = registry.create()!;
    const reporter = registry.reporterFor(id);
    for (let i = 0; i < MAX_LOG_LINES + 10; i += 1) reporter.log("info", `line ${i}`);
    const snapshot = registry.snapshot(id, 0)!;
    expect(snapshot.logOffset).toBe(10);
    expect(snapshot.logs[0].text).toBe("line 10");
  });

  it("keeps only the newest thumbnails, as data URLs", () => {
    const registry = new CameraRollRunRegistry();
    const id = registry.create()!;
    const reporter = registry.reporterFor(id);
    for (let i = 0; i < MAX_KEPT_THUMBNAILS + 2; i += 1) reporter.thumbnail(`p${i}`, new Uint8Array([1, 2]));
    const { thumbnails } = registry.snapshot(id)!;
    expect(thumbnails).toHaveLength(MAX_KEPT_THUMBNAILS);
    expect(thumbnails[0].name).toBe("p2");
    expect(thumbnails[0].dataUrl.startsWith("data:image/jpeg;base64,")).toBe(true);
  });

  it("records a failure in the log", () => {
    const registry = new CameraRollRunRegistry();
    const id = registry.create()!;
    registry.fail(id, "boom");
    expect(registry.snapshot(id)).toMatchObject({ status: "failed", error: "boom", logs: [{ level: "error" }] });
  });

  it("has no snapshot for an unknown run", () => {
    expect(new CameraRollRunRegistry().snapshot(9)).toBeUndefined();
  });
});

describe("startCameraRollRun", () => {
  const root = path.resolve("/nas");

  it("refuses a bad request without opening a run", async () => {
    const registry = new CameraRollRunRegistry();
    const result = await startCameraRollRun(
      { sourcePath: path.join(root, "missing"), targetPath: root, keepOriginals: true, nameFormat: "YYYYMMDD", dryRun: false },
      root,
      { files: new FakeCameraRollFileStore() },
      registry,
    );
    expect(result).toEqual({ ok: false, error: expect.stringContaining("There is no folder") });
    expect(registry.activeRunId()).toBeUndefined();
  });

  it("runs in the background and completes the run", async () => {
    const files = new FakeCameraRollFileStore();
    files.addFile(path.join(root, "in", "a.png"));
    const registry = new CameraRollRunRegistry();
    const result = await startCameraRollRun(
      { sourcePath: path.join(root, "in"), targetPath: path.join(root, "out"), keepOriginals: true, nameFormat: "YYYYMMDD_HHMMSS", dryRun: false },
      root,
      { files },
      registry,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(registry.snapshot(result.runId)).toMatchObject({ status: "completed", summary: { renamed: 1 } });
  });

  it("refuses a second run while one is going", async () => {
    const registry = new CameraRollRunRegistry();
    registry.create();
    const files = new FakeCameraRollFileStore();
    files.addFolder(path.join(root, "in"));
    const result = await startCameraRollRun(
      { sourcePath: path.join(root, "in"), targetPath: root, keepOriginals: true, nameFormat: "YYYYMMDD", dryRun: false },
      root,
      { files },
      registry,
    );
    expect(result).toEqual({ ok: false, error: expect.stringContaining("already running") });
  });
});
