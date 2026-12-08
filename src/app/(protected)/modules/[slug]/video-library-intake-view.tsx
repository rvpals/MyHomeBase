"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { DataGrid, type DataGridColumn } from "@/components/data-grid";
import { ViewModeSwitch, type ViewModeOption } from "@/components/view-mode-switch";
import { useIsCompact } from "@/components/viewport-context";
import { VideoPlayer } from "@/components/video-player";
import { VideoPlayHint } from "./video-library-play-hint";
import { formatBytes } from "@/lib/system-info/format-bytes";
import { guessVrFormatFromName, isPlayableVideoFileName } from "@/lib/video/formats";
import { fileNameLooksVr, siblingPartNames } from "@/lib/video-library/library-layout";
import type { IntakeFile } from "@/lib/video-library/types";
import { PAGE_CONTAINER } from "../../page-container";
import { VideoLibraryIntakeFolder } from "./video-library-intake-folder";
import { VideoLibraryIntakeUpload } from "./video-library-intake-upload";
import { videoLibraryNewHref } from "./video-library-sections";

// Video Library → Intake: the video files (.mp4, .m4v, .mov, .mkv, .webm, .avi) at the top of the intake folder, newest first.
//
// - "File it" opens the New Video form for that one file.
// - "File with its N other parts" appears on a file whose name shares a guessed video
//   code with others (`3DVR-344A.mp4`, `3DVR-344B.mp4`) and opens the form with all of
//   them, in name order, as one video's parts.
// - Tick any rows and "File selected as one video" does the same for a hand-picked set.
// - Preview plays a file where it sits. A VR file has no preview in the Compact layout —
//   the phone does not play VR (Min, 2026-12-05).
//
// Narrow: the grid's compact list layout — name and size on line one, date on line two,
// the buttons in the expansion; the selection bar works the same.

/**
 * Where new videos come from: the NAS intake folder as it stands, an upload from this
 * device into that same folder, or a metadata folder picked anywhere on the NAS
 * (2026-12-07). A `ViewModeSwitch`, not tabs: each is just a way to the same form.
 */
type IntakeSource = "nas" | "upload" | "folder";

const SOURCE_OPTIONS: readonly ViewModeOption<IntakeSource>[] = [
  { key: "nas", label: "NAS intake folder", hint: "The video files already in the intake folder" },
  { key: "upload", label: "Upload a file", hint: "Send a video from this device into the intake folder" },
  {
    key: "folder",
    label: "Intake from a folder that contains meta data",
    hint: "Pick a release folder on the NAS: its video file(s), <ID>.nfo and fanart.jpg fill the form",
  },
];

/** Natural name order, so `part2` comes before `part10`. */
function byName(left: string, right: string): number {
  return left.localeCompare(right, undefined, { numeric: true, sensitivity: "base" });
}

export function VideoLibraryIntakeView({
  files,
  previewPaths,
  intakeFolder,
  isLibraryConfigured,
  listError,
}: {
  files: IntakeFile[];
  /** Each file's full server path, for the preview player. */
  previewPaths: Record<string, string>;
  intakeFolder: string;
  isLibraryConfigured: boolean;
  /** Why the folder could not be listed, when it could not. */
  listError?: string;
}) {
  const router = useRouter();
  const isCompact = useIsCompact();
  const [source, setSource] = useState<IntakeSource>("nas");
  const [uploadedName, setUploadedName] = useState<string>();
  const allNames = files.map((file) => file.fileName);

  if (intakeFolder === "") {
    return (
      <div className={PAGE_CONTAINER}>
        <p className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
          No intake folder is set. An administrator can set one in Video Library → Configuration.
        </p>
      </div>
    );
  }

  /** A link to the form when filing is possible; a real disabled button when not (`Button` ignores `disabled` on a link). */
  function fileButton(names: string[], label: string) {
    return isLibraryConfigured ? (
      <Button size="sm" variant="primary" href={videoLibraryNewHref(names)}>
        {label}
      </Button>
    ) : (
      <Button size="sm" variant="primary" disabled>
        {label}
      </Button>
    );
  }

  const columns: DataGridColumn<IntakeFile>[] = [
    {
      key: "name",
      compact: "title",
      header: "File",
      value: (row) => row.fileName,
      render: (row) => {
        const siblings = siblingPartNames(row.fileName, allNames);
        const looksVr = fileNameLooksVr(row.fileName);
        return (
          <div className="flex flex-col gap-1">
            <span className="break-all text-ink">{row.fileName}</span>
            <div className="flex flex-wrap gap-2">
              {fileButton([row.fileName], "File it")}
              {siblings.length > 0 &&
                fileButton(
                  [row.fileName, ...siblings].sort(byName),
                  `File with its ${siblings.length} other part${siblings.length === 1 ? "" : "s"}`,
                )}
              {!isPlayableVideoFileName(row.fileName) ? null : looksVr && isCompact ? (
                <span className="self-center text-xs text-muted">VR — preview in Full mode</span>
              ) : (
                <VideoPlayer
                  file={previewPaths[row.fileName] ?? ""}
                  mode={looksVr ? guessVrFormatFromName(row.fileName) : "flat"}
                  label="Preview"
                />
              )}
              <VideoPlayHint fileName={row.fileName} />
            </div>
          </div>
        );
      },
      renderCompact: (row) => <span className="break-all">{row.fileName}</span>,
    },
    {
      key: "size",
      compact: "trailing",
      header: "Size",
      value: (row) => row.byteSize,
      render: (row) => <span className="tabular-nums text-muted">{formatBytes(row.byteSize)}</span>,
    },
    {
      key: "modified",
      compact: "meta",
      header: "Dropped",
      value: (row) => row.modifiedAt,
      render: (row) => <span className="text-muted">{row.modifiedAt.slice(0, 16).replace("T", " ")}</span>,
    },
  ];

  return (
    <div className={PAGE_CONTAINER}>
      <div className="flex flex-col gap-4">
        <ViewModeSwitch
          options={SOURCE_OPTIONS}
          value={source}
          onChange={setSource}
          label="Source"
          // Three options, one of them long: a dropdown on a phone rather than three
          // cramped segments (the desktop keeps the segmented row).
          compact="select"
        />

        {source === "folder" ? (
          <VideoLibraryIntakeFolder startFolder={intakeFolder} isLibraryConfigured={isLibraryConfigured} />
        ) : source === "upload" ? (
          <VideoLibraryIntakeUpload
            onUploaded={(fileName) => {
              setUploadedName(fileName);
              setSource("nas");
              router.refresh();
            }}
          />
        ) : (
          <>
            {uploadedName && (
              <p className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-muted">
                “{uploadedName}” was uploaded to the intake folder — file it from the list below.
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted">
                Watching <code className="break-all text-ink">{intakeFolder}</code> — top level only. Tick several files to
                file them as one video&apos;s parts.
              </p>
              <Button variant="secondary" onClick={() => router.refresh()}>
                Refresh
              </Button>
            </div>
    
            {!isLibraryConfigured && (
              <p className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
                No library folder is set, so nothing can be filed yet. An administrator can set one in Video Library →
                Configuration.
              </p>
            )}
            {listError && (
              <p role="alert" className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
                {listError}
              </p>
            )}
    
            <DataGrid
              compactLayout="list"
              columns={columns}
              rows={files}
              getRowKey={(row) => row.fileName}
              storageKey="video-library-intake"
              emptyMessage="The intake folder has no video files (.mp4, .m4v, .mov, .mkv, .webm, .avi) at its top level."
              exportFileName="video-intake"
              enableSelection
              renderSelectionActions={(selectedRows) =>
                fileButton(
                  selectedRows.map((row) => row.fileName).sort(byName),
                  selectedRows.length === 1 ? "File selected" : `File ${selectedRows.length} selected as one video`,
                )
              }
            />
          </>
        )}
      </div>
    </div>
  );
}
