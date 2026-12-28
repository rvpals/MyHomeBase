"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { LogWindow } from "@/components/log-window";
import { notifySuccess, notifyWarning } from "@/components/toast-notify";
import type { AutopilotJobSnapshot } from "@/lib/video-library/autopilot-job-registry";
import { autopilotDoneMessage, stoppedMessage } from "@/lib/video-library/intake-queue";
import { addToIntakeMetadataQueue, itemsFromRemaining } from "@/lib/video-intake-metadata/items";
import {
  clearIntakeWithMetadataAction,
  getIntakeWithMetadataJobAction,
  stopIntakeWithMetadataAction,
} from "./video-library-intake-metadata-actions";
import { updateIntakeMetadataState } from "./video-library-intake-metadata-store";

// Video Library → Intake with metadata → the "Autopilot on server" card (Min,
// 2026-12-28): a clone of the Intake's card, reading THIS process's run. Polled every 2 s
// while it runs, every 10 s when idle. The run is the server's: the card shows on any tab
// or device, and closing this one changes nothing.
//
// Narrow: the buttons wrap under the status; the log is full width.

/** Fired by the queue when it starts a run, so this card polls at once. */
export const INTAKE_METADATA_STARTED_EVENT = "myhomebase:video-intake-metadata-started";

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
      return `Intake with metadata failed: ${job.error ?? "unknown error"}`;
  }
}

export function VideoLibraryIntakeMetadataServer({ queueLimit }: { queueLimit: number }) {
  const router = useRouter();
  const [job, setJob] = useState<AutopilotJobSnapshot>();
  const [isBusy, setIsBusy] = useState(false);
  const lastStatus = useRef<AutopilotJobSnapshot["status"] | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;

    async function poll() {
      window.clearTimeout(timer);
      let next: AutopilotJobSnapshot | undefined;
      try {
        next = await getIntakeWithMetadataJobAction();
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
    window.addEventListener(INTAKE_METADATA_STARTED_EVENT, onStarted);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener(INTAKE_METADATA_STARTED_EVENT, onStarted);
    };
  }, [router]);

  if (!job) return null;
  const isRunning = job.status === "running";
  const leftOver = isRunning ? [] : job.remaining;

  async function stop() {
    if (!job) return;
    setIsBusy(true);
    const result = await stopIntakeWithMetadataAction(job.id);
    setIsBusy(false);
    if (result.ok) notifySuccess("Autopilot stops after the video it is on.");
    else notifyWarning(result.error ?? "Could not stop Autopilot.");
  }

  async function clear() {
    setIsBusy(true);
    const result = await clearIntakeWithMetadataAction();
    setIsBusy(false);
    if (result.ok) {
      setJob(undefined);
      lastStatus.current = undefined;
    } else {
      notifyWarning(result.error ?? "Could not clear it.");
    }
  }

  /** What Stop left, back on the queue — as candidates with no reason to refuse them. */
  async function backToQueue() {
    let added = 0;
    updateIntakeMetadataState((state) => {
      const picked = itemsFromRemaining(leftOver).map((item) => ({ ...item, videoCode: "", personalNote: "", partCount: 0 }));
      const result = addToIntakeMetadataQueue(state.items, picked, queueLimit);
      added = result.added;
      return { ...state, items: result.items };
    });
    if (added > 0) await clear();
    else notifyWarning("Nothing could be put back: the queue is full, or they are already on it.");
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
