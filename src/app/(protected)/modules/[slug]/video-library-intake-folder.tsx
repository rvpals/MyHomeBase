"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/button";
import { FolderBrowser } from "@/components/folder-browser";
import { VideoIntakePreviewSummary, type IntakePreviewSource } from "@/components/video-intake-preview-summary";
import { formatBytes } from "@/lib/system-info/format-bytes";
import { joinVideoPath, locateVideo, VIDEO_LIBRARY_ACCESS_SLUG, type VideoRoot } from "@/lib/video/roots";
import type { IntakeFolderSummary } from "@/lib/video-library/types";
import { folderLabelOf, parentFolderOf, queuedFolderPaths } from "@/lib/video-library/intake-queue";
import { browseIntakeSourceFoldersAction, inspectIntakeFolderAction } from "./video-library-actions";
import { addItemsToIntakeQueue, useIntakeQueue } from "./video-library-intake-queue-store";
import { videoLibraryNewFolderHref } from "./video-library-sections";

// Video Library → Intake → "Intake from a folder that contains meta data" (2026-12-07).
//
// Pick a folder anywhere on the NAS — a release folder such as
// `ABP-073 [Prestige] - some text description` holding its .mp4 part(s), `ABP-073.nfo`
// and `ABP-073.jpg` (else `fanart.jpg`) — see what was found in it, then File it, which opens the usual form
// filled from the folder (the rules are `prefillFromIntakeFolder` in lib). Filing moves
// the video file(s) and its .nfo (beside the video, named like it, 2026-12-07); fanart.jpg and everything else stay in the folder (Min's call).
//
// Route-local: it knows this module's actions and hrefs.
//
// The summary is the shared `VideoIntakePreviewSummary` (2026-12-17); its Video Preview
// plays only a folder inside the intake folder, the stream route's limit.
//
// The queue (2026-12-17): "Add to queue" beside File it, and "Queue several folders…",
// the browser with tick boxes. Both reopen the browser at the queued folder's parent.
//
// Narrow: the summary is a stacked list and the buttons wrap; the browser is a dialog.

/**
 * The folder's parts as full paths, when the stream route will serve them: only inside
 * the intake folder (`locateVideo`, the route's own rule). A folder elsewhere on the NAS
 * gets none, so the card says why instead of showing a player that 404s.
 */
function previewSourcesOf(summary: IntakeFolderSummary, intakeFolder: string): IntakePreviewSource[] {
  const roots: VideoRoot[] = [
    { id: "video-intake", path: intakeFolder, access: { kind: "module", slug: VIDEO_LIBRARY_ACCESS_SLUG } },
  ];
  return summary.mp4Files
    .map((file, index) => ({
      label: summary.mp4Files.length > 1 ? `Part ${index + 1} — ${file.fileName}` : file.fileName,
      path: joinVideoPath(summary.folder, file.fileName),
    }))
    .filter((source) => locateVideo(source.path, roots) !== undefined);
}

export function VideoLibraryIntakeFolder({
  startFolder,
  isLibraryConfigured,
  queueLimit,
}: {
  /** Where the browser opens first: the intake folder, as a sensible neighbourhood. */
  startFolder: string;
  isLibraryConfigured: boolean;
  /** Configuration → Intake → Queue limit. */
  queueLimit: number;
}) {
  const [isBrowsing, setIsBrowsing] = useState(false);
  // "Queue several folders…" (2026-12-17): the browser with tick boxes.
  const [isTicking, setIsTicking] = useState(false);
  // Where the next browse opens: after queueing, the parent of what was queued, so the
  // next release folder beside it is one click away.
  const [browseFrom, setBrowseFrom] = useState<string>();
  const [summary, setSummary] = useState<IntakeFolderSummary>();
  const [error, setError] = useState<string>();
  const [isPending, startTransition] = useTransition();
  const [queue] = useIntakeQueue();

  function queueSummary() {
    if (!summary) return;
    addItemsToIntakeQueue([{ kind: "folder", folder: summary.folder, label: folderLabelOf(summary.folder) }], queueLimit);
    setBrowseFrom(parentFolderOf(summary.folder));
    setSummary(undefined);
  }

  function queueTicked(paths: string[]) {
    setIsTicking(false);
    addItemsToIntakeQueue(
      paths.map((folder) => ({ kind: "folder" as const, folder, label: folderLabelOf(folder) })),
      queueLimit,
    );
    const last = paths[paths.length - 1];
    if (last) setBrowseFrom(parentFolderOf(last));
  }

  function inspect(folder: string) {
    setIsBrowsing(false);
    setError(undefined);
    startTransition(async () => {
      const result = await inspectIntakeFolderAction(folder);
      if (!result.ok || !result.summary) {
        setSummary(undefined);
        setError(result.error ?? "Could not read that folder.");
        return;
      }
      setSummary(result.summary);
    });
  }

  const canFile = isLibraryConfigured && summary !== undefined && summary.mp4Files.length > 0;

  return (
    <div className="flex flex-col gap-3">
      {/* The full rules and examples are in the Instruction card above (2026-12-10). */}
      <p className="text-sm text-muted">
        Pick a release folder on the NAS named like{" "}
        <code className="text-ink">ABP-073 [Prestige] - some text description</code>.
      </p>

      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" disabled={isPending} onClick={() => setIsBrowsing(true)}>
          {summary ? "Choose another folder…" : "Choose a folder…"}
        </Button>
        <Button variant="secondary" disabled={isPending} onClick={() => setIsTicking(true)}>
          Queue several folders…
        </Button>
        {summary && (
          <Button variant="secondary" disabled={isPending} onClick={() => inspect(summary.folder)}>
            Look again
          </Button>
        )}
      </div>

      {isPending && <p className="text-sm text-muted">Reading the folder…</p>}
      {error && (
        <p role="alert" className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
          {error}
        </p>
      )}

      {summary && !isPending && (
        <VideoIntakePreviewSummary
          heading={summary.folderName}
          rows={[
            { label: "Video ID", value: summary.videoCode || "— none found" },
            { label: "Title", value: summary.title || "— none in the folder name (the .nfo's is used)" },
            { label: ".nfo", value: summary.nfoFileName ?? "— not found (no description)" },
            {
              label: "Thumbnail",
              value: summary.thumbnailFileName ?? `— no ${summary.videoCode || "<ID>"}.jpg or fanart.jpg`,
            },
            {
              label: "Video files",
              value:
                summary.mp4Files.length === 0 ? (
                  "— no video file at the top of this folder"
                ) : (
                  <ul className="flex flex-col gap-0.5">
                    {summary.mp4Files.map((file, index) => (
                      <li key={file.fileName} className="break-all">
                        {summary.mp4Files.length > 1 && <span className="mr-1 text-muted">{index + 1}.</span>}
                        {file.fileName} <span className="text-muted">· {formatBytes(file.byteSize)}</span>
                      </li>
                    ))}
                  </ul>
                ),
            },
          ]}
          previewSources={previewSourcesOf(summary, startFolder)}
          previewUnavailableText={
            summary.mp4Files.length === 0
              ? "No video file at the top of this folder."
              : "Preview only plays folders inside the intake folder; this one is elsewhere on the NAS."
          }
        >
          <div className="flex flex-wrap items-center gap-2">
            {canFile ? (
              <Button variant="primary" href={videoLibraryNewFolderHref(summary.folder)}>
                File it
              </Button>
            ) : (
              <Button variant="primary" disabled>
                File it
              </Button>
            )}
            <Button variant="secondary" disabled={summary.mp4Files.length === 0} onClick={queueSummary}>
              Add to queue
            </Button>
            {!isLibraryConfigured && (
              <span className="text-xs text-muted">No library folder is set — see Configuration.</span>
            )}
          </div>
        </VideoIntakePreviewSummary>
      )}

      {isTicking && (
        <FolderBrowser
          multiple
          startPath={browseFrom ?? startFolder}
          onBrowse={browseIntakeSourceFoldersAction}
          onCancel={() => setIsTicking(false)}
          onPickMany={queueTicked}
          lockedPaths={queuedFolderPaths(queue)}
          pickManyLabel={(count) => `Add ${count} to queue`}
          hint="Open the folder that holds the release folders, then tick each release folder to queue."
        />
      )}

      {isBrowsing && (
        <FolderBrowser
          startPath={summary?.folder ?? browseFrom ?? startFolder}
          onBrowse={browseIntakeSourceFoldersAction}
          onCancel={() => setIsBrowsing(false)}
          onPick={inspect}
          hint="Open the release folder itself — the one holding the video file(s), the .nfo and the <ID>.jpg or fanart.jpg — then pick it."
        />
      )}
    </div>
  );
}
