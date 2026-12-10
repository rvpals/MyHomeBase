"use client";

import { useState } from "react";
import { Button } from "@/components/button";
import { ServerFileBrowser } from "@/components/server-file-browser";
import { formatBytes } from "@/lib/system-info/format-bytes";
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
// Narrow: the browser's rows are full width with large tap targets; File it wraps below.

export function VideoLibraryIntakePick({ isLibraryConfigured }: { isLibraryConfigured: boolean }) {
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
        <div className="flex flex-col gap-2 rounded-md border border-line bg-paper px-3 py-3 text-sm">
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 max-lg:grid-cols-1">
            <dt className="text-muted">{picked.length > 1 ? "Parts" : "Video file"}</dt>
            <dd className="text-ink">
              <ol className="flex flex-col gap-0.5">
                {picked.map((file, index) => (
                  <li key={file.fileName} className="break-all">
                    {picked.length > 1 && <span className="mr-1 text-muted">{index + 1}.</span>}
                    {file.fileName}
                  </li>
                ))}
              </ol>
            </dd>
            <dt className="text-muted">Video ID</dt>
            <dd className="text-ink">{first.videoCode || "— none in the file name"}</dd>
            <dt className="text-muted">.nfo</dt>
            <dd className="break-all text-ink">
              {first.nfoFileName ? `${first.nfoFileName} — moves beside the video` : "— not found (no .nfo lines)"}
            </dd>
            <dt className="text-muted">Thumbnail</dt>
            <dd className="break-all text-ink">
              {first.thumbnailFileName
                ? `${first.thumbnailFileName} — deleted once the video is saved`
                : "— not found (no thumbnail)"}
            </dd>
          </dl>
          {picked.length > 1 && (
            <p className="text-xs text-muted">The related files are the first part&apos;s.</p>
          )}
          <div className="mt-1 flex flex-wrap items-center gap-2">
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
        </div>
      )}
    </div>
  );
}
