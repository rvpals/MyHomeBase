"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { Button } from "@/components/button";
import { Modal } from "@/components/modal";
import { useVideoPlayback, type VideoPlaybackPosition } from "@/components/video-player";
import { useIsCompact } from "@/components/viewport-context";
import {
  guessVrFormatFromName,
  isPlayableVideoFileName,
  UNPLAYABLE_VIDEO_NOTE,
  videoContainerOf,
} from "@/lib/video/formats";
import type { ResumePoint, Video } from "@/lib/video-library/types";
import { clearWatchPositionAction, createBookmarkAction, saveWatchPositionAction } from "./video-library-actions";
import { describeResumePoint } from "./video-library-resume";

// The Video Library's Play control, shared by its Home screen, Video Tree, Favorites and
// Albums. Route-local rather than in src/components: it knows a Video's shape and this
// module's phone rule, which no other screen shares.
//
// - One part: a single "▶ Play" (or "▶ Play in VR").
// - Several parts: "▶ Part 1 · ▶ Part 2 …", each starting there and running on through
//   the rest (the player moves to the next part by itself). One player serves them all.
// - Compact layout + VR video: no player — a phone browser cannot do VR justice, so the
//   button says so instead (Min, 2026-12-05). Flat videos play on the phone as normal.
//
// RESUME (migration 0201). While a video plays, where the reader is goes to the server
// every 15 s, on a pause and on leaving. Pressing Play on a video with a saved spot asks
// "Resume where you left off?" first. The dialog's own buttons start playback, because
// the headset session and sound-on play() need a click, and the Play click has been
// spent opening the dialog. That is also why the saved spot arrives with the page
// (`resume`) rather than being fetched on the click: an await would spend the click.

/**
 * The Video Library's playback, shared by Play and by opening a bookmark: the player for
 * one video's parts, saving where the reader is (migration 0201), offering 🔖 / A-X
 * bookmarks (0203), and refreshing the screen once when the player closes, after the
 * last save lands, so the resume marks and bookmark lists catch up.
 */
export function useVideoLibraryPlayback({
  video,
  playPaths,
  onResumeChanged,
}: {
  video: Pick<Video, "id" | "isVr" | "files">;
  playPaths: string[];
  /** A fresher saved spot from the server, or `null` once it was cleared. */
  onResumeChanged?: (resume: ResumePoint | null) => void;
}) {
  const router = useRouter();
  /** The last save in flight, so the refresh after closing waits for it. */
  const lastSaveRef = useRef<Promise<unknown>>(Promise.resolve());

  // The layout from the first part's original name, where cameras and studios mark it
  // (`_180_LR`, `_TB`) — the library name (`CODE.mp4`) has lost those markers.
  const mode = video.isVr ? guessVrFormatFromName(video.files[0]?.originalFileName ?? "") : "flat";

  const playback = useVideoPlayback({
    parts: playPaths.length > 1 ? playPaths : [],
    mode,
    onPosition: (position: VideoPlaybackPosition) => {
      lastSaveRef.current = saveWatchPositionAction({
        videoId: video.id,
        partIndex: position.partIndex,
        positionSeconds: position.positionSeconds,
        durationSeconds: position.durationSeconds,
      }).then((result) => {
        if (result.ok && result.resume !== undefined) onResumeChanged?.(result.resume);
      });
    },
    onBookmark: async ({ partIndex, positionSeconds, note }) => {
      // A dropped connection is a failed save, not an exception inside the player.
      const save = createBookmarkAction({ videoId: video.id, partIndex, positionSeconds, note }).catch(() => ({ ok: false }));
      lastSaveRef.current = save;
      return (await save).ok;
    },
    onFinished: () => {
      void lastSaveRef.current.then(() => router.refresh());
    },
  });

  return { playback, lastSaveRef };
}

/** What `VideoLibraryPlayButtons` hands a `playRef`: which video, and its Play press. */
export interface VideoPlayHandle {
  videoId: number;
  play: () => void;
}

/**
 * In place of Play for a file no browser plays (an AVI): the same pill as the phone's
 * "VR — play in Full mode", so a reader sees a reason, not a missing button.
 */
export function UnplayableNote({ fileName, className = "" }: { fileName: string; className?: string }) {
  const label = videoContainerOf(fileName)?.label ?? "This file";
  return (
    <span
      className={`inline-flex items-center rounded-full border border-line px-3 py-1 text-xs text-muted ${className}`}
      title={`${label} files are catalogued here but ${UNPLAYABLE_VIDEO_NOTE}. Play it with a desktop player, or convert it to MP4.`}
    >
      {label} — {UNPLAYABLE_VIDEO_NOTE}
    </span>
  );
}

export function VideoLibraryPlayButtons({
  video,
  playPaths,
  resume,
  className = "",
  playRef,
}: {
  video: Pick<Video, "id" | "isVr" | "files">;
  /** Each part's full server path, in play order. Empty when no library folder is set. */
  playPaths: string[];
  /** This reader's saved spot in the video, as the page loaded it; absent when none. */
  resume?: ResumePoint;
  className?: string;
  /**
   * Lets something outside press Play (Performers: clicking the cover). Filled with this
   * video's "press Play on the first part" — resume prompt included — while that would
   * play; `null` when it can't (no library, an AVI, VR on a phone).
   */
  playRef?: MutableRefObject<VideoPlayHandle | null>;
}) {
  const isCompact = useIsCompact();
  // What the server said since the page loaded: a fresher spot, or `null` once cleared.
  // Read ahead of `resume` so a second Play in the same visit offers the right place.
  const [latest, setLatest] = useState<{ resume: ResumePoint | null }>();
  const current = latest !== undefined ? latest.resume : (resume ?? null);
  /** The part path whose Play was pressed while the dialog asks. */
  const [askingFor, setAskingFor] = useState<string>();
  const { playback, lastSaveRef } = useVideoLibraryPlayback({
    video,
    playPaths,
    onResumeChanged: (next) => setLatest({ resume: next }),
  });

  /** A Play button: straight in, or ask first when there's a spot to go back to. */
  function press(path: string) {
    if (current) setAskingFor(path);
    else playback.play(path);
  }

  const unplayable = playPaths.find((path) => !isPlayableVideoFileName(path));
  const canPlay = playPaths.length > 0 && unplayable === undefined && !(video.isVr && isCompact);
  // No deps: re-pointed every render so the handle always calls this render's `press`.
  useEffect(() => {
    if (!playRef) return;
    playRef.current = canPlay && !playback.isPlaying ? { videoId: video.id, play: () => press(playPaths[0]) } : null;
    return () => {
      if (playRef.current?.videoId === video.id) playRef.current = null;
    };
  });

  if (playPaths.length === 0) return null;

  // An AVI (2026-12-07): catalogued, but no browser plays it, so no Play at all.
  if (unplayable !== undefined) return <UnplayableNote fileName={unplayable} className={className} />;

  if (video.isVr && isCompact) {
    return (
      <span
        className={`inline-flex items-center rounded-full border border-line px-3 py-1 text-xs text-muted ${className}`}
        title="VR videos play in the Full layout, or in a headset."
      >
        VR — play in Full mode
      </span>
    );
  }

  /** Synchronous, from the dialog's click: see RESUME above. */
  function resumePlayback() {
    if (!current || askingFor === undefined) return;
    const path = playPaths[current.partIndex] ?? askingFor;
    setAskingFor(undefined);
    playback.play(path, path === playPaths[current.partIndex] ? current.positionSeconds : 0);
  }

  function startOver() {
    if (askingFor === undefined) return;
    const path = askingFor;
    setAskingFor(undefined);
    setLatest({ resume: null });
    lastSaveRef.current = clearWatchPositionAction(video.id);
    playback.play(path);
  }

  const verb = video.isVr ? "▶ Play in VR" : "▶ Play";

  return (
    <>
      {playPaths.length === 1 ? (
        <div className={`max-lg:[&>*]:w-full ${className}`}>
          <Button onClick={() => press(playPaths[0])} disabled={playback.isPlaying}>
            {verb}
          </Button>
        </div>
      ) : (
        <div className={`flex flex-wrap gap-1.5 ${className}`}>
          {playPaths.map((path, index) => (
            <Button key={path} onClick={() => press(path)} disabled={playback.isPlaying}>
              {`▶ Part ${index + 1}`}
            </Button>
          ))}
        </div>
      )}

      {askingFor !== undefined && current && (
        <Modal
          title="Resume where you left off?"
          description={`You stopped at ${describeResumePoint(current)}.`}
          onClose={() => setAskingFor(undefined)}
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={startOver}>
                Start over
              </Button>
              <Button onClick={resumePlayback}>Resume</Button>
            </div>
          }
        >
          <p className="text-sm text-muted">
            {current.partCount > 1 && askingFor !== playPaths[current.partIndex]
              ? `Start over plays Part ${playPaths.indexOf(askingFor) + 1} from the beginning.`
              : "Start over plays it from the beginning."}
          </p>
        </Modal>
      )}

      {playback.player}
    </>
  );
}
