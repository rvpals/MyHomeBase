"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { notifyResult } from "@/components/toast-notify";
import { TreeIcon } from "@/components/tree-icons";
import { formatDuration } from "@/lib/video-library/schema";
import type { FavoriteVideo, ResumePoint } from "@/lib/video-library/types";
import { PAGE_CONTAINER } from "../../page-container";
import { setFavoriteAction, setFavoriteNoteAction } from "./video-library-actions";
import { VideoLibraryPlayButtons } from "./video-library-play-buttons";
import { VideoResumeBar, VideoResumeLabel } from "./video-library-resume";
import { videoLibraryEditHref } from "./video-library-sections";

// Video Library → Favorites (migration 0196): the household's favourite videos, newest
// first — Picture Gallery's Favorites, for videos. Each card has the thumbnail, Play,
// the note (why it was kept; saved when the box loses focus) and ♥ to take it off.
//
// Narrow: `card-grid` lets the browser choose the columns, so a phone gets one.

export function VideoLibraryFavoritesView({
  favorites,
  playPaths,
  resume,
}: {
  favorites: FavoriteVideo[];
  /** Each favourite's part paths, by video id. */
  playPaths: Record<number, string[]>;
  /** This reader's saved spots, by video id (migration 0201). */
  resume: Record<number, ResumePoint>;
}) {
  if (favorites.length === 0) {
    return (
      <div className={PAGE_CONTAINER}>
        <p className="rounded-md border border-dashed border-line px-3 py-6 text-center text-sm text-muted">
          No favourites yet. Press ♡ on a video on the Home screen to keep it here.
        </p>
      </div>
    );
  }
  return (
    <div className={PAGE_CONTAINER}>
      <ul className="card-grid gap-4">
        {favorites.map((entry) => (
          <FavoriteCard
            key={entry.video.id}
            entry={entry}
            playPaths={playPaths[entry.video.id] ?? []}
            resume={resume[entry.video.id]}
          />
        ))}
      </ul>
    </div>
  );
}

function FavoriteCard({
  entry,
  playPaths,
  resume,
}: {
  entry: FavoriteVideo;
  playPaths: string[];
  resume: ResumePoint | undefined;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [note, setNote] = useState(entry.note);
  const { video } = entry;

  function run(work: () => Promise<{ ok: boolean; error?: string }>, success: string, failure: string) {
    startTransition(async () => {
      const result = await work();
      notifyResult(result, success, failure);
      if (result.ok) router.refresh();
    });
  }

  return (
    <li className="card-embossed flex flex-col gap-2 overflow-hidden rounded-xl border border-line bg-paper-raised p-3">
      <div className="relative overflow-hidden rounded">
        {video.hasThumbnail ? (
          // eslint-disable-next-line @next/next/no-img-element -- a private, session-guarded route.
          <img
            src={`/api/video-library/${video.id}/thumbnail?v=${encodeURIComponent(video.updatedAt)}`}
            alt=""
            loading="lazy"
            className="aspect-video w-full rounded object-cover"
          />
        ) : (
          <div className="flex aspect-video w-full items-center justify-center rounded border border-dashed border-line text-xs text-muted">
            {video.isVr ? "VR" : "No thumbnail"}
          </div>
        )}
        {resume && <VideoResumeBar resume={resume} />}
      </div>
      <div className="flex items-start justify-between gap-2">
        <Link href={videoLibraryEditHref(video.id)} className="min-w-0 text-ink hover:text-brass">
          <span className="block truncate">{video.title}</span>
          <span className="block text-xs text-muted">
            {[video.videoCode, formatDuration(video.durationSeconds), video.isVr ? "VR" : ""].filter(Boolean).join(" · ")}
          </span>
        </Link>
        <Button
          size="sm"
          variant="secondary"
          disabled={isPending}
          ariaLabel={`Remove ${video.title} from Favorites`}
          title="Remove from Favorites"
          onClick={() => run(() => setFavoriteAction([video.id], false), "Removed from Favorites", "change the favourites")}
        >
          <TreeIcon name="heart-filled" className="h-4 w-4 text-brass-dark" />
        </Button>
      </div>
      {resume && <VideoResumeLabel resume={resume} />}
      <VideoLibraryPlayButtons video={video} playPaths={playPaths} resume={resume} className="self-start" />
      <input
        className="rounded-md border border-line bg-paper px-2 py-1 text-xs text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
        value={note}
        placeholder="Why this one? (optional)"
        aria-label={`Note on ${video.title}`}
        disabled={isPending}
        onChange={(event) => setNote(event.target.value)}
        onBlur={() => {
          if (note.trim() !== entry.note) run(() => setFavoriteNoteAction(video.id, note), "Note saved", "save the note");
        }}
      />
    </li>
  );
}
