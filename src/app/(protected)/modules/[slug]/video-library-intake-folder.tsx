"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/button";
import { FolderBrowser } from "@/components/folder-browser";
import { formatBytes } from "@/lib/system-info/format-bytes";
import type { IntakeFolderSummary } from "@/lib/video-library/types";
import { browseIntakeSourceFoldersAction, inspectIntakeFolderAction } from "./video-library-actions";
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
// Narrow: the summary is a stacked list and the buttons wrap; the browser is a dialog.

export function VideoLibraryIntakeFolder({
  startFolder,
  isLibraryConfigured,
}: {
  /** Where the browser opens first: the intake folder, as a sensible neighbourhood. */
  startFolder: string;
  isLibraryConfigured: boolean;
}) {
  const [isBrowsing, setIsBrowsing] = useState(false);
  const [summary, setSummary] = useState<IntakeFolderSummary>();
  const [error, setError] = useState<string>();
  const [isPending, startTransition] = useTransition();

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
      <p className="text-sm text-muted">
        Pick a folder on the NAS named like <code className="text-ink">ABP-073 [Prestige] - some text description</code>,
        holding the video file(s), an <code className="text-ink">ABP-073.nfo</code> and an{" "}
        <code className="text-ink">ABP-073.jpg</code> (or a <code className="text-ink">fanart.jpg</code>). The video ID
        and title come from the folder name, the description from the .nfo (title, tagline, plot, genre, actors as{" "}
        <code className="text-ink">key = value</code> lines), the tags from its genres, and the thumbnail from ABP-073.jpg —
        or fanart.jpg when there is none. The video files and the .nfo are moved (the .nfo renamed to match the video); the
        pictures and the rest stay in the folder.
      </p>

      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" disabled={isPending} onClick={() => setIsBrowsing(true)}>
          {summary ? "Choose another folder…" : "Choose a folder…"}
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
        <div className="flex flex-col gap-2 rounded-md border border-line bg-paper px-3 py-3 text-sm">
          <p className="break-all font-medium text-ink">{summary.folderName}</p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 max-lg:grid-cols-1">
            <dt className="text-muted">Video ID</dt>
            <dd className="text-ink">{summary.videoCode || "— none found"}</dd>
            <dt className="text-muted">Title</dt>
            <dd className="text-ink">{summary.title || "— none in the folder name (the .nfo's is used)"}</dd>
            <dt className="text-muted">.nfo</dt>
            <dd className="text-ink">{summary.nfoFileName ?? "— not found (no description)"}</dd>
            <dt className="text-muted">Thumbnail</dt>
            <dd className="text-ink">
              {summary.thumbnailFileName ?? `— no ${summary.videoCode || "<ID>"}.jpg or fanart.jpg`}
            </dd>
            <dt className="text-muted">Video files</dt>
            <dd className="text-ink">
              {summary.mp4Files.length === 0 ? (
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
              )}
            </dd>
          </dl>
          <div className="mt-1">
            {canFile ? (
              <Button variant="primary" href={videoLibraryNewFolderHref(summary.folder)}>
                File it
              </Button>
            ) : (
              <Button variant="primary" disabled>
                File it
              </Button>
            )}
            {!isLibraryConfigured && (
              <span className="ml-2 text-xs text-muted">No library folder is set — see Configuration.</span>
            )}
          </div>
        </div>
      )}

      {isBrowsing && (
        <FolderBrowser
          startPath={summary?.folder ?? startFolder}
          onBrowse={browseIntakeSourceFoldersAction}
          onCancel={() => setIsBrowsing(false)}
          onPick={inspect}
          hint="Open the release folder itself — the one holding the video file(s), the .nfo and the <ID>.jpg or fanart.jpg — then pick it."
        />
      )}
    </div>
  );
}
