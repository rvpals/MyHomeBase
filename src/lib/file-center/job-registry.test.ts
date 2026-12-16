import { describe, expect, it } from "vitest";
import { FileCenterJobRegistry, MAX_KEPT_FAILURES, MAX_KEPT_FINISHED_JOBS } from "./job-registry";

describe("FileCenterJobRegistry", () => {
  it("tracks progress and finishes with a full bar", () => {
    const registry = new FileCenterJobRegistry();
    const opened = registry.create("copy", "Copy 2 items to /");
    expect(opened).toBeDefined();
    const { id, reporter } = opened!;
    reporter.started(4, 400);
    reporter.working("a.txt");
    reporter.bytes(100);
    reporter.itemsDone(1);

    let snapshot = registry.snapshots()[0];
    expect(snapshot).toMatchObject({ id, status: "running", doneItems: 1, totalItems: 4, doneBytes: 100, current: "a.txt" });

    registry.complete(id, "out.zip");
    snapshot = registry.snapshots()[0];
    expect(snapshot).toMatchObject({ status: "completed", doneItems: 4, doneBytes: 400, resultPath: "out.zip" });
    expect(snapshot.current).toBeUndefined();
    expect(snapshot.finishedAt).toBeDefined();
  });

  it("refuses a second job while one is running", () => {
    const registry = new FileCenterJobRegistry();
    const first = registry.create("delete", "Delete");
    expect(registry.create("copy", "Copy")).toBeUndefined();
    registry.fail(first!.id, "disk full");
    expect(registry.create("copy", "Copy")).toBeDefined();
    expect(registry.snapshots()[1]).toMatchObject({ status: "failed", error: "disk full" });
  });

  it("aborts the job's signal on cancel, and only a running job", () => {
    const registry = new FileCenterJobRegistry();
    const { id, reporter } = registry.create("zip", "Zip")!;
    expect(registry.cancel(id)).toBe(true);
    expect(reporter.signal.aborted).toBe(true);
    registry.markCancelled(id);
    expect(registry.snapshots()[0].status).toBe("cancelled");
    expect(registry.cancel(id)).toBe(false);
    expect(registry.cancel(999)).toBe(false);
  });

  it("keeps a bounded list of failures but the true count", () => {
    const registry = new FileCenterJobRegistry();
    const { reporter } = registry.create("copy", "Copy")!;
    for (let index = 0; index < MAX_KEPT_FAILURES + 5; index += 1) reporter.failure(`f${index}`, "nope");
    const snapshot = registry.snapshots()[0];
    expect(snapshot.failures).toHaveLength(MAX_KEPT_FAILURES);
    expect(snapshot.failureCount).toBe(MAX_KEPT_FAILURES + 5);
  });

  it("forgets the oldest finished jobs", () => {
    const registry = new FileCenterJobRegistry();
    for (let index = 0; index < MAX_KEPT_FINISHED_JOBS + 3; index += 1) {
      const { id } = registry.create("delete", `job ${index}`)!;
      registry.complete(id);
    }
    registry.create("delete", "one more");
    const snapshots = registry.snapshots();
    expect(snapshots.length).toBeLessThanOrEqual(MAX_KEPT_FINISHED_JOBS + 1);
    expect(snapshots[0].label).toBe("one more");
  });
});
