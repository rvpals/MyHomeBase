"use client";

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
import { intakeQueueNextHref, useIntakeQueue } from "./video-library-intake-queue-store";

// Video Library → New Video, while the intake queue runs (Min, 2026-12-17): "Video 3 of
// 10", Skip and Stop queue above the form, and the run's log under them.
//
// Rendered by the section above the form OR its "could not read" note, so an item whose
// folder is gone can still be skipped. Shows nothing unless the running queue's current
// item is the one this page was opened for.
//
// Narrow: the buttons wrap under the heading; the log is full width with a short scroll.

export function VideoLibraryIntakeQueueBar({ target }: { target: IntakeQueueTarget | undefined }) {
  const router = useRouter();
  const [queue, update] = useIntakeQueue();
  const item = intakeQueueItemOnPage(queue, target);
  if (!item) return null;

  const { position, total } = intakeQueuePosition(queue);

  function skip() {
    if (!item) return;
    const next = update((state) =>
      finishCurrentIntakeQueueItem(appendIntakeQueueLog(state, "info", `Skipped ${item.label}.`), "skipped"),
    );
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
            Queue · video {position} of {total}
          </strong>
          <span className="ml-2 break-all text-muted">{item.label}</span>
        </p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={skip}>
            Skip
          </Button>
          <Button size="sm" variant="secondary" onClick={stop}>
            Stop queue
          </Button>
        </div>
      </div>
      <LogWindow title="Queue log" lines={queue.log} onClear={() => update(clearIntakeQueueLog)} />
    </div>
  );
}
