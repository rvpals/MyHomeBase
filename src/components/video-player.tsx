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

import { useEffect, useState } from "react";
import { Button } from "@/components/button";
import type { VideoModeId } from "@/lib/video/formats";
import { videoStreamUrl } from "@/lib/video/stream";
import {
  VrVideoPlayer,
  beginVrPlayback,
  type VrPlaybackEvent,
  type VrPlaybackStart,
  type VrPlaybackSummary,
  type VrVideoLayout,
} from "@/components/vr-video-player";

export type { VrPlaybackEvent as VideoPlaybackEvent, VrPlaybackSummary as VideoPlaybackSummary };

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
  const [canImmersive, setCanImmersive] = useState(false);
  const [playback, setPlayback] = useState<VrPlaybackStart>();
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

  /** Synchronous on purpose: the headset session and play() both need this click. */
  function play() {
    onStart?.();
    setPlayback(beginVrPlayback(videoStreamUrl(file), isVr && canImmersive, isVr));
  }

  return (
    <>
      <div className={`max-lg:[&>*]:w-full ${className}`}>
        <Button onClick={play} disabled={disabled || file === "" || playback !== undefined}>
          {label ?? (isVr ? "Play in VR" : "Play")}
        </Button>
      </div>

      {playback !== undefined && (
        <VrVideoPlayer
          start={playback}
          layout={layout}
          sources={parts.length > 1 ? parts.map(videoStreamUrl) : undefined}
          startIndex={Math.max(0, parts.indexOf(file))}
          onEvent={onEvent}
          onExit={(summary) => {
            setPlayback(undefined);
            onFinished?.(summary);
          }}
        />
      )}
    </>
  );
}
