"use client";

import { useState } from "react";
import { Button } from "@/components/button";
import { FolderBrowser } from "@/components/folder-browser";
import { notifySuccess, notifyWarning } from "@/components/toast-notify";
import { ToggleSwitch } from "@/components/toggle-switch";
import { TokenPicker } from "@/components/token-picker";
import {
  addToIntakeMetadataQueue,
  sameIntakeMetadataItem,
  type IntakeMetadataCandidate,
} from "@/lib/video-intake-metadata/items";
import type { VideoTaxonomyItem } from "@/lib/video-library/types";
import { PAGE_CONTAINER } from "../../page-container";
import {
  browseIntakeMetadataFoldersAction,
  listIntakeMetadataInputAction,
  startIntakeWithMetadataAction,
} from "./video-library-intake-metadata-actions";
import { INTAKE_METADATA_STARTED_EVENT, VideoLibraryIntakeMetadataServer } from "./video-library-intake-metadata-server";
import { updateIntakeMetadataState, useIntakeMetadataState } from "./video-library-intake-metadata-store";

// Video Library → Intake with metadata (Min, 2026-12-28): Video Library Preparation and
// the Intake's "Autopilot on server" in one run. A clone of the Intake screen's pieces —
// never the Intake's own. One folder (Min, 2026-12-29): each video is built in a hidden
// `.intake-work` folder inside the input and that is removed when the run ends.
//
//   1. Folders card: Input folder (Browse, inside Preparation's root), the Clean up
//      input and Download screenshots switches, and Read input folder.
//   2. The input's .mp4 files and sub-folders, each with its ID; tick and Add to queue.
//   3. Queue card: the queued videos, the queue-wide Autopilot categories and Autopilot
//      tags (added to the parsed tags, 2026-12-29), Start.
//   4. The Autopilot on server card: this process's run and its log.
//
// Background only (Min): there is no browser Autopilot here.
//
// Narrow: the path boxes stack over Browse, the switches stack, buttons stretch.

const CONTROL_CLASS =
  "rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass disabled:opacity-40";

const CARD_CLASS = "card-raised flex flex-col gap-3 rounded-xl border border-line bg-paper-raised px-4 py-3";

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

export function VideoLibraryIntakeMetadataView({
  root,
  isLibraryConfigured,
  categories,
  tags,
  queueLimit,
}: {
  /** Video Library Preparation's root; `""` = not set up, the screen says so. */
  root: string;
  isLibraryConfigured: boolean;
  categories: VideoTaxonomyItem[];
  /** The library's tags: the Autopilot tags picker's suggestions. */
  tags: VideoTaxonomyItem[];
  /** This process's own (cloned) queue limit. */
  queueLimit: number;
}) {
  const state = useIntakeMetadataState();
  const [browsing, setBrowsing] = useState(false);
  const [candidates, setCandidates] = useState<IntakeMetadataCandidate[]>();
  const [otherFiles, setOtherFiles] = useState(0);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [isReading, setIsReading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [readError, setReadError] = useState<string>();

  if (root === "") {
    return (
      <div className={PAGE_CONTAINER}>
        <p role="status" className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
          Intake with metadata works inside Video Library Preparation&apos;s root folder, which is not set yet. An
          administrator sets it under{" "}
          <strong>Administration → Configuration → Application → Video Library Preparation root folder</strong>.
        </p>
      </div>
    );
  }

  const keyOf = (item: { kind: string; name: string }) => `${item.kind}:${item.name}`;
  const isQueued = (candidate: IntakeMetadataCandidate) => state.items.some((item) => sameIntakeMetadataItem(item, candidate));
  const tickable = (candidates ?? []).filter((candidate) => candidate.skipReason === undefined && !isQueued(candidate));

  async function readInput() {
    setIsReading(true);
    setReadError(undefined);
    const result = await listIntakeMetadataInputAction(state.inputPath);
    setIsReading(false);
    if (!result.ok || !result.listing) {
      setCandidates(undefined);
      setReadError(result.error ?? "Could not read the input folder.");
      return;
    }
    setCandidates(result.listing.candidates);
    setOtherFiles(result.listing.otherFiles);
    setTicked(new Set());
  }

  function addTicked() {
    const picked = (candidates ?? []).filter((candidate) => ticked.has(keyOf(candidate)));
    const outcome = addToIntakeMetadataQueue(state.items, picked, queueLimit);
    updateIntakeMetadataState((current) => ({ ...current, items: outcome.items }));
    setTicked(new Set());
    if (outcome.added > 0) notifySuccess(`Added ${plural(outcome.added, "video")} to the queue.`);
    if (outcome.overLimit > 0) notifyWarning(`The queue holds ${queueLimit}: ${plural(outcome.overLimit, "video")} left out.`);
  }

  async function start() {
    const items = state.items;
    setIsSending(true);
    const result = await startIntakeWithMetadataAction({
      inputPath: state.inputPath,
      items,
      categories: state.categories,
      tags: state.tags,
      cleanUpInput: state.cleanUpInput,
      downloadScreenshots: state.downloadScreenshots,
    });
    setIsSending(false);
    if (!result.ok) {
      notifyWarning(result.error ?? "Could not start Intake with metadata.");
      return;
    }
    // Sent: off this queue, so nothing is sent twice. The listing is stale once files move.
    updateIntakeMetadataState((current) => ({
      ...current,
      items: current.items.filter((item) => !items.some((sent) => sameIntakeMetadataItem(item, sent))),
    }));
    setCandidates(undefined);
    window.dispatchEvent(new Event(INTAKE_METADATA_STARTED_EVENT));
    notifySuccess("Autopilot is running on the server. You can close or minimise this page.");
  }

  const canStart = isLibraryConfigured && !isSending && state.items.length > 0 && state.inputPath.trim() !== "";

  return (
    <div className={PAGE_CONTAINER}>
      <div className="flex flex-col gap-4">
        <section aria-label="Folders" className={CARD_CLASS}>
          <h3 className="text-sm font-medium text-ink">Folders</h3>
          <PathField
            label="Input folder"
            hint="Holds the videos: .mp4 files named like NSIS-0449 (note).mp4, and/or one sub-folder per video named like DEVR-066 (note). Each video's .nfo, cover and screenshots are made in a hidden .intake-work folder inside it, removed when the run ends; a video that isn't filed is put back here."
            value={state.inputPath}
            onChange={(value) => updateIntakeMetadataState((current) => ({ ...current, inputPath: value }))}
            onBrowse={() => setBrowsing(true)}
          />
          <div className="grid grid-cols-2 gap-4 max-lg:grid-cols-1">
            <ToggleSwitch
              label="Clean up input after each item being processed"
              description="On: each video is moved into its folder, and an emptied input sub-folder is removed. Off: it is copied, and the input is left untouched."
              checked={state.cleanUpInput}
              onChange={(value) => updateIntakeMetadataState((current) => ({ ...current, cleanUpInput: value }))}
            />
            <ToggleSwitch
              label="Download screenshots"
              description="On: two screenshots per video, saved as <ID>_SS_01.jpg and _02 and filed as its screenshots. Off: none are downloaded, and the run grabs two frames instead."
              checked={state.downloadScreenshots}
              onChange={(value) => updateIntakeMetadataState((current) => ({ ...current, downloadScreenshots: value }))}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 max-lg:[&>*]:flex-1">
            <Button
              variant="secondary"
              disabled={isReading || state.inputPath.trim() === ""}
              onClick={() => void readInput()}
            >
              {isReading ? "Reading…" : "Read input folder"}
            </Button>
          </div>
          {readError && (
            <p role="alert" className="text-sm text-ink">
              {readError}
            </p>
          )}
        </section>

        {candidates !== undefined && (
          <section aria-label="Input folder" className={CARD_CLASS}>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="min-w-0 flex-1 text-sm font-medium text-ink">
                In the input folder: {plural(candidates.length, "video")}
                {otherFiles > 0 && <span className="font-normal text-muted"> ({plural(otherFiles, "other file")} left alone)</span>}
              </h3>
              <Button
                size="sm"
                variant="secondary"
                disabled={tickable.length === 0}
                onClick={() => setTicked(new Set(tickable.map(keyOf)))}
              >
                Tick all
              </Button>
              <Button size="sm" variant="primary" disabled={ticked.size === 0} onClick={addTicked}>
                Add to queue ({ticked.size})
              </Button>
            </div>
            {candidates.length === 0 ? (
              <p className="text-xs text-muted">No .mp4 files or sub-folders here.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-line">
                {candidates.map((candidate) => {
                  const key = keyOf(candidate);
                  const queued = isQueued(candidate);
                  const usable = candidate.skipReason === undefined && !queued;
                  return (
                    <li key={key} className="flex items-start gap-3 py-2">
                      <input
                        type="checkbox"
                        className="mt-1"
                        aria-label={`Tick ${candidate.name}`}
                        disabled={!usable}
                        checked={ticked.has(key)}
                        onChange={(event) => {
                          const next = new Set(ticked);
                          if (event.target.checked) next.add(key);
                          else next.delete(key);
                          setTicked(next);
                        }}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-ink break-all">
                          {candidate.kind === "folder" ? "📁 " : ""}
                          {candidate.name}
                        </p>
                        <p className="text-xs text-muted break-words">
                          {candidate.videoCode !== "" ? `ID ${candidate.videoCode}` : "No ID"}
                          {candidate.kind === "folder" && ` · ${plural(candidate.partCount, "part")}`}
                          {candidate.personalNote !== "" && ` · note: ${candidate.personalNote}`}
                          {queued && " · already queued"}
                          {candidate.skipReason !== undefined && ` · can't be queued: ${candidate.skipReason}`}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        <section aria-label="Queue" className={CARD_CLASS}>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="min-w-0 flex-1 text-sm font-medium text-ink">
              Queue ({state.items.length} of {queueLimit})
            </h3>
            {state.items.length > 0 && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => updateIntakeMetadataState((current) => ({ ...current, items: [] }))}
              >
                Clear queue
              </Button>
            )}
          </div>
          {state.items.length === 0 ? (
            <p className="text-xs text-muted">
              The queue is empty. Choose the input folder, press <strong>Read input folder</strong>, tick videos and{" "}
              <strong>Add to queue</strong>.
            </p>
          ) : (
            <ol className="flex flex-col divide-y divide-line">
              {state.items.map((item, index) => (
                <li key={`${item.kind}:${item.name}`} className="flex items-center gap-3 py-2">
                  <span className="text-xs text-muted">#{index + 1}</span>
                  <p className="min-w-0 flex-1 text-sm text-ink break-all">
                    {item.kind === "folder" ? "📁 " : ""}
                    {item.name}
                  </p>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      updateIntakeMetadataState((current) => ({
                        ...current,
                        items: current.items.filter((other) => !sameIntakeMetadataItem(other, item)),
                      }))
                    }
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ol>
          )}
          <TokenPicker
            label="Autopilot categories"
            kind="category"
            hint="What every video in the queue is filed under. The first one is the folder it is filed into. Left empty, it is JAV."
            value={state.categories}
            onChange={(next) => updateIntakeMetadataState((current) => ({ ...current, categories: next }))}
            options={categories.map((item) => item.name)}
          />
          <TokenPicker
            label="Autopilot tags"
            kind="tag"
            hint="Added to every video in the queue, on top of the tags read from its metadata. A tag it already has is not added twice. Left empty, only the metadata's tags are used."
            value={state.tags}
            onChange={(next) => updateIntakeMetadataState((current) => ({ ...current, tags: next }))}
            options={tags.map((item) => item.name)}
          />
          <div className="flex flex-wrap items-center gap-2 max-lg:[&>*]:flex-1">
            <Button variant="primary" disabled={!canStart} onClick={() => void start()}>
              {isSending ? "Starting…" : `Start Autopilot on server (${state.items.length})`}
            </Button>
          </div>
          {!isLibraryConfigured && (
            <p className="text-xs text-muted">No library folder is set — an administrator sets it in Configuration.</p>
          )}
        </section>

        <VideoLibraryIntakeMetadataServer queueLimit={queueLimit} />
      </div>

      {browsing && (
        <FolderBrowser
          startPath={state.inputPath || root}
          onBrowse={browseIntakeMetadataFoldersAction}
          onCancel={() => setBrowsing(false)}
          onPick={(picked) => {
            updateIntakeMetadataState((current) => ({ ...current, inputPath: picked }));
            setCandidates(undefined);
            setBrowsing(false);
          }}
          hint={`Only folders inside ${root} can be chosen.`}
        />
      )}
    </div>
  );
}

/** One folder box: the path and Browse. */
function PathField({
  label,
  hint,
  value,
  onChange,
  onBrowse,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
  onBrowse: () => void;
}) {
  return (
    <div className="text-sm">
      <label className="mb-1 block font-medium text-ink">
        {label}
        <div className="mt-1 flex items-center gap-2 max-lg:flex-col max-lg:items-stretch">
          <input
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder="Choose a folder with Browse…"
            className={`${CONTROL_CLASS} block w-full font-mono font-normal`}
          />
          <Button size="sm" variant="secondary" onClick={onBrowse}>
            Browse…
          </Button>
        </div>
      </label>
      <p className="mt-1 text-muted">{hint}</p>
    </div>
  );
}
