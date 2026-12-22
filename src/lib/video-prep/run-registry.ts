import type { LogLevel, LogLine, RunStatus, VideoPrepReporter, VideoPrepRunSnapshot, VideoPrepSummary } from "./types";

// The runs the Tools screen polls, held in memory — the Camera Roll Sorter's pattern.
//
// Not a table, on purpose: a run is a one-off job somebody is watching. A server restart
// loses an in-flight run's log; the folders it already built stay built. Pinned on
// `globalThis` so Next's dev reloads and its separate server bundles all see one
// instance.
//
// ONE RUN AT A TIME: two runs over the same folders would race for the same output
// folder names, and one's clean-up could erase a file the other is still copying.

/** Older lines are dropped past this, so a big run can't grow without bound. */
export const MAX_LOG_LINES = 5000;

interface RunState {
  id: number;
  status: RunStatus;
  done: number;
  total: number;
  stopRequested: boolean;
  logs: LogLine[];
  /** How many lines have been dropped from the front of `logs`. */
  dropped: number;
  summary?: VideoPrepSummary;
  error?: string;
}

export class VideoPrepRunRegistry {
  private runs = new Map<number, RunState>();
  private nextId = 1;

  constructor(private readonly now: () => Date = () => new Date()) {}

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
    this.runs.set(id, { id, status: "running", done: 0, total: 0, stopRequested: false, logs: [], dropped: 0 });
    return id;
  }

  /** A reporter that writes into run `id`. */
  reporterFor(id: number): VideoPrepReporter {
    return {
      log: (level, text) => this.append(id, level, text),
      progress: (done, total) => {
        const run = this.runs.get(id);
        if (run) Object.assign(run, { done, total });
      },
      shouldStop: () => this.runs.get(id)?.stopRequested ?? false,
    };
  }

  /** Asks a running run to stop after its current file. Whether there was such a run. */
  requestStop(id: number): boolean {
    const run = this.runs.get(id);
    if (!run || run.status !== "running") return false;
    if (!run.stopRequested) {
      run.stopRequested = true;
      this.append(id, "warn", "Stop pressed: finishing the current file, then stopping.");
    }
    return true;
  }

  complete(id: number, summary: VideoPrepSummary): void {
    const run = this.runs.get(id);
    if (run) Object.assign(run, { status: "completed", summary });
  }

  fail(id: number, error: string): void {
    const run = this.runs.get(id);
    if (!run) return;
    run.status = "failed";
    run.error = error;
    this.append(id, "error", error);
  }

  /** The run as the screen sees it, with only the log lines from `sinceLine` on. */
  snapshot(id: number, sinceLine = 0): VideoPrepRunSnapshot | undefined {
    const run = this.runs.get(id);
    if (!run) return undefined;
    const start = Math.max(sinceLine, run.dropped);
    return {
      id: run.id,
      status: run.status,
      done: run.done,
      total: run.total,
      stopRequested: run.stopRequested,
      logs: run.logs.slice(start - run.dropped),
      logOffset: start,
      ...(run.summary ? { summary: { ...run.summary } } : {}),
      ...(run.error ? { error: run.error } : {}),
    };
  }

  private append(id: number, level: LogLevel, text: string): void {
    const run = this.runs.get(id);
    if (!run) return;
    run.logs.push({ at: this.now().toISOString(), level, text });
    if (run.logs.length > MAX_LOG_LINES) {
      const excess = run.logs.length - MAX_LOG_LINES;
      run.logs.splice(0, excess);
      run.dropped += excess;
    }
  }
}

const GLOBAL_KEY = Symbol.for("myhomebase.videoPrepRuns");

/** The process's one registry. */
export function videoPrepRuns(): VideoPrepRunRegistry {
  const holder = globalThis as unknown as Record<symbol, VideoPrepRunRegistry | undefined>;
  holder[GLOBAL_KEY] ??= new VideoPrepRunRegistry();
  return holder[GLOBAL_KEY];
}
