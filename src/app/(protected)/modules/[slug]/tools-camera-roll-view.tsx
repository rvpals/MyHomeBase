"use client";

// Tools → Camera Roll Sorter. Two folder pickers (with the shared favorites), the
// "keep originals" switch, the name format, a Start button, and the Log card.
//
// The sort runs on the server outside the request (`startCameraRollSortAction` returns
// at once); this screen polls it every second while it runs, appending only the log
// lines it hasn't seen. While it runs, a BusyOverlay covers the page and carries the
// newest log line and a small gallery of random photos from the roll — the overlay
// dims everything under it, so the live view has to live inside it.
//
// Imports only the pure leaves of `lib/camera-roll`: the barrel pulls in `node:fs`.
//
// Narrow screens: the pickers' controls wrap under the path box, the gallery grid drops
// to three columns, and the Log card is full width — no compact-only layout.

import { useCallback, useEffect, useRef, useState } from "react";
import { BusyOverlay } from "@/components/busy-overlay";
import { Button } from "@/components/button";
import { CollapsibleCard } from "@/components/collapsible-card";
import { FolderBrowser } from "@/components/folder-browser";
import { Modal } from "@/components/modal";
import { ToggleSwitch } from "@/components/toggle-switch";
import { DEFAULT_NAME_FORMAT, exampleName } from "@/lib/camera-roll/name-format";
import type { CameraRollFavorite, CameraRollRunSnapshot, LogLine } from "@/lib/camera-roll/types";
import {
  addCameraRollFavoriteAction,
  browseCameraRollFoldersAction,
  getCameraRollRunAction,
  removeCameraRollFavoriteAction,
  startCameraRollSortAction,
} from "./tools-camera-roll-actions";

const POLL_INTERVAL_MS = 1000;
/** The Log card keeps the newest this many lines on screen. */
const MAX_SHOWN_LOG_LINES = 2000;
/** The example the format hint renders: 6 Oct 2026, 13:50:30. */
const EXAMPLE_MOMENT = { year: 2026, month: 10, day: 6, hour: 13, minute: 50, second: 30 };

const CONTROL_CLASS =
  "rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass disabled:opacity-40";

const LOG_TONE: Record<LogLine["level"], string> = {
  info: "text-ink",
  warn: "text-brass-dark",
  error: "text-red-400",
};

export interface ToolsCameraRollViewProps {
  /** The admin's root folder; `""` means the tool is not set up. */
  root: string;
  favorites: CameraRollFavorite[];
  /** A run already going when the page loaded, so a reload picks it back up. */
  activeRunId?: number;
}

export function ToolsCameraRollView({ root, favorites: initialFavorites, activeRunId }: ToolsCameraRollViewProps) {
  const [sourcePath, setSourcePath] = useState("");
  const [targetPath, setTargetPath] = useState("");
  const [keepOriginals, setKeepOriginals] = useState(true);
  const [verifyAfter, setVerifyAfter] = useState(false);
  const [nameFormat, setNameFormat] = useState(DEFAULT_NAME_FORMAT);
  const [favorites, setFavorites] = useState(initialFavorites);
  const [browsing, setBrowsing] = useState<"source" | "target">();
  const [error, setError] = useState<string>();
  const [isStarting, setIsStarting] = useState(false);
  /** Whether the run being watched is a simulation — it changes the overlay's words. */
  const [isDryRun, setIsDryRun] = useState(false);

  const [run, setRun] = useState<CameraRollRunSnapshot>();
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [finishedMessage, setFinishedMessage] = useState<string>();
  const nextLine = useRef(0);
  const isPolling = useRef(false);

  const isConfigured = root !== "";
  const isRunning = run?.status === "running";
  const example = exampleName(nameFormat, EXAMPLE_MOMENT);
  const canStart =
    !isRunning && !isStarting && example !== undefined && sourcePath.trim() !== "" && targetPath.trim() !== "";

  const poll = useCallback(async (runId: number) => {
    if (isPolling.current) return; // a slow NAS answer must not stack polls up
    isPolling.current = true;
    try {
      const snapshot = await getCameraRollRunAction(runId, nextLine.current);
      if (snapshot === undefined) {
        setRun(undefined);
        return;
      }
      if (snapshot.logs.length > 0) {
        setLogs((previous) => [...previous, ...snapshot.logs].slice(-MAX_SHOWN_LOG_LINES));
      }
      nextLine.current = snapshot.logOffset + snapshot.logs.length;
      setRun(snapshot);
      if (snapshot.status === "completed") {
        const summary = snapshot.summary;
        const total = summary ? summary.photos + summary.videos + summary.misc : 0;
        setFinishedMessage(
          (summary?.dryRun ? "Dry run: " : "") +
            `Processing total ${total} files completed.` +
            (summary && summary.failed > 0 ? ` ${summary.failed} could not be processed — see the Log.` : "") +
            (summary && summary.verified + summary.mismatched > 0
              ? summary.mismatched > 0
                ? ` Verification: ${summary.mismatched} copies DO NOT match their original — see the MISMATCH lines in the Log.` +
                  ` ${summary.verified} verified.`
                : ` Verification: all ${summary.verified} renamed files match their original.`
              : "") +
            (summary?.dryRun ? " Nothing was changed — the Log shows what would happen." : ""),
        );
      } else if (snapshot.status === "failed") {
        setFinishedMessage(`The sort stopped: ${snapshot.error ?? "unknown error"}`);
      }
    } finally {
      isPolling.current = false;
    }
  }, []);

  // Pick up a run that was already going when the page loaded.
  useEffect(() => {
    if (activeRunId !== undefined) void poll(activeRunId);
  }, [activeRunId, poll]);

  // Poll only while a run is going: an idle screen makes no requests.
  useEffect(() => {
    if (!isRunning || run === undefined) return;
    const runId = run.id;
    const timer = setInterval(() => void poll(runId), POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [isRunning, run?.id, poll]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleStart(dryRun: boolean) {
    setError(undefined);
    setIsDryRun(dryRun);
    setRun(undefined); // a new run clears the last run's gallery
    setIsStarting(true);
    try {
      const result = await startCameraRollSortAction({
        sourcePath,
        targetPath,
        keepOriginals,
        // Only usable with the originals kept; the schema refuses the pair anyway.
        verifyAfter: keepOriginals && verifyAfter,
        nameFormat,
        dryRun,
      });
      if (!result.ok || result.runId === undefined) {
        setError(result.error ?? "Could not start the sort.");
        return;
      }
      setLogs([]);
      nextLine.current = 0;
      await poll(result.runId);
    } finally {
      setIsStarting(false);
    }
  }

  async function toggleFavorite(path: string) {
    setError(undefined);
    const existing = favorites.find((favorite) => favorite.path === path.trim());
    const result = existing
      ? await removeCameraRollFavoriteAction(existing.id)
      : await addCameraRollFavoriteAction(path);
    if (!result.ok || !result.favorites) {
      setError(result.error ?? "Could not update the favorites.");
      return;
    }
    setFavorites(result.favorites);
  }

  const gallery =
    run && run.thumbnails.length > 0 ? (
      <ul className="grid grid-cols-4 gap-2 max-lg:grid-cols-3" aria-label="Photos from this camera roll">
        {run.thumbnails.map((thumbnail) => (
          <li key={thumbnail.name} className="aspect-square overflow-hidden rounded-md border border-line">
            {/* eslint-disable-next-line @next/next/no-img-element -- an in-memory data: URL, not a routable image */}
            <img src={thumbnail.dataUrl} alt={thumbnail.name} className="h-full w-full object-cover" />
          </li>
        ))}
      </ul>
    ) : undefined;

  if (!isConfigured) {
    return (
      <p role="status" className="rounded-lg border border-line bg-surface p-4 text-sm text-muted">
        The Camera Roll Sorter is not set up yet. An administrator has to choose the folder it may work in,
        under <strong className="text-ink">Administration → Configuration → Application → Camera Roll Sorter root folder</strong>.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4">
        <PathField
          label="Camera roll folder"
          hint="The folder holding the files copied from your camera. Only its top level is read."
          value={sourcePath}
          onChange={setSourcePath}
          onBrowse={() => setBrowsing("source")}
          favorites={favorites}
          onToggleFavorite={() => void toggleFavorite(sourcePath)}
          disabled={isRunning}
        />
        <PathField
          label="Target folder"
          hint="Where the PHOTO, VIDEO and MISC folders are created and the processed files go."
          value={targetPath}
          onChange={setTargetPath}
          onBrowse={() => setBrowsing("target")}
          favorites={favorites}
          onToggleFavorite={() => void toggleFavorite(targetPath)}
          disabled={isRunning}
        />

        {/* Side by side on a desktop, stacked on a phone. Verify is only usable with the
            originals kept — a move leaves nothing to compare against. */}
        <div className="grid grid-cols-2 gap-4 max-lg:grid-cols-1">
          <ToggleSwitch
            label="Keep the original files intact"
            description="Keeps every input file intact and works only on copies. Off: the files are moved out of the camera roll folder."
            checked={keepOriginals}
            onChange={setKeepOriginals}
            disabled={isRunning}
          />
          <ToggleSwitch
            label="Verify the files after processing"
            description={
              keepOriginals
                ? "Verify by comparing files after processing: each renamed photo and video against its original (size, then SHA-256)."
                : "Verify by comparing files after processing. Needs Keep the original files intact on."
            }
            checked={keepOriginals && verifyAfter}
            onChange={setVerifyAfter}
            disabled={isRunning || !keepOriginals}
          />
        </div>

        <label className="block text-sm">
          <span className="mb-1 block font-medium text-ink">The processed file name format:</span>
          <input
            value={nameFormat}
            onChange={(event) => setNameFormat(event.target.value)}
            disabled={isRunning}
            aria-describedby="camera-roll-format-hint"
            aria-invalid={example === undefined}
            className={`${CONTROL_CLASS} w-72 font-mono max-lg:w-full`}
          />
          <span id="camera-roll-format-hint" className="mt-1 block text-sm text-muted">
            The format of the file name after processing. YYYY year, MM month, DD day, HH hour, MM (after HH)
            or mm minutes, SS seconds.{" "}
            {example === undefined ? (
              <span className="text-red-400">This format can&apos;t be used — it needs YYYY, MM and DD.</span>
            ) : (
              <>
                For example: <code className="font-mono text-xs text-ink">{example}</code>
              </>
            )}
          </span>
        </label>

        {error && (
          <p role="alert" className="text-sm text-red-400">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => void handleStart(false)} disabled={!canStart}>
            Start Processing
          </Button>
          <Button
            variant="secondary"
            onClick={() => void handleStart(true)}
            disabled={!canStart}
            title="Simulate: write the log of what would happen, without creating, copying, moving or renaming anything"
          >
            Dry Run
          </Button>
        </div>
      </section>

      <CollapsibleCard title="Log" defaultOpen>
        {logs.length === 0 ? (
          <p className="text-sm text-muted">The progress of a run is written here as it works.</p>
        ) : (
          <ol className="panel-inset flex max-h-96 flex-col overflow-auto rounded-md bg-paper p-2 font-mono text-xs">
            {logs.map((line, index) => (
              <li key={index} className={LOG_TONE[line.level]}>
                {line.text}
              </li>
            ))}
          </ol>
        )}
      </CollapsibleCard>

      {browsing !== undefined && (
        <FolderBrowser
          startPath={(browsing === "source" ? sourcePath : targetPath) || root}
          onBrowse={browseCameraRollFoldersAction}
          onCancel={() => setBrowsing(undefined)}
          onPick={(picked) => {
            if (browsing === "source") setSourcePath(picked);
            else setTargetPath(picked);
            setBrowsing(undefined);
          }}
          hint={`Only folders inside ${root} can be chosen.`}
        />
      )}

      {/* The gallery outlives the run: once the overlay closes it stays here, from the
          last snapshot, until the next Start Processing / Dry Run clears it. */}
      {!isRunning && !isStarting && gallery && (
        <CollapsibleCard title="Photos from this run" defaultOpen>
          {gallery}
        </CollapsibleCard>
      )}

      <BusyOverlay
        isBusy={isRunning || isStarting}
        message={isDryRun ? "Dry run — simulating the sort…" : "Sorting the camera roll…"}
        progress={run && run.total > 0 ? { value: run.done, max: run.total } : "indeterminate"}
        detail={logs[logs.length - 1]?.text ?? "Starting…"}
      >
        {gallery}
      </BusyOverlay>

      {finishedMessage !== undefined && (
        <Modal
          title="Camera Roll Sorter"
          size="sm"
          onClose={() => setFinishedMessage(undefined)}
          footer={<Button onClick={() => setFinishedMessage(undefined)}>OK</Button>}
        >
          <p className="text-sm text-ink">{finishedMessage}</p>
        </Modal>
      )}
    </div>
  );
}

/** One folder box: the path, Browse, the favorite star and the favorites list. */
function PathField({
  label,
  hint,
  value,
  onChange,
  onBrowse,
  favorites,
  onToggleFavorite,
  disabled,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
  onBrowse: () => void;
  favorites: CameraRollFavorite[];
  onToggleFavorite: () => void;
  disabled: boolean;
}) {
  const isFavorite = favorites.some((favorite) => favorite.path === value.trim());

  return (
    <div className="text-sm">
      <label className="mb-1 block font-medium text-ink">
        {label}
        <input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          placeholder="Choose a folder with Browse…"
          className={`${CONTROL_CLASS} mt-1 block w-full font-mono font-normal`}
        />
      </label>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="secondary" onClick={onBrowse} disabled={disabled}>
          Browse…
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={onToggleFavorite}
          disabled={disabled || value.trim() === ""}
          ariaPressed={isFavorite}
          title={isFavorite ? "Remove this folder from the favorites" : "Save this folder as a favorite"}
        >
          {isFavorite ? "★ Favorite" : "☆ Save as favorite"}
        </Button>
        {favorites.length > 0 && (
          <select
            aria-label={`${label}: choose a favorite`}
            value=""
            disabled={disabled}
            onChange={(event) => event.target.value && onChange(event.target.value)}
            className={`${CONTROL_CLASS} max-w-full max-lg:w-full`}
          >
            <option value="">Favorites…</option>
            {favorites.map((favorite) => (
              <option key={favorite.id} value={favorite.path}>
                {favorite.path}
              </option>
            ))}
          </select>
        )}
      </div>
      <p className="mt-1 text-muted">{hint}</p>
    </div>
  );
}
