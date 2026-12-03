import type {
  CameraRollReporter,
  CameraRollRunSnapshot,
  CameraRollSummary,
  LogLine,
  RunStatus,
} from "./types";

// The runs the Tools screen polls, held in memory.
//
// Not a table, on purpose: a run is a one-off job somebody is watching, and its log is
// thousands of lines nobody reads twice. A server restart loses an in-flight run's log;
// the files it already sorted stay sorted. The registry is pinned on `globalThis` so
// Next's dev reloads and its separate server bundles all see one instance — a module-
// level Map can exist twice in one process there, and a poll would then find no run.
//
// ONE RUN AT A TIME: two runs over the same share would fight for it, and the second
// could rename files the first is still copying.

/** Older lines are dropped past this, so a 20,000-file run can't grow without bound. */
export const MAX_LOG_LINES = 5000;
/** The gallery keeps the newest this many. */
export const MAX_KEPT_THUMBNAILS = 12;

interface RunState {
  id: number;
  status: RunStatus;
  done: number;
  total: number;
  logs: LogLine[];
  /** How many lines have been dropped from the front of `logs`. */
  dropped: number;
  thumbnails: { name: string; dataUrl: string }[];
  summary?: CameraRollSummary;
  error?: string;
}

export class CameraRollRunRegistry {
  private runs = new Map<number, RunState>();
  private nextId = 1;

  /** The running run's id, if there is one. */
  activeRunId(): number | undefined {
    for (const run of this.runs.values()) if (run.status === "running") return run.id;
    return undefined;
  }

  /** Opens a run, or returns `undefined` while another is still running. */
  create(): number | undefined {
    if (this.activeRunId() !== undefined) return undefined;
    const id = this.nextId++;
    // Only the newest finished run is worth keeping, for a reader who reloads.
    for (const run of [...this.runs.values()]) if (run.status !== "running") this.runs.delete(run.id);
    this.runs.set(id, { id, status: "running", done: 0, total: 0, logs: [], dropped: 0, thumbnails: [] });
    return id;
  }

  /** A reporter that writes into run `id`. */
  reporterFor(id: number): CameraRollReporter {
    return {
      log: (level, text) => {
        const run = this.runs.get(id);
        if (!run) return;
        run.logs.push({ level, text });
        if (run.logs.length > MAX_LOG_LINES) {
          const excess = run.logs.length - MAX_LOG_LINES;
          run.logs.splice(0, excess);
          run.dropped += excess;
        }
      },
      progress: (done, total) => {
        const run = this.runs.get(id);
        if (run) Object.assign(run, { done, total });
      },
      thumbnail: (name, jpeg) => {
        const run = this.runs.get(id);
        if (!run) return;
        run.thumbnails.push({ name, dataUrl: `data:image/jpeg;base64,${Buffer.from(jpeg).toString("base64")}` });
        if (run.thumbnails.length > MAX_KEPT_THUMBNAILS) run.thumbnails.shift();
      },
    };
  }

  complete(id: number, summary: CameraRollSummary): void {
    const run = this.runs.get(id);
    if (run) Object.assign(run, { status: "completed", summary });
  }

  fail(id: number, error: string): void {
    const run = this.runs.get(id);
    if (!run) return;
    run.status = "failed";
    run.error = error;
    run.logs.push({ level: "error", text: error });
  }

  /**
   * The run as the screen sees it, with only the log lines from `sinceLine` on.
   * `sinceLine` counts from the start of the WHOLE log, dropped lines included.
   */
  snapshot(id: number, sinceLine = 0): CameraRollRunSnapshot | undefined {
    const run = this.runs.get(id);
    if (!run) return undefined;
    const start = Math.max(sinceLine, run.dropped);
    return {
      id: run.id,
      status: run.status,
      done: run.done,
      total: run.total,
      logs: run.logs.slice(start - run.dropped),
      logOffset: start,
      thumbnails: [...run.thumbnails],
      ...(run.summary ? { summary: { ...run.summary } } : {}),
      ...(run.error ? { error: run.error } : {}),
    };
  }
}

const GLOBAL_KEY = Symbol.for("myhomebase.cameraRollRuns");

/** The process's one registry. */
export function cameraRollRuns(): CameraRollRunRegistry {
  const holder = globalThis as unknown as Record<symbol, CameraRollRunRegistry | undefined>;
  holder[GLOBAL_KEY] ??= new CameraRollRunRegistry();
  return holder[GLOBAL_KEY];
}
