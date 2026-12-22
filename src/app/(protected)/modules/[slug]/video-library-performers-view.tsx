"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import { CoverFlow } from "@/components/cover-flow";
import { StarRating } from "@/components/star-rating";
import { ToggleSwitch } from "@/components/toggle-switch";
import { TreeIcon } from "@/components/tree-icons";
import { formatDuration } from "@/lib/video-library/schema";
import type { PerformerGallery } from "@/lib/video-library/performer-gallery";
import type { ResumePoint, Video, VideoActor, VideoScreenshot } from "@/lib/video-library/types";
import { Button } from "@/components/button";
import { ActorFavoriteButton, EditActorDialog, headshotUrl } from "./video-library-actors-card";
import { VideoCover } from "./video-library-cover-flow";
import { VideoLibraryPlayButtons, type VideoPlayHandle } from "./video-library-play-buttons";
import { VideoResumeLabel } from "./video-library-resume";
import { videoLibraryEditHref, videoLibraryPerformerHref } from "./video-library-sections";

// Video Library → Performers (2026-12-14). Two CoverFlows, one above the other:
//
//   - Performers: every actor A–Z as a portrait card (headshot, name, video count) in the
//     shared 3D flow — cast shadow, mirror-floor reflection, a swipeable card stack on a
//     phone (Min: "a real carousel", not a scrolling strip). Clicking the centre card
//     opens that performer (`?actor=`). A favourite (migration 0209) has a heart badge on
//     the card. The heart button under the flow toggles the centre card's. The
//     "Favourites only" switch beside the search box narrows the flow to hearted
//     performers, and "Only performers with videos" (2026-12-17) hides any no video names.
//     Neither is remembered, so the screen opens on everyone. Under the centre card
//     (2026-12-21): the name, then a pen that opens the same photo + description dialog as
//     Meta Data → Performers, then the heart.
//   - Their videos: hovering a cover shows its details and screenshots under the flow;
//     clicking the centre cover plays it, through the same Play press (and resume
//     prompt) as the Play button.
//
// Headshots are stored at 400px on their longest edge (VIDEO_ACTOR_HEADSHOT_MAX_EDGE). The
// portrait cover is 300×400, so a headshot is drawn at its own size — never upscaled into
// a blur (Min: "no fuzzy").

/** Up to two initials, for a performer with no headshot. */
function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}

function videoCountText(count: number): string {
  return count === 1 ? "1 video" : `${count} videos`;
}

/**
 * One performer's card: the headshot filling the face, name and count on a scrim along
 * the bottom. Drawn twice by CoverFlow (card and reflection), so pictures and text only.
 */
function PerformerCard({ performer, isSelected }: { performer: VideoActor; isSelected: boolean }) {
  const url = headshotUrl(performer);
  return (
    <div className="relative h-full w-full bg-paper">
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- a module-guarded route, not a static asset.
        <img src={url} alt="" className="h-full w-full object-cover" draggable={false} />
      ) : (
        <span
          aria-hidden="true"
          className="flex h-full w-full items-center justify-center bg-brass-soft font-display text-6xl text-brass-dark"
        >
          {initialsOf(performer.name)}
        </span>
      )}
      {isSelected && (
        <span className="pointer-events-none absolute left-2 top-2 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
          Showing
        </span>
      )}
      {/* A mark only: the card is a link and is drawn twice. The heart that toggles is
          in the caption (ActorFavoriteButton). */}
      {performer.isFavorite && (
        <span
          className="pointer-events-none absolute right-2 top-2 rounded-full bg-black/70 p-1.5 text-white"
          title="Favourite"
        >
          <TreeIcon name="heart-filled" className="h-4 w-4" />
        </span>
      )}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-0.5 bg-gradient-to-t from-black/80 via-black/50 to-transparent px-3 pb-3 pt-10 text-white">
        <span className="truncate font-display text-lg font-semibold">{performer.name}</span>
        <span className="text-xs text-white/80">{videoCountText(performer.videoCount)}</span>
      </div>
    </div>
  );
}

function PerformerFlow({ performers, selected }: { performers: VideoActor[]; selected?: string }) {
  const [query, setQuery] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [withVideosOnly, setWithVideosOnly] = useState(false);
  /** The performer whose photo and description are being edited. */
  const [editing, setEditing] = useState<VideoActor>();
  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return performers.filter(
      (performer) =>
        (!favoritesOnly || performer.isFavorite) &&
        (!withVideosOnly || performer.videoCount > 0) &&
        (needle === "" || performer.name.toLowerCase().includes(needle)),
    );
  }, [performers, query, favoritesOnly, withVideosOnly]);
  // Open on the picked performer, so coming back to `?actor=` doesn't jump to "A".
  const selectedIndex = Math.max(
    shown.findIndex((performer) => performer.name === selected),
    0,
  );

  return (
    <section aria-label="Performers" className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Find a performer"
          aria-label="Find a performer"
          className="w-64 rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass max-lg:w-full"
        />
        <ToggleSwitch checked={favoritesOnly} onChange={setFavoritesOnly} label="Favourites only" />
        <ToggleSwitch checked={withVideosOnly} onChange={setWithVideosOnly} label="Only performers with videos" />
        <span className="text-xs text-muted tabular-nums">
          {shown.length} of {performers.length}
        </span>
      </div>

      {shown.length === 0 ? (
        <p className="text-center text-sm text-muted">
          {query.trim() !== ""
            ? `No ${favoritesOnly ? "favourite " : ""}performer${withVideosOnly ? " with videos" : ""} matches “${query.trim()}”.`
            : favoritesOnly && withVideosOnly
              ? "No favourite performer has a video yet."
              : favoritesOnly
                ? "No favourite performers yet. Press the heart under a performer to add one."
                : "No video names any performer yet."}
        </p>
      ) : (
        <CoverFlow
          // A new search or flipping the switch starts the flow again, on the picked
          // performer if they're still shown. Un-hearting one while the switch is on
          // only shrinks the list; CoverFlow keeps its position in range by itself.
          key={`${query.trim().toLowerCase()}|${favoritesOnly}|${withVideosOnly}`}
          label="Performers"
          aspect="portrait"
          items={shown}
          initialIndex={selectedIndex}
          getKey={(performer) => performer.name}
          getLabel={(performer) => performer.name}
          getHref={(performer) => videoLibraryPerformerHref(performer.name)}
          renderCover={(performer) => <PerformerCard performer={performer} isSelected={performer.name === selected} />}
          renderCaption={(performer) => (
            <div className="flex min-h-[3.5rem] flex-col items-center gap-1 text-center">
              {/* The name with its actions to the right: the pen (photo + description) and
                  the heart. Out here, not on the card, because the card is a link and is
                  drawn twice (card and reflection). */}
              <div className="flex max-w-full items-center gap-2">
                <span className="truncate font-display text-lg font-semibold text-ink">{performer.name}</span>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setEditing(performer)}
                  title={`Edit ${performer.name}'s photo and description`}
                  ariaLabel={`Edit ${performer.name}`}
                >
                  <TreeIcon name="pencil" className="h-4 w-4" />
                </Button>
                <ActorFavoriteButton actor={performer} />
              </div>
              {performer.description !== "" && (
                <p className="line-clamp-2 text-sm text-muted" title={performer.description}>
                  {performer.description}
                </p>
              )}
              <p className="text-xs text-muted">
                {performer.name === selected
                  ? "Their videos are below."
                  : performer.videoCount > 0
                    ? "Click the card to see their videos."
                    : "No video names them yet."}
              </p>
            </div>
          )}
        />
      )}

      {editing && <EditActorDialog actor={editing} onClose={() => setEditing(undefined)} />}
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
          <VideoLibraryPlayButtons video={video} playPaths={playPaths} resume={resume} playRef={playRef} />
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
  const videosRef = useRef<HTMLElement>(null);
  const pickedName = gallery?.performer.name;
  const firstPickRef = useRef(pickedName);

  // Picking a performer brings their videos up, below the tall card flow. Not on the first
  // render: a page opened on `?actor=` stays at the top.
  useEffect(() => {
    if (pickedName === undefined || pickedName === firstPickRef.current) return;
    firstPickRef.current = undefined;
    videosRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [pickedName]);

  if (performers.length === 0) {
    return (
      <p className="mt-4 text-sm text-muted">
        No performers yet. Name one on a video, or add one on Meta Data → Performers.
      </p>
    );
  }

  return (
    <div className="mt-4 flex flex-col gap-6">
      <PerformerFlow performers={performers} selected={gallery?.performer.name} />

      {error && (
        <p role="alert" className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
          {error}
        </p>
      )}

      {!gallery && !error && <p className="text-center text-sm text-muted">Pick a performer to see their videos.</p>}

      {gallery && (
        <section
          ref={videosRef}
          aria-label={`${gallery.performer.name}'s videos`}
          className="flex scroll-mt-4 flex-col gap-3"
        >
          <header className="text-center">
            <h2 className="font-display text-xl text-ink">{gallery.performer.name}</h2>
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
