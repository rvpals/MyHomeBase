"use client";

// The book a Library View card opens: drawn over the 3D scene, inside its box.
//
//   Contents spread  left page: the card's picture, name and count;
//                    right page: its videos, each a row with its cover.
//   Video spread     clicking a row turns the page: left, the cover, details and Play;
//                    right, the screenshots (click one for full size). Previous / Next
//                    turn through the book, Contents turns back.
//
// It decides nothing: which videos are in the book and in what order come from
// `@/lib/video-library/library-view`. Play is the shared `VideoLibraryPlayButtons`, so
// the resume prompt, VR and the "this file can't play here" note behave as elsewhere.
// In a room with the movie projector on (0228), the video's page also has "▶ Project"
// per part: the book closes and the file plays on the room's screen, lights dimmed.
//
// Narrow behaviour: below 1024px the spread becomes one page (the two halves stacked in
// one scroll) and the page turn sweeps the whole page instead of one side. Escape steps
// back: from a video to the contents, from the contents out of the book.

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/button";
import { useIsCompact } from "@/components/viewport-context";
import type { LibraryRoom, LibraryShelfItem } from "@/lib/video-library/library-view";
import { isPlayableVideoFileName } from "@/lib/video/formats";
import { formatDuration } from "@/lib/video-library/schema";
import type { ResumePoint, Video, VideoScreenshot } from "@/lib/video-library/types";
import { VideoThumbnail } from "./video-library-card";
import { VideoLibraryPlayButtons } from "./video-library-play-buttons";
import { VideoResumeLabel } from "./video-library-resume";
import {
  videoLibraryEditHref,
  videoLibraryEntriesForName,
  videoLibraryPerformerHref,
} from "./video-library-sections";

/** How long one page turn takes; the content swaps halfway, when the leaf is edge-on. */
const TURN_MS = 560;

/** What each room calls one of its cards, for the contents page's kicker. */
const ROOM_NOUN: Record<LibraryRoom["kind"], string> = {
  performers: "Performer",
  categories: "Category",
  codes: "Video ID",
};

function screenshotSrc(shot: VideoScreenshot): string {
  return `/api/video-library/${shot.videoId}/screenshots/${shot.id}`;
}

function countText(count: number): string {
  return count === 1 ? "1 video" : `${count} videos`;
}

function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}

type Turn = { direction: "forward" | "back"; id: number };

/**
 * The page in motion: a blank sheet sweeping over the spread. Forward it lifts off the
 * right page and lands on the left; back, the reverse. On one-page (compact) it hinges
 * on the left edge and sweeps the whole page.
 */
function TurningLeaf({ direction, isCompact }: { direction: Turn["direction"]; isCompact: boolean }) {
  const [isTurned, setIsTurned] = useState(false);
  useEffect(() => {
    // Two frames, so the start position is painted before the transition runs.
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setIsTurned(true));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, []);

  const hingeLeft = isCompact || direction === "forward";
  const from = isCompact && direction === "back" ? -180 : 0;
  const to = isCompact ? (direction === "forward" ? -180 : 0) : hingeLeft ? -180 : 180;
  const placement = isCompact ? "inset-y-0 left-0 w-full" : direction === "forward" ? "inset-y-0 left-1/2 w-1/2" : "inset-y-0 left-0 w-1/2";

  return (
    <div aria-hidden="true" className={`pointer-events-none absolute z-20 ${placement}`} style={{ perspective: "1800px" }}>
      <div
        className="relative h-full w-full"
        style={{
          transformStyle: "preserve-3d",
          transformOrigin: hingeLeft ? "left center" : "right center",
          transform: `rotateY(${isTurned ? to : from}deg)`,
          transition: `transform ${TURN_MS}ms cubic-bezier(0.45, 0.05, 0.35, 1)`,
        }}
      >
        {/* Both faces are plain paper with a shading that deepens toward the fold. */}
        <div
          className="absolute inset-0 bg-paper-raised shadow-xl"
          style={{ backfaceVisibility: "hidden", backgroundImage: "linear-gradient(to right, rgba(0,0,0,0.12), rgba(0,0,0,0) 30%)" }}
        />
        <div
          className="absolute inset-0 bg-paper-raised shadow-xl"
          style={{
            backfaceVisibility: "hidden",
            transform: "rotateY(180deg)",
            backgroundImage: "linear-gradient(to left, rgba(0,0,0,0.12), rgba(0,0,0,0) 30%)",
          }}
        />
      </div>
    </div>
  );
}

export interface LibraryBookProps {
  room: LibraryRoom;
  item: LibraryShelfItem;
  /** The card's picture, as the shelf showed it; undefined for none. */
  pictureUrl: string | undefined;
  videosById: ReadonlyMap<number, Video>;
  screenshots: Record<number, VideoScreenshot[]>;
  playPaths: Record<number, string[]>;
  resume: Record<number, ResumePoint>;
  /**
   * Projects part `partIndex` of `video` on this room's screen (0228), or undefined when
   * the room has no projector. Called inside the click: it starts playback.
   */
  onProject?: (video: Video, partIndex: number) => void;
  onClose: () => void;
}

/**
 * "▶ Project" for each part of a video (0228): not for a VR video (a 180°/360° file is
 * two warped halves on a flat screen: Min, 2027-01-01), nor for one the browser can't
 * play (Play already shows why beside it).
 */
function ProjectButtons({
  video,
  playPaths,
  onProject,
}: {
  video: Video;
  playPaths: string[];
  onProject: (video: Video, partIndex: number) => void;
}) {
  if (video.isVr || playPaths.length === 0 || !playPaths.every(isPlayableVideoFileName)) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 max-lg:[&>*]:w-full" role="group" aria-label="Project on the screen">
      {playPaths.map((path, partIndex) => (
        <Button
          key={path}
          variant="secondary"
          onClick={() => onProject(video, partIndex)}
          title="Dim the lights and play it on the room's projection screen"
        >
          {playPaths.length === 1 ? "▶ Project" : `▶ Project part ${partIndex + 1}`}
        </Button>
      ))}
    </div>
  );
}

export function LibraryBook({
  room,
  item,
  pictureUrl,
  videosById,
  screenshots,
  playPaths,
  resume,
  onProject,
  onClose,
}: LibraryBookProps) {
  const isCompact = useIsCompact();
  const rootRef = useRef<HTMLDivElement>(null);
  const timers = useRef<number[]>([]);
  /** Keys each page turn's leaf, so back-to-back turns each animate from the start. */
  const turnCount = useRef(0);
  // The page being shown: `undefined` is the contents.
  const [page, setPage] = useState<number | undefined>(undefined);
  const [turn, setTurn] = useState<Turn>();
  const videos = item.videoIds.map((id) => videosById.get(id)).filter((video): video is Video => video !== undefined);
  const pageIndex = page === undefined ? -1 : videos.findIndex((video) => video.id === page);
  const video = pageIndex >= 0 ? videos[pageIndex] : undefined;

  useEffect(() => {
    rootRef.current?.focus({ preventScroll: true });
    const pending = timers.current;
    return () => pending.forEach((timer) => window.clearTimeout(timer));
  }, []);

  /** Turns to a video's page (or the contents), with the leaf unless motion is reduced. */
  const turnTo = (next: number | undefined, direction: Turn["direction"]) => {
    if (turn !== undefined) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setPage(next);
      return;
    }
    turnCount.current += 1;
    setTurn({ direction, id: turnCount.current });
    timers.current.push(
      window.setTimeout(() => setPage(next), TURN_MS / 2),
      window.setTimeout(() => setTurn(undefined), TURN_MS + 40),
    );
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    // React bubbles events out of portals: the player's own dialog (opened by Play)
    // answers its Escape itself, so only keys pressed inside the book count here.
    if (!(event.target instanceof Node) || !rootRef.current?.contains(event.target)) return;
    event.stopPropagation();
    if (page !== undefined) turnTo(undefined, "back");
    else onClose();
  };

  const pageClass = "relative min-h-0 overflow-y-auto bg-paper-raised p-5 max-lg:overflow-visible max-lg:p-4";
  const browseHref =
    room.kind === "performers"
      ? videoLibraryPerformerHref(item.key)
      : room.kind === "categories"
        ? videoLibraryEntriesForName("category", item.key)
        : undefined;

  return (
    <div
      className="absolute inset-0 z-20 flex items-center justify-center bg-black/45 p-4 max-lg:p-2"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={rootRef}
        tabIndex={-1}
        role="dialog"
        aria-label={`${item.label} — ${countText(videos.length)}`}
        onKeyDown={onKeyDown}
        className="relative flex h-full max-h-[620px] w-full max-w-[1000px] flex-col rounded-lg border-[6px] border-brass-dark bg-brass-dark shadow-2xl focus-visible:outline-none"
      >
        <div className="flex items-center justify-between gap-2 pb-1.5">
          <span className="truncate pl-1 text-xs font-semibold uppercase tracking-wide text-paper">{room.name}</span>
          <Button size="sm" variant="secondary" onClick={onClose}>
            Close book
          </Button>
        </div>

        <div className="relative grid min-h-0 flex-1 grid-cols-2 gap-px max-lg:grid-cols-1 max-lg:overflow-y-auto">
          {/* The spine: a soft shadow down the fold, desktop only. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-1/2 z-10 w-10 -translate-x-1/2 bg-gradient-to-r from-transparent via-black/15 to-transparent max-lg:hidden"
          />

          {video === undefined ? (
            <>
              <section className={pageClass} aria-label="About this book">
                <p className="text-xs uppercase tracking-wide text-muted">{ROOM_NOUN[room.kind]}</p>
                <h2 className="mt-1 font-display text-3xl text-ink max-lg:text-2xl">{item.label}</h2>
                <p className="text-sm text-muted">{countText(videos.length)}</p>
                <div className="mt-4 flex aspect-[3/4] max-h-[380px] w-full items-center justify-center overflow-hidden rounded-md border border-line bg-paper max-lg:max-h-40 max-lg:w-32">
                  {pictureUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- a module-guarded route, not a static asset.
                    <img
                      src={pictureUrl}
                      alt=""
                      className={`h-full w-full ${item.picture.kind === "icon" ? "object-contain p-6" : "object-cover"}`}
                    />
                  ) : (
                    <span aria-hidden="true" className="font-display text-6xl text-brass-dark">
                      {room.kind === "codes" ? item.label : initialsOf(item.label)}
                    </span>
                  )}
                </div>
                {browseHref && (
                  <a href={browseHref} className="mt-3 inline-block text-sm text-brass-dark underline-offset-2 hover:underline">
                    {room.kind === "performers" ? "Open on the Performers screen" : "Open in Library Entries"}
                  </a>
                )}
              </section>
              <section className={pageClass} aria-label="Contents">
                <h3 className="mb-2 font-display text-lg text-ink">Contents</h3>
                <ol className="flex flex-col divide-y divide-line">
                  {videos.map((entry) => (
                    <li key={entry.id}>
                      <button
                        type="button"
                        onClick={() => turnTo(entry.id, "forward")}
                        className="flex w-full items-center gap-3 py-2 text-left hover:bg-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
                      >
                        <VideoThumbnail video={entry} className="h-14 w-20 shrink-0" />
                        <span className="min-w-0 flex-1">
                          {entry.videoCode !== "" && (
                            <span className="block text-xs font-semibold text-brass-dark">{entry.videoCode}</span>
                          )}
                          <span className="line-clamp-2 text-sm text-ink">{entry.title}</span>
                        </span>
                        <span className="shrink-0 text-xs tabular-nums text-muted">
                          {entry.isVr && <span className="mr-1 font-semibold uppercase">VR</span>}
                          {entry.durationSeconds > 0 ? formatDuration(entry.durationSeconds) : ""}
                        </span>
                      </button>
                    </li>
                  ))}
                </ol>
              </section>
            </>
          ) : (
            <>
              <section className={pageClass} aria-label="The video">
                <VideoThumbnail video={video} className="h-48 w-full max-lg:h-40" />
                {video.videoCode !== "" && <p className="mt-3 text-xs font-semibold text-brass-dark">{video.videoCode}</p>}
                <h2 className="font-display text-xl text-ink">{video.title}</h2>
                <p className="mt-1 text-xs text-muted">
                  {[
                    video.isVr ? "VR" : undefined,
                    video.durationSeconds > 0 ? formatDuration(video.durationSeconds) : undefined,
                    video.files.length > 1 ? `${video.files.length} parts` : undefined,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {video.actors.length > 0 && <p className="mt-2 text-sm text-ink">{video.actors.join(", ")}</p>}
                {video.categories.length > 0 && <p className="text-xs text-muted">{video.categories.join(" · ")}</p>}
                {video.description !== "" && <p className="mt-2 line-clamp-4 text-sm text-ink">{video.description}</p>}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <VideoLibraryPlayButtons video={video} playPaths={playPaths[video.id] ?? []} resume={resume[video.id]} />
                  {resume[video.id] && <VideoResumeLabel resume={resume[video.id]} />}
                </div>
                {onProject !== undefined && (
                  <div className="mt-2">
                    <ProjectButtons video={video} playPaths={playPaths[video.id] ?? []} onProject={onProject} />
                  </div>
                )}
                <a
                  href={videoLibraryEditHref(video.id)}
                  className="mt-3 inline-block text-xs text-muted underline-offset-2 hover:underline"
                >
                  Edit this video
                </a>
              </section>
              <section className={pageClass} aria-label="Screenshots">
                <h3 className="mb-2 font-display text-lg text-ink">Screenshots</h3>
                {(screenshots[video.id] ?? []).length === 0 ? (
                  <p className="text-sm text-muted">This video has no screenshots.</p>
                ) : (
                  <div className="flex flex-col gap-3">
                    {(screenshots[video.id] ?? []).map((shot) => (
                      <a
                        key={shot.id}
                        href={screenshotSrc(shot)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Open full size"
                        className="block overflow-hidden rounded border border-line"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element -- a module-guarded route, not a static asset. */}
                        <img src={screenshotSrc(shot)} alt={`Screenshot ${shot.sortOrder}`} loading="lazy" className="w-full" />
                      </a>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}

          {turn !== undefined && <TurningLeaf key={turn.id} direction={turn.direction} isCompact={isCompact} />}
        </div>

        {video !== undefined && (
          <nav aria-label="Turn the page" className="flex items-center justify-between gap-2 bg-brass-dark pt-1.5">
            <Button
              size="sm"
              variant="secondary"
              disabled={pageIndex <= 0}
              onClick={() => turnTo(videos[pageIndex - 1]?.id, "back")}
            >
              ‹ Previous
            </Button>
            <Button size="sm" variant="secondary" onClick={() => turnTo(undefined, "back")}>
              Contents
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={pageIndex >= videos.length - 1}
              onClick={() => turnTo(videos[pageIndex + 1]?.id, "forward")}
            >
              Next ›
            </Button>
          </nav>
        )}
      </div>
    </div>
  );
}
