"use client";

// Tools → Video Library Preparation (Min, 2026-12-22). Two folder pickers, the clean-up
// switch, Start Processing / Stop, a progress bar and the Log.
//
// The run goes on the server outside the request (`startVideoPrepAction` returns at
// once); this screen polls it every second while it runs, appending only the log lines it
// hasn't seen. Unlike the Camera Roll Sorter there is no BusyOverlay: the reader watches
// the Log and keeps the Stop button within reach while the run works.
//
// Imports only the pure leaves of `lib/video-prep`: the barrel pulls in `node:fs`.
//
// Narrow screens: the folder rows stack, the buttons wrap, the Log keeps its own
// scroll — no compact-only layout.

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/button";
import { FolderBrowser } from "@/components/folder-browser";
import { LogWindow, type LogWindowLine } from "@/components/log-window";
import { Modal } from "@/components/modal";
import { Progress3D } from "@/components/progress-3d";
import { ToggleSwitch } from "@/components/toggle-switch";
import type { LogLine, VideoPrepRunSnapshot, VideoPrepSummary } from "@/lib/video-prep/types";
import {
  browseVideoPrepFoldersAction,
  getVideoPrepRunAction,
  startVideoPrepAction,
  stopVideoPrepAction,
} from "./tools-video-prep-actions";

const POLL_INTERVAL_MS = 1000;
/** The Log keeps the newest this many lines on screen. */
const MAX_SHOWN_LOG_LINES = 2000;

const CONTROL_CLASS =
  "rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass disabled:opacity-40";

/** The Log card has no red: an error reads as a warning with its words saying so. */
function toWindowLine(line: LogLine): LogWindowLine {
  const tone = line.level === "success" ? "success" : line.level === "info" ? "info" : "warning";
  return { at: line.at, tone, text: line.text };
}

function finishedMessageOf(summary: VideoPrepSummary | undefined, cleanUp: boolean): string {
  if (!summary) return "The preparation finished.";
  return (
    `${summary.prepared} of ${summary.total} video${summary.total === 1 ? "" : "s"} prepared` +
    (summary.skipped > 0 ? `, ${summary.skipped} skipped` : "") +
    (summary.failed > 0 ? `, ${summary.failed} failed` : "") +
    (cleanUp ? `, ${summary.cleanedUp} cleaned up from the input` : "") +
    "." +
    (summary.stopped ? ` Stopped early: ${summary.notReached} not processed.` : "") +
    (summary.gaveUp ? ` Gave up early (${summary.gaveUp}): ${summary.notReached} not processed.` : "") +
    (summary.skipped + summary.failed > 0 ? " The Log says why for each." : "")
  );
}

export interface ToolsVideoPrepViewProps {
  /** The admin's root folder; `""` means the tool is not set up. */
  root: string;
  /** A run already going when the page loaded, so a reload picks it back up. */
  activeRunId?: number;
}

export function ToolsVideoPrepView({ root, activeRunId }: ToolsVideoPrepViewProps) {
  const [inputPath, setInputPath] = useState("");
  const [outputPath, setOutputPath] = useState("");
  // On by default (Min, 2026-12-27): with it on each video is moved, which is instant.
  const [cleanUpInput, setCleanUpInput] = useState(true);
  // VR mode (Min, 2026-12-27): off each visit, so a plain run is never read as VR.
  const [vrMode, setVrMode] = useState(false);
  // Two screenshots per video, `<ID>_SS_01.jpg` and `_02` (Min, 2026-12-27): on by default.
  const [downloadScreenshots, setDownloadScreenshots] = useState(true);
  const [browsing, setBrowsing] = useState<"input" | "output">();
  const [error, setError] = useState<string>();
  const [isStarting, setIsStarting] = useState(false);

  const [run, setRun] = useState<VideoPrepRunSnapshot>();
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [finishedMessage, setFinishedMessage] = useState<string>();
  const nextLine = useRef(0);
  const isPolling = useRef(false);
  /** The switch as it was when the run being watched started, for the closing message. */
  const runCleanUp = useRef(false);

  const isRunning = run?.status === "running";
  const canStart = !isRunning && !isStarting && inputPath.trim() !== "" && outputPath.trim() !== "";

  const poll = useCallback(async (runId: number) => {
    if (isPolling.current) return; // a slow NAS answer must not stack polls up
    isPolling.current = true;
    try {
      const snapshot = await getVideoPrepRunAction(runId, nextLine.current);
      if (snapshot === undefined) {
        setRun(undefined);
        return;
      }
      if (snapshot.logs.length > 0) {
        setLogs((previous) => [...previous, ...snapshot.logs].slice(-MAX_SHOWN_LOG_LINES));
      }
      nextLine.current = snapshot.logOffset + snapshot.logs.length;
      setRun(snapshot);
      if (snapshot.status === "completed") setFinishedMessage(finishedMessageOf(snapshot.summary, runCleanUp.current));
      else if (snapshot.status === "failed") setFinishedMessage(`The preparation stopped: ${snapshot.error ?? "unknown error"}`);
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

  async function handleStart() {
    setError(undefined);
    setIsStarting(true);
    try {
      const result = await startVideoPrepAction({ inputPath, outputPath, cleanUpInput, vrMode, downloadScreenshots });
      if (!result.ok || result.runId === undefined) {
        setError(result.error ?? "Could not start the preparation.");
        return;
      }
      runCleanUp.current = cleanUpInput;
      setLogs([]);
      nextLine.current = 0;
      await poll(result.runId);
    } finally {
      setIsStarting(false);
    }
  }

  async function handleStop() {
    if (!run) return;
    const result = await stopVideoPrepAction(run.id);
    if (!result.ok) setError(result.error);
    await poll(run.id);
  }

  if (root === "") {
    return (
      <p role="status" className="rounded-lg border border-line bg-surface p-4 text-sm text-muted">
        Video Library Preparation is not set up yet. An administrator has to choose the folder it may work in, under{" "}
        <strong className="text-ink">Administration → Configuration → Application → Video Library Preparation root folder</strong>.
      </p>
    );
  }

  const progressLabel =
    run === undefined
      ? undefined
      : run.status === "running"
        ? run.stopRequested
          ? "Stopping after the current video…"
          : `Video ${Math.min(run.done + 1, Math.max(run.total, 1))} of ${run.total}`
        : `${run.done} of ${run.total} videos processed`;

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4">
        <PathField
          label="Input folder"
          hint={
            vrMode
              ? "VR Video: the folder holding one sub-folder per video, named like DEVR-066 (some note). Every .mp4 in a sub-folder is a part of that video."
              : "The folder holding the .mp4 files, named like NSIS-0449 (some note).mp4. Only its top level is read."
          }
          value={inputPath}
          onChange={setInputPath}
          onBrowse={() => setBrowsing("input")}
          disabled={isRunning}
        />
        <PathField
          label="Output folder"
          hint="Where one folder per video is created, ready for the Video Library's intake."
          value={outputPath}
          onChange={setOutputPath}
          onBrowse={() => setBrowsing("output")}
          disabled={isRunning}
        />

        {/* Side by side on a desktop, stacked on a phone. */}
        <div className="grid grid-cols-2 gap-4 max-lg:grid-cols-1">
          <ToggleSwitch
            label="Clean up input after each item being process"
            description="On: each video is moved into its folder, so the input is gone once the folder is complete. Off: it is copied, and the input files are left untouched."
            checked={cleanUpInput}
            onChange={setCleanUpInput}
            disabled={isRunning}
          />
          <ToggleSwitch
            label="VR Video"
            description="On: each sub-folder of the input folder is one video (DEVR-066\), and every .mp4 in it is a part of that video, moved or copied together under its own name. Off: each .mp4 file is one video."
            checked={vrMode}
            onChange={setVrMode}
            disabled={isRunning}
          />
          <ToggleSwitch
            label="Download screenshots"
            description="On: two screenshots per video are saved as <ID>_SS_01.jpg and <ID>_SS_02.jpg beside fanart.jpg. The Video Library's intake takes them as the video's screenshots."
            checked={downloadScreenshots}
            onChange={setDownloadScreenshots}
            disabled={isRunning}
          />
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-400">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2 max-lg:[&>*]:flex-1">
          <Button onClick={() => void handleStart()} disabled={!canStart}>
            {isStarting ? "Starting…" : "Start Processing"}
          </Button>
          <Button
            variant="secondary"
            onClick={() => void handleStop()}
            disabled={!isRunning || run?.stopRequested}
            title="Finish the file being worked on, then stop. Files not reached are left as they are."
          >
            Stop
          </Button>
        </div>

        {run !== undefined && (
          <Progress3D
            value={run.total > 0 ? run.done : undefined}
            max={Math.max(run.total, 1)}
            label={progressLabel}
            showValue={run.total > 0}
            ariaLabel="Preparation progress"
          />
        )}
      </section>

      <LogWindow
        title="Log"
        lines={logs.map(toWindowLine)}
        emptyText="Every step of a run is written here as it works."
        onClear={isRunning || logs.length === 0 ? undefined : () => setLogs([])}
      />

      {browsing !== undefined && (
        <FolderBrowser
          startPath={(browsing === "input" ? inputPath : outputPath) || root}
          onBrowse={browseVideoPrepFoldersAction}
          onCancel={() => setBrowsing(undefined)}
          onPick={(picked) => {
            if (browsing === "input") setInputPath(picked);
            else setOutputPath(picked);
            setBrowsing(undefined);
          }}
          hint={`Only folders inside ${root} can be chosen.`}
        />
      )}

      {finishedMessage !== undefined && (
        <Modal
          title="Video Library Preparation"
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

/** One folder box: the path and Browse. */
function PathField({
  label,
  hint,
  value,
  onChange,
  onBrowse,
  disabled,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
  onBrowse: () => void;
  disabled: boolean;
}) {
  return (
    <div className="text-sm">
      <label className="mb-1 block font-medium text-ink">
        {label}
        <div className="mt-1 flex items-center gap-2 max-lg:flex-col max-lg:items-stretch">
          <input
            value={value}
            onChange={(event) => onChange(event.target.value)}
            disabled={disabled}
            placeholder="Choose a folder with Browse…"
            className={`${CONTROL_CLASS} block w-full font-mono font-normal`}
          />
          <Button size="sm" variant="secondary" onClick={onBrowse} disabled={disabled}>
            Browse…
          </Button>
        </div>
      </label>
      <p className="mt-1 text-muted">{hint}</p>
    </div>
  );
}
