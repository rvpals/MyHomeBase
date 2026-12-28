import { describe, expect, it } from "vitest";
import {
  addToIntakeQueue,
  appendIntakeQueueLog,
  autopilotDoneMessage,
  clearIntakeQueueItems,
  clearIntakeQueueLog,
  emptyIntakeQueue,
  finishCurrentIntakeQueueItem,
  folderLabelOf,
  intakeQueueItemOnPage,
  intakeQueuePosition,
  parentFolderOf,
  parseIntakeQueue,
  queuedFolderPaths,
  removeFromIntakeQueue,
  setIntakeQueueAutopilotCategories,
  shedIntakeQueueLogForStorage,
  startIntakeAutopilot,
  startIntakeQueue,
  stopIntakeQueue,
  type IntakeQueueItem,
} from "./intake-queue";

const NOW = new Date("2026-12-17T10:00:00Z");

function folder(path: string): IntakeQueueItem {
  return { kind: "folder", folder: path, label: folderLabelOf(path) };
}

function pick(pickFolder: string, ...fileNames: string[]): IntakeQueueItem {
  return { kind: "pick", pickFolder, fileNames, label: fileNames[0] ?? "" };
}

function queueOf(...items: IntakeQueueItem[]) {
  return addToIntakeQueue(emptyIntakeQueue(), items).state;
}

describe("addToIntakeQueue", () => {
  it("adds folders and picks in order", () => {
    const result = addToIntakeQueue(emptyIntakeQueue(), [folder("/nas/in/ABP-073"), pick("", "ABP-074.mp4")]);
    expect(result.added).toHaveLength(2);
    expect(result.refused).toEqual([]);
    expect(result.state.items.map((item) => item.label)).toEqual(["ABP-073", "ABP-074.mp4"]);
  });

  it("refuses a folder already queued, trailing separator or not, and keeps the rest", () => {
    const state = queueOf(folder("/nas/in/ABP-073"));
    const result = addToIntakeQueue(state, [folder("/nas/in/ABP-073/"), folder("/nas/in/ABP-075")]);
    expect(result.refused).toEqual([{ item: folder("/nas/in/ABP-073/"), reason: "already in the queue" }]);
    expect(result.state.items.map((item) => item.label)).toEqual(["ABP-073", "ABP-075"]);
  });

  it("refuses a pick that shares a file with a queued pick, even within one call", () => {
    const state = queueOf(pick("sub", "A-1.mp4", "A-2.mp4"));
    const result = addToIntakeQueue(state, [pick("sub", "A-2.mp4"), pick("other", "A-2.mp4"), pick("other", "A-2.mp4")]);
    expect(result.refused.map((entry) => entry.reason)).toEqual([
      "sub/A-2.mp4 is already in the queue",
      "other/A-2.mp4 is already in the queue",
    ]);
    expect(result.added).toEqual([pick("other", "A-2.mp4")]);
  });

  it("refuses past the limit, keeping the ones that fit", () => {
    const state = queueOf(folder("/a"));
    const result = addToIntakeQueue(state, [folder("/b"), folder("/c"), folder("/d")], 3);
    expect(result.added.map((item) => item.label)).toEqual(["b", "c"]);
    expect(result.refused).toEqual([{ item: folder("/d"), reason: "the queue is full (limit 3)" }]);
  });

  it("lists queued folders for the browser to lock", () => {
    expect(queuedFolderPaths(queueOf(folder("/a"), pick("", "x.mp4"), folder("/b")))).toEqual(["/a", "/b"]);
  });
});

describe("removeFromIntakeQueue", () => {
  it("removes by index and ignores a bad one", () => {
    const state = queueOf(folder("/a"), folder("/b"));
    expect(removeFromIntakeQueue(state, 0).items.map((item) => item.label)).toEqual(["b"]);
    expect(removeFromIntakeQueue(state, 5)).toBe(state);
  });
});

describe("a run", () => {
  it("refuses to start empty", () => {
    expect(() => startIntakeQueue(emptyIntakeQueue(), false)).toThrow("The queue is empty.");
  });

  it("counts filed and skipped, then ends with the tally", () => {
    let state = startIntakeQueue(queueOf(folder("/a"), folder("/b"), folder("/c")), true, NOW);
    expect(state.running).toBe(true);
    expect(state.eraseAfterFiling).toBe(true);
    expect(state.log.at(-1)?.text).toBe("Queue started: 3 videos — each folder is erased once its video is filed.");
    expect(intakeQueuePosition(state)).toEqual({ position: 1, total: 3 });

    state = finishCurrentIntakeQueueItem(state, "filed", NOW);
    state = finishCurrentIntakeQueueItem(state, "skipped", NOW);
    expect(intakeQueuePosition(state)).toEqual({ position: 3, total: 3 });
    expect(state.running).toBe(true);

    state = finishCurrentIntakeQueueItem(state, "filed", NOW);
    expect(state.running).toBe(false);
    expect(state.items).toEqual([]);
    expect(state.log.at(-1)).toEqual({ at: NOW.toISOString(), tone: "info", text: "Queue finished: 2 filed, 1 skipped." });
  });

  it("does nothing to finish when not running", () => {
    const state = queueOf(folder("/a"));
    expect(finishCurrentIntakeQueueItem(state, "filed")).toBe(state);
  });

  it("stops with what is left still queued", () => {
    let state = startIntakeQueue(queueOf(folder("/a"), folder("/b")), false, NOW);
    state = finishCurrentIntakeQueueItem(state, "filed", NOW);
    state = stopIntakeQueue(state, NOW);
    expect(state.running).toBe(false);
    expect(state.items.map((item) => item.label)).toEqual(["b"]);
    expect(state.log.at(-1)?.text).toBe("Queue stopped: 1 filed, 0 skipped, 1 video still queued.");
  });

  it("knows whether the page shows the current item", () => {
    const state = startIntakeQueue(queueOf(pick("sub", "A-1.mp4", "A-2.mp4"), folder("/b")), false, NOW);
    expect(intakeQueueItemOnPage(state, { kind: "pick", pickFolder: "sub/", fileNames: ["A-1.mp4", "A-2.mp4"] })).toBeDefined();
    expect(intakeQueueItemOnPage(state, { kind: "pick", pickFolder: "sub", fileNames: ["A-2.mp4", "A-1.mp4"] })).toBeUndefined();
    expect(intakeQueueItemOnPage(state, { kind: "folder", folder: "/b" })).toBeUndefined();
    expect(intakeQueueItemOnPage(stopIntakeQueue(state), { kind: "pick", pickFolder: "sub", fileNames: ["A-1.mp4", "A-2.mp4"] })).toBeUndefined();
  });
});

describe("autopilot", () => {
  it("starts flagged with its pause, and ends with the done message", () => {
    let state = startIntakeAutopilot(queueOf(folder("/a"), folder("/b"), folder("/c")), false, 2, NOW);
    expect(state.running).toBe(true);
    expect(state.autopilot).toBe(true);
    expect(state.autopilotPauseSeconds).toBe(2);
    expect(state.log.at(-1)?.text).toBe("Autopilot started: 3 videos, 2 s pause each, filing under JAV.");

    state = finishCurrentIntakeQueueItem(state, "filed", NOW);
    state = finishCurrentIntakeQueueItem(state, "skipped", NOW);
    state = finishCurrentIntakeQueueItem(state, "filed", NOW);
    expect(state.running).toBe(false);
    expect(state.autopilot).toBe(true);
    expect(state.log.at(-1)?.text).toBe("Autopilot is done for 2 entries (1 skipped).");
  });

  it("words the done message for one entry and none skipped", () => {
    expect(autopilotDoneMessage({ filed: 1, skipped: 0 })).toBe("Autopilot is done for 1 entry.");
  });

  it("a normal Start clears a leftover autopilot flag", () => {
    const leftover = { ...queueOf(folder("/a")), autopilot: true };
    expect(startIntakeQueue(leftover, false, NOW).autopilot).toBe(false);
  });

  it("stops and clears as autopilot too", () => {
    const state = startIntakeAutopilot(queueOf(folder("/a"), folder("/b")), true, 1, NOW);
    const stopped = stopIntakeQueue(state, NOW);
    expect(stopped.autopilot).toBe(false);
    expect(stopped.log.at(-1)?.text).toBe("Autopilot stopped: 0 filed, 0 skipped, 2 videos still queued.");
    expect(clearIntakeQueueItems(state).autopilot).toBe(false);
  });

  it("refuses an empty queue or a pause out of range", () => {
    expect(() => startIntakeAutopilot(emptyIntakeQueue(), false, 1)).toThrow("The queue is empty.");
    expect(() => startIntakeAutopilot(queueOf(folder("/a")), false, -1)).toThrow("at least 0");
    expect(() => startIntakeAutopilot(queueOf(folder("/a")), false, 61)).toThrow("at most 60");
  });

  it("reads back a queue stored before autopilot existed", () => {
    const old: Record<string, unknown> = { ...startIntakeQueue(queueOf(folder("/a")), false, NOW) };
    delete old.autopilot;
    delete old.autopilotPauseSeconds;
    const parsed = parseIntakeQueue(JSON.stringify(old));
    expect(parsed.autopilot).toBe(false);
    expect(parsed.autopilotPauseSeconds).toBe(1);
    expect(parsed.items).toHaveLength(1);
  });
});

describe("autopilot categories (2026-12-27)", () => {
  it("starts on JAV, and reads JAV back from a queue stored before the pick existed", () => {
    expect(emptyIntakeQueue().autopilotCategories).toEqual(["JAV"]);
    const old: Record<string, unknown> = { ...queueOf(folder("/a")) };
    delete old.autopilotCategories;
    expect(parseIntakeQueue(JSON.stringify(old)).autopilotCategories).toEqual(["JAV"]);
  });

  it("keeps the pick as made, blanks dropped — even empty, which stays empty when stored", () => {
    const state = setIntakeQueueAutopilotCategories(queueOf(folder("/a")), [" Drama ", "", "JAV"]);
    expect(state.autopilotCategories).toEqual(["Drama", "JAV"]);
    const emptied = setIntakeQueueAutopilotCategories(state, []);
    expect(emptied.autopilotCategories).toEqual([]);
    expect(parseIntakeQueue(JSON.stringify(emptied)).autopilotCategories).toEqual([]);
  });

  it("names the pick in the start line, an empty one as JAV", () => {
    const picked = setIntakeQueueAutopilotCategories(queueOf(folder("/a")), ["Drama", "JAV"]);
    expect(startIntakeAutopilot(picked, false, 1, NOW).log.at(-1)?.text).toBe(
      "Autopilot started: 1 video, 1 s pause each, filing under Drama, JAV.",
    );
    const empty = setIntakeQueueAutopilotCategories(queueOf(folder("/a")), []);
    expect(startIntakeAutopilot(empty, false, 1, NOW).log.at(-1)?.text).toContain("filing under JAV.");
  });

  it("drops a stored pick out of shape, falling back to an empty queue", () => {
    const bad = { ...queueOf(folder("/a")), autopilotCategories: ["x".repeat(61)] };
    expect(parseIntakeQueue(JSON.stringify(bad))).toEqual(emptyIntakeQueue());
  });
});

describe("the log", () => {
  it("keeps every line until Clear (2026-12-22: no cap)", () => {
    let state = emptyIntakeQueue();
    for (let index = 0; index < 1000; index += 1) state = appendIntakeQueueLog(state, "info", `line ${index}`, NOW);
    expect(state.log).toHaveLength(1000);
    expect(state.log[0]?.text).toBe("line 0");
    expect(clearIntakeQueueLog(state).log).toEqual([]);
  });

  it("sheds the older half, with a warning, only when storage is full", () => {
    // Starting writes a line of its own; clear it so the log holds exactly ten.
    let state = clearIntakeQueueLog(startIntakeQueue(queueOf(folder("/a")), false, NOW));
    for (let index = 0; index < 10; index += 1) state = appendIntakeQueueLog(state, "info", `line ${index}`, NOW);
    const shed = shedIntakeQueueLogForStorage(state, NOW)!;
    expect(shed.log).toHaveLength(6);
    expect(shed.log[0]).toMatchObject({ tone: "warning" });
    expect(shed.log[0]?.text).toContain("5 older log lines were dropped");
    expect(shed.log[1]?.text).toBe("line 5");
    // Only the log: the queued videos are untouched.
    expect(shed.items).toEqual(state.items);
  });

  it("has nothing to shed from a log of two lines or fewer", () => {
    const state = appendIntakeQueueLog(appendIntakeQueueLog(emptyIntakeQueue(), "info", "a", NOW), "info", "b", NOW);
    expect(shedIntakeQueueLogForStorage(state, NOW)).toBeUndefined();
  });
});

describe("parseIntakeQueue", () => {
  it("round-trips a stored queue", () => {
    const state = startIntakeQueue(queueOf(folder("/a"), pick("", "x.mp4")), false, NOW);
    expect(parseIntakeQueue(JSON.stringify(state))).toEqual(state);
  });

  it("falls back to empty on nothing, bad JSON or a wrong shape", () => {
    expect(parseIntakeQueue(null)).toEqual(emptyIntakeQueue());
    expect(parseIntakeQueue("{not json")).toEqual(emptyIntakeQueue());
    expect(parseIntakeQueue(JSON.stringify({ items: [{ kind: "pick", pickFolder: "", fileNames: [] }] }))).toEqual(emptyIntakeQueue());
  });
});

describe("path helpers", () => {
  it("labels and climbs both slash kinds", () => {
    expect(folderLabelOf("//NAS/in/ABP-073 [X]/")).toBe("ABP-073 [X]");
    expect(folderLabelOf("C:\\in\\ABP-073")).toBe("ABP-073");
    expect(parentFolderOf("//NAS/in/ABP-073")).toBe("//NAS/in");
    expect(parentFolderOf("C:\\in\\ABP-073")).toBe("C:\\in");
  });
});
