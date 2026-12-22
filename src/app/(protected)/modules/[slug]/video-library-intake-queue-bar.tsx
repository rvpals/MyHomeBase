"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { LogWindow } from "@/components/log-window";
import {
  appendIntakeQueueLog,
  clearIntakeQueueLog,
  finishCurrentIntakeQueueItem,
  intakeQueueItemOnPage,
  intakeQueuePosition,
  stopIntakeQueue,
  type IntakeQueueTarget,
} from "@/lib/video-library/intake-queue";
import { videoLibrarySectionHref } from "./video-library-sections";
import { announceAutopilotDone, intakeQueueNextHref, useIntakeQueue } from "./video-library-intake-queue-store";

// Video Library → New Video, while the intake queue runs (Min, 2026-12-17): "Video 3 of
// 10", Skip and Stop queue above the form, and the run's log under them.
//
// Rendered by the section above the form OR its "could not read" note, so an item whose
// folder is gone can still be skipped. Shows nothing unless the running queue's current
// item is the one this page was opened for.
//
// Autopilot (Min, 2026-12-22): the bar says so, and on the "could not read" note
// (`unreadable`) it skips the item itself, logging why — nobody is there to press Skip.
//
// Narrow: the buttons wrap under the heading; the log is full width with a short scroll.

export function VideoLibraryIntakeQueueBar({
  target,
  unreadable = false,
  unreadableReason,
}: {
  target: IntakeQueueTarget | undefined;
  /** The page shows "could not read" instead of a form. */
  unreadable?: boolean;
  /** What that note says, for the log. */
  unreadableReason?: string;
}) {
  const router = useRouter();
  const [queue, update] = useIntakeQueue();
  const item = intakeQueueItemOnPage(queue, target);
  // One automatic skip per item, even when the store re-renders the bar.
  const autoSkipped = useRef<string | undefined>(undefined);
  const shouldAutoSkip = item !== undefined && queue.autopilot && unreadable;

  useEffect(() => {
    if (!shouldAutoSkip || !item || autoSkipped.current === item.label) return;
    autoSkipped.current = item.label;
    let before = queue;
    const next = update((state) => {
      before = state;
      return finishCurrentIntakeQueueItem(
        appendIntakeQueueLog(state, "warning", `Skipped ${item.label}: ${unreadableReason ?? "it could not be read"}.`),
        "skipped",
      );
    });
    announceAutopilotDone(before, next);
    router.push(intakeQueueNextHref(next));
  }, [shouldAutoSkip, item, queue, update, unreadableReason, router]);

  if (!item) return null;

  const { position, total } = intakeQueuePosition(queue);

  function skip() {
    if (!item) return;
    let before = queue;
    const next = update((state) => {
      before = state;
      return finishCurrentIntakeQueueItem(appendIntakeQueueLog(state, "info", `Skipped ${item.label}.`), "skipped");
    });
    announceAutopilotDone(before, next);
    router.push(intakeQueueNextHref(next));
  }

  function stop() {
    update((state) => stopIntakeQueue(state));
    router.push(videoLibrarySectionHref("intake"));
  }

  return (
    <div className="mb-4 flex flex-col gap-3">
      <div className="card-raised flex flex-wrap items-center gap-2 rounded-xl border border-line bg-paper-raised px-4 py-3">
        <p className="min-w-0 flex-1 text-sm text-ink">
          <strong>
            {queue.autopilot ? "Autopilot" : "Queue"} · video {position} of {total}
          </strong>
          <span className="ml-2 break-all text-muted">{item.label}</span>
        </p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={skip}>
            Skip
          </Button>
          <Button size="sm" variant="secondary" onClick={stop}>
            {queue.autopilot ? "Stop autopilot" : "Stop queue"}
          </Button>
        </div>
      </div>
      <LogWindow title="Queue log" lines={queue.log} onClear={() => update(clearIntakeQueueLog)} />
    </div>
  );
}
