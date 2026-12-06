"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { DataGrid, type DataGridColumn } from "@/components/data-grid";
import { Modal } from "@/components/modal";
import { notifyResult } from "@/components/toast-notify";
import { formatBytes } from "@/lib/system-info/format-bytes";
import type { RecycledVideo } from "@/lib/video-library/types";
import { PAGE_CONTAINER } from "../../page-container";
import { purgeVideosAction, restoreVideosAction } from "./video-library-actions";

// Video Library → Recycled Videos. A binned video's file never moved, so Restore only
// puts the entry back. "Delete for good" asks the same question the Home screen's
// delete does — also delete the files? — because only then do the .mp4 and its
// screenshots actually go.
//
// Narrow: the grid's compact list, with the selection actions above it as on desktop.

export function VideoLibraryRecycleView({ videos }: { videos: RecycledVideo[] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [notice, setNotice] = useState<string>();
  const [error, setError] = useState<string>();
  const [pendingPurge, setPendingPurge] = useState<{ rows: RecycledVideo[]; clearSelection: () => void }>();
  const [alsoDeleteFiles, setAlsoDeleteFiles] = useState(false);

  function restore(rows: RecycledVideo[], clearSelection: () => void) {
    setError(undefined);
    startTransition(async () => {
      const result = await restoreVideosAction(rows.map((row) => row.id));
      notifyResult(result, "Videos restored", "restore the videos");
      if (!result.ok) {
        setError(result.error ?? "Could not restore those videos.");
        return;
      }
      setNotice(result.message);
      clearSelection();
      router.refresh();
    });
  }

  function purge() {
    if (!pendingPurge) return;
    const { rows, clearSelection } = pendingPurge;
    setError(undefined);
    startTransition(async () => {
      const result = await purgeVideosAction(
        rows.map((row) => row.id),
        alsoDeleteFiles,
      );
      notifyResult(result, "Removed for good", "remove the videos");
      if (!result.ok) {
        setError(result.error ?? "Could not remove those videos.");
        return;
      }
      setPendingPurge(undefined);
      setNotice(result.message);
      clearSelection();
      router.refresh();
    });
  }

  const columns: DataGridColumn<RecycledVideo>[] = [
    {
      key: "title",
      compact: "title",
      header: "Title",
      value: (row) => row.title,
      searchValue: (row) => row.videoCode,
      render: (row) => (
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-ink">{row.title}</span>
          {row.videoCode !== "" && (
            <span className="rounded bg-brass-soft px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-brass-dark">
              {row.videoCode}
            </span>
          )}
          {row.isVr && (
            <span className="rounded bg-emerald-400/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-emerald-300">
              VR
            </span>
          )}
        </span>
      ),
    },
    {
      key: "file",
      compact: "meta",
      header: "File (still in place)",
      value: (row) => row.relativePaths.join(", "),
      render: (row) => (
        <span className="flex flex-col">
          {row.relativePaths.map((path) => (
            <code key={path} className="break-all text-xs text-muted">
              {path}
            </code>
          ))}
        </span>
      ),
    },
    {
      key: "size",
      compact: "detail",
      header: "Size",
      value: (row) => row.fileSizeBytes,
      render: (row) => <span className="tabular-nums text-muted">{formatBytes(row.fileSizeBytes)}</span>,
    },
    {
      key: "screenshots",
      compact: "detail",
      header: "Screenshots",
      value: (row) => row.screenshotCount,
      render: (row) => <span className="tabular-nums text-muted">{row.screenshotCount}</span>,
    },
    {
      key: "deleted",
      compact: "trailing",
      header: "Deleted",
      value: (row) => row.deletedAt,
      render: (row) => <span className="text-muted">{row.deletedAt.slice(0, 10)}</span>,
    },
  ];

  return (
    <div className={PAGE_CONTAINER}>
      <div className="flex flex-col gap-4">
        {error && !pendingPurge && (
          <p role="alert" className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
            {error}
          </p>
        )}
        {notice && <p className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-muted">{notice}</p>}

        <DataGrid
          compactLayout="list"
          columns={columns}
          rows={videos}
          getRowKey={(row) => row.id}
          storageKey="video-library-recycled"
          emptyMessage="The bin is empty."
          exportFileName="recycled-videos"
          enableSelection
          renderSelectionActions={(selectedRows, clearSelection) => (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" disabled={isPending} onClick={() => restore(selectedRows, clearSelection)}>
                Restore
              </Button>
              <Button
                variant="danger"
                disabled={isPending}
                onClick={() => {
                  setAlsoDeleteFiles(false);
                  setPendingPurge({ rows: selectedRows, clearSelection });
                }}
              >
                Delete for good
              </Button>
            </div>
          )}
        />
      </div>

      {pendingPurge && (
        <Modal
          title={`Remove ${pendingPurge.rows.length} ${pendingPurge.rows.length === 1 ? "video" : "videos"} for good?`}
          onClose={() => {
            if (!isPending) setPendingPurge(undefined);
          }}
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="secondary" disabled={isPending} onClick={() => setPendingPurge(undefined)}>
                Cancel
              </Button>
              <Button variant="danger" disabled={isPending} onClick={purge}>
                {isPending ? "Working…" : "Delete for good"}
              </Button>
            </div>
          }
        >
          <div className="flex flex-col gap-3 text-sm">
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={alsoDeleteFiles}
                disabled={isPending}
                onChange={(event) => setAlsoDeleteFiles(event.target.checked)}
                className="mt-0.5 size-4 accent-[var(--brass)]"
              />
              <span className="text-ink">
                Also delete the {pendingPurge.rows.length === 1 ? "file" : "files"}{" "}
                {pendingPurge.rows.length === 1 && pendingPurge.rows[0].relativePaths.length === 1 && (
                  <code className="break-all">{pendingPurge.rows[0].relativePaths[0]}</code>
                )}
              </span>
            </label>
            <p className="text-xs text-muted">
              {alsoDeleteFiles
                ? "The entries, their video files and screenshots are removed permanently. This cannot be undone."
                : "The entries are removed permanently; the video files stay in the library folder, catalogued by nothing."}
            </p>
            {error && (
              <p role="alert" className="rounded-md border border-line bg-paper px-3 py-2 text-ink">
                {error}
              </p>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
