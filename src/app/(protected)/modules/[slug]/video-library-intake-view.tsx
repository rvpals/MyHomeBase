"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { DataGrid, type DataGridColumn } from "@/components/data-grid";
import { VideoPlayer } from "@/components/video-player";
import { formatBytes } from "@/lib/system-info/format-bytes";
import { guessVrFormatFromName } from "@/lib/video/formats";
import { fileNameLooksVr } from "@/lib/video-library/library-layout";
import type { IntakeFile } from "@/lib/video-library/types";
import { PAGE_CONTAINER } from "../../page-container";
import { videoLibraryNewHref } from "./video-library-sections";

// Video Library → Intake: the .mp4 files at the top of the intake folder, newest first.
// "File it" opens the New Video form for that file; Preview plays it where it sits, so
// a reader can see what an unnamed drop is before cataloguing it.
//
// Narrow: the grid's compact list layout — name and size on line one, date on line two,
// the two buttons in the expansion.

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

  if (intakeFolder === "") {
    return (
      <div className={PAGE_CONTAINER}>
        <p className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
          No intake folder is set. An administrator can set one in Video Library → Configuration.
        </p>
      </div>
    );
  }

  const columns: DataGridColumn<IntakeFile>[] = [
    {
      key: "name",
      compact: "title",
      header: "File",
      value: (row) => row.fileName,
      render: (row) => (
        <div className="flex flex-col gap-1">
          <span className="break-all text-ink">{row.fileName}</span>
          <div className="flex flex-wrap gap-2">
            {/* `Button` ignores `disabled` on a link, so an unfileable row gets a real button. */}
            {isLibraryConfigured ? (
              <Button size="sm" variant="primary" href={videoLibraryNewHref(row.fileName)}>
                File it
              </Button>
            ) : (
              <Button size="sm" variant="primary" disabled>
                File it
              </Button>
            )}
            <VideoPlayer
              file={previewPaths[row.fileName] ?? ""}
              mode={fileNameLooksVr(row.fileName) ? guessVrFormatFromName(row.fileName) : "flat"}
              label="Preview"
            />
          </div>
        </div>
      ),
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
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">
            Watching <code className="break-all text-ink">{intakeFolder}</code> — top level only.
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
          emptyMessage="The intake folder has no .mp4 files at its top level."
          exportFileName="video-intake"
        />
      </div>
    </div>
  );
}
