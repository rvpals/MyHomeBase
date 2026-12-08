"use client";

// THE video player: a button that plays one file from the server, flat or VR.
//
//   <VideoPlayer file="/volume1/MEDIA/VIDEO/Trips/Alps_180_LR.mp4" mode="sbs-180" />
//
// Two inputs: the file's FULL server path, and its mode (`flat` for a regular video, or
// a VR layout -- see VIDEO_MODES in src/lib/video/formats.ts). Pressing the button
// streams the file from `/api/video/stream` and plays it:
//   - VR mode, headset browser on HTTPS: in an immersive WebXR session.
//   - VR mode, anything else: full-window, drag or tilt to look around.
//   - flat: the video itself, full screen.
// A split video passes all its parts (`parts`); the next one plays when one ends.
//
// The server decides whether the file may be played at all: it must sit inside a
// configured video root whose access the viewer passes (src/lib/video/roots.ts). This
// component cannot widen that; a refused file plays as a video error in the log.
//
// One deliberate exception to "components import only types from lib": the stream URL
// builder (`videoStreamUrl`), a pure one-liner that keeps the route's address in one
// place rather than in every caller.
//
// A caller that needs its own buttons (the Video Library's "Resume where you left
// off?" dialog) uses `useVideoPlayback` instead: the same playback, started from
// whichever click the caller chooses, at a chosen part and time.

import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/button";
import type { VideoModeId } from "@/lib/video/formats";
import { videoStreamUrl } from "@/lib/video/stream";
import {
  VrVideoPlayer,
  beginVrPlayback,
  type VrPlaybackEvent,
  type VrPlaybackPosition,
  type VrPlaybackStart,
  type VrPlaybackSummary,
  type VrVideoLayout,
} from "@/components/vr-video-player";

export type {
  VrPlaybackEvent as VideoPlaybackEvent,
  VrPlaybackPosition as VideoPlaybackPosition,
  VrPlaybackSummary as VideoPlaybackSummary,
};

/** Every mode's layout. A `Record`, so a mode added to the lib without one fails to compile. */
const MODE_LAYOUT: Record<VideoModeId, VrVideoLayout> = {
  flat: "flat",
  "sbs-180": { fieldOfView: 180, stereo: "side-by-side" },
  "tb-360": { fieldOfView: 360, stereo: "top-bottom" },
  "mono-360": { fieldOfView: 360, stereo: "mono" },
  "sbs-360": { fieldOfView: 360, stereo: "side-by-side" },
  "mono-180": { fieldOfView: 180, stereo: "mono" },
};

export interface VideoPlayerProps {
  /** The file's full path on the server, e.g. `/volume1/MEDIA/VIDEO/a.mp4`. */
  file: string;
  /**
   * Every part of a split video, full server paths in play order, with `file` among
   * them. Playback starts at `file` and moves on to the next part by itself; the player's
   * toolbar offers ⏮ / ⏭. Omit for a single file.
   */
  parts?: string[];
  /** `flat`, or the VR layout of the file. */
  mode: VideoModeId;
  /** Button text. Defaults to "Play in VR" for a VR mode, "Play" for flat. */
  label?: string;
  disabled?: boolean;
  /** The button was pressed and playback is starting. */
  onStart?: () => void;
  /** One log line: loaded, first frame, buffering, an error, the headset session. */
  onEvent?: (event: VrPlaybackEvent) => void;
  /** The viewer left the player. Time to first frame, buffering, dropped frames. */
  onFinished?: (summary: VrPlaybackSummary) => void;
  /** Classes for the button's wrapper. */
  className?: string;
}

export interface UseVideoPlaybackOptions {
  /** Every part, full server paths in play order. Empty for a single file. */
  parts?: string[];
  mode: VideoModeId;
  onEvent?: (event: VrPlaybackEvent) => void;
  onFinished?: (summary: VrPlaybackSummary) => void;
  /** Where playback is, now and then, on a pause, and on leaving. See `VrVideoPlayer`. */
  onPosition?: (position: VrPlaybackPosition) => void;
  /** Offers bookmarking in the player (🔖 in the window, A / X in a headset). See `VrVideoPlayer`. */
  onBookmark?: (bookmark: VrPlaybackPosition & { note: string }) => Promise<boolean>;
}

export interface VideoPlayback {
  /**
   * Starts `file` (one of `parts`, or the single file), at `startAtSeconds` in. Call it
   * synchronously from a click handler: the headset session and play() both need that
   * click, and an `await` before it would spend it.
   */
  play: (file: string, startAtSeconds?: number, startNote?: { text: string; seconds: number }) => void;
  isPlaying: boolean;
  isVr: boolean;
  /** The player itself while playing, else nothing. Render it somewhere. */
  player: ReactNode;
}

/** Playback without a button, for a caller that starts it from its own controls. */
export function useVideoPlayback({
  parts = [],
  mode,
  onEvent,
  onFinished,
  onPosition,
  onBookmark,
}: UseVideoPlaybackOptions): VideoPlayback {
  const [canImmersive, setCanImmersive] = useState(false);
  const [playback, setPlayback] = useState<{
    start: VrPlaybackStart;
    file: string;
    startNote?: { text: string; seconds: number };
  }>();
  const layout = MODE_LAYOUT[mode];
  const isVr = layout !== "flat";

  // Asked once, ahead of the click, because the click must not await anything.
  useEffect(() => {
    let cancelled = false;
    if (!window.isSecureContext || navigator.xr === undefined) return;
    navigator.xr
      .isSessionSupported("immersive-vr")
      .then((supported) => {
        if (!cancelled) setCanImmersive(supported);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  function play(file: string, startAtSeconds = 0, startNote?: { text: string; seconds: number }) {
    setPlayback({
      start: beginVrPlayback(videoStreamUrl(file), isVr && canImmersive, isVr, startAtSeconds),
      file,
      startNote,
    });
  }

  const player =
    playback === undefined ? null : (
      <VrVideoPlayer
        start={playback.start}
        layout={layout}
        sources={parts.length > 1 ? parts.map(videoStreamUrl) : undefined}
        startIndex={Math.max(0, parts.indexOf(playback.file))}
        onEvent={onEvent}
        onPosition={onPosition}
        onBookmark={onBookmark}
        startNote={playback.startNote}
        onExit={(summary) => {
          setPlayback(undefined);
          onFinished?.(summary);
        }}
      />
    );

  return { play, isPlaying: playback !== undefined, isVr, player };
}

export function VideoPlayer({
  file,
  parts = [],
  mode,
  label,
  disabled = false,
  onStart,
  onEvent,
  onFinished,
  className = "",
}: VideoPlayerProps) {
  const playback = useVideoPlayback({ parts, mode, onEvent, onFinished });

  /** Synchronous on purpose: the headset session and play() both need this click. */
  function play() {
    onStart?.();
    playback.play(file);
  }

  return (
    <>
      <div className={`max-lg:[&>*]:w-full ${className}`}>
        <Button onClick={play} disabled={disabled || file === "" || playback.isPlaying}>
          {label ?? (playback.isVr ? "Play in VR" : "Play")}
        </Button>
      </div>
      {playback.player}
    </>
  );
}
