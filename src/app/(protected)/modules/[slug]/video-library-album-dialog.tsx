"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { Modal } from "@/components/modal";
import { notifyResult } from "@/components/toast-notify";
import type { VideoAlbumSummary } from "@/lib/video-library/types";
import { addToAlbumAction, albumsContainingAction, removeFromAlbumAction, saveAlbumAction } from "./video-library-actions";

// "Add to album…" (migration 0196), shared by the Home screen (one video or a ticked
// selection) and Edit. Route-local: it knows this module's actions.
//
// - One video: each album is a checkbox showing whether the video is in it already;
//   ticking adds, unticking takes it out — saved at once.
// - Several: each album has Add, which appends every one not already in it.
// - Either way, "New album" creates one and adds straight away.
//
// Narrow: the dialog is the shared Modal, full-width on a phone.

const INPUT_CLASS =
  "rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";

export function VideoLibraryAlbumDialog({
  videoIds,
  subject,
  albums,
  onClose,
}: {
  videoIds: number[];
  /** What the dialog is about, for its title: a video's title, or "3 videos". */
  subject: string;
  albums: VideoAlbumSummary[];
  onClose: () => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [memberOf, setMemberOf] = useState<number[]>();
  const [newName, setNewName] = useState("");
  const [error, setError] = useState<string>();
  const single = videoIds.length === 1 ? videoIds[0] : undefined;

  // For one video, which albums hold it already — the ticks.
  useEffect(() => {
    if (single === undefined) return;
    let cancelled = false;
    void albumsContainingAction(single).then((result) => {
      if (cancelled) return;
      if (result.ok) setMemberOf(result.albumIds ?? []);
      else setError(result.error);
    });
    return () => {
      cancelled = true;
    };
  }, [single]);

  function run(work: () => Promise<{ ok: boolean; error?: string }>, success: string, after?: () => void) {
    setError(undefined);
    startTransition(async () => {
      const result = await work();
      notifyResult(result, success, "change the album");
      if (!result.ok) {
        setError(result.error ?? "Could not change the album.");
        return;
      }
      after?.();
      router.refresh();
    });
  }

  function toggle(albumId: number, isIn: boolean) {
    if (single === undefined) return;
    run(
      () => (isIn ? removeFromAlbumAction(albumId, [single]) : addToAlbumAction(albumId, [single])),
      isIn ? "Taken out of the album" : "Added to the album",
      () => setMemberOf((current) => (isIn ? (current ?? []).filter((id) => id !== albumId) : [...(current ?? []), albumId])),
    );
  }

  function createAndAdd() {
    run(
      async () => {
        const created = await saveAlbumAction({ name: newName });
        if (!created.ok || created.id === undefined) return created;
        const albumId = created.id;
        const added = await addToAlbumAction(albumId, videoIds);
        if (added.ok && single !== undefined) setMemberOf((current) => [...(current ?? []), albumId]);
        return added;
      },
      "Album created",
      () => setNewName(""),
    );
  }

  return (
    <Modal
      title={`Add to album — ${subject}`}
      onClose={() => {
        if (!isPending) onClose();
      }}
      footer={
        <div className="flex justify-end">
          <Button variant="secondary" disabled={isPending} onClick={onClose}>
            Done
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3 text-sm">
        {albums.length === 0 ? (
          <p className="text-muted">No albums yet — make the first one below.</p>
        ) : (
          <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto">
            {albums.map((album) => {
              const isIn = memberOf?.includes(album.id) ?? false;
              return (
                <li key={album.id} className="flex items-center justify-between gap-2 rounded-md border border-line bg-paper px-3 py-1.5">
                  {single !== undefined ? (
                    <label className="flex min-w-0 flex-1 items-center gap-2">
                      <input
                        type="checkbox"
                        className="size-4 accent-[var(--brass)]"
                        checked={isIn}
                        disabled={isPending || memberOf === undefined}
                        onChange={() => toggle(album.id, isIn)}
                      />
                      <span className="truncate text-ink">{album.name}</span>
                    </label>
                  ) : (
                    <span className="min-w-0 flex-1 truncate text-ink">{album.name}</span>
                  )}
                  <span className="shrink-0 text-xs text-muted">{album.videoCount}</span>
                  {single === undefined && (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={isPending}
                      onClick={() => run(() => addToAlbumAction(album.id, videoIds), `Added to “${album.name}”`)}
                    >
                      Add
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        <div className="flex gap-2 max-lg:flex-col">
          <input
            className={`${INPUT_CLASS} flex-1`}
            value={newName}
            placeholder="New album"
            onChange={(event) => setNewName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && newName.trim() !== "") createAndAdd();
            }}
          />
          <Button variant="primary" disabled={isPending || newName.trim() === ""} onClick={createAndAdd}>
            Create and add
          </Button>
        </div>

        {error && (
          <p role="alert" className="rounded-md border border-line bg-paper px-3 py-2 text-ink">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
