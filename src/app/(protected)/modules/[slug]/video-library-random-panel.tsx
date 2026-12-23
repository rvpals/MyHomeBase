"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/button";
import type { RowAction } from "@/components/row-action-bar";
import { TokenPicker } from "@/components/token-picker";
// Pure leaf, not the barrel — see the note in video-library-main-view.tsx.
import { pickRandomVideo, videosWithTags } from "@/lib/video-library/random-video";
import type { ResumePoint, Video } from "@/lib/video-library/types";
import { VideoLibraryCard } from "./video-library-card";

// Video Library → Home screen → "🎲 Random video" (Min, 2026-12-23).
//
// Draws one video from the list on screen — so the Home screen's own filters, and its
// short-video rule, already apply — narrowed first by any tags picked here (each one
// narrows: two tags mean both). The pick shows as the usual card; Play is the reader's
// choice, never automatic. The rule is in the lib (random-video.ts).
//
// Inline above the list rather than a Modal on purpose: the card's Play opens a
// `fixed` full-screen player where it is rendered, and a dragged Modal panel carries a
// transform that would trap that player inside the dialog.
//
// Narrow: the picker and buttons stack full-width; the card fills the panel's width.

export function VideoLibraryRandomPanel({
  videos,
  playPaths,
  resume,
  isLibraryConfigured,
  categoryIcons,
  tagIcons,
  actionsFor,
  onClose,
}: {
  /** The Home screen's list as shown, filters applied: the pool to draw from. */
  videos: Video[];
  playPaths: Record<number, string[]>;
  resume: Record<number, ResumePoint>;
  isLibraryConfigured: boolean;
  categoryIcons: Map<string, string>;
  tagIcons: Map<string, string>;
  /** The Home screen's row actions, so the picked card offers the same ones. */
  actionsFor: (video: Video) => RowAction[];
  onClose: () => void;
}) {
  const [chosenTags, setChosenTags] = useState<string[]>([]);
  const [pickedId, setPickedId] = useState<number>();

  const matching = useMemo(() => videosWithTags(videos, chosenTags), [videos, chosenTags]);
  // The tags the listed videos carry: the only ones worth narrowing by.
  const tagOptions = useMemo(
    () =>
      [...new Map(videos.flatMap((video) => video.tags).map((tag) => [tag.toLowerCase(), tag])).values()].sort((a, b) =>
        a.localeCompare(b, undefined, { sensitivity: "base" }),
      ),
    [videos],
  );
  // Looked up, not stored: a pick deleted or filtered away simply disappears.
  const picked = pickedId === undefined ? undefined : matching.find((video) => video.id === pickedId);

  function pick() {
    setPickedId(pickRandomVideo(videos, { tags: chosenTags, excludeId: picked?.id })?.id);
  }

  return (
    <section
      aria-label="Random video"
      className="flex flex-col gap-3 rounded-xl border border-line bg-paper-raised p-4 max-lg:p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-ink">🎲 Random video</h2>
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      </div>

      <div className="flex flex-wrap items-end gap-3 max-lg:flex-col max-lg:items-stretch">
        <div className="min-w-64 flex-1 max-lg:min-w-0">
          <TokenPicker
            label="Tags (optional)"
            kind="tag"
            hint="Each tag picked narrows the draw: two tags mean both."
            value={chosenTags}
            onChange={(next) => {
              setChosenTags(next);
              setPickedId(undefined);
            }}
            options={tagOptions}
            createPlaceholder="Filter tags…"
          />
        </div>
        <div className="flex flex-wrap items-center gap-3 max-lg:justify-between">
          <span className="text-sm text-muted" aria-live="polite">
            {matching.length === 1 ? "1 video matches" : `${matching.length} videos match`}
          </span>
          <Button variant="primary" disabled={matching.length === 0} onClick={pick}>
            {picked ? "Pick another" : "Pick"}
          </Button>
        </div>
      </div>

      {matching.length === 0 && (
        <p className="text-sm text-muted">No video on this list has all of these tags.</p>
      )}

      {picked && (
        <div className="flex w-full max-w-sm max-lg:max-w-none">
          <VideoLibraryCard
            video={picked}
            playPaths={playPaths[picked.id] ?? []}
            isLibraryConfigured={isLibraryConfigured}
            categoryIcons={categoryIcons}
            tagIcons={tagIcons}
            actions={actionsFor(picked)}
            resume={resume[picked.id]}
          />
        </div>
      )}
    </section>
  );
}
