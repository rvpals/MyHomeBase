"use client";

import { CoverFlow } from "@/components/cover-flow";
import { StarRating } from "@/components/star-rating";
import { TreeIcon } from "@/components/tree-icons";
import { formatDuration } from "@/lib/video-library/schema";
import type { ResumePoint, Video, VideoScreenshot } from "@/lib/video-library/types";
import { VideoThumbnail } from "./video-library-card";
import { VideoLibraryPlayButtons } from "./video-library-play-buttons";
import { VideoResumeBar, VideoResumeLabel } from "./video-library-resume";
import { videoLibraryEditHref } from "./video-library-sections";

// Video Library → Home screen's CoverFlow view: the same filtered videos as List and
// Cards, drawn by the shared `CoverFlow`. The cover is the thumbnail with the card's own
// VR / favourite / length marks; the caption under the centred cover carries the title,
// code, rating, description, actors and the Play buttons. Clicking the centre cover opens
// the video's editor (Min, 2026-12-09). Row actions stay on List and Cards, by decision.
// Under the Play buttons, a smaller CoverFlow of the centred video's screenshots; clicking
// the centre one opens it full size in a new tab, as Tree and Performers do (2026-12-17).

/** Screenshot covers are smaller than the main flow's 320px, so the page stays short. */
const SCREENSHOT_COVER_WIDTH = 220;

function screenshotSrc(shot: VideoScreenshot): string {
  return `/api/video-library/${shot.videoId}/screenshots/${shot.id}`;
}

function VideoScreenshotFlow({ video, screenshots }: { video: Video; screenshots: VideoScreenshot[] }) {
  if (screenshots.length === 0) return null;
  return (
    <CoverFlow
      // Keyed by video, so each video's flow starts on its first screenshot.
      key={video.id}
      label={`Screenshots of ${video.title}`}
      items={screenshots}
      getKey={(shot) => shot.id}
      getLabel={(shot) => `screenshot ${shot.sortOrder} full size`}
      activateVerb="Open"
      coverWidth={SCREENSHOT_COVER_WIDTH}
      onActivate={(shot) => window.open(screenshotSrc(shot), "_blank", "noopener,noreferrer")}
      renderCover={(shot) => (
        // eslint-disable-next-line @next/next/no-img-element -- a module-guarded route, not a static asset.
        <img
          src={screenshotSrc(shot)}
          alt=""
          loading="lazy"
          draggable={false}
          className="h-full w-full object-cover"
        />
      )}
      className="w-full pt-2"
    />
  );
}

/** Badges on the picture: a scrim behind light text, as the card's are. */
const BADGE_CLASS = "rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-white";

export function VideoCover({ video, resume }: { video: Video; resume?: ResumePoint }) {
  return (
    <div className="relative h-full w-full">
      <VideoThumbnail video={video} className="h-full w-full rounded-none border-0" />
      <div className="pointer-events-none absolute left-2 top-2 flex gap-1">
        {video.isVr && <span className={`${BADGE_CLASS} uppercase`}>VR</span>}
        {video.isFavorite && (
          // A state mark, so a bare TreeIcon — the same heart the card draws.
          <span className={BADGE_CLASS} title="In Favorites">
            <TreeIcon name="heart-filled" className="h-3 w-3" />
          </span>
        )}
      </div>
      {video.durationSeconds > 0 && (
        <span className={`${BADGE_CLASS} pointer-events-none absolute bottom-2 right-2 tabular-nums`}>
          {formatDuration(video.durationSeconds)}
        </span>
      )}
      {resume && <VideoResumeBar resume={resume} />}
    </div>
  );
}

export function VideoLibraryCoverFlow({
  videos,
  playPaths,
  screenshots = {},
  resume,
  isLibraryConfigured,
}: {
  videos: Video[];
  playPaths: Record<number, string[]>;
  /** Each video's screenshots in slot order, by video id. Home passes them; Library Entries doesn't. */
  screenshots?: Record<number, VideoScreenshot[]>;
  resume: Record<number, ResumePoint>;
  isLibraryConfigured: boolean;
}) {
  return (
    <CoverFlow
      label="Videos"
      items={videos}
      getKey={(video) => video.id}
      getLabel={(video) => video.title}
      getHref={(video) => videoLibraryEditHref(video.id)}
      renderCover={(video) => <VideoCover video={video} resume={resume[video.id]} />}
      renderCaption={(video) => (
        // Fixed min-height so a one-line and a three-line caption don't bounce the page.
        <div className="flex min-h-[7.5rem] flex-col items-center gap-1.5 text-center">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <h3 className="font-display text-lg font-semibold text-ink">{video.title}</h3>
            {video.videoCode !== "" && (
              <span className="rounded bg-brass-soft px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-brass-dark">
                {video.videoCode}
              </span>
            )}
          </div>
          {video.personalRating > 0 && <StarRating value={video.personalRating} size="sm" label="Personal rating" />}
          {video.description !== "" && (
            <p className="line-clamp-2 text-sm text-muted" title={video.description}>
              {video.description}
            </p>
          )}
          {video.actors.length > 0 && (
            <p className="text-xs text-muted">
              <span className="text-ink">Actors:</span> {video.actors.join(", ")}
            </p>
          )}
          {resume[video.id] && <VideoResumeLabel resume={resume[video.id]} />}
          {isLibraryConfigured && (
            <VideoLibraryPlayButtons video={video} playPaths={playPaths[video.id] ?? []} resume={resume[video.id]} className="pt-1" />
          )}
          <VideoScreenshotFlow video={video} screenshots={screenshots[video.id] ?? []} />
        </div>
      )}
    />
  );
}
