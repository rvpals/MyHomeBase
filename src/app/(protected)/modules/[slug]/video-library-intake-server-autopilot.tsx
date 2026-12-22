"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { LogWindow } from "@/components/log-window";
import { notifySuccess, notifyWarning } from "@/components/toast-notify";
import type { AutopilotJobSnapshot } from "@/lib/video-library/autopilot-job-registry";
import { autopilotDoneMessage, stoppedMessage } from "@/lib/video-library/intake-queue";
import {
  clearServerAutopilotAction,
  getServerAutopilotAction,
  stopServerAutopilotAction,
} from "./video-library-actions";
import { addItemsToIntakeQueue } from "./video-library-intake-queue-store";

// Video Library → Intake → the "Autopilot on server" card (Min, 2026-12-22): the run the
// app server is doing in the background, read every 2 s while it runs (every 10 s when
// idle). Its log is the run's own, in the same words as the browser's Autopilot. The run
// is the server's, so the card shows on any tab or device — and closing this one changes
// nothing.
//
// Finished: Clear forgets it; a stopped or broken run offers "Back to the queue" for what
// it never reached.
//
// Route-local: it knows this module's actions and queue store.
//
// Narrow: the buttons wrap under the status; the log is full width.

/** Fired by the Queue card when it starts a run, so this card polls at once. */
export const SERVER_AUTOPILOT_STARTED_EVENT = "myhomebase:video-server-autopilot-started";

const RUNNING_POLL_MS = 2_000;
const IDLE_POLL_MS = 10_000;

function statusLine(job: AutopilotJobSnapshot): string {
  switch (job.status) {
    case "running":
      return `Running — video ${Math.min(job.filed + job.skipped + 1, job.total)} of ${job.total}${job.current ? `: ${job.current}` : ""}`;
    case "completed":
      return autopilotDoneMessage(job);
    case "stopped":
      return stoppedMessage("Autopilot", job.filed, job.skipped, job.remaining.length);
    case "failed":
      return `Autopilot on server failed: ${job.error ?? "unknown error"}`;
  }
}

export function VideoLibraryServerAutopilot({ queueLimit }: { queueLimit: number }) {
  const router = useRouter();
  const [job, setJob] = useState<AutopilotJobSnapshot>();
  const [isBusy, setIsBusy] = useState(false);
  // The status at the last poll, to toast once when a run this tab watched ends.
  const lastStatus = useRef<AutopilotJobSnapshot["status"] | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;

    async function poll() {
      window.clearTimeout(timer);
      let next: AutopilotJobSnapshot | undefined;
      try {
        next = await getServerAutopilotAction();
      } catch {
        if (!cancelled) timer = window.setTimeout(() => void poll(), IDLE_POLL_MS);
        return;
      }
      if (cancelled) return;
      setJob(next);
      if (lastStatus.current === "running" && next && next.status !== "running") {
        if (next.status === "failed") notifyWarning(statusLine(next));
        else notifySuccess(statusLine(next));
        // Videos were filed in the background: the other screens' lists are stale.
        router.refresh();
      }
      lastStatus.current = next?.status;
      timer = window.setTimeout(() => void poll(), next?.status === "running" ? RUNNING_POLL_MS : IDLE_POLL_MS);
    }

    void poll();
    const onStarted = () => void poll();
    window.addEventListener(SERVER_AUTOPILOT_STARTED_EVENT, onStarted);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener(SERVER_AUTOPILOT_STARTED_EVENT, onStarted);
    };
  }, [router]);

  if (!job) return null;
  const isRunning = job.status === "running";
  const leftOver = isRunning ? [] : job.remaining;

  async function stop() {
    if (!job) return;
    setIsBusy(true);
    const result = await stopServerAutopilotAction(job.id);
    setIsBusy(false);
    if (result.ok) notifySuccess("Autopilot stops after the step it is on.");
    else notifyWarning(result.error ?? "Could not stop Autopilot.");
  }

  async function clear() {
    setIsBusy(true);
    const result = await clearServerAutopilotAction();
    setIsBusy(false);
    if (result.ok) {
      setJob(undefined);
      lastStatus.current = undefined;
    } else {
      notifyWarning(result.error ?? "Could not clear it.");
    }
  }

  async function backToQueue() {
    if (addItemsToIntakeQueue(leftOver, queueLimit) > 0) await clear();
  }

  return (
    <section
      aria-label="Autopilot on server"
      className="card-raised flex flex-col gap-3 rounded-xl border border-line bg-paper-raised px-4 py-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-medium text-ink">Autopilot on server</h3>
          <p className="text-sm text-ink break-words">{statusLine(job)}</p>
          <p className="text-xs text-muted">
            Started by {job.startedBy} at {new Date(job.startedAt).toLocaleString()}
            {isRunning && " — it carries on if you close or minimise this page."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isRunning ? (
            <Button size="sm" variant="secondary" disabled={isBusy} onClick={() => void stop()}>
              Stop autopilot
            </Button>
          ) : (
            <>
              {leftOver.length > 0 && (
                <Button size="sm" variant="secondary" disabled={isBusy} onClick={() => void backToQueue()}>
                  Back to the queue ({leftOver.length})
                </Button>
              )}
              <Button size="sm" variant="secondary" disabled={isBusy} onClick={() => void clear()}>
                Clear
              </Button>
            </>
          )}
        </div>
      </div>
      <LogWindow bare title="Autopilot on server log" lines={job.log} />
    </section>
  );
}
