"use client";

// Client presentation for Administration -> Code Tester.
//
// ONE CARD PER EXPERIMENT. Each is a self-contained component below, calling its own
// server action into `src/lib/code-test/`. Adding an experiment is a new card component
// and one line in `CodeTesterView` -- no registry, no framework.

import { useState } from "react";
import { BusyOverlay } from "@/components/busy-overlay";
import { Button } from "@/components/button";
import { CollapsibleCard } from "@/components/collapsible-card";
import { Modal } from "@/components/modal";
// Types only: the values behind `@/lib/code-test` include Node-only probes.
import type {
  DependencyCheckResult,
  DependencyCheckSummary,
  DependencyReport,
  DependencyStatus,
} from "@/lib/code-test";
import type { Mp4Facts } from "@/lib/code-test";
// Values straight from the files, not the indexes: those re-export Node-only probes and
// stores, and these files are pure.
import {
  describeMp4Facts,
  formatVrVideoReport,
  judgeVrPlayback,
  type VrCheck,
  type VrVideoFile,
} from "@/lib/code-test/vr-video";
import { DEFAULT_VR_VIDEO_FORMAT, VIDEO_MODES, type VideoModeId } from "@/lib/video/formats";
import { FolderBrowser } from "@/components/folder-browser";
import { VideoPlayer } from "@/components/video-player";
import {
  readVrBrowserCapabilities,
  type VrPlaybackEvent,
  type VrPlaybackSummary,
} from "@/components/vr-video-player";
import { PAGE_CONTAINER } from "../../page-container";
import {
  browseVrVideoFolderAction,
  inspectVrVideoAction,
  listCodeTestFoldersAction,
  runDependencyCheckAction,
  runR18CheckAction,
  runServerResizeSuiteAction,
} from "./actions";
// The pure leaf, not the index: the index re-exports Node-only probes.
import {
  CHECK_SOURCE_IDS,
  CHECK_SOURCE_INFO,
  DEFAULT_R18_CHECK_VIDEO_ID,
  type CheckSourceId,
} from "@/lib/code-test/r18-diagnosis";

/** Matches the other admin screens' fields. */
const INPUT_CLASS =
  "w-full rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";

export function CodeTesterView({ dependencies }: { dependencies: DependencyCheckSummary[] }) {
  return (
    <div className={PAGE_CONTAINER}>
      <h1 className="mt-2 font-display text-3xl font-semibold text-ink">Code Tester</h1>
      <p className="mt-2 text-sm text-muted">
        Experiments run against this server, to answer &ldquo;would this be worth
        building?&rdquo; with real numbers. Nothing here changes any data.
      </p>

      <div className="mt-6 space-y-6">
        <ServerResizeCard />
        <DependencyTestCard dependencies={dependencies} />
        <R18CheckCard />
        <VrVideoCard />
        {/* Next experiment: its own card component, added here. */}
      </div>
    </div>
  );
}

/** The message of whatever an action threw, e.g. "Administrators only." */
function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

/**
 * Experiment 1: how long a server-side resize takes, and how many bytes it saves.
 *
 * Pick a folder by date -> folder (the archive's own date-based browsing). The server
 * scans it, picks three photos (EXIF preview, no preview, largest), runs the test on each,
 * and the combined report opens in a dialog.
 */
function ServerResizeCard() {
  const [date, setDate] = useState("");
  const [folders, setFolders] = useState<{ name: string; relativePath: string; photoCount: number }[]>();
  const [folderPath, setFolderPath] = useState("");
  const [busy, setBusy] = useState<"folders" | "test" | undefined>();
  const [error, setError] = useState<string>();
  const [report, setReport] = useState<string>();
  const [isCopied, setIsCopied] = useState(false);

  async function findFolders() {
    setBusy("folders");
    setError(undefined);
    setFolders(undefined);
    setFolderPath("");
    try {
      const result = await listCodeTestFoldersAction(date);
      if (!result.ok) {
        setError(result.error ?? "Couldn't look up folders.");
        return;
      }
      setFolders(result.folders ?? []);
    } catch (thrown) {
      setError(messageOf(thrown, "Couldn't look up folders."));
    } finally {
      setBusy(undefined);
    }
  }

  async function runTest() {
    setBusy("test");
    setError(undefined);
    try {
      const result = await runServerResizeSuiteAction(folderPath);
      if (!result.ok || result.report === undefined) {
        setError(result.error ?? "The test didn't run.");
        return;
      }
      setIsCopied(false);
      setReport(result.report);
    } catch (thrown) {
      setError(messageOf(thrown, "The test didn't run."));
    } finally {
      setBusy(undefined);
    }
  }

  async function copyReport() {
    if (report === undefined) return;
    try {
      await navigator.clipboard.writeText(report);
      setIsCopied(true);
    } catch {
      // A denied clipboard is not worth a dialog: the report is on screen and selectable.
      setIsCopied(false);
    }
  }

  return (
    <>
      <CollapsibleCard title="Test Image Serve Resize Load" defaultOpen>
        <p className="text-sm text-muted">
          Scans a whole folder of the archive cheaply (a stat and the first 128KB per photo,
          never the whole file), then runs four experiments on photos chosen from it: the
          size distribution, resizes to 160/1024/2048px, the strip&rsquo;s embedded-preview
          path against the whole-file fallback, and resize throughput at 1&ndash;4 at once.
          The archive is only read, never written.
        </p>

        {/* Stacked on a phone, one row on a desktop. */}
        <div className="mt-4 grid grid-cols-[12rem_minmax(0,1fr)] items-end gap-3 max-lg:grid-cols-1">
          {/* A div, not a label: it holds the button too, and a label may name one control. */}
          <div className="block text-sm">
            <span className="mb-1 block text-muted">1. Date</span>
            <div className="flex gap-2">
              <input
                type="date"
                aria-label="Date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className={INPUT_CLASS}
              />
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void findFolders()}
                disabled={date === "" || busy !== undefined}
              >
                {busy === "folders" ? "Finding…" : "Find"}
              </Button>
            </div>
          </div>

          <label className="block text-sm">
            <span className="mb-1 block text-muted">2. Folder</span>
            <select
              value={folderPath}
              onChange={(event) => setFolderPath(event.target.value)}
              disabled={folders === undefined || folders.length === 0 || busy !== undefined}
              className={INPUT_CLASS}
            >
              <option value="">
                {folders === undefined
                  ? "Find a date's folders first"
                  : folders.length === 0
                    ? "No folders for that date"
                    : "Choose a folder…"}
              </option>
              {folders?.map((folder) => (
                <option key={folder.relativePath} value={folder.relativePath}>
                  {folder.name} ({folder.photoCount})
                </option>
              ))}
            </select>
          </label>
        </div>

        {error !== undefined && (
          <p role="alert" className="mt-3 text-sm text-red-400">
            {error}
          </p>
        )}

        <div className="mt-4 max-lg:[&>*]:w-full">
          <Button onClick={() => void runTest()} disabled={folderPath === "" || busy !== undefined}>
            {busy === "test" ? "Running…" : "Run the suite"}
          </Button>
        </div>
      </CollapsibleCard>

      <BusyOverlay
        isBusy={busy === "test"}
        message="Scanning the folder and running the suite…"
        detail="Scanning every photo in the folder, then resizing a few of them many times over. Expect 30 to 60 seconds."
        progress="indeterminate"
      />

      {report !== undefined && (
        <Modal
          title="Server resize tests"
          size="lg"
          onClose={() => setReport(undefined)}
          footer={
            <>
              <Button variant="secondary" onClick={() => void copyReport()}>
                {isCopied ? "Copied" : "Copy"}
              </Button>
              <Button onClick={() => setReport(undefined)}>Close</Button>
            </>
          }
        >
          <pre className="max-h-[60vh] overflow-auto rounded-md border border-line bg-paper p-3 font-mono text-xs leading-5 whitespace-pre text-ink max-lg:text-[11px]">
            {report}
          </pre>
        </Modal>
      )}
    </>
  );
}

/** Semantic colours stay literal, per design.md's red/green exception. */
const STATUS_TEXT: Record<DependencyStatus | "idle" | "running", { label: string; className: string }> = {
  idle: { label: "Not run", className: "text-muted" },
  running: { label: "Running…", className: "text-brass" },
  pass: { label: "Pass", className: "text-emerald-400" },
  warn: { label: "Warning", className: "text-amber-400" },
  fail: { label: "Fail", className: "text-red-400" },
};

const STEP_MARK: Record<DependencyStatus, string> = { pass: "✓", warn: "!", fail: "✗" };

/** `12.3 ms` / `845 ms` / `3.72 s`. Display only; the lib formats the copied report itself. */
function formatDuration(ms: number): string {
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)} s`;
  if (ms >= 100) return `${Math.round(ms)} ms`;
  return `${ms.toFixed(1)} ms`;
}

/**
 * Experiment 2: do the fragile native/WASM dependencies still load and work here?
 *
 * One row per dependency with its own Test button, plus Test all. Each result shows
 * the steps it ran (timed) and the facts that explain a break -- the platform build
 * installed, the ABI, where the OCR model is read from. A failed or warning row opens
 * its details by itself. The same use-case is `npm run cli -- check-dependencies`.
 */
function DependencyTestCard({ dependencies }: { dependencies: DependencyCheckSummary[] }) {
  const [results, setResults] = useState<Record<string, DependencyCheckResult>>({});
  const [running, setRunning] = useState<string[]>([]);
  const [error, setError] = useState<string>();
  const [lastRun, setLastRun] = useState<{ report: DependencyReport; text: string }>();
  const [isCopied, setIsCopied] = useState(false);

  const isBusy = running.length > 0;

  async function run(ids: string[]) {
    setRunning(ids.length === 0 ? dependencies.map((dependency) => dependency.id) : ids);
    setError(undefined);
    try {
      const result = await runDependencyCheckAction(ids);
      if (!result.ok || result.report === undefined || result.text === undefined) {
        setError(result.error ?? "The checks didn't run.");
        return;
      }
      const report = result.report;
      setResults((previous) => {
        const next = { ...previous };
        for (const item of report.results) next[item.id] = item;
        return next;
      });
      setLastRun({ report, text: result.text });
      setIsCopied(false);
    } catch (thrown) {
      // A throw here means no result came back at all -- typically the server process
      // hit an uncaught error mid-check, which Next reports only as "An unexpected
      // response was received from the server". The steps' own DEBUG lines survive it.
      setError(
        `${messageOf(thrown, "The checks didn't run.")} No result came back from the server. ` +
          `With DEBUG on, Admin → System Messages → System Log (source "code-test/dependencies") ` +
          `shows the last step that started.`,
      );
    } finally {
      setRunning([]);
    }
  }

  async function copyReport() {
    if (lastRun === undefined) return;
    try {
      await navigator.clipboard.writeText(lastRun.text);
      setIsCopied(true);
    } catch {
      setIsCopied(false);
    }
  }

  const runtime = lastRun?.report.runtime;

  return (
    <>
      <CollapsibleCard title="Dependency test" defaultOpen>
        <p className="text-sm text-muted">
          Loads each fragile dependency the way the app does and gives it a small real job:
          a database round-trip, OCR of a built-in sample, an image resize, a canvas draw.
          It catches a binding built for the wrong Node, a build for the wrong platform, or
          a missing OCR model before a feature trips over it. Touches no app data.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-3 max-lg:[&>button]:flex-1">
          <Button onClick={() => void run([])} disabled={isBusy}>
            {isBusy && running.length > 1 ? "Testing all…" : "Test all"}
          </Button>
          <Button variant="secondary" onClick={() => void copyReport()} disabled={lastRun === undefined}>
            {isCopied ? "Copied" : "Copy report"}
          </Button>
        </div>

        {runtime !== undefined && (
          <p className="mt-3 font-mono text-xs break-words text-muted">
            Node {runtime.node} (ABI {runtime.abi}) · {runtime.platform}/{runtime.arch} · {runtime.hostname} ·
            RSS {runtime.rssMb} MB · last run {new Date(lastRun!.report.ranAt).toLocaleTimeString()}
          </p>
        )}

        {error !== undefined && (
          <p role="alert" className="mt-3 text-sm text-red-400">
            {error}
          </p>
        )}

        <ul className="mt-4 divide-y divide-line rounded-md border border-line">
          {dependencies.map((dependency) => (
            <DependencyRow
              key={dependency.id}
              dependency={dependency}
              result={results[dependency.id]}
              isRunning={running.includes(dependency.id)}
              isDisabled={isBusy}
              onTest={() => void run([dependency.id])}
            />
          ))}
        </ul>
      </CollapsibleCard>

      <BusyOverlay
        isBusy={isBusy}
        message={running.length > 1 ? "Testing every dependency…" : "Testing the dependency…"}
        detail="OCR loads its engine and model and reads a sample; expect a few seconds here, longer on the NAS."
        progress="indeterminate"
      />
    </>
  );
}


/** The check's one row for a source, as the Dependency test lists a dependency. */
function checkRowFor(source: CheckSourceId): DependencyCheckSummary {
  return {
    id: "r18dev",
    label: CHECK_SOURCE_INFO[source].label,
    purpose: "A source Tools → Video Library Preparation looks videos up on. Every step runs, even after a failure.",
  };
}

/**
 * Code Tester → source check (Min, 2026-12-23): why Video Library Preparation can't
 * reach a source from this server — r18.dev, or a fallback (libredmm, JavBus, Jav321).
 * One button walks DNS, TCP (IPv4 and IPv6 apart), TLS, the home page, the first page a
 * lookup asks, the tool's own lookup and the cover download, and ends with a diagnosis.
 * Its own card, never part of the Dependency test's "Test all", because it contacts an
 * outside site. Same use-case as `npm run cli -- check-r18 --source …`.
 *
 * Narrow: the source picker, ID box and buttons stack full width; the row is the
 * Dependency test's.
 */
function R18CheckCard() {
  const [videoId, setVideoId] = useState("");
  const [source, setSource] = useState<CheckSourceId>("r18dev");
  const [result, setResult] = useState<DependencyCheckResult>();
  const [lastRun, setLastRun] = useState<{ report: DependencyReport; text: string }>();
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string>();
  const [isCopied, setIsCopied] = useState(false);
  const info = CHECK_SOURCE_INFO[source];

  async function run() {
    setIsRunning(true);
    setError(undefined);
    try {
      const response = await runR18CheckAction(videoId, source);
      if (!response.ok || response.report === undefined || response.text === undefined) {
        setError(response.error ?? "The check didn't run.");
        return;
      }
      setResult(response.report.results[0]);
      setLastRun({ report: response.report, text: response.text });
      setIsCopied(false);
    } catch (thrown) {
      setError(`${messageOf(thrown, "The check didn't run.")} No result came back from the server.`);
    } finally {
      setIsRunning(false);
    }
  }

  async function copyReport() {
    if (lastRun === undefined) return;
    try {
      await navigator.clipboard.writeText(lastRun.text);
      setIsCopied(true);
    } catch {
      setIsCopied(false);
    }
  }

  return (
    <>
      <CollapsibleCard title="Video source check" defaultOpen>
        <p className="text-sm text-muted">
          Checks, from this server, every link Video Library Preparation needs to reach one of its
          sources: the name, a connection over IPv4 and over IPv6, the secure handshake, the home page,
          the first page a lookup asks, the tool&apos;s own lookup (with every request it makes) and the
          cover download. It ends with a diagnosis. Contacts only the source picked (and its image
          host); changes no data.
        </p>

        <div className="mt-4 flex items-end gap-3 max-lg:flex-col max-lg:items-stretch">
          <label className="block text-sm max-lg:w-full">
            <span className="mb-1 block font-medium text-ink">Source</span>
            <select
              value={source}
              onChange={(event) => {
                setSource(event.target.value as CheckSourceId);
                // A result for another source would be read as this one's.
                setResult(undefined);
                setLastRun(undefined);
              }}
              disabled={isRunning}
              className={`${INPUT_CLASS} w-40 max-lg:w-full`}
            >
              {CHECK_SOURCE_IDS.map((id) => (
                <option key={id} value={id}>
                  {CHECK_SOURCE_INFO[id].label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm max-lg:w-full">
            <span className="mb-1 block font-medium text-ink">Video ID to look up</span>
            <input
              value={videoId}
              onChange={(event) => setVideoId(event.target.value)}
              placeholder={DEFAULT_R18_CHECK_VIDEO_ID}
              maxLength={40}
              disabled={isRunning}
              className={`${INPUT_CLASS} w-48 font-mono max-lg:w-full`}
            />
          </label>
          <Button variant="secondary" onClick={() => void copyReport()} disabled={lastRun === undefined}>
            {isCopied ? "Copied" : "Copy report"}
          </Button>
        </div>
        <p className="mt-1 text-xs text-muted">
          Blank looks up {DEFAULT_R18_CHECK_VIDEO_ID}. Try the ID that failed in a run. Runs try the
          sources in this order: {CHECK_SOURCE_IDS.map((id) => CHECK_SOURCE_INFO[id].label).join(" → ")}.
        </p>

        {error !== undefined && (
          <p role="alert" className="mt-3 text-sm text-red-400">
            {error}
          </p>
        )}

        <ul className="mt-4 rounded-md border border-line">
          <DependencyRow
            dependency={checkRowFor(source)}
            result={result}
            isRunning={isRunning}
            isDisabled={isRunning}
            onTest={() => void run()}
            testLabel={`Check ${info.buttonLabel}`}
            runningLabel="Checking…"
          />
        </ul>
      </CollapsibleCard>

      <BusyOverlay
        isBusy={isRunning}
        message={`Checking ${info.label} from this server…`}
        detail="Each step has its own timeout (DNS and TCP 10 s, each request 30 s), so a broken link can take a minute or two to show."
        progress="indeterminate"
      />
    </>
  );
}

function DependencyRow({
  dependency,
  result,
  isRunning,
  isDisabled,
  onTest,
  testLabel = "Test",
  runningLabel = "Testing…",
}: {
  dependency: DependencyCheckSummary;
  result: DependencyCheckResult | undefined;
  isRunning: boolean;
  isDisabled: boolean;
  onTest: () => void;
  /** The button's words; the r18.dev card says "Check R18". */
  testLabel?: string;
  runningLabel?: string;
}) {
  const status = STATUS_TEXT[isRunning ? "running" : (result?.status ?? "idle")];

  return (
    <li className="p-3">
      {/* Name and summary beside the button on a desktop; stacked, button full-width, on a phone. */}
      <div className="flex items-start gap-3 max-lg:flex-col">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="font-medium text-ink">{dependency.label}</span>
            {result !== undefined && (
              <span className="font-mono text-xs text-muted">
                {result.version} · {formatDuration(result.totalMs)}
              </span>
            )}
            <span className={`text-sm font-semibold ${status.className}`}>{status.label}</span>
          </div>
          <p className="mt-0.5 text-xs text-muted">{dependency.purpose}</p>
          {result !== undefined && !isRunning && (
            <p className={`mt-1 text-sm break-words ${result.status === "pass" ? "text-ink" : status.className}`}>
              {result.summary}
            </p>
          )}
        </div>
        <div className="shrink-0 max-lg:w-full max-lg:[&>*]:w-full">
          <Button size="sm" variant="secondary" onClick={onTest} disabled={isDisabled}>
            {isRunning ? runningLabel : testLabel}
          </Button>
        </div>
      </div>

      {result !== undefined && !isRunning && (
        // Keyed on the run, so a new result re-applies "open when it needs looking at".
        <details key={`${result.status}-${result.totalMs}`} open={result.status !== "pass"} className="mt-2">
          <summary className="cursor-pointer text-xs text-muted select-none hover:text-ink">
            Details: {result.steps.length} steps, {result.facts.length} facts
          </summary>

          <div className="mt-2 grid grid-cols-2 gap-4 max-lg:grid-cols-1">
            <section>
              <h3 className="mb-1 text-xs font-semibold tracking-wide text-muted uppercase">Steps</h3>
              <ol className="space-y-1">
                {result.steps.map((step, index) => (
                  <li key={index} className="grid grid-cols-[1rem_minmax(0,1fr)_auto] gap-x-2 text-xs">
                    <span aria-hidden className={STATUS_TEXT[step.status].className}>
                      {STEP_MARK[step.status]}
                    </span>
                    <span className="min-w-0">
                      <span className="text-ink">{step.name}</span>
                      <span className="sr-only"> ({STATUS_TEXT[step.status].label})</span>
                      <span className={`block break-words ${step.status === "pass" ? "text-muted" : STATUS_TEXT[step.status].className}`}>
                        {step.detail}
                      </span>
                      {step.trace !== undefined && (
                        // The whole error: every message line, cause chain and stack.
                        <details className="mt-1">
                          <summary className="cursor-pointer text-muted select-none hover:text-ink">
                            Full error
                          </summary>
                          <pre className="mt-1 max-h-64 overflow-auto rounded border border-line bg-paper p-2 font-mono text-[11px] leading-4 whitespace-pre-wrap break-all text-ink">
                            {step.trace}
                          </pre>
                        </details>
                      )}
                    </span>
                    <span className="font-mono text-muted">{step.ms === undefined ? "" : formatDuration(step.ms)}</span>
                  </li>
                ))}
              </ol>
            </section>

            <section>
              <h3 className="mb-1 text-xs font-semibold tracking-wide text-muted uppercase">Facts</h3>
              <dl className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs">
                {result.facts.map((fact, index) => (
                  <div key={index} className="contents">
                    <dt className="text-muted">{fact.label}</dt>
                    <dd className="font-mono break-all text-ink">{fact.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </div>
        </details>
      )}
    </li>
  );
}

const VR_CHECK_MARK: Record<VrCheck["status"], { mark: string; className: string }> = {
  pass: { mark: "✓", className: STATUS_TEXT.pass.className },
  warn: { mark: "!", className: STATUS_TEXT.warn.className },
  fail: { mark: "✗", className: STATUS_TEXT.fail.className },
};

const EVENT_CLASS: Record<VrPlaybackEvent["status"], string> = {
  info: "text-ink",
  warn: STATUS_TEXT.warn.className,
  fail: STATUS_TEXT.fail.className,
};

function formatMegabytes(bytes: number): string {
  return bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(2)} GB` : `${Math.round(bytes / 1024 ** 2)} MB`;
}

/**
 * Experiment 3: can a VR .mp4 on the NAS be streamed and played in VR on this device?
 *
 * Browse to a folder (confined to the VR video folder set at Configuration -> Application), pick an .mp4. The server
 * reads its header and index -- codec, size, frame rate, VR metadata -- and this device's
 * browser is asked whether it can decode exactly that, which is what separates a 4K file
 * that plays from an 8K one that would show a black sphere. Play in VR then streams it
 * (HTTP Range) into a WebXR headset session, or a drag/tilt-to-look window without one,
 * and logs what happened: time to first frame, buffering, dropped frames.
 */
function VrVideoCard() {
  const [folder, setFolder] = useState("/");
  const [isBrowsing, setIsBrowsing] = useState(false);
  const [files, setFiles] = useState<VrVideoFile[]>();
  const [filePath, setFilePath] = useState("");
  const [formatId, setFormatId] = useState<VideoModeId>(DEFAULT_VR_VIDEO_FORMAT);
  const [formatSource, setFormatSource] = useState<"metadata" | "name" | "default">("default");
  const [facts, setFacts] = useState<Mp4Facts>();
  const [checks, setChecks] = useState<VrCheck[]>([]);
  const [busy, setBusy] = useState<"files" | "inspect" | undefined>();
  const [error, setError] = useState<string>();
  const [isPlaying, setIsPlaying] = useState(false);
  const [events, setEvents] = useState<VrPlaybackEvent[]>([]);
  const [summary, setSummary] = useState<VrPlaybackSummary>();
  const [isCopied, setIsCopied] = useState(false);

  async function loadFolder(path: string) {
    setBusy("files");
    setError(undefined);
    setFiles(undefined);
    resetFile("");
    try {
      const result = await browseVrVideoFolderAction(path);
      if (!result.ok || result.listing === undefined) {
        setError(result.error ?? "Couldn't read that folder.");
        return;
      }
      setFolder(result.listing.path);
      setFiles(result.files ?? []);
    } catch (thrown) {
      setError(messageOf(thrown, "Couldn't read that folder."));
    } finally {
      setBusy(undefined);
    }
  }

  function resetFile(path: string) {
    setFilePath(path);
    setFacts(undefined);
    setChecks([]);
    setEvents([]);
    setSummary(undefined);
  }

  async function chooseFile(path: string) {
    resetFile(path);
    setError(undefined);
    if (path === "") return;
    const file = files?.find((candidate) => candidate.path === path);
    setBusy("inspect");
    try {
      const result = await inspectVrVideoAction(path);
      if (!result.ok || result.facts === undefined) {
        setError(result.error ?? "Couldn't read that file.");
        return;
      }
      const inspected = result.facts;
      setFacts(inspected);
      if (result.metadataFormat !== undefined) {
        setFormatId(result.metadataFormat);
        setFormatSource("metadata");
      } else {
        setFormatId(file?.suggestedFormat ?? DEFAULT_VR_VIDEO_FORMAT);
        setFormatSource(file !== undefined && file.suggestedFormat !== DEFAULT_VR_VIDEO_FORMAT ? "name" : "default");
      }
      if (inspected.video !== undefined) {
        const caps = await readVrBrowserCapabilities({ ...inspected.video, bitrateMbps: inspected.bitrateMbps });
        setChecks(judgeVrPlayback(inspected, caps));
      } else {
        setChecks(judgeVrPlayback(inspected, { isSecureContext: window.isSecureContext, canPlayType: "" }));
      }
    } catch (thrown) {
      setError(messageOf(thrown, "Couldn't read that file."));
    } finally {
      setBusy(undefined);
    }
  }

  /** `VideoPlayer` is starting: clear the last run's log. */
  function onPlaybackStart() {
    setEvents([]);
    setSummary(undefined);
    setIsCopied(false);
    setIsPlaying(true);
  }

  async function copyReport() {
    const text = formatVrVideoReport({
      path: filePath,
      formatId,
      facts,
      checks,
      events,
      summary,
      userAgent: navigator.userAgent,
    });
    try {
      await navigator.clipboard.writeText(text);
      setIsCopied(true);
    } catch {
      setIsCopied(false);
    }
  }

  const selectedFile = files?.find((file) => file.path === filePath);

  return (
    <>
      <CollapsibleCard title="VR Video" defaultOpen>
        <p className="text-sm text-muted">
          Picks a VR .mp4 from the NAS&rsquo;s VR video folder and tries to play it in VR on
          this device. Before playing it reads the file&rsquo;s header (codec, resolution,
          frame rate, VR metadata) and asks this browser whether it can decode exactly
          that, so a 4K file and an 8K one get a straight answer. With a headset browser it
          opens a VR session; otherwise it plays full-window, drag or tilt to look around.
          Read-only.
        </p>

        {/* Folder and file side by side on a desktop; stacked on a phone. */}
        <div className="mt-4 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-end gap-3 max-lg:grid-cols-1">
          <div className="block text-sm">
            <span className="mb-1 block text-muted">1. Folder</span>
            <div className="flex gap-2">
              <input readOnly aria-label="Folder" value={folder} className={`${INPUT_CLASS} font-mono`} />
              <Button size="sm" variant="secondary" onClick={() => setIsBrowsing(true)} disabled={busy !== undefined}>
                Browse…
              </Button>
            </div>
          </div>

          <label className="block text-sm">
            <span className="mb-1 block text-muted">2. Video</span>
            <select
              value={filePath}
              onChange={(event) => void chooseFile(event.target.value)}
              disabled={files === undefined || files.length === 0 || busy !== undefined}
              className={INPUT_CLASS}
            >
              <option value="">
                {busy === "files"
                  ? "Reading the folder…"
                  : files === undefined
                    ? "Browse to a folder first"
                    : files.length === 0
                      ? "No .mp4 files in this folder"
                      : "Choose a video…"}
              </option>
              {files?.map((file) => (
                <option key={file.path} value={file.path}>
                  {file.name} ({formatMegabytes(file.bytes)})
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="mt-3 block max-w-md text-sm max-lg:max-w-none">
          <span className="mb-1 block text-muted">
            3. Mode{" "}
            {filePath !== "" && busy === undefined && (
              <span className="text-xs">
                ({formatSource === "metadata" ? "from the file's VR metadata" : formatSource === "name" ? "guessed from the name" : "the usual default"})
              </span>
            )}
          </span>
          <select
            value={formatId}
            onChange={(event) => setFormatId(event.target.value as VideoModeId)}
            disabled={busy !== undefined}
            className={INPUT_CLASS}
          >
            {VIDEO_MODES.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        {error !== undefined && (
          <p role="alert" className="mt-3 text-sm text-red-400">
            {error}
          </p>
        )}

        {busy === "inspect" && <p className="mt-3 text-sm text-muted">Reading the file&rsquo;s header…</p>}

        {facts !== undefined && busy === undefined && (
          <div className="mt-4 grid grid-cols-2 gap-4 max-lg:grid-cols-1">
            <section>
              <h3 className="mb-1 text-xs font-semibold tracking-wide text-muted uppercase">File</h3>
              <dl className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs">
                {describeMp4Facts(facts).map((row) => (
                  <div key={row.label} className="contents">
                    <dt className="text-muted">{row.label}</dt>
                    <dd className="font-mono break-all text-ink">{row.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
            <section>
              <h3 className="mb-1 text-xs font-semibold tracking-wide text-muted uppercase">On this device</h3>
              <ul className="space-y-1">
                {checks.map((check) => (
                  <li key={check.label} className="grid grid-cols-[1rem_minmax(0,1fr)] gap-x-2 text-xs">
                    <span aria-hidden className={VR_CHECK_MARK[check.status].className}>
                      {VR_CHECK_MARK[check.status].mark}
                    </span>
                    <span className="min-w-0">
                      <span className="text-ink">{check.label}</span>
                      <span className="sr-only"> ({check.status})</span>
                      <span className={`block break-words ${check.status === "pass" ? "text-muted" : VR_CHECK_MARK[check.status].className}`}>
                        {check.detail}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-3 max-lg:[&>*]:flex-1">
          <VideoPlayer
            file={selectedFile?.fullPath ?? ""}
            mode={formatId}
            disabled={selectedFile === undefined || busy !== undefined}
            onStart={onPlaybackStart}
            onEvent={(event) => setEvents((previous) => [...previous, event])}
            onFinished={(result) => {
              setSummary(result);
              setIsPlaying(false);
            }}
          />
          <Button
            variant="secondary"
            onClick={() => void copyReport()}
            disabled={facts === undefined}
          >
            {isCopied ? "Copied" : "Copy report"}
          </Button>
        </div>

        {(events.length > 0 || summary !== undefined) && !isPlaying && (
          <section className="mt-4">
            <h3 className="mb-1 text-xs font-semibold tracking-wide text-muted uppercase">Last playback</h3>
            {summary !== undefined && (
              <p className="mb-2 text-sm text-ink">
                {summary.mode === "headset" ? "In the headset" : "In the window"} ·{" "}
                {summary.timeToFirstFrameMs === undefined
                  ? "never played"
                  : `first frame after ${formatDuration(summary.timeToFirstFrameMs)}`}{" "}
                · watched {summary.watchedSeconds} s · buffered {summary.bufferingCount}×
                {summary.framesShown !== undefined && summary.framesDropped !== undefined && (
                  <> · {summary.framesDropped} of {summary.framesShown} frames dropped</>
                )}
              </p>
            )}
            <ol className="space-y-0.5 font-mono text-xs">
              {events.map((event, index) => (
                <li key={index} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-2">
                  <span className="text-right text-muted">{formatDuration(event.at)}</span>
                  <span className={`break-words ${EVENT_CLASS[event.status]}`}>{event.text}</span>
                </li>
              ))}
            </ol>
          </section>
        )}
      </CollapsibleCard>

      {isBrowsing && (
        <FolderBrowser
          startPath={folder}
          onBrowse={browseVrVideoFolderAction}
          onCancel={() => setIsBrowsing(false)}
          onPick={(picked) => {
            setIsBrowsing(false);
            void loadFolder(picked);
          }}
          hint="Inside the VR video folder set at Administration → Configuration → Application. Its .mp4 files are listed after you choose."
        />
      )}
    </>
  );
}
