"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { CollapsibleCard } from "@/components/collapsible-card";
import { FolderBrowser } from "@/components/folder-browser";
import { notifyResult } from "@/components/toast-notify";
import { ToggleSwitch } from "@/components/toggle-switch";
import { PAGE_CONTAINER } from "../../page-container";
import {
  browseVideoFoldersAction,
  checkVideoFolderAction,
  saveVideoFolderAction,
  setVideoLibrarySwitchAction,
  setVideoIntakeQueueLimitAction,
  setVideoAutopilotPauseAction,
  setVideoFfmpegPathAction,
  testFfmpegAction,
} from "./video-library-actions";
import {
  DEFAULT_AUTOPILOT_PAUSE_SECONDS,
  DEFAULT_INTAKE_QUEUE_LIMIT,
  FFMPEG_PATH_MAX,
  MAX_AUTOPILOT_PAUSE_SECONDS,
  MAX_INTAKE_QUEUE_LIMIT,
  MIN_AUTOPILOT_PAUSE_SECONDS,
  MIN_INTAKE_QUEUE_LIMIT,
} from "@/lib/video-library/intake-queue";
import type { VideoLibrarySwitch } from "@/lib/video-library/settings";

// Video Library → Configuration: the two NAS folders, and the Playback card's "Resume
// video when playing again" switch. Admin-only (the actions check; this view only
// disables the controls). Each folder card is the Document Library's folder card
// — a path box, Browse (the server's own folders), Save, Check access, Revert.
//
// Narrow: the cards stack, and each path box's Browse button drops under it.

const INPUT_CLASS =
  "rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";

type FolderKind = "intakeFolder" | "libraryFolder";

export function VideoLibraryConfigurationView({
  intakeFolder,
  libraryFolder,
  resumePlayback,
  showBookmarkNote,
  eraseSourceFolder,
  autoEraseSourceFolder,
  checkDuplicateVideoId,
  previewAutoplay,
  intakeQueueLimit,
  autopilotPauseSeconds,
  ffmpegPath,
  canEdit,
}: {
  intakeFolder: string;
  libraryFolder: string;
  /** "Resume video when playing again". */
  resumePlayback: boolean;
  /** "Show note on bookmark when playing bookmarked video". */
  showBookmarkNote: boolean;
  /** "Erase source folder after intake". */
  eraseSourceFolder: boolean;
  /** "Automatic Delete source folder after intake is completed." */
  autoEraseSourceFolder: boolean;
  /** "Check for duplicate video ID before saving". */
  checkDuplicateVideoId: boolean;
  /** "Autoplay when preview video file". */
  previewAutoplay: boolean;
  /** How many videos the Intake queue holds at once. */
  intakeQueueLimit: number;
  /** Intake Autopilot's pause before each video is filed, in seconds. */
  autopilotPauseSeconds: number;
  /** The ffmpeg program for Autopilot on server; `""` = found automatically. */
  ffmpegPath: string;
  /** Whether this reader is an admin. The actions enforce it; this only hides. */
  canEdit: boolean;
}) {
  return (
    <div className={PAGE_CONTAINER}>
      <div className="flex flex-col gap-4">
        <FolderCard
          kind="intakeFolder"
          title="Intake folder (IN_TAKE_FOLDER)"
          stored={intakeFolder}
          canEdit={canEdit}
          placeholder="//NAS_DS223/MEDIA/INTAKE"
          explanation={
            <>
              Where new video files (.mp4, .m4v, .mov, .mkv, .webm, .avi) are dropped. The Intake screen lists the files at its <strong>top level</strong> —
              sub-folders are not looked into. Filing a video <strong>moves</strong> it out of here, so the server needs
              write access to this folder too.
            </>
          }
          browseHint="Pick the folder new videos are dropped into."
        />
        <FolderCard
          kind="libraryFolder"
          title="Library folder (VIDEO_LIBRARY_FOLDER)"
          stored={libraryFolder}
          canEdit={canEdit}
          placeholder="//NAS_DS223/MEDIA/VIDEO"
          explanation={
            <>
              Where filed videos live. Each is moved into a folder named after its video ID&apos;s prefix —{" "}
              <code className="text-ink">3DVR/3DVR-344.mp4</code> — or <code className="text-ink">MISC/</code> when it has
              no clear prefix. Screenshots go in <code className="text-ink">images/</code> here. Keep it on the same
              volume as the intake folder, so a move is instant whatever the file size.
            </>
          }
          browseHint="Pick the folder filed videos should be moved into."
        />
        <p className="text-xs text-muted">
          Changing a folder moves no file. Videos are recorded relative to the library folder, so pointing it at a copy
          keeps every video playable, and pointing it somewhere empty leaves them unplayable until the files are copied
          across. The two folders cannot be the same folder.
        </p>
        <IntakeCard
          eraseSourceFolder={eraseSourceFolder}
          autoEraseSourceFolder={autoEraseSourceFolder}
          checkDuplicateVideoId={checkDuplicateVideoId}
          intakeQueueLimit={intakeQueueLimit}
          autopilotPauseSeconds={autopilotPauseSeconds}
          ffmpegPath={ffmpegPath}
          canEdit={canEdit}
        />
        <PlaybackCard
          resumePlayback={resumePlayback}
          showBookmarkNote={showBookmarkNote}
          previewAutoplay={previewAutoplay}
          canEdit={canEdit}
        />
      </div>
    </div>
  );
}

/** Flips one of the module's switches, toasts the result and refreshes the page. */
function useSwitchChanger() {
  const router = useRouter();
  const [isBusy, setIsBusy] = useState(false);
  async function change(name: VideoLibrarySwitch, enabled: boolean, label: string) {
    setIsBusy(true);
    const result = await setVideoLibrarySwitchAction(name, enabled);
    setIsBusy(false);
    notifyResult(result, `${label}: ${enabled ? "on" : "off"}`, "change that setting");
    if (result.ok) router.refresh();
  }
  return { isBusy, change };
}

/**
 * The Intake settings, admins only: "Erase source folder after intake" (Min, 2026-12-15)
 * the queue limit (Min, 2026-12-17) and "Automatic Delete source folder after intake is
 * completed." (Min, 2026-12-21).
 */
function IntakeCard({
  eraseSourceFolder,
  autoEraseSourceFolder,
  checkDuplicateVideoId,
  intakeQueueLimit,
  autopilotPauseSeconds,
  ffmpegPath,
  canEdit,
}: {
  eraseSourceFolder: boolean;
  autoEraseSourceFolder: boolean;
  checkDuplicateVideoId: boolean;
  intakeQueueLimit: number;
  autopilotPauseSeconds: number;
  ffmpegPath: string;
  canEdit: boolean;
}) {
  const { isBusy, change } = useSwitchChanger();
  return (
    <CollapsibleCard title="Intake" defaultOpen>
      <div className="flex flex-col gap-4">
        <QueueLimitField stored={intakeQueueLimit} canEdit={canEdit} />
        <AutopilotPauseField stored={autopilotPauseSeconds} canEdit={canEdit} />
        <FfmpegPathField stored={ffmpegPath} canEdit={canEdit} />
        <ToggleSwitch
          checked={eraseSourceFolder}
          onChange={(enabled) => void change("eraseSourceFolder", enabled, "Erase source folder")}
          disabled={!canEdit || isBusy}
          label="Erase source folder after intake."
          description={
            <>
              For <strong>Intake from a folder that contains meta data</strong>. On, once a video is filed and saved, you
              are asked whether to <strong>erase the folder it came from</strong>, with every file and sub-folder still
              in it. Saying no leaves it as it is. Off, nothing is asked and nothing is erased. In a queue, it is asked
              once, when the queue starts, for every folder in it.
              {!canEdit && " Only an administrator can change this."}
            </>
          }
        />
        <ToggleSwitch
          checked={autoEraseSourceFolder}
          onChange={(enabled) => void change("autoEraseSourceFolder", enabled, "Automatic delete source folder")}
          disabled={!canEdit || isBusy}
          label="Automatic Delete source folder after intake is completed."
          description={
            <>
              On, the folder a video was filed from is <strong>erased with no prompt</strong>, with every file and
              sub-folder still in it — for a single folder intake and for every folder in a queue. It works on its own and
              skips the question above. Picked files are never erased.
              {!canEdit && " Only an administrator can change this."}
            </>
          }
        />
        <ToggleSwitch
          checked={checkDuplicateVideoId}
          onChange={(enabled) => void change("checkDuplicateVideoId", enabled, "Check for duplicate video ID")}
          disabled={!canEdit || isBusy}
          label="Check for duplicate video ID before saving."
          description={
            <>
              On, as soon as intake has read a video&apos;s ID, the New Video form checks whether{" "}
              <strong>another video already has that ID</strong>, and checks again when you change the ID by hand. If one
              does, it says so and offers to open the existing video in its own tab, so you don&apos;t fill in a form
              that Save would refuse. Autopilot runs don&apos;t stop to ask.
              {!canEdit && " Only an administrator can change this."}
            </>
          }
        />
      </div>
    </CollapsibleCard>
  );
}

/** "Queue limit": how many videos the Intake queue holds at once. Saved on its own button. */
function QueueLimitField({ stored, canEdit }: { stored: number; canEdit: boolean }) {
  return (
    <NumberSettingField
      id="video-intake-queue-limit"
      label="Queue limit"
      stored={stored}
      min={MIN_INTAKE_QUEUE_LIMIT}
      max={MAX_INTAKE_QUEUE_LIMIT}
      step={1}
      canEdit={canEdit}
      save={setVideoIntakeQueueLimitAction}
      successLabel="Queue limit"
      failure="change the queue limit"
      description={
        <>
          How many videos the Intake queue holds at once ({MIN_INTAKE_QUEUE_LIMIT}–{MAX_INTAKE_QUEUE_LIMIT}; {DEFAULT_INTAKE_QUEUE_LIMIT} when
          never set). Adding past it is refused with a note; a smaller limit leaves a longer queue already built as it is.
        </>
      }
    />
  );
}

/** "Autopilot pause": seconds Autopilot waits on each filled form before filing it (Min, 2026-12-22). */
function AutopilotPauseField({ stored, canEdit }: { stored: number; canEdit: boolean }) {
  return (
    <NumberSettingField
      id="video-intake-autopilot-pause"
      label="Autopilot pause (seconds)"
      stored={stored}
      min={MIN_AUTOPILOT_PAUSE_SECONDS}
      max={MAX_AUTOPILOT_PAUSE_SECONDS}
      step={0.5}
      canEdit={canEdit}
      save={setVideoAutopilotPauseAction}
      successLabel="Autopilot pause"
      failure="change the autopilot pause"
      description={
        <>
          How long <strong>Autopilot start</strong> waits on each filled-in form, so you can see it, before it files the video
          and opens the next ({MIN_AUTOPILOT_PAUSE_SECONDS}–{MAX_AUTOPILOT_PAUSE_SECONDS}; {DEFAULT_AUTOPILOT_PAUSE_SECONDS} when never
          set). Read when Autopilot starts.
        </>
      }
    />
  );
}

/**
 * "ffmpeg path" (Min, 2026-12-22): the program Autopilot on server grabs frames with.
 * Blank finds it (the SynoCommunity packages first). Test runs `ffmpeg -version` with what
 * is typed, saved or not.
 */
function FfmpegPathField({ stored, canEdit }: { stored: string; canEdit: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState(stored);
  const [isBusy, setIsBusy] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string }>();
  const isChanged = value.trim() !== stored;

  async function save() {
    setIsBusy(true);
    const result = await setVideoFfmpegPathAction(value.trim());
    setIsBusy(false);
    notifyResult(result, value.trim() === "" ? "ffmpeg path: found automatically" : "ffmpeg path saved", "change the ffmpeg path");
    if (result.ok) router.refresh();
  }

  async function test() {
    setIsBusy(true);
    setTestResult(undefined);
    const result = await testFfmpegAction(value.trim());
    setIsBusy(false);
    setTestResult(
      result.ok ? { ok: true, text: result.message ?? "ffmpeg answered." } : { ok: false, text: result.error ?? "ffmpeg could not be run." },
    );
  }

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor="video-ffmpeg-path" className="text-sm font-medium text-ink">
        ffmpeg path
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <input
          id="video-ffmpeg-path"
          type="text"
          value={value}
          maxLength={FFMPEG_PATH_MAX}
          placeholder="Blank: found automatically"
          disabled={!canEdit || isBusy}
          onChange={(event) => setValue(event.target.value)}
          className={`min-w-0 flex-1 ${INPUT_CLASS}`}
        />
        {canEdit && (
          <>
            <Button variant="secondary" size="sm" disabled={!isChanged || isBusy} onClick={() => void save()}>
              Save
            </Button>
            <Button variant="secondary" size="sm" disabled={isBusy} onClick={() => void test()}>
              Test
            </Button>
          </>
        )}
      </div>
      {testResult && (
        <p role="status" className={`text-xs break-all ${testResult.ok ? "text-ink" : "text-red-400"}`}>
          {testResult.ok ? "✓ " : "✗ "}
          {testResult.text}
        </p>
      )}
      <p className="text-xs text-muted">
        The program <strong>Autopilot on server</strong> grabs its screenshots and thumbnail with. Leave it blank to use the
        SynoCommunity package (ffmpeg 8, then 7), else <code>/usr/bin/ffmpeg</code>, else <code>ffmpeg</code> on the PATH —
        or type the full path, such as <code>/var/packages/ffmpeg7/target/bin/ffmpeg</code>.
        {!canEdit && " Only an administrator can change this."}
      </p>
    </div>
  );
}

/** One number setting with its own Save button, for the Intake card. */
function NumberSettingField({
  id,
  label,
  stored,
  min,
  max,
  step,
  canEdit,
  save: saveValue,
  successLabel,
  failure,
  description,
}: {
  id: string;
  label: string;
  stored: number;
  min: number;
  max: number;
  step: number;
  canEdit: boolean;
  save: (raw: string) => Promise<{ ok: boolean; error?: string }>;
  successLabel: string;
  failure: string;
  description: ReactNode;
}) {
  const router = useRouter();
  const [value, setValue] = useState(String(stored));
  const [isBusy, setIsBusy] = useState(false);
  const isChanged = value.trim() !== String(stored);

  async function save() {
    setIsBusy(true);
    const result = await saveValue(value.trim());
    setIsBusy(false);
    notifyResult(result, `${successLabel}: ${value.trim()}`, failure);
    if (result.ok) router.refresh();
  }

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={!canEdit || isBusy}
          onChange={(event) => setValue(event.target.value)}
          className={`w-28 ${INPUT_CLASS}`}
        />
        {canEdit && (
          <Button variant="secondary" size="sm" disabled={!isChanged || isBusy} onClick={() => void save()}>
            Save
          </Button>
        )}
      </div>
      <p className="text-xs text-muted">
        {description}
        {!canEdit && " Only an administrator can change this."}
      </p>
    </div>
  );
}

/**
 * The module's playback switches (migrations 0201 and 0203): "Resume video when playing
 * again" and "Show note on bookmark when playing bookmarked video". Household-wide,
 * admins only.
 */
function PlaybackCard({
  resumePlayback,
  showBookmarkNote,
  previewAutoplay,
  canEdit,
}: {
  resumePlayback: boolean;
  showBookmarkNote: boolean;
  previewAutoplay: boolean;
  canEdit: boolean;
}) {
  const { isBusy, change } = useSwitchChanger();

  const adminOnly = !canEdit && " Only an administrator can change this.";

  return (
    <CollapsibleCard title="Playback" defaultOpen>
      <div className="flex flex-col gap-4">
        <ToggleSwitch
          checked={resumePlayback}
          onChange={(enabled) => void change("resumePlayback", enabled, "Resume")}
          disabled={!canEdit || isBusy}
          label="Resume video when playing again"
          description={
            <>
              Remembers where each person stopped in each video. Pressing Play then asks <strong>Resume</strong> or{" "}
              <strong>Start over</strong>, and cards and rows show how far they got. Turned off, Play always starts from
              the beginning and nothing new is remembered; spots already saved are kept and come back when it is turned
              on again.
              {adminOnly}
            </>
          }
        />
        <ToggleSwitch
          checked={showBookmarkNote}
          onChange={(enabled) => void change("showBookmarkNote", enabled, "Bookmark note")}
          disabled={!canEdit || isBusy}
          label="Show note on bookmark when playing bookmarked video"
          description={
            <>
              Opening a bookmark plays from its moment either way. On, its note also shows over the picture for 5
              seconds, in a headset too.
              {adminOnly}
            </>
          }
        />
        <ToggleSwitch
          checked={previewAutoplay}
          onChange={(enabled) => void change("previewAutoplay", enabled, "Autoplay when preview")}
          disabled={!canEdit || isBusy}
          label="Autoplay when preview video file"
          description={
            <>
              The ▶ beside each file on Intake → Short videos opens it in a small player. On, it starts playing straight
              away; off, it waits for Play.
              {adminOnly}
            </>
          }
        />
      </div>
    </CollapsibleCard>
  );
}

function FolderCard({
  kind,
  title,
  stored,
  canEdit,
  placeholder,
  explanation,
  browseHint,
}: {
  kind: FolderKind;
  title: string;
  stored: string;
  canEdit: boolean;
  placeholder: string;
  explanation: ReactNode;
  browseHint: string;
}) {
  const router = useRouter();
  const [path, setPath] = useState(stored);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [isBrowsing, setIsBrowsing] = useState(false);
  const isDirty = path.trim() !== stored;

  async function save() {
    setIsBusy(true);
    setError(undefined);
    setNotice(undefined);
    const result = await saveVideoFolderAction(kind, path);
    setIsBusy(false);
    if (!result.ok) {
      setError(result.error ?? "Could not save that folder.");
      return;
    }
    setNotice(path.trim() === "" ? "The folder is cleared." : "Saved.");
    router.refresh();
  }

  async function check() {
    setIsBusy(true);
    setError(undefined);
    setNotice(undefined);
    const result = await checkVideoFolderAction(path);
    setIsBusy(false);
    if (result.ok) setNotice(result.message);
    else setError(result.error ?? "Could not check that folder.");
  }

  return (
    <CollapsibleCard title={title} defaultOpen>
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted">{explanation}</p>

        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium uppercase tracking-wide text-muted">Folder on the server</span>
          <div className="flex gap-2 max-lg:flex-col">
            <input
              className={`${INPUT_CLASS} flex-1`}
              value={path}
              placeholder={placeholder}
              disabled={!canEdit}
              onChange={(event) => setPath(event.target.value)}
            />
            <Button variant="secondary" disabled={isBusy || !canEdit} onClick={() => setIsBrowsing(true)}>
              Browse…
            </Button>
          </div>
        </label>

        <p className="text-xs text-muted">
          A path on the machine running MyHomeBase, not on your phone or laptop — so Browse lists the server&apos;s own
          folders.
        </p>

        {canEdit ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" disabled={isBusy || !isDirty} onClick={save}>
              {isBusy ? "Working…" : "Save folder"}
            </Button>
            <Button variant="secondary" disabled={isBusy} onClick={check}>
              Check access
            </Button>
            {isDirty && (
              <Button
                variant="secondary"
                disabled={isBusy}
                onClick={() => {
                  setPath(stored);
                  setError(undefined);
                  setNotice(undefined);
                }}
              >
                Revert
              </Button>
            )}
          </div>
        ) : (
          <p className="text-xs text-muted">Only an administrator can change this folder.</p>
        )}

        {notice && <p className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">{notice}</p>}
        {error && (
          <p role="alert" className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
            {error}
          </p>
        )}
      </div>

      {isBrowsing && (
        <FolderBrowser
          startPath={path}
          onBrowse={browseVideoFoldersAction}
          onCancel={() => setIsBrowsing(false)}
          onPick={(picked) => {
            setPath(picked);
            setIsBrowsing(false);
            setNotice(undefined);
            setError(undefined);
          }}
          hint={browseHint}
        />
      )}
    </CollapsibleCard>
  );
}
