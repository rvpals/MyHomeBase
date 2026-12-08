"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { CollapsibleCard } from "@/components/collapsible-card";
import { notifyResult } from "@/components/toast-notify";
import { useIsCompact } from "@/components/viewport-context";
import { VideoPlayer } from "@/components/video-player";
import type { VideoModeId } from "@/lib/video/formats";
import { formatDuration } from "@/lib/video-library/schema";
import type { ResumePoint, VideoAlbumSummary, VideoAlbumWithVideos } from "@/lib/video-library/types";
import { PAGE_CONTAINER } from "../../page-container";
import { deleteAlbumAction, removeFromAlbumAction, reorderAlbumAction, saveAlbumAction } from "./video-library-actions";
import { VideoLibraryPlayButtons } from "./video-library-play-buttons";
import { videoLibraryAlbumHref, videoLibraryEditHref, videoLibrarySectionHref } from "./video-library-sections";

// Video Library → Albums (migration 0196) — Picture Gallery's albums, for videos.
//
// - No `?album=`: every album as a tile (cover = the first video with a thumbnail),
//   plus "New album".
// - `?album=<id>`: that album — rename/describe, delete (never its videos), its videos
//   in the album's order with ↑ ↓ and "Take out", each with its Play buttons, and
//   "Play album" when every video shares one play mode (Min, 2026-12-05).
//
// Videos are added from the Home screen ("Add to album…") or from Edit.
//
// Narrow: tiles use `card-grid` (one column on a phone); the album's rows wrap.

const INPUT_CLASS =
  "rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";

export function VideoLibraryAlbumsView({
  albums,
  album,
  playPaths,
  playMode,
  resume,
}: {
  albums: VideoAlbumSummary[];
  /** The open album, when `?album=` names one. */
  album?: VideoAlbumWithVideos;
  /** Each of the open album's videos' part paths, by video id. */
  playPaths: Record<number, string[]>;
  /** The one mode the open album's videos share, or undefined when they differ. */
  playMode?: VideoModeId;
  /**
   * This reader's saved spots, by video id (migration 0201). For each video's own Play;
   * Play album runs back to back from the start, by decision (Min, 2026-12-07).
   */
  resume: Record<number, ResumePoint>;
}) {
  return (
    <div className={PAGE_CONTAINER}>
      {album ? (
        <AlbumDetail album={album} playPaths={playPaths} playMode={playMode} resume={resume} />
      ) : (
        <AlbumList albums={albums} />
      )}
    </div>
  );
}

function AlbumList({ albums }: { albums: VideoAlbumSummary[] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();

  function create() {
    setError(undefined);
    startTransition(async () => {
      const result = await saveAlbumAction({ name });
      notifyResult(result, "Album created", "create the album");
      if (!result.ok || result.id === undefined) {
        setError(result.error ?? "Could not create that album.");
        return;
      }
      setName("");
      router.push(videoLibraryAlbumHref(result.id));
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2 max-lg:flex-col">
        <input
          className={`${INPUT_CLASS} flex-1`}
          value={name}
          placeholder="New album"
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && name.trim() !== "") create();
          }}
        />
        <Button variant="primary" disabled={isPending || name.trim() === ""} onClick={create}>
          New album
        </Button>
      </div>
      {error && (
        <p role="alert" className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
          {error}
        </p>
      )}
      {albums.length === 0 ? (
        <p className="rounded-md border border-dashed border-line px-3 py-6 text-center text-sm text-muted">
          No albums yet. Make one here, then use “Add to album…” on the Home screen.
        </p>
      ) : (
        <ul className="card-grid gap-4">
          {albums.map((entry) => (
            <li key={entry.id}>
              <Link
                href={videoLibraryAlbumHref(entry.id)}
                className="card-embossed flex flex-col gap-2 overflow-hidden rounded-xl border border-line bg-paper-raised p-3 transition-colors hover:border-brass"
              >
                {entry.coverVideoId !== undefined ? (
                  // eslint-disable-next-line @next/next/no-img-element -- a private, session-guarded route.
                  <img
                    src={`/api/video-library/${entry.coverVideoId}/thumbnail?v=${encodeURIComponent(entry.coverUpdatedAt ?? "")}`}
                    alt=""
                    loading="lazy"
                    className="aspect-video w-full rounded object-cover"
                  />
                ) : (
                  <div className="flex aspect-video w-full items-center justify-center rounded border border-dashed border-line text-xs text-muted">
                    No cover yet
                  </div>
                )}
                <span className="truncate text-ink">{entry.name}</span>
                <span className="text-xs text-muted">
                  {entry.videoCount} {entry.videoCount === 1 ? "video" : "videos"}
                  {entry.description !== "" && ` · ${entry.description}`}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AlbumDetail({
  album,
  playPaths,
  playMode,
  resume,
}: {
  album: VideoAlbumWithVideos;
  playPaths: Record<number, string[]>;
  playMode?: VideoModeId;
  resume: Record<number, ResumePoint>;
}) {
  const router = useRouter();
  const isCompact = useIsCompact();
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState(album.name);
  const [description, setDescription] = useState(album.description);
  const [error, setError] = useState<string>();
  const ids = album.videos.map((video) => video.id);
  // "Play album": every part of every video, in album order — only when they share a mode.
  const allPaths = album.videos.flatMap((video) => playPaths[video.id] ?? []);
  const canPlayAlbum = playMode !== undefined && allPaths.length > 0 && !(playMode !== "flat" && isCompact);

  function run(work: () => Promise<{ ok: boolean; error?: string }>, success: string, failure: string, after?: () => void) {
    setError(undefined);
    startTransition(async () => {
      const result = await work();
      notifyResult(result, success, failure);
      if (!result.ok) {
        setError(result.error ?? `Could not ${failure}.`);
        return;
      }
      after?.();
      router.refresh();
    });
  }

  function move(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    const next = [...ids];
    [next[index], next[target]] = [next[target], next[index]];
    run(() => reorderAlbumAction(album.id, next), "Album reordered", "reorder the album");
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="secondary" href={videoLibrarySectionHref("albums")}>
          ← All albums
        </Button>
        {canPlayAlbum && (
          <VideoPlayer
            file={allPaths[0]}
            parts={allPaths}
            mode={playMode}
            label={`▶ Play album (${album.videos.length})`}
          />
        )}
      </div>
      {playMode === undefined && album.videos.length > 1 && (
        <p className="text-xs text-muted">
          These videos don&apos;t all play the same way (flat and VR, or different VR layouts), so the album can&apos;t
          play as one — play them one at a time below.
        </p>
      )}

      <CollapsibleCard title="Album details">
        <div className="flex flex-col gap-2">
          <input className={INPUT_CLASS} value={name} aria-label="Album name" onChange={(event) => setName(event.target.value)} />
          <textarea
            className={`${INPUT_CLASS} min-h-16`}
            value={description}
            placeholder="Description (optional)"
            aria-label="Album description"
            onChange={(event) => setDescription(event.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="primary"
              disabled={isPending || name.trim() === "" || (name === album.name && description === album.description)}
              onClick={() => run(() => saveAlbumAction({ id: album.id, name, description }), "Album saved", "save the album")}
            >
              Save
            </Button>
            <Button
              size="sm"
              variant="danger"
              disabled={isPending}
              onClick={() => {
                if (window.confirm(`Delete the album “${album.name}”?\n\nIts videos are not deleted — they stay in the library.`)) {
                  run(() => deleteAlbumAction(album.id), "Album deleted", "delete the album", () =>
                    router.push(videoLibrarySectionHref("albums")),
                  );
                }
              }}
            >
              Delete album
            </Button>
          </div>
        </div>
      </CollapsibleCard>

      {album.videos.length === 0 ? (
        <p className="rounded-md border border-dashed border-line px-3 py-6 text-center text-sm text-muted">
          This album is empty. Use “Add to album…” on the Home screen to put videos in it.
        </p>
      ) : (
        <ol className="flex flex-col gap-2">
          {album.videos.map((video, index) => (
            <li key={video.id} className="flex flex-wrap items-center gap-3 rounded-md border border-line bg-paper px-3 py-2">
              {video.hasThumbnail ? (
                // eslint-disable-next-line @next/next/no-img-element -- a private, session-guarded route.
                <img
                  src={`/api/video-library/${video.id}/thumbnail?v=${encodeURIComponent(video.updatedAt)}`}
                  alt=""
                  loading="lazy"
                  className="h-12 w-20 shrink-0 rounded object-cover"
                />
              ) : (
                <span className="flex h-12 w-20 shrink-0 items-center justify-center rounded border border-dashed border-line text-[10px] text-muted">
                  {video.isVr ? "VR" : "—"}
                </span>
              )}
              <Link href={videoLibraryEditHref(video.id)} className="min-w-0 flex-1 text-ink hover:text-brass">
                <span className="block truncate">
                  <span className="mr-1.5 text-muted">{index + 1}.</span>
                  {video.title}
                </span>
                <span className="block text-xs text-muted">
                  {[video.videoCode, formatDuration(video.durationSeconds), video.isVr ? "VR" : ""].filter(Boolean).join(" · ")}
                </span>
              </Link>
              <VideoLibraryPlayButtons video={video} playPaths={playPaths[video.id] ?? []} resume={resume[video.id]} />
              <span className="flex shrink-0 gap-1">
                <Button size="sm" variant="secondary" disabled={isPending || index === 0} ariaLabel={`Move ${video.title} up`} onClick={() => move(index, -1)}>
                  ↑
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={isPending || index === album.videos.length - 1}
                  ariaLabel={`Move ${video.title} down`}
                  onClick={() => move(index, 1)}
                >
                  ↓
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={isPending}
                  title="Take this video out of the album (the video stays in the library)"
                  onClick={() => run(() => removeFromAlbumAction(album.id, [video.id]), "Taken out of the album", "change the album")}
                >
                  Take out
                </Button>
              </span>
            </li>
          ))}
        </ol>
      )}

      {error && (
        <p role="alert" className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
          {error}
        </p>
      )}
    </div>
  );
}
