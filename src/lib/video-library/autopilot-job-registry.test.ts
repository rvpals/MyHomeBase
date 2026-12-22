import { describe, expect, it } from "vitest";
import { SERVER_AUTOPILOT_LOG_LIMIT, VideoAutopilotJobRegistry } from "./autopilot-job-registry";
import type { IntakeQueueItem } from "./intake-queue";

const NOW = new Date("2026-12-22T10:00:00Z");
const folder = (path: string): IntakeQueueItem => ({ kind: "folder", folder: path, label: path.slice(1) });

describe("VideoAutopilotJobRegistry", () => {
  it("runs one job at a time and counts as videos finish", () => {
    const registry = new VideoAutopilotJobRegistry();
    const opened = registry.create([folder("/a"), folder("/b")], "min", true, NOW);
    expect(opened).toBeDefined();
    expect(registry.create([folder("/c")], "min", false)).toBeUndefined();

    const { id, reporter } = opened!;
    reporter.working("a");
    expect(registry.snapshot()?.current).toBe("a");
    reporter.itemDone("filed");
    reporter.itemDone("skipped");
    registry.finish(id, { stopped: false }, NOW);

    const snapshot = registry.snapshot()!;
    expect(snapshot.status).toBe("completed");
    expect(snapshot).toMatchObject({ filed: 1, skipped: 1, total: 2, remaining: [] });
    expect(snapshot.current).toBeUndefined();
    expect(snapshot.log.map((line) => line.text)).toEqual([
      "Autopilot on server started: 2 videos — each folder is erased once its video is filed.",
      "Autopilot is done for 1 entry (1 skipped).",
    ]);
    expect("controller" in snapshot).toBe(false);
    expect(registry.create([folder("/c")], "min", false)).toBeDefined();
  });

  it("stops at Stop, keeping what is left", () => {
    const registry = new VideoAutopilotJobRegistry();
    const { id, reporter } = registry.create([folder("/a"), folder("/b")], "min", false, NOW)!;
    expect(registry.stop(id + 1)).toBe(false);
    expect(registry.stop(id)).toBe(true);
    expect(reporter.signal.aborted).toBe(true);
    reporter.itemDone("filed");
    registry.finish(id, { stopped: true }, NOW);
    const snapshot = registry.snapshot()!;
    expect(snapshot.status).toBe("stopped");
    expect(snapshot.remaining.map((item) => item.label)).toEqual(["b"]);
    expect(snapshot.log.at(-1)?.text).toBe("Autopilot stopped: 1 filed, 0 skipped, 1 video still queued.");
    expect(registry.stop(id)).toBe(false);
  });

  it("records a broken run, and clears only a finished one", () => {
    const registry = new VideoAutopilotJobRegistry();
    const { id } = registry.create([folder("/a")], "min", false, NOW)!;
    expect(registry.clear()).toBe(false);
    registry.fail(id, "disk gone", NOW);
    expect(registry.snapshot()).toMatchObject({ status: "failed", error: "disk gone" });
    expect(registry.clear()).toBe(true);
    expect(registry.snapshot()).toBeUndefined();
  });

  it("copies every line to the hook, and caps its own log", () => {
    const lines: string[] = [];
    const registry = new VideoAutopilotJobRegistry({
      onLine: (_tone, text) => {
        lines.push(text);
        throw new Error("the System Log is down");
      },
    });
    const { reporter } = registry.create([folder("/a")], "min", false, NOW)!;
    for (let index = 0; index < SERVER_AUTOPILOT_LOG_LIMIT + 5; index += 1) reporter.log("info", `line ${index}`);
    expect(lines).toHaveLength(SERVER_AUTOPILOT_LOG_LIMIT + 6);
    const log = registry.snapshot()!.log;
    expect(log).toHaveLength(SERVER_AUTOPILOT_LOG_LIMIT);
    expect(log.at(-1)?.text).toBe(`line ${SERVER_AUTOPILOT_LOG_LIMIT + 4}`);
  });
});
