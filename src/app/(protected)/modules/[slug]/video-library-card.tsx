"use client";

import { RowActionBar, type RowAction } from "@/components/row-action-bar";
import { StarRating } from "@/components/star-rating";
import { TaxonomyChipRow } from "@/components/taxonomy-icon";
import { TreeIcon } from "@/components/tree-icons";
import { formatDuration } from "@/lib/video-library/schema";
import type { ResumePoint, Video } from "@/lib/video-library/types";
import { VideoLibraryPlayButtons } from "./video-library-play-buttons";
import { VideoResumeBar, VideoResumeLabel } from "./video-library-resume";

// One video as a card — the Home screen's Cards view. Route-local, like `ClipsCard`:
// it is this module's row drawn another way, not a shape other screens need.
//
// The thumbnail leads at 16:9 with the length and VR / favourite marks on it; title,
// code, description, categories and tags, and the play buttons sit below. The row
// actions are the list's own `RowActionBar`, revealed on hover over the card on a
// desktop and always shown on a phone, where there is no hover — the same rule the
// list's title cell follows.

/** The thumbnail, or a quiet placeholder of the same size so rows and cards stay even. */
export function VideoThumbnail({ video, className }: { video: Video; className: string }) {
  if (!video.hasThumbnail) {
    return (
      <span
        aria-hidden="true"
        className={`flex items-center justify-center rounded border border-dashed border-line text-[10px] uppercase tracking-wide text-muted ${className}`}
      >
        {video.isVr ? "VR" : "—"}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a private, session-guarded route; next/image would proxy it through the optimiser for nothing.
    <img
      src={`/api/video-library/${video.id}/thumbnail?v=${encodeURIComponent(video.updatedAt)}`}
      alt=""
      loading="lazy"
      className={`rounded object-cover ${className}`}
    />
  );
}

/** Badges on the picture: a scrim behind light text, as the gallery's photo overlays do. */
const BADGE_CLASS = "rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-white";

export function VideoLibraryCard({
  video,
  playPaths,
  isLibraryConfigured,
  categoryIcons,
  tagIcons,
  actions,
  resume,
}: {
  video: Video;
  /** Each part's full server path, in play order. */
  playPaths: string[];
  /** This reader's saved spot in the video (migration 0201); absent when none. */
  resume?: ResumePoint;
  isLibraryConfigured: boolean;
  /** lower-cased name -> icon url. */
  categoryIcons: Map<string, string>;
  tagIcons: Map<string, string>;
  actions: RowAction[];
}) {
  const chips = [
    ...video.categories.map((name) => ({
      name,
      url: categoryIcons.get(name.toLowerCase()),
      kind: "category" as const,
    })),
    ...video.tags.map((name) => ({ name, url: tagIcons.get(name.toLowerCase()) })),
  ];

  return (
    <article className="group relative flex w-full flex-col overflow-hidden rounded-xl border border-line bg-paper">
      <div className="relative aspect-video w-full">
        <VideoThumbnail video={video} className="h-full w-full rounded-none border-0" />
        <div className="pointer-events-none absolute left-2 top-2 flex gap-1">
          {video.isVr && <span className={`${BADGE_CLASS} uppercase`}>VR</span>}
          {video.isFavorite && (
            // A state mark, so a bare TreeIcon — the same heart the favourite action draws.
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

      <div className="flex flex-1 flex-col gap-1.5 p-3">
        <div className="flex items-start gap-2">
          <h3 className="line-clamp-2 flex-1 text-sm font-medium text-ink" title={video.title}>
            {video.title}
          </h3>
          {video.videoCode !== "" && (
            <span className="shrink-0 rounded bg-brass-soft px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-brass-dark">
              {video.videoCode}
            </span>
          )}
        </div>
        {video.personalRating > 0 && <StarRating value={video.personalRating} size="sm" label="Personal rating" />}
        {video.description !== "" && (
          <p className="truncate text-xs text-muted" title={video.description}>
            {video.description}
          </p>
        )}
        {video.actors.length > 0 && (
          <p className="truncate text-xs text-muted" title={video.actors.join(", ")}>
            <span className="text-ink">Actors:</span> {video.actors.join(", ")}
          </p>
        )}
        {chips.length > 0 && <TaxonomyChipRow kind="tag" size="md" items={chips} />}
        {resume && <VideoResumeLabel resume={resume} className="mt-auto pt-1" />}
        {isLibraryConfigured && (
          <VideoLibraryPlayButtons
            video={video}
            playPaths={playPaths}
            resume={resume}
            className={`${resume ? "" : "mt-auto"} self-start pt-1`}
          />
        )}
      </div>

      <RowActionBar
        label={`Actions for “${video.title}”`}
        className="right-2! top-2! max-lg:pointer-events-auto max-lg:opacity-100"
        actions={actions}
      />
    </article>
  );
}
