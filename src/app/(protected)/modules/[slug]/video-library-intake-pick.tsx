"use client";

import { useState } from "react";
import { Button } from "@/components/button";
import { ServerFileBrowser } from "@/components/server-file-browser";
import { VideoIntakePreviewSummary } from "@/components/video-intake-preview-summary";
import { formatBytes } from "@/lib/system-info/format-bytes";
import { joinVideoPath } from "@/lib/video/roots";
import type { IntakeBrowseFile } from "@/lib/video-library/types";
import { browseIntakeFilesAction } from "./video-library-actions";
import { VideoLibraryIntakeInstructions } from "./video-library-intake-instructions";
import { addItemsToIntakeQueue } from "./video-library-intake-queue-store";
import { videoLibraryNewPickHref } from "./video-library-sections";

// Video Library → Intake → "Pick files on the NAS" (Min, 2026-12-10).
//
// Browse inside the intake folder (never out of it), filter, and tick files. Each file
// shows the `<ID>.nfo` and `<ID>.jpg` its ID finds (the rules are `findRelatedFiles` in
// lib). Filing moves the video(s) and the .nfo and deletes the .jpg
// (`fileVideoFromPickedFiles`).
//
// Two modes, like "Intake from a folder" (Min, 2026-12-20):
// - "Choose files for single entry": tick one video file — or several, as one video's
//   parts in tick order — then File it, which opens the usual form filled from them
//   (`prefillFromPickedFiles`). No queue.
// - "Queue several files": every ticked file is its own video, one queue entry apiece.
//
// Route-local: it knows this module's actions and hrefs.
//
// The summary is the shared `VideoIntakePreviewSummary` (2026-12-17); its Video Preview
// streams the ticked file(s) from the intake folder, which the stream route serves.
//
// Narrow: the mode buttons wrap; the browser's rows are full width with large tap targets;
// File it / Add to queue wrap below.

type PickMode = "single" | "queue";

export function VideoLibraryIntakePick({
  intakeFolder,
  isLibraryConfigured,
  queueLimit,
}: {
  /** The intake folder's full path: the browser's paths are relative to it. */
  intakeFolder: string;
  isLibraryConfigured: boolean;
  /** Configuration → Intake → Queue limit. */
  queueLimit: number;
}) {
  const [mode, setMode] = useState<PickMode>();
  const [folder, setFolder] = useState("");
  const [picked, setPicked] = useState<IntakeBrowseFile[]>([]);
  // Bumped after Add to queue, so the browser re-reads the folder with its ticks cleared.
  const [reloadKey, setReloadKey] = useState(0);

  function chooseMode(next: PickMode) {
    if (next === mode) return;
    // The browser remounts (its `key` is the mode) at the same folder, with no ticks.
    setPicked([]);
    setMode(next);
  }

  function queuePicked() {
    if (picked.length === 0) return;
    const added = addItemsToIntakeQueue(
      picked.map((file) => ({
        kind: "pick" as const,
        pickFolder: folder,
        fileNames: [file.fileName],
        label: file.videoCode || file.fileName,
      })),
      queueLimit,
    );
    if (added > 0) {
      setPicked([]);
      setReloadKey((key) => key + 1);
    }
  }

  const first = picked[0];
  const canFile = isLibraryConfigured && picked.length > 0;

  return (
    <div className="flex flex-col gap-3">
      <VideoLibraryIntakeInstructions source="pick" />

      <div className="flex flex-wrap gap-2">
        <Button variant={mode === "single" ? "primary" : "secondary"} onClick={() => chooseMode("single")}>
          Choose files for single entry
        </Button>
        <Button variant={mode === "queue" ? "primary" : "secondary"} onClick={() => chooseMode("queue")}>
          Queue several files
        </Button>
      </div>

      {mode && (
        <>
          <p className="text-xs text-muted">
            {mode === "single"
              ? "Tick the video file — or several only when they are the parts of one video, in order — then File it."
              : "Tick each video file to queue: every ticked file goes in as its own video."}
          </p>

          <ServerFileBrowser<IntakeBrowseFile>
            key={mode}
            startPath={folder}
            rootLabel="Intake folder"
            onBrowse={browseIntakeFilesAction}
            onSelectionChange={(path, files) => {
              setFolder(path);
              setPicked(files);
            }}
            emptyText="No video files and no sub-folders here."
            reloadKey={reloadKey}
            selectAll={mode === "queue"}
            numberTicks={mode === "single"}
            renderDetail={(file) => (
              <>
                {formatBytes(file.byteSize)} ·{" "}
                {file.videoCode === "" ? (
                  "no video ID in the name"
                ) : (
                  <>
                    {file.videoCode} · {file.nfoFileName ?? "no .nfo"} · {file.thumbnailFileName ?? "no .jpg"}
                  </>
                )}
              </>
            )}
          />
        </>
      )}

      {mode === "queue" && (
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" disabled={picked.length === 0} onClick={queuePicked}>
            {picked.length > 1 ? `Add ${picked.length} to queue` : "Add to queue"}
          </Button>
          {picked.length === 0 && <span className="text-xs text-muted">Tick one or more files.</span>}
        </div>
      )}

      {mode === "single" && first && (
        <VideoIntakePreviewSummary
          rows={[
            {
              label: picked.length > 1 ? "Parts" : "Video file",
              value: (
                <ol className="flex flex-col gap-0.5">
                  {picked.map((file, index) => (
                    <li key={file.fileName} className="break-all">
                      {picked.length > 1 && <span className="mr-1 text-muted">{index + 1}.</span>}
                      {file.fileName}
                    </li>
                  ))}
                </ol>
              ),
            },
            { label: "Video ID", value: first.videoCode || "— none in the file name" },
            {
              label: ".nfo",
              value: first.nfoFileName ? `${first.nfoFileName} — moves beside the video` : "— not found (no .nfo lines)",
            },
            {
              label: "Thumbnail",
              value: first.thumbnailFileName
                ? `${first.thumbnailFileName} — deleted once the video is saved`
                : "— not found (no thumbnail)",
            },
          ]}
          previewSources={picked.map((file, index) => ({
            label: picked.length > 1 ? `Part ${index + 1} — ${file.fileName}` : file.fileName,
            path: joinVideoPath(intakeFolder, folder === "" ? file.fileName : `${folder}/${file.fileName}`),
          }))}
        >
          {picked.length > 1 && (
            <p className="text-xs text-muted">The related files are the first part&apos;s.</p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {canFile ? (
              <Button
                variant="primary"
                href={videoLibraryNewPickHref(
                  folder,
                  picked.map((file) => file.fileName),
                )}
              >
                File it
              </Button>
            ) : (
              <Button variant="primary" disabled>
                File it
              </Button>
            )}
            {!isLibraryConfigured && <span className="text-xs text-muted">No library folder is set — see Configuration.</span>}
          </div>
        </VideoIntakePreviewSummary>
      )}
    </div>
  );
}
