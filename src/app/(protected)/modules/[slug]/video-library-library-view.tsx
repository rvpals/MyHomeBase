"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import type { DashboardTextureItem } from "@/lib/dashboard-texture";
import type { LibraryRoomSettingsByKind } from "@/lib/video-library/library-room-settings";
import type { LibraryShelfItem, LibraryView } from "@/lib/video-library/library-view";
import type { ResumePoint, Video, VideoScreenshot } from "@/lib/video-library/types";
import type { WalkthroughQuality } from "@/lib/walkthrough-quality/types";
import { headshotUrl } from "./video-library-actors-card";
import { LibraryBook } from "./video-library-library-book";
import { VideoLibraryLibrarySettings } from "./video-library-library-settings";
import { videoStreamUrl } from "@/lib/video/stream";
import type { LibraryProjectHandle, LibraryRoomLook } from "./video-library-library-walk";
import { useVideoLibraryPlayback } from "./video-library-play-buttons";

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
    // The same words the walk's own cover shows while it builds, so the two read as one wait.
    <div
      role="status"
      className="flex h-[75vh] min-h-[420px] flex-col items-center justify-center gap-3 rounded-lg border border-line bg-paper text-sm text-muted max-lg:h-[68vh]"
    >
      <span aria-hidden="true" className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-brass" />
      Loading the library in 3D…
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

/** A texture library picture's URL, or undefined when it is no longer in the library. */
function textureUrl(textures: readonly DashboardTextureItem[], id: number | undefined): string | undefined {
  const texture = id === undefined ? undefined : textures.find((item) => item.id === id);
  return texture === undefined ? undefined : `/api/dashboard/texture?id=${texture.id}&v=${encodeURIComponent(texture.updatedAt)}`;
}

/**
 * Play for the video the HEADSET's book shows (Go to VR). Mounted while that page is
 * open, so the walk-through can press Play the instant the library's headset session
 * ends: the press must happen inside the trigger pull, so there is no time to mount
 * anything then. It resumes from the reader's saved spot without asking — the resume
 * dialog would be on the page, where a headset wearer can't see it. Renders the player
 * (which opens its own headset session) and nothing else.
 */
function LibraryVrPlayback({
  video,
  playPaths,
  resume,
  handleRef,
}: {
  video: Video;
  playPaths: string[];
  resume: ResumePoint | undefined;
  handleRef: MutableRefObject<{ videoId: number; play: () => void } | null>;
}) {
  const { playback } = useVideoLibraryPlayback({ video, playPaths });
  // No deps: re-pointed every render, so the handle always calls this render's playback.
  useEffect(() => {
    const resumePath = resume === undefined ? undefined : playPaths[resume.partIndex];
    handleRef.current =
      playPaths.length === 0 || playback.isPlaying
        ? null
        : {
            videoId: video.id,
            play: () =>
              resumePath === undefined || resume === undefined
                ? playback.play(playPaths[0])
                : playback.play(resumePath, resume.positionSeconds),
          };
    return () => {
      if (handleRef.current?.videoId === video.id) handleRef.current = null;
    };
  });
  return <>{playback.player}</>;
}

export function VideoLibraryLibraryView({
  view,
  roomSettings,
  walkQuality,
  wallTextures,
  carpetTextures,
  videos,
  screenshots,
  playPaths,
  resume,
  isLibraryConfigured,
}: {
  view: LibraryView;
  /** Each room's Library settings (0225). */
  roomSettings: LibraryRoomSettingsByKind;
  /** The walk-through's graphics quality (2027-01-01). */
  walkQuality: WalkthroughQuality;
  /** The texture library's Wall and Carpet pictures. */
  wallTextures: DashboardTextureItem[];
  carpetTextures: DashboardTextureItem[];
  videos: Video[];
  screenshots: Record<number, VideoScreenshot[]>;
  playPaths: Record<number, string[]>;
  resume: Record<number, ResumePoint>;
  isLibraryConfigured: boolean;
}) {
  const [open, setOpen] = useState<{ roomIndex: number; itemIndex: number }>();
  const videosById = useMemo(() => new Map(videos.map((video) => [video.id, video])), [videos]);
  const onOpenItem = useCallback((roomIndex: number, itemIndex: number) => setOpen({ roomIndex, itemIndex }), []);
  // The headset book's open video, and the Play handle `LibraryVrPlayback` fills for it.
  const [vrVideoId, setVrVideoId] = useState<number>();
  const vrPlayRef = useRef<{ videoId: number; play: () => void } | null>(null);
  const vrVideo = vrVideoId === undefined ? undefined : videosById.get(vrVideoId);
  /** Filled by the walk: the movie projector (0228). */
  const projectRef = useRef<LibraryProjectHandle | null>(null);

  // Each room's floor and walls, in the walk's room order. Memoised: a new array
  // rebuilds the building, which is exactly what a saved setting should do, and only that.
  const looks = useMemo(
    (): LibraryRoomLook[] =>
      view.rooms.map(({ kind }) => {
        const settings = roomSettings[kind];
        return {
          floor: settings.floor,
          carpetPattern: settings.carpetPattern,
          carpetColor: settings.carpetColor,
          carpetUrl: settings.floor === "carpet" ? textureUrl(carpetTextures, settings.carpetTextureId) : undefined,
          wallColor: settings.wallColor,
          wallTexture: settings.wallTexture,
          wallUrl: textureUrl(wallTextures, settings.wallTextureId),
        };
      }),
    [view, roomSettings, wallTextures, carpetTextures],
  );

  // Kept the same object while its values are, so a page refresh alone never rebuilds the building.
  const { screen, headset, headsetTurn } = walkQuality;
  const quality = useMemo((): WalkthroughQuality => ({ screen, headset, headsetTurn }), [screen, headset, headsetTurn]);

  const room = open === undefined ? undefined : view.rooms[open.roomIndex];
  const item = open === undefined ? undefined : room?.items[open.itemIndex];
  // A book opened in a room with the projector on offers Project on each video's page.
  const projectorRoom = open !== undefined && view.plan.rooms[open.roomIndex]?.projector !== undefined ? open.roomIndex : undefined;
  const onProject =
    projectorRoom === undefined
      ? undefined
      : (video: Video, partIndex: number) => {
          const paths = playPaths[video.id] ?? [];
          const title = video.videoCode === "" ? video.title : `${video.videoCode} — ${video.title}`;
          // Inside the click: the projector starts playback now, with sound.
          projectRef.current?.project(projectorRoom, paths.map(videoStreamUrl), partIndex, title);
          setOpen(undefined);
        };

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
      {vrVideo !== undefined && (
        <LibraryVrPlayback
          key={vrVideo.id}
          video={vrVideo}
          playPaths={playPaths[vrVideo.id] ?? []}
          resume={resume[vrVideo.id]}
          handleRef={vrPlayRef}
        />
      )}
      <VideoLibraryLibrarySettings
        rooms={roomSettings}
        quality={walkQuality}
        wallTextures={wallTextures}
        carpetTextures={carpetTextures}
      />
      <LibraryWalk
        view={view}
        looks={looks}
        quality={quality}
        cardImageUrl={cardImageUrl}
        onOpenItem={onOpenItem}
        isPaused={item !== undefined}
        videosById={videosById}
        screenshots={screenshots}
        playPaths={playPaths}
        vrPlayRef={vrPlayRef}
        onVrVideoShown={setVrVideoId}
        projectRef={projectRef}
      >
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
            onProject={onProject}
            onClose={() => setOpen(undefined)}
          />
        )}
      </LibraryWalk>
    </div>
  );
}
