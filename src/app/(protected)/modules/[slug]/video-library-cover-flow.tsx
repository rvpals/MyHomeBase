"use client";

import { CoverFlow } from "@/components/cover-flow";
import { StarRating } from "@/components/star-rating";
import { TreeIcon } from "@/components/tree-icons";
import { formatDuration } from "@/lib/video-library/schema";
import type { ResumePoint, Video } from "@/lib/video-library/types";
import { VideoThumbnail } from "./video-library-card";
import { VideoLibraryPlayButtons } from "./video-library-play-buttons";
import { VideoResumeBar, VideoResumeLabel } from "./video-library-resume";
import { videoLibraryEditHref } from "./video-library-sections";

// Video Library → Home screen's CoverFlow view: the same filtered videos as List and
// Cards, drawn by the shared `CoverFlow`. The cover is the thumbnail with the card's own
// VR / favourite / length marks; the caption under the centred cover carries the title,
// code, rating, description, actors and the Play buttons. Clicking the centre cover opens
// the video's editor (Min, 2026-12-09). Row actions stay on List and Cards, by decision.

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
  resume,
  isLibraryConfigured,
}: {
  videos: Video[];
  playPaths: Record<number, string[]>;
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
        </div>
      )}
    />
  );
}
