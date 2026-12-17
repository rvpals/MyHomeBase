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
import { videoLibraryNewPickHref } from "./video-library-sections";

// Video Library → Intake → "Pick files on the NAS" (Min, 2026-12-10).
//
// Browse inside the intake folder (never out of it), filter, and tick one video file —
// or several, as one video's parts in tick order. Each file shows the `<ID>.nfo` and
// `<ID>.jpg` its ID finds (the rules are `findRelatedFiles` in lib). File it opens the
// usual form filled from them (`prefillFromPickedFiles`); filing moves the video(s) and
// the .nfo and deletes the .jpg (`fileVideoFromPickedFiles`).
//
// Route-local: it knows this module's actions and hrefs.
//
// The summary is the shared `VideoIntakePreviewSummary` (2026-12-17); its Video Preview
// streams the ticked file(s) from the intake folder, which the stream route serves.
//
// Narrow: the browser's rows are full width with large tap targets; File it wraps below.

export function VideoLibraryIntakePick({
  intakeFolder,
  isLibraryConfigured,
}: {
  /** The intake folder's full path: the browser's paths are relative to it. */
  intakeFolder: string;
  isLibraryConfigured: boolean;
}) {
  const [folder, setFolder] = useState("");
  const [picked, setPicked] = useState<IntakeBrowseFile[]>([]);

  const first = picked[0];
  const canFile = isLibraryConfigured && picked.length > 0;

  return (
    <div className="flex flex-col gap-3">
      <VideoLibraryIntakeInstructions source="pick" />

      <ServerFileBrowser<IntakeBrowseFile>
        startPath=""
        rootLabel="Intake folder"
        onBrowse={browseIntakeFilesAction}
        onSelectionChange={(path, files) => {
          setFolder(path);
          setPicked(files);
        }}
        emptyText="No video files and no sub-folders here."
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

      {first && (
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
