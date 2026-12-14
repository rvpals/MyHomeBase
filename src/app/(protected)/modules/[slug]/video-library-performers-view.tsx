"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import { Button } from "@/components/button";
import { CoverFlow } from "@/components/cover-flow";
import { StarRating } from "@/components/star-rating";
import { formatDuration } from "@/lib/video-library/schema";
import type { PerformerGallery } from "@/lib/video-library/performer-gallery";
import type { ResumePoint, Video, VideoActor, VideoScreenshot } from "@/lib/video-library/types";
import { headshotUrl } from "./video-library-actors-card";
import { VideoCover } from "./video-library-cover-flow";
import { VideoLibraryPlayButtons, type VideoPlayHandle } from "./video-library-play-buttons";
import { VideoResumeLabel } from "./video-library-resume";
import { videoLibraryEditHref, videoLibraryPerformerHref } from "./video-library-sections";

// Video Library → Performers (2026-12-14). Top: a flat, scrolling row of headshots, every
// actor A–Z. Picking one (`?actor=`) shows their videos in the shared CoverFlow below.
// Hovering a cover shows its details and screenshots under the flow; clicking the centre
// cover plays it, through the same Play press (and resume prompt) as the Play button.
//
// Headshots are stored at 400px on their longest edge (VIDEO_ACTOR_HEADSHOT_MAX_EDGE), so
// a tile is kept at or under that — a bigger one would upscale and blur (Min: "no fuzzy").
// No blurred backdrop, no reflection: a plain row of pictures, by decision.

/** Up to two initials, for a performer with no headshot. */
function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/);
  return words
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}

function videoCountText(count: number): string {
  return count === 1 ? "1 video" : `${count} videos`;
}

function PerformerRow({ performers, selected }: { performers: VideoActor[]; selected?: string }) {
  const [query, setQuery] = useState("");
  const rowRef = useRef<HTMLDivElement>(null);
  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return needle === "" ? performers : performers.filter((performer) => performer.name.toLowerCase().includes(needle));
  }, [performers, query]);

  // Bring the picked performer into view when the page opens on one.
  useEffect(() => {
    rowRef.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [selected]);

  function scrollByPage(direction: 1 | -1) {
    const row = rowRef.current;
    if (row) row.scrollBy({ left: direction * row.clientWidth * 0.85, behavior: "smooth" });
  }

  return (
    <section aria-label="Performers" className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Find a performer"
          aria-label="Find a performer"
          className="w-64 rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass max-lg:w-full"
        />
        <span className="text-xs text-muted tabular-nums">
          {shown.length} of {performers.length}
        </span>
        <div className="ml-auto flex gap-2 max-lg:hidden">
          <Button variant="secondary" size="sm" ariaLabel="Scroll performers left" onClick={() => scrollByPage(-1)}>
            ‹
          </Button>
          <Button variant="secondary" size="sm" ariaLabel="Scroll performers right" onClick={() => scrollByPage(1)}>
            ›
          </Button>
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="text-sm text-muted">No performer matches “{query.trim()}”.</p>
      ) : (
        <div ref={rowRef} className="flex snap-x gap-3 overflow-x-auto pb-2">
          {shown.map((performer) => {
            const isSelected = performer.name === selected;
            const url = headshotUrl(performer);
            return (
              <Link
                key={performer.name}
                href={videoLibraryPerformerHref(performer.name)}
                scroll={false}
                aria-current={isSelected || undefined}
                className={`group flex w-[200px] shrink-0 snap-start flex-col gap-1.5 rounded-lg p-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass max-lg:w-[150px] ${
                  isSelected ? "bg-brass-soft ring-2 ring-brass" : "hover:bg-paper"
                }`}
              >
                {/* 3:4, at most 200×267 CSS px: under the stored 400px edge, so never upscaled past 1.5×. */}
                <div className="aspect-[3/4] w-full overflow-hidden rounded-md border border-line bg-paper">
                  {url ? (
                    // eslint-disable-next-line @next/next/no-img-element -- a module-guarded route, not a static asset.
                    <img src={url} alt="" loading="lazy" className="h-full w-full object-cover" draggable={false} />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="flex h-full w-full items-center justify-center font-display text-4xl text-muted"
                    >
                      {initialsOf(performer.name)}
                    </span>
                  )}
                </div>
                <span className="truncate text-center text-sm font-semibold text-ink" title={performer.name}>
                  {performer.name}
                </span>
                <span className="text-center text-xs text-muted">{videoCountText(performer.videoCount)}</span>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}

/** Under the flow: the hovered (or centred) video's details, screenshots, Play and Edit. */
function VideoDetail({
  video,
  screenshots,
  playPaths,
  resume,
  isLibraryConfigured,
  playRef,
}: {
  video: Video;
  screenshots: VideoScreenshot[];
  playPaths: string[];
  resume?: ResumePoint;
  isLibraryConfigured: boolean;
  playRef: MutableRefObject<VideoPlayHandle | null>;
}) {
  const facts = [
    video.durationSeconds > 0 ? formatDuration(video.durationSeconds) : "",
    video.isVr ? "VR" : "",
    video.files.length > 1 ? `${video.files.length} parts` : "",
  ].filter((fact) => fact !== "");

  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <h3 className="font-display text-lg font-semibold text-ink">{video.title}</h3>
        {video.videoCode !== "" && (
          <span className="rounded bg-brass-soft px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-brass-dark">
            {video.videoCode}
          </span>
        )}
      </div>
      {video.personalRating > 0 && <StarRating value={video.personalRating} size="sm" label="Personal rating" />}
      {facts.length > 0 && <p className="text-xs text-muted tabular-nums">{facts.join(" · ")}</p>}
      {(video.categories.length > 0 || video.tags.length > 0) && (
        <p className="text-xs text-muted">{[...video.categories, ...video.tags].join(" · ")}</p>
      )}
      {video.actors.length > 1 && (
        <p className="text-xs text-muted">
          <span className="text-ink">With:</span> {video.actors.join(", ")}
        </p>
      )}
      {video.description !== "" && (
        <p className="line-clamp-2 text-sm text-muted" title={video.description}>
          {video.description}
        </p>
      )}
      {resume && <VideoResumeLabel resume={resume} />}

      {screenshots.length > 0 && (
        <div className="grid w-full grid-cols-3 gap-2 pt-1 max-lg:grid-cols-1">
          {screenshots.map((shot) => {
            const src = `/api/video-library/${video.id}/screenshots/${shot.id}`;
            return (
              <a key={shot.id} href={src} target="_blank" rel="noreferrer" title="Open full size">
                {/* eslint-disable-next-line @next/next/no-img-element -- a module-guarded route, not a static asset. */}
                <img
                  src={src}
                  alt={`Screenshot ${shot.sortOrder}`}
                  width={shot.width}
                  height={shot.height}
                  loading="lazy"
                  className="h-auto w-full rounded border border-line"
                />
              </a>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
        {isLibraryConfigured && (
          <VideoLibraryPlayButtons
            video={video}
            playPaths={playPaths}
            resume={resume}
            playRef={playRef}
          />
        )}
        <Link href={videoLibraryEditHref(video.id)} className="text-sm text-brass-dark underline-offset-2 hover:underline">
          Edit
        </Link>
      </div>
    </div>
  );
}

export function VideoLibraryPerformersView({
  performers,
  gallery,
  error,
  playPaths,
  resume,
  isLibraryConfigured,
}: {
  /** Every actor, A–Z. */
  performers: VideoActor[];
  /** The picked performer's videos and screenshots; absent until one is picked. */
  gallery?: PerformerGallery;
  /** Why `?actor=` could not be loaded (an unknown name). */
  error?: string;
  playPaths: Record<number, string[]>;
  resume: Record<number, ResumePoint>;
  isLibraryConfigured: boolean;
}) {
  /** The detail panel's Play press, for the centre cover's click. */
  const playRef = useRef<VideoPlayHandle | null>(null);

  if (performers.length === 0) {
    return (
      <p className="mt-4 text-sm text-muted">
        No performers yet. Name one on a video, or add one on Meta Data → Actors.
      </p>
    );
  }

  return (
    <div className="mt-4 flex flex-col gap-6">
      <PerformerRow performers={performers} selected={gallery?.performer.name} />

      {error && (
        <p role="alert" className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
          {error}
        </p>
      )}

      {!gallery && !error && <p className="text-sm text-muted">Pick a performer to see their videos.</p>}

      {gallery && (
        <section aria-label={`${gallery.performer.name}'s videos`} className="flex flex-col gap-3">
          <header className="text-center">
            <h2 className="font-display text-xl text-ink">{gallery.performer.name}</h2>
            {gallery.performer.description !== "" && (
              <p className="mx-auto max-w-2xl text-sm text-muted">{gallery.performer.description}</p>
            )}
          </header>
          {gallery.videos.length === 0 ? (
            <p className="text-center text-sm text-muted">No video names {gallery.performer.name} yet.</p>
          ) : (
            <CoverFlow
              // A fresh flow per performer, so it opens on their first video.
              key={gallery.performer.name}
              label={`${gallery.performer.name}'s videos`}
              items={gallery.videos}
              getKey={(video) => video.id}
              getLabel={(video) => video.title}
              captionFollowsHover
              onActivate={(video) => {
                // The panel below is this video's whenever the click lands on its cover;
                // the id check only guards a keyboard press while another cover is hovered.
                if (playRef.current?.videoId === video.id) playRef.current.play();
              }}
              renderCover={(video) => <VideoCover video={video} resume={resume[video.id]} />}
              renderCaption={(video) => (
                <VideoDetail
                  // Keyed: the play buttons hold per-video state (resume prompt, player).
                  key={video.id}
                  video={video}
                  screenshots={gallery.screenshots[video.id] ?? []}
                  playPaths={playPaths[video.id] ?? []}
                  resume={resume[video.id]}
                  isLibraryConfigured={isLibraryConfigured}
                  playRef={playRef}
                />
              )}
            />
          )}
        </section>
      )}
    </div>
  );
}
