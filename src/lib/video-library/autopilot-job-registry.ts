// "Autopilot on server"'s job, held in memory (Min, 2026-12-22) — the File Center's
// registry pattern. The Intake screen polls it for the card and its log, from any tab or
// device; Stop asks the run to end at its next step.
//
// Not a table, on purpose (Min's call): a restart loses the live view, never a filed
// video — each video is filed in one step, and every log line also goes to the System Log
// through `onLine`. Pinned on `globalThis` so Next's dev reloads and its separate server
// bundles share one instance.
//
// ONE RUN AT A TIME: two runs over the same folders would fight over the same files. The
// last run stays readable (its log, what was left) until the next starts or it is cleared.

import {
  autopilotDoneMessage,
  stoppedMessage,
  type IntakeQueueItem,
  type IntakeQueueLogLine,
  type IntakeQueueLogTone,
} from "./intake-queue";

/** Log lines kept for one run: room for several lines per video across a full queue. */
export const SERVER_AUTOPILOT_LOG_LIMIT = 1000;

export type AutopilotJobStatus = "running" | "completed" | "stopped" | "failed";

/** What the run reports through, as it goes. */
export interface AutopilotJobReporter {
  signal: AbortSignal;
  log(tone: IntakeQueueLogTone, text: string): void;
  /** The video now being worked on. */
  working(label: string): void;
  /** The video at the front is done and leaves the remaining list. */
  itemDone(outcome: "filed" | "skipped"): void;
  /** A DEBUG line (timings), built only when wanted. */
  debug?(text: () => string): void;
}

/** The card's view of the run: plain data, safe to send to the browser. */
export interface AutopilotJobSnapshot {
  id: number;
  status: AutopilotJobStatus;
  startedBy: string;
  startedAt: string;
  finishedAt?: string;
  total: number;
  filed: number;
  skipped: number;
  /** The video being worked on while running. */
  current?: string;
  /** Not yet done, in order — the current one first. What Stop leaves, for "Back to the queue". */
  remaining: IntakeQueueItem[];
  log: IntakeQueueLogLine[];
  error?: string;
}

/** Where each line goes besides the run's own log, and DEBUG lines. */
export interface AutopilotJobHooks {
  onLine?: (tone: IntakeQueueLogTone, text: string) => void;
  onDebug?: (text: () => string) => void;
}

interface JobState extends AutopilotJobSnapshot {
  controller: AbortController;
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

export class VideoAutopilotJobRegistry {
  private job?: JobState;
  private nextId = 1;

  constructor(private readonly hooks: AutopilotJobHooks = {}) {}

  isRunning(): boolean {
    return this.job?.status === "running";
  }

  /** Opens a run and its reporter, or `undefined` while one is running. */
  create(
    items: readonly IntakeQueueItem[],
    startedBy: string,
    eraseAfterFiling: boolean,
    now: Date = new Date(),
  ): { id: number; reporter: AutopilotJobReporter } | undefined {
    if (this.isRunning()) return undefined;
    const id = this.nextId++;
    const job: JobState = {
      id,
      status: "running",
      startedBy,
      startedAt: now.toISOString(),
      total: items.length,
      filed: 0,
      skipped: 0,
      remaining: [...items],
      log: [],
      controller: new AbortController(),
    };
    this.job = job;
    const erase = eraseAfterFiling ? " — each folder is erased once its video is filed" : "";
    this.write(job, "info", `Autopilot on server started: ${plural(items.length, "video")}${erase}.`, now);

    const reporter: AutopilotJobReporter = {
      signal: job.controller.signal,
      log: (tone, text) => this.write(job, tone, text),
      working: (label) => {
        job.current = label;
      },
      itemDone: (outcome) => {
        job.remaining = job.remaining.slice(1);
        if (outcome === "filed") job.filed += 1;
        else job.skipped += 1;
      },
      debug: this.hooks.onDebug ? (text) => this.hooks.onDebug?.(text) : undefined,
    };
    return { id, reporter };
  }

  /** Asks the running job to stop. It stops at its next step; a video mid-filing is seen through. */
  stop(id: number): boolean {
    const job = this.job;
    if (!job || job.id !== id || job.status !== "running") return false;
    job.controller.abort();
    return true;
  }

  /** The run ended: to the end, or at Stop. */
  finish(id: number, outcome: { stopped: boolean }, now: Date = new Date()): void {
    const job = this.job;
    if (!job || job.id !== id || job.status !== "running") return;
    job.status = outcome.stopped ? "stopped" : "completed";
    job.finishedAt = now.toISOString();
    job.current = undefined;
    this.write(
      job,
      "info",
      outcome.stopped
        ? stoppedMessage("Autopilot", job.filed, job.skipped, job.remaining.length)
        : autopilotDoneMessage(job),
      now,
    );
  }

  /** The run broke — not one video, the run. */
  fail(id: number, error: string, now: Date = new Date()): void {
    const job = this.job;
    if (!job || job.id !== id || job.status !== "running") return;
    Object.assign(job, { status: "failed", error, finishedAt: now.toISOString(), current: undefined });
    this.write(job, "warning", `Autopilot on server failed: ${error}`, now);
  }

  /** The last run, or nothing. Everything but the AbortController. */
  snapshot(): AutopilotJobSnapshot | undefined {
    if (!this.job) return undefined;
    const copy: Partial<JobState> = { ...this.job, remaining: [...this.job.remaining], log: [...this.job.log] };
    delete copy.controller;
    return copy as AutopilotJobSnapshot;
  }

  /** Forgets a finished run (the card's Clear). A running one is kept. */
  clear(): boolean {
    if (!this.job || this.isRunning()) return false;
    this.job = undefined;
    return true;
  }

  private write(job: JobState, tone: IntakeQueueLogTone, text: string, now?: Date): void {
    // The browser queue's line shape, with a longer cap for a whole server run.
    const all = [...job.log, { at: (now ?? new Date()).toISOString(), tone, text }];
    job.log = all.slice(Math.max(0, all.length - SERVER_AUTOPILOT_LOG_LIMIT));
    try {
      this.hooks.onLine?.(tone, text);
    } catch {
      // The System Log is a copy; a failure there must never stop the run.
    }
  }
}

const GLOBAL_KEY = Symbol.for("myhomebase.videoAutopilotJobs");

/** The process's one registry; `hooks` apply only when it is first made. */
export function videoAutopilotJobs(hooks?: AutopilotJobHooks): VideoAutopilotJobRegistry {
  const holder = globalThis as unknown as Record<symbol, VideoAutopilotJobRegistry | undefined>;
  holder[GLOBAL_KEY] ??= new VideoAutopilotJobRegistry(hooks);
  return holder[GLOBAL_KEY];
}
