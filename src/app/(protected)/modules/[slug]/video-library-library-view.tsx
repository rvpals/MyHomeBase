"use client";

import dynamic from "next/dynamic";
import { useCallback, useMemo, useState } from "react";
import type { LibraryShelfItem, LibraryView } from "@/lib/video-library/library-view";
import type { ResumePoint, Video, VideoScreenshot } from "@/lib/video-library/types";
import { headshotUrl } from "./video-library-actors-card";
import { LibraryBook } from "./video-library-library-book";

// Video Library → Library View (2026-12-30): the library as a building to walk through —
// three rooms of bookcases (Performers, Category, Video ID). A card on a shelf opens a
// book of its videos; a video's page has its screenshots and Play.
//
// The page loads everything up front (the shelves, every video, the screenshot index
// rows and the play paths), like Home's CoverFlow, so a book opens with no round trip.
// What is on which shelf is decided in `@/lib/video-library/library-view`.
//
// Narrow behaviour: the same walk-through, a shorter box; the book becomes one page.

// three.js is fetched only when this screen opens, never with the module's other screens.
const LibraryWalk = dynamic(() => import("./video-library-library-walk").then((loaded) => loaded.LibraryWalk), {
  ssr: false,
  loading: () => (
    <div className="flex h-[75vh] min-h-[420px] items-center justify-center rounded-lg border border-line bg-paper text-sm text-muted max-lg:h-[68vh]">
      Opening the library…
    </div>
  ),
});

/**
 * A card's picture: the headshot, the category icon or a video's cover. Module-level so
 * it is one stable function: the walk rebuilds its whole scene when this changes.
 */
function cardImageUrl(item: LibraryShelfItem): string | undefined {
  const picture = item.picture;
  switch (picture.kind) {
    case "headshot":
      return headshotUrl(picture.performer);
    case "icon":
      return `/api/video-library/categories/${encodeURIComponent(picture.category.name)}/icon?v=${encodeURIComponent(picture.category.updatedAt)}`;
    case "cover":
      return `/api/video-library/${picture.videoId}/thumbnail?v=${encodeURIComponent(picture.updatedAt)}`;
    case "none":
      return undefined;
  }
}

export function VideoLibraryLibraryView({
  view,
  videos,
  screenshots,
  playPaths,
  resume,
  isLibraryConfigured,
}: {
  view: LibraryView;
  videos: Video[];
  screenshots: Record<number, VideoScreenshot[]>;
  playPaths: Record<number, string[]>;
  resume: Record<number, ResumePoint>;
  isLibraryConfigured: boolean;
}) {
  const [open, setOpen] = useState<{ roomIndex: number; itemIndex: number }>();
  const videosById = useMemo(() => new Map(videos.map((video) => [video.id, video])), [videos]);
  const onOpenItem = useCallback((roomIndex: number, itemIndex: number) => setOpen({ roomIndex, itemIndex }), []);

  const room = open === undefined ? undefined : view.rooms[open.roomIndex];
  const item = open === undefined ? undefined : room?.items[open.itemIndex];

  return (
    <div className="flex flex-col gap-3">
      {!isLibraryConfigured && (
        <p role="status" className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-muted">
          The library folder is not set (Configuration), so the books can be read but nothing will play.
        </p>
      )}
      {videos.length === 0 && (
        <p role="status" className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-muted">
          The library has no videos yet, so the shelves are empty. File one from Intake.
        </p>
      )}
      <LibraryWalk view={view} cardImageUrl={cardImageUrl} onOpenItem={onOpenItem} isPaused={item !== undefined}>
        {room !== undefined && item !== undefined && (
          <LibraryBook
            // Keyed by card, so a new book always opens on its contents.
            key={`${room.kind}:${item.key}`}
            room={room}
            item={item}
            pictureUrl={cardImageUrl(item)}
            videosById={videosById}
            screenshots={screenshots}
            playPaths={playPaths}
            resume={resume}
            onClose={() => setOpen(undefined)}
          />
        )}
      </LibraryWalk>
    </div>
  );
}
