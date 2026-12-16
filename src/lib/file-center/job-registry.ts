import type { JobFailure, JobKind, JobReporter, JobSnapshot, JobStatus } from "./types";

// The jobs the File Center screen polls, held in memory.
//
// Not a table, on purpose (Min, 2026-12-15): a job is a one-off somebody is watching. A
// server restart loses an in-flight job's progress, not data — copies are written as
// `.part` files and a cross-volume move deletes nothing until its copy is complete.
// Pinned on `globalThis` so Next's dev reloads and its separate server bundles share one
// instance, the same trick as the Camera Roll Sorter's run registry.
//
// ONE JOB AT A TIME that changes files: two jobs over the same folders could fight (a
// delete under a copy that is still reading). A second request is refused with a
// message rather than queued, so nothing happens later that the reader didn't see start.

/** Failures kept per job. The count goes on past this; the list doesn't. */
export const MAX_KEPT_FAILURES = 200;
/** Finished jobs kept for the list, newest first. */
export const MAX_KEPT_FINISHED_JOBS = 10;

interface JobState extends Omit<JobSnapshot, "failures"> {
  failures: JobFailure[];
  controller: AbortController;
}

export class FileCenterJobRegistry {
  private readonly jobs = new Map<number, JobState>();
  private nextId = 1;

  /** The running job's id, if there is one. */
  activeJobId(): number | undefined {
    for (const job of this.jobs.values()) if (job.status === "running") return job.id;
    return undefined;
  }

  /** Opens a job and its reporter, or returns `undefined` while another is running. */
  create(kind: JobKind, label: string, now: Date = new Date()): { id: number; reporter: JobReporter } | undefined {
    if (this.activeJobId() !== undefined) return undefined;
    const id = this.nextId++;
    const job: JobState = {
      id,
      kind,
      label,
      status: "running",
      doneItems: 0,
      totalItems: 0,
      doneBytes: 0,
      totalBytes: 0,
      failures: [],
      failureCount: 0,
      startedAt: now.toISOString(),
      controller: new AbortController(),
    };
    this.jobs.set(id, job);
    this.prune();

    const reporter: JobReporter = {
      signal: job.controller.signal,
      started: (totalItems, totalBytes) => Object.assign(job, { totalItems, totalBytes }),
      working: (path) => {
        job.current = path;
      },
      bytes: (count) => {
        job.doneBytes += count;
      },
      itemsDone: (count) => {
        job.doneItems += count;
      },
      failure: (path, message) => {
        job.failureCount += 1;
        if (job.failures.length < MAX_KEPT_FAILURES) job.failures.push({ path, message });
      },
    };
    return { id, reporter };
  }

  private finish(id: number, status: JobStatus, extra: Partial<JobState> = {}): void {
    const job = this.jobs.get(id);
    if (!job || job.status !== "running") return;
    Object.assign(job, extra, { status, finishedAt: new Date().toISOString(), current: undefined });
  }

  complete(id: number, resultPath?: string): void {
    const job = this.jobs.get(id);
    // The bar ends full: skipped folders and empty trees can leave the counts short.
    if (job) Object.assign(job, { doneItems: job.totalItems, doneBytes: job.totalBytes });
    this.finish(id, "completed", resultPath ? { resultPath } : {});
  }

  fail(id: number, error: string): void {
    this.finish(id, "failed", { error });
  }

  markCancelled(id: number): void {
    this.finish(id, "cancelled");
  }

  /** Asks a running job to stop. It stops at its next check, between files or chunks. */
  cancel(id: number): boolean {
    const job = this.jobs.get(id);
    if (!job || job.status !== "running") return false;
    job.controller.abort();
    return true;
  }

  /** Every kept job, newest first. */
  snapshots(): JobSnapshot[] {
    return [...this.jobs.values()]
      .sort((a, b) => b.id - a.id)
      .map((job): JobSnapshot => {
        // Everything but the AbortController, which is not plain data.
        const snapshot: Partial<JobState> = { ...job, failures: [...job.failures] };
        delete snapshot.controller;
        return snapshot as JobSnapshot;
      });
  }

  private prune(): void {
    const finished = [...this.jobs.values()].filter((job) => job.status !== "running").sort((a, b) => b.id - a.id);
    for (const job of finished.slice(MAX_KEPT_FINISHED_JOBS)) this.jobs.delete(job.id);
  }
}

const GLOBAL_KEY = Symbol.for("myhomebase.fileCenterJobs");

/** The process's one registry. */
export function fileCenterJobs(): FileCenterJobRegistry {
  const holder = globalThis as unknown as Record<symbol, FileCenterJobRegistry | undefined>;
  holder[GLOBAL_KEY] ??= new FileCenterJobRegistry();
  return holder[GLOBAL_KEY];
}
