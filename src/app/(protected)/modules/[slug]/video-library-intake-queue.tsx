"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { LogWindow } from "@/components/log-window";
import { Modal } from "@/components/modal";
import { Tabs } from "@/components/tabs";
import { notifySuccess, notifyWarning } from "@/components/toast-notify";
import { TokenPicker } from "@/components/token-picker";
import {
  appendIntakeQueueLog,
  clearIntakeQueueItems,
  clearIntakeQueueLog,
  intakeQueueItemMatches,
  intakeQueuePosition,
  removeFromIntakeQueue,
  setIntakeQueueAutopilotCategories,
  startIntakeAutopilot,
  startIntakeQueue,
  stopIntakeQueue,
  type IntakeQueueItem,
} from "@/lib/video-library/intake-queue";
import type { VideoTaxonomyItem } from "@/lib/video-library/types";
import { startServerAutopilotAction } from "./video-library-actions";
import { SERVER_AUTOPILOT_STARTED_EVENT } from "./video-library-intake-server-autopilot";
import { intakeQueueItemHref, intakeQueueNextHref, useIntakeQueue } from "./video-library-intake-queue-store";

// Video Library → Intake → the queue panel (Min, 2026-12-17), under "Intake from a folder"
// and "Pick files on the NAS". Lists what is queued, starts the run — which opens the
// first item's New Video form — and shows the run's log.
//
// One "Queue" card with two tabs (Min, 2026-12-20): "Queue Items" (each item marked
// "#1 of N") and "Log". Adding to the queue brings Queue Items forward.
//
// "Erase source folder after intake" on, and folders queued: Start asks once whether to
// erase each folder after its video is filed (Min's call), instead of a prompt per video.
// "Automatic Delete source folder after intake is completed." on (Min, 2026-12-21): no
// question at all — the run starts with erasing on.
//
// "Autopilot start (#)" (Min, 2026-12-22): the same run, but every form fills, takes two
// sample screenshots (and a thumbnail when it has none) and files itself, with the
// Configuration pause before each. The erase question, when it applies, is asked once
// here before it starts — never during the run.
//
// "Autopilot (#) on server" (Min, 2026-12-22): the items go to the app server, which files
// them in the background — the "Autopilot on server" card below shows its log. Same erase
// question, asked here once.
//
// "Autopilot categories" (Min, 2026-12-27): the categories both Autopilots file under —
// existing ones only, JAV unless changed, the first the folder. Kept with the queue (this
// tab only). Start queue ignores it: those forms still start on JAV.
//
// Route-local: it knows this module's hrefs and the queue store.
//
// Narrow: rows stack the name over the detail, and the buttons wrap.

type QueueTab = "items" | "log";

/**
 * Start queue (a form per video, filed by hand), Autopilot start (each form files itself,
 * in this tab) or Autopilot on server (filed in the background, no tab needed).
 */
type RunMode = "queue" | "autopilot" | "server";

function detailOf(item: IntakeQueueItem): string {
  if (item.kind === "folder") return item.folder;
  const where = item.pickFolder === "" ? "intake folder" : item.pickFolder;
  return `${item.fileNames.join(" + ")} · in ${where}`;
}

export function VideoLibraryIntakeQueue({
  eraseSourceFolder,
  autoEraseSourceFolder,
  limit,
  autopilotPauseSeconds,
  isLibraryConfigured,
  categories,
}: {
  /** The library's categories, for the Autopilot category pick. */
  categories: VideoTaxonomyItem[];
  /** The module's "Erase source folder after intake": whether Start asks about erasing. */
  eraseSourceFolder: boolean;
  /** "Automatic Delete source folder": Start erases folders with no question. */
  autoEraseSourceFolder: boolean;
  /** Configuration → Intake → Queue limit. */
  limit: number;
  /** Configuration → Intake → Autopilot pause, in seconds. */
  autopilotPauseSeconds: number;
  isLibraryConfigured: boolean;
}) {
  const router = useRouter();
  const [queue, update] = useIntakeQueue();
  // Which kind of run the erase question is for; unset while it is not open.
  const [askingEraseFor, setAskingEraseFor] = useState<RunMode>();
  const [isSending, setIsSending] = useState(false);
  // The tab the reader chose; unset means "Queue Items" when anything is queued, else Log.
  const [chosenTab, setChosenTab] = useState<QueueTab>();
  // Anything added to the queue brings "Queue Items" forward (Min, 2026-12-20). Tracked
  // during render, not in an effect, so the switch lands in the same paint.
  const [seenCount, setSeenCount] = useState(queue.items.length);
  if (queue.items.length !== seenCount) {
    if (queue.items.length > seenCount) setChosenTab("items");
    setSeenCount(queue.items.length);
  }
  const activeTab: QueueTab = chosenTab ?? (queue.items.length > 0 ? "items" : "log");

  const hasFolders = queue.items.some((item) => item.kind === "folder");
  const { position, total } = intakeQueuePosition(queue);

  function start(mode: RunMode, eraseAfterFiling: boolean) {
    setAskingEraseFor(undefined);
    if (mode === "server") {
      void sendToServer(eraseAfterFiling);
      return;
    }
    const next = update((state) =>
      mode === "autopilot"
        ? startIntakeAutopilot(state, eraseAfterFiling, autopilotPauseSeconds)
        : startIntakeQueue(state, eraseAfterFiling),
    );
    router.push(intakeQueueNextHref(next));
  }

  /**
   * "Autopilot (#) on server": the items go to the server's run and leave this tab's
   * queue, so they can't be filed twice. Refused (one already running, no library
   * folder): the queue is left as it was.
   */
  async function sendToServer(eraseAfterFiling: boolean) {
    const items = queue.items;
    setIsSending(true);
    const result = await startServerAutopilotAction({ items, eraseAfterFiling, categories: queue.autopilotCategories });
    setIsSending(false);
    if (!result.ok) {
      notifyWarning(result.error ?? "Could not start Autopilot on the server.");
      return;
    }
    update((state) =>
      appendIntakeQueueLog(
        // By what each item files, not by object: the stored queue may have been re-read meanwhile.
        { ...state, items: state.items.filter((item) => !items.some((sent) => intakeQueueItemMatches(item, sent))) },
        "info",
        `Sent ${items.length} video${items.length === 1 ? "" : "s"} to Autopilot on server — its log is in the card below.`,
      ),
    );
    window.dispatchEvent(new Event(SERVER_AUTOPILOT_STARTED_EVENT));
    notifySuccess("Autopilot is running on the server. You can close or minimise this page.");
  }

  function onStart(mode: RunMode) {
    if (autoEraseSourceFolder && hasFolders) start(mode, true);
    else if (eraseSourceFolder && hasFolders) setAskingEraseFor(mode);
    else start(mode, false);
  }

  if (queue.items.length === 0 && queue.log.length === 0) {
    return (
      <p className="text-xs text-muted">
        The queue is empty. Use <strong>Add to queue</strong> to line up several videos (up to {limit}), then file them one
        after another.
      </p>
    );
  }

  const itemCount = queue.items.length;

  const itemsPanel =
    itemCount === 0 ? (
      <p className="text-xs text-muted">
        Nothing queued. Use <strong>Add to queue</strong> to line up several videos (up to {limit}).
      </p>
    ) : (
      <div className="flex flex-col gap-2">
          <p className="text-xs text-muted">
            {itemCount} item{itemCount === 1 ? "" : "s"} queued · limit {limit}
          </p>

          {queue.running && (
            <p className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
              {queue.autopilot ? "Autopilot is running" : "A queue is running"} — video {position} of {total}.
            </p>
          )}

          <ol className="panel-inset flex max-h-80 flex-col overflow-auto rounded-md bg-paper">
            {queue.items.map((item, index) => (
              <li
                key={item.kind === "folder" ? item.folder : `${item.pickFolder}|${item.fileNames.join("|")}`}
                className="flex items-start gap-2 border-b border-line px-3 py-2 last:border-b-0"
              >
                <span className="shrink-0 rounded-md border border-line bg-paper-raised px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-ink">
                  #{index + 1} <span className="font-normal text-muted">of {itemCount}</span>
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-ink break-words">
                    {item.label}
                    <span className="ml-2 text-xs text-muted">{item.kind === "folder" ? "folder" : "files"}</span>
                    {queue.running && index === 0 && <span className="ml-2 text-xs text-brass-dark">on screen</span>}
                  </p>
                  <p className="text-xs text-muted break-all">{detailOf(item)}</p>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={queue.running && index === 0}
                  onClick={() => update((state) => removeFromIntakeQueue(state, index))}
                >
                  Remove
                </Button>
              </li>
            ))}
          </ol>

          {!queue.running && (
            <TokenPicker
              label="Autopilot categories"
              kind="category"
              hint="What Autopilot files every video under. The first one is the folder it is filed into. Left empty, it is JAV."
              value={queue.autopilotCategories}
              onChange={(next) => update((state) => setIntakeQueueAutopilotCategories(state, next))}
              options={categories.map((item) => item.name)}
            />
          )}

          <div className="flex flex-wrap items-center gap-2">
            {queue.running ? (
              <>
                <Button variant="primary" href={intakeQueueItemHref(queue.items[0] as IntakeQueueItem)}>
                  Back to video {position}
                </Button>
                <Button variant="secondary" onClick={() => update((state) => stopIntakeQueue(state))}>
                  Stop queue
                </Button>
              </>
            ) : (
              <>
                <Button variant="primary" disabled={!isLibraryConfigured} onClick={() => onStart("queue")}>
                  Start queue ({queue.items.length})
                </Button>
                <Button variant="secondary" disabled={!isLibraryConfigured} onClick={() => onStart("autopilot")}>
                  Autopilot start ({queue.items.length})
                </Button>
                <Button
                  variant="secondary"
                  disabled={!isLibraryConfigured || isSending}
                  onClick={() => onStart("server")}
                >
                  {isSending ? "Sending…" : `Autopilot (${queue.items.length}) on server`}
                </Button>
                <Button variant="secondary" onClick={() => update(clearIntakeQueueItems)}>
                  Clear queue
                </Button>
              </>
            )}
            {!isLibraryConfigured && <span className="text-xs text-muted">No library folder is set — see Configuration.</span>}
          </div>
      </div>
    );

  return (
    <div className="flex flex-col gap-3">
      <section
        aria-label="Queue"
        className="card-raised flex flex-col gap-2 rounded-xl border border-line bg-paper-raised px-4 py-3"
      >
        <h3 className="text-sm font-medium text-ink">Queue</h3>
        <Tabs
          activeKey={activeTab}
          onActiveKeyChange={(key) => setChosenTab(key as QueueTab)}
          items={[
            { key: "items", label: `Queue Items (${itemCount})`, content: itemsPanel },
            {
              key: "log",
              label: `Log (${queue.log.length})`,
              content: (
                <LogWindow bare title="Queue log" lines={queue.log} onClear={() => update(clearIntakeQueueLog)} />
              ),
            },
          ]}
        />
      </section>

      {askingEraseFor !== undefined && (
        <Modal
          title="Erase the folders?"
          size="sm"
          onClose={() => setAskingEraseFor(undefined)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setAskingEraseFor(undefined)}>
                Cancel
              </Button>
              <Button variant="secondary" onClick={() => start(askingEraseFor, false)}>
                Keep the folders
              </Button>
              <Button variant="primary" onClick={() => start(askingEraseFor, true)}>
                Erase after filing
              </Button>
            </>
          }
        >
          <p className="text-sm text-ink">
            &ldquo;Erase source folder after intake&rdquo; is on. Erase each queued folder, with everything left in it,
            right after its video is filed? You won&apos;t be asked again for this queue. Picked files are never erased.
          </p>
        </Modal>
      )}
    </div>
  );
}
