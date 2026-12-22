import { describe, expect, it } from "vitest";
import { MAX_LOG_LINES, VideoPrepRunRegistry } from "./run-registry";

const summary = { total: 1, prepared: 1, skipped: 0, failed: 0, cleanedUp: 0, notReached: 0, stopped: false };

describe("VideoPrepRunRegistry", () => {
  it("runs one at a time and keeps only the newest finished run", () => {
    const registry = new VideoPrepRunRegistry();
    const first = registry.create();
    expect(first).toBe(1);
    expect(registry.create()).toBeUndefined();
    registry.complete(1, summary);
    expect(registry.create()).toBe(2);
    expect(registry.snapshot(1)).toBeUndefined();
  });

  it("hands out the log from a line on, with times, and tracks progress", () => {
    const registry = new VideoPrepRunRegistry(() => new Date("2026-12-22T10:00:00Z"));
    const id = registry.create()!;
    const reporter = registry.reporterFor(id);
    reporter.log("info", "one");
    reporter.log("success", "two");
    reporter.progress(1, 4);
    const snapshot = registry.snapshot(id, 1)!;
    expect(snapshot.logs).toEqual([{ at: "2026-12-22T10:00:00.000Z", level: "success", text: "two" }]);
    expect(snapshot.logOffset).toBe(1);
    expect(snapshot).toMatchObject({ done: 1, total: 4, status: "running" });
  });

  it("passes Stop to the run, once, and only while it runs", () => {
    const registry = new VideoPrepRunRegistry();
    const id = registry.create()!;
    const reporter = registry.reporterFor(id);
    expect(reporter.shouldStop()).toBe(false);
    expect(registry.requestStop(id)).toBe(true);
    expect(registry.requestStop(id)).toBe(true);
    expect(reporter.shouldStop()).toBe(true);
    expect(registry.snapshot(id)!.logs.filter((line) => line.text.startsWith("Stop pressed"))).toHaveLength(1);
    registry.complete(id, { ...summary, stopped: true });
    expect(registry.requestStop(id)).toBe(false);
    expect(registry.requestStop(99)).toBe(false);
  });

  it("records a crash as a failed run with its error in the log", () => {
    const registry = new VideoPrepRunRegistry();
    const id = registry.create()!;
    registry.fail(id, "boom");
    expect(registry.snapshot(id)).toMatchObject({ status: "failed", error: "boom" });
    expect(registry.activeRunId()).toBeUndefined();
  });

  it("drops the oldest lines past the cap but keeps counting", () => {
    const registry = new VideoPrepRunRegistry();
    const id = registry.create()!;
    const reporter = registry.reporterFor(id);
    for (let i = 0; i < MAX_LOG_LINES + 10; i += 1) reporter.log("info", `line ${i}`);
    const snapshot = registry.snapshot(id)!;
    expect(snapshot.logOffset).toBe(10);
    expect(snapshot.logs[0].text).toBe("line 10");
  });
});
