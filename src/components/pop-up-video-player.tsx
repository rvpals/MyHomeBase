"use client";

// A video in a pop-up window: one server file, its own toolbar, closed with the ✕.
//
//   <PopUpVideoPlayer file="/volume1/INTAKE/clip.mp4" size="small" onClose={() => setOpen(false)} />
//
// Toolbar: ⏪ back 10 s · ▶/⏸ · ⏩ forward 10 s · a progress bar (click or drag to jump) ·
// `10:55 / 1:20:44` · ⛶ full screen. Keys while it has focus: Space plays/pauses,
// ← / → skip 10 s.
//
// Not `VideoPlayer`: that one takes over the whole window (or a headset) and has no
// window of its own. This is for a quick look at a file — a preview — over the page.
//
// Built on `Modal`, so the overlay, Escape, the focus trap and the ✕ in the upper right
// are the same as every other dialog. `size` maps onto Modal's sizes: small → sm,
// medium → md, large → lg, fullscreen → full (edge to edge). The ⛶ button is the
// browser's own full screen, on the player box, so the toolbar stays on screen with it.
//
// The file streams from `/api/video/stream`, which decides whether it may be played at
// all (it must sit in a configured video root the viewer has access to). A refused or
// undecodable file shows an error line in the window instead of a blank box.
//
// Narrow: Modal makes every size near full width below 1024px; the toolbar's buttons
// grow to tap size and the progress bar takes its own row.

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Modal } from "@/components/modal";
import { clampSeekTime, formatPlaybackClock } from "@/lib/video/playback-clock";
import { videoStreamUrl } from "@/lib/video/stream";

export type PopUpVideoPlayerSize = "small" | "medium" | "large" | "fullscreen";

const MODAL_SIZE = { small: "sm", medium: "md", large: "lg", fullscreen: "full" } as const;

/** How far ⏪ / ⏩ and the arrow keys skip, in seconds. */
const SKIP_SECONDS = 10;

export interface PopUpVideoPlayerProps {
  /** The file's full path on the server, e.g. `/volume1/MEDIA/VIDEO/a.mp4`. */
  file: string;
  /** Window size. Defaults to `"medium"`. */
  size?: PopUpVideoPlayerSize;
  /** Start playing as soon as the window opens. Defaults to `false`. */
  autoPlay?: boolean;
  /** Window title. Defaults to the file's name. */
  title?: string;
  /** The ✕, Escape or an overlay click. The caller stops rendering it. */
  onClose: () => void;
  /** Caller-supplied classes for the window, merged last so they win. */
  className?: string;
}

/** The last part of a path, either slash. */
function fileNameOf(path: string): string {
  return path.split(/[\\/]/).filter(Boolean).pop() ?? path;
}

const TOOL_BUTTON =
  "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink transition-colors hover:bg-brass-soft hover:text-brass-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass disabled:opacity-40 max-lg:h-10 max-lg:w-10";

export function PopUpVideoPlayer({
  file,
  size = "medium",
  autoPlay = false,
  title,
  onClose,
  className = "",
}: PopUpVideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const playButtonRef = useRef<HTMLButtonElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const scrubbing = useRef<number | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [error, setError] = useState<string>();

  const isFull = size === "fullscreen";

  // Modal puts focus on its first button (the ✕) when it opens; the play button is
  // where Space should land. A frame later, so this runs after Modal's own focus.
  useEffect(() => {
    const frame = requestAnimationFrame(() => playButtonRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    function sync() {
      setIsFullscreen(document.fullscreenElement !== null && document.fullscreenElement === stageRef.current);
    }
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused || video.ended) video.play().catch(() => undefined);
    else video.pause();
  }, []);

  const skip = useCallback((delta: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = clampSeekTime(video.currentTime, delta, video.duration);
    setCurrent(video.currentTime);
  }, []);

  async function toggleFullscreen() {
    const stage = stageRef.current;
    if (!stage) return;
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => undefined);
      return;
    }
    if (stage.requestFullscreen) {
      await stage.requestFullscreen().catch(() => undefined);
      return;
    }
    // iPhone Safari has no element full screen; its video element does.
    (videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null)?.webkitEnterFullscreen?.();
  }

  /** The time under the pointer on the progress bar. */
  function timeAt(clientX: number): number {
    const bar = barRef.current;
    if (!bar || !(duration > 0)) return 0;
    const rect = bar.getBoundingClientRect();
    const fraction = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    return fraction * duration;
  }

  function seekTo(seconds: number) {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = seconds;
    setCurrent(seconds);
  }

  function handleBarDown(event: PointerEvent<HTMLDivElement>) {
    if (!(duration > 0)) return;
    scrubbing.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
    seekTo(timeAt(event.clientX));
  }

  function handleBarMove(event: PointerEvent<HTMLDivElement>) {
    if (scrubbing.current !== event.pointerId) return;
    seekTo(timeAt(event.clientX));
  }

  function handleBarUp(event: PointerEvent<HTMLDivElement>) {
    if (scrubbing.current !== event.pointerId) return;
    scrubbing.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === " " || event.key === "k") {
      event.preventDefault();
      togglePlay();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      skip(-SKIP_SECONDS);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      skip(SKIP_SECONDS);
    }
  }

  const percent = duration > 0 ? Math.min(100, (current / duration) * 100) : 0;
  const canControl = error === undefined;

  return (
    <Modal title={title ?? fileNameOf(file)} size={MODAL_SIZE[size]} onClose={onClose} className={className}>
      <div
        ref={stageRef}
        onKeyDown={handleKeyDown}
        className={`flex flex-col gap-2 ${isFull || isFullscreen ? "h-full" : ""} ${isFullscreen ? "bg-black p-2" : ""}`}
      >
        <div className={`relative flex min-h-0 items-center justify-center overflow-hidden rounded-md bg-black ${isFull || isFullscreen ? "flex-1" : ""}`}>
          <video
            ref={videoRef}
            src={videoStreamUrl(file)}
            autoPlay={autoPlay}
            playsInline
            preload="metadata"
            onClick={togglePlay}
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onEnded={() => setIsPlaying(false)}
            onTimeUpdate={(event) => {
              if (scrubbing.current === null) setCurrent(event.currentTarget.currentTime);
            }}
            onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)}
            onDurationChange={(event) => setDuration(event.currentTarget.duration)}
            onError={() => setError("This file can't be played here — the browser can't decode it, or the server refused it.")}
            className={`w-full object-contain ${isFull || isFullscreen ? "h-full" : "max-h-[60vh]"}`}
          />
          {error && (
            <p role="alert" className="absolute inset-x-0 bottom-0 bg-black/80 px-3 py-2 text-center text-sm text-white">
              {error}
            </p>
          )}
        </div>

        {/* On the black full-screen stage the theme's ink would vanish: light glyphs there. */}
        <div
          className={`flex items-center gap-1 max-lg:flex-wrap ${
            isFullscreen ? "[&_button]:text-white [&_span]:text-white/80" : ""
          }`}
        >
          <button
            type="button"
            className={TOOL_BUTTON}
            onClick={() => skip(-SKIP_SECONDS)}
            disabled={!canControl}
            aria-label="Back 10 seconds"
            title="Back 10 seconds (←)"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true">
              <path d="M11 6v12L2.5 12 11 6zm10 0v12l-8.5-6L21 6z" />
            </svg>
          </button>
          <button
            ref={playButtonRef}
            type="button"
            className={TOOL_BUTTON}
            onClick={togglePlay}
            disabled={!canControl}
            aria-label={isPlaying ? "Pause" : "Play"}
            title={isPlaying ? "Pause (Space)" : "Play (Space)"}
          >
            {isPlaying ? (
              <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true">
                <path d="M6 5h4v14H6zM14 5h4v14h-4z" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true">
                <path d="M7 5v14l12-7L7 5z" />
              </svg>
            )}
          </button>
          <button
            type="button"
            className={TOOL_BUTTON}
            onClick={() => skip(SKIP_SECONDS)}
            disabled={!canControl}
            aria-label="Forward 10 seconds"
            title="Forward 10 seconds (→)"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true">
              <path d="M13 6v12l8.5-6L13 6zM3 6v12l8.5-6L3 6z" />
            </svg>
          </button>

          {/* The bar takes the rest of the row; on a phone, a row of its own. */}
          <div
            ref={barRef}
            role="slider"
            aria-label="Position"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration) || 0}
            aria-valuenow={Math.round(current)}
            aria-valuetext={`${formatPlaybackClock(current)} of ${formatPlaybackClock(duration)}`}
            onPointerDown={handleBarDown}
            onPointerMove={handleBarMove}
            onPointerUp={handleBarUp}
            onPointerCancel={handleBarUp}
            className={`group mx-2 flex h-6 min-w-[6rem] flex-1 touch-none items-center max-lg:order-last max-lg:mx-0 max-lg:basis-full ${
              duration > 0 ? "cursor-pointer" : "cursor-default"
            }`}
          >
            <div className="relative h-1.5 w-full rounded-full bg-line">
              <div className="absolute inset-y-0 left-0 rounded-full bg-brass" style={{ width: `${percent}%` }} />
              <div
                className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brass shadow group-hover:scale-125"
                style={{ left: `${percent}%` }}
              />
            </div>
          </div>

          <span className="shrink-0 px-1 font-mono text-xs tabular-nums text-muted">
            {formatPlaybackClock(current)} / {formatPlaybackClock(duration)}
          </span>
          <button
            type="button"
            className={`${TOOL_BUTTON} max-lg:ml-auto`}
            onClick={() => void toggleFullscreen()}
            aria-pressed={isFullscreen}
            aria-label={isFullscreen ? "Exit full screen" : "Full screen"}
            title={isFullscreen ? "Exit full screen" : "Full screen"}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-4 w-4"
              aria-hidden="true"
            >
              {isFullscreen ? (
                <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
              ) : (
                <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
              )}
            </svg>
          </button>
        </div>
      </div>
    </Modal>
  );
}
