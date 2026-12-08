"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/button";
import { DataGrid, type DataGridColumn } from "@/components/data-grid";
import { Modal } from "@/components/modal";
import { notifyResult } from "@/components/toast-notify";
import { useIsCompact } from "@/components/viewport-context";
import { BOOKMARK_NOTE_SECONDS } from "@/lib/video-library/bookmarks";
import { VIDEO_BOOKMARK_NOTE_MAX, formatDuration, parseDuration } from "@/lib/video-library/schema";
import type { VideoBookmarkEntry } from "@/lib/video-library/types";
import { deleteBookmarkAction, updateBookmarkAction } from "./video-library-actions";
import { isPlayableVideoFileName } from "@/lib/video/formats";
import { UnplayableNote, useVideoLibraryPlayback } from "./video-library-play-buttons";
import { videoLibraryEditHref } from "./video-library-sections";

// Bookmarks as a grid (migration 0203): the note, the video (when the list spans videos),
// the file, the time, and Open / Edit / Delete. One component for the Edit screen's
// Bookmarks tab, the Video Tree's picked-video panel and the Bookmarks section, so the
// three can't drift. Route-local: it knows this module's entries and actions.
//
// Open plays from the bookmark's part and time, skipping the resume prompt, and shows
// the note for BOOKMARK_NOTE_SECONDS while the module's "Show note on bookmark…" is on.
//
// Narrow: `compactLayout="list"` — a two-line row per bookmark, note as the title.

/** "Part 2 · 42:10", or just the time for a one-part video. */
export function bookmarkMoment(entry: VideoBookmarkEntry): string {
  const time = formatDuration(entry.bookmark.positionSeconds);
  return entry.video.files.length > 1 ? `Part ${entry.partIndex + 1} · ${time}` : time;
}

export function VideoBookmarkList({
  entries,
  playPaths,
  showNote,
  showVideo = false,
  emptyMessage = "No bookmarks yet. Use 🔖 in the player to add one.",
}: {
  entries: VideoBookmarkEntry[];
  /** Each video's part paths, by video id. Empty when no library folder is set. */
  playPaths: Record<number, string[]>;
  /** The module's "Show note on bookmark when playing bookmarked video". */
  showNote: boolean;
  /** Add the Video column — on the Bookmarks section, where the list spans videos. */
  showVideo?: boolean;
  emptyMessage?: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [editing, setEditing] = useState<VideoBookmarkEntry>();
  const [deleting, setDeleting] = useState<VideoBookmarkEntry>();

  function confirmDelete() {
    if (deleting === undefined) return;
    const id = deleting.bookmark.id;
    startTransition(async () => {
      const result = await deleteBookmarkAction(id);
      notifyResult(result, "Bookmark deleted", "delete the bookmark");
      if (result.ok) {
        setDeleting(undefined);
        router.refresh();
      }
    });
  }

  const columns: DataGridColumn<VideoBookmarkEntry>[] = [
    {
      key: "note",
      compact: "title",
      header: "Note",
      value: (entry) => entry.bookmark.note,
      renderCompact: (entry) => entry.bookmark.note || "(no note)",
      render: (entry) =>
        entry.bookmark.note === "" ? (
          <span className="text-muted">(no note)</span>
        ) : (
          <span className="whitespace-pre-wrap text-ink">{entry.bookmark.note}</span>
        ),
    },
    ...(showVideo
      ? [
          {
            key: "video",
            compact: "meta" as const,
            header: "Video",
            value: (entry: VideoBookmarkEntry) => entry.video.title,
            searchValue: (entry: VideoBookmarkEntry) => entry.video.videoCode,
            render: (entry: VideoBookmarkEntry) => (
              <Link href={videoLibraryEditHref(entry.video.id)} className="text-ink hover:text-brass">
                {entry.video.title}
                {entry.video.videoCode !== "" && <span className="ml-1.5 text-xs text-muted">{entry.video.videoCode}</span>}
              </Link>
            ),
          },
        ]
      : []),
    {
      key: "file",
      compact: "meta",
      header: "File",
      value: (entry) => entry.fileName,
      render: (entry) => <span className="break-all text-xs text-muted">{entry.fileName}</span>,
    },
    {
      key: "time",
      compact: "trailing",
      header: "Time",
      // Part first, then the time, so sorting by Time is play order.
      value: (entry) => entry.partIndex * 1e7 + entry.bookmark.positionSeconds,
      render: (entry) => <span className="tabular-nums text-ink">{bookmarkMoment(entry)}</span>,
    },
    {
      key: "actions",
      header: "",
      sortable: false,
      render: (entry) => (
        <span className="flex flex-wrap justify-end gap-1.5">
          <BookmarkOpenButton entry={entry} playPaths={playPaths[entry.video.id] ?? []} showNote={showNote} />
          <Button size="sm" variant="secondary" disabled={isPending} onClick={() => setEditing(entry)}>
            Edit
          </Button>
          <Button size="sm" variant="secondary" disabled={isPending} onClick={() => setDeleting(entry)}>
            Delete
          </Button>
        </span>
      ),
    },
  ];

  return (
    <>
      <DataGrid
        compactLayout="list"
        columns={columns}
        rows={entries}
        getRowKey={(entry) => entry.bookmark.id}
        emptyMessage={emptyMessage}
      />

      {editing !== undefined && <BookmarkEditDialog entry={editing} onClose={() => setEditing(undefined)} />}

      {deleting !== undefined && (
        <Modal
          title="Delete this bookmark?"
          description={`${bookmarkMoment(deleting)} in “${deleting.video.title}”${
            deleting.bookmark.note ? ` — ${deleting.bookmark.note}` : ""
          }`}
          onClose={() => {
            if (!isPending) setDeleting(undefined);
          }}
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="secondary" disabled={isPending} onClick={() => setDeleting(undefined)}>
                Cancel
              </Button>
              <Button disabled={isPending} onClick={confirmDelete}>
                Delete
              </Button>
            </div>
          }
        >
          <p className="text-sm text-muted">The video and its file are not touched.</p>
        </Modal>
      )}
    </>
  );
}

/**
 * Open: plays the bookmark's part from its time, with its note shown for a few seconds.
 * Synchronous in the click, as every Play here must be (the headset needs the gesture).
 */
function BookmarkOpenButton({
  entry,
  playPaths,
  showNote,
}: {
  entry: VideoBookmarkEntry;
  playPaths: string[];
  showNote: boolean;
}) {
  const isCompact = useIsCompact();
  const { playback } = useVideoLibraryPlayback({ video: entry.video, playPaths });
  const path = playPaths[entry.partIndex];
  // The same phone rule as the play buttons: a phone browser cannot do VR justice.
  const isBlocked = path === undefined || (entry.video.isVr && isCompact);

  // A bookmark on an AVI (one added from the CLI) can't open: no browser plays the file.
  if (path !== undefined && !isPlayableVideoFileName(path)) return <UnplayableNote fileName={path} />;

  function open() {
    if (path === undefined) return;
    const note = entry.bookmark.note;
    playback.play(
      path,
      entry.bookmark.positionSeconds,
      showNote && note !== "" ? { text: note, seconds: BOOKMARK_NOTE_SECONDS } : undefined,
    );
  }

  return (
    <>
      <Button
        size="sm"
        onClick={open}
        disabled={isBlocked || playback.isPlaying}
        title={entry.video.isVr && isCompact ? "VR videos play in the Full layout, or in a headset." : undefined}
      >
        ▶ Open
      </Button>
      {playback.player}
    </>
  );
}

/** Edit: the note and the time (typed the way it reads: 42:10, 1:02:05 or seconds). */
function BookmarkEditDialog({ entry, onClose }: { entry: VideoBookmarkEntry; onClose: () => void }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [note, setNote] = useState(entry.bookmark.note);
  // `formatDuration` draws 0 as "—", which is no time to edit.
  const [time, setTime] = useState(
    entry.bookmark.positionSeconds > 0 ? formatDuration(entry.bookmark.positionSeconds) : "0",
  );
  const seconds = time.trim() === "0" ? 0 : parseDuration(time);
  const timeError = seconds === undefined ? "Use 42:10, 1:02:05 or a number of seconds." : undefined;

  function save() {
    if (seconds === undefined) return;
    startTransition(async () => {
      const result = await updateBookmarkAction({ id: entry.bookmark.id, note, positionSeconds: seconds });
      notifyResult(result, "Bookmark saved", "save the bookmark");
      if (result.ok) {
        onClose();
        router.refresh();
      }
    });
  }

  return (
    <Modal
      title="Edit bookmark"
      description={`“${entry.video.title}”${entry.video.files.length > 1 ? `, part ${entry.partIndex + 1}` : ""}`}
      onClose={() => {
        if (!isPending) onClose();
      }}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" disabled={isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={isPending || timeError !== undefined} onClick={save}>
            Save
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium uppercase tracking-wide text-muted">Time</span>
          <input
            className="w-40 rounded-md border border-line bg-paper px-3 py-1.5 text-sm tabular-nums text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
            value={time}
            onChange={(event) => setTime(event.target.value)}
          />
          {timeError && <span className="text-xs text-muted">{timeError}</span>}
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium uppercase tracking-wide text-muted">Note</span>
          <textarea
            className="min-h-24 rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
            value={note}
            maxLength={VIDEO_BOOKMARK_NOTE_MAX}
            onChange={(event) => setNote(event.target.value)}
          />
        </label>
      </div>
    </Modal>
  );
}
