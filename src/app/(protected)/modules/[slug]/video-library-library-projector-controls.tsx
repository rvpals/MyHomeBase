"use client";

// Video Library → Library View: the controls for the film on the projector (2027-01-01,
// migration 0228). A strip along the bottom of the walk-through's box: the title, Pause
// / Play, a seek bar with the time, the volume and Stop. It drives the projector's one
// <video> element directly and reads its state back from the element's own events.
//
// Route-local: it only controls Library View's projector.
//
// Narrow behaviour: the strip wraps to two lines (the seek bar takes its own full-width
// line) and stays inside the box, never `fixed`, so the shell's floating layer is untouched.

import { useEffect, useState } from "react";
import { Button } from "@/components/button";
import { formatDuration } from "@/lib/video-library/schema";

/** The video element belongs to the projector, not to React: these drive it. */
function seekTo(video: HTMLVideoElement, seconds: number) {
  video.currentTime = seconds;
}

function setVolumeOf(video: HTMLVideoElement, volume: number) {
  video.volume = volume;
  video.muted = false;
}

export function LibraryProjectorControls({
  video,
  title,
  onStop,
}: {
  video: HTMLVideoElement;
  /** What is playing, as the book shows it. */
  title: string;
  onStop: () => void;
}) {
  const [time, setTime] = useState(video.currentTime);
  const [duration, setDuration] = useState(video.duration);
  const [isPaused, setIsPaused] = useState(video.paused);
  const [volume, setVolume] = useState(video.volume);

  useEffect(() => {
    const read = () => {
      setTime(video.currentTime);
      setDuration(video.duration);
      setIsPaused(video.paused);
      setVolume(video.volume);
    };
    const events = ["timeupdate", "durationchange", "play", "pause", "volumechange", "loadedmetadata"] as const;
    for (const name of events) video.addEventListener(name, read);
    read();
    return () => {
      for (const name of events) video.removeEventListener(name, read);
    };
  }, [video]);

  const known = Number.isFinite(duration) && duration > 0;
  const clock = (seconds: number) => formatDuration(Math.max(0, Math.floor(seconds)));

  return (
    <div
      role="group"
      aria-label={`Projecting ${title}`}
      // Taps on the strip are for it, not for walking the room behind it.
      onPointerDown={(event) => event.stopPropagation()}
      className="absolute inset-x-3 bottom-3 z-10 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-line bg-paper/90 px-3 py-2 shadow-lg backdrop-blur max-lg:inset-x-2 max-lg:bottom-2"
    >
      <span className="min-w-0 max-w-[16rem] truncate text-xs font-semibold text-ink max-lg:max-w-none max-lg:flex-1">{title}</span>
      <Button size="sm" variant="secondary" onClick={() => void (video.paused ? video.play().catch(() => undefined) : video.pause())}>
        {isPaused ? "▶ Play" : "❚❚ Pause"}
      </Button>
      <label className="flex min-w-[12rem] flex-1 items-center gap-2 text-xs tabular-nums text-muted max-lg:order-last max-lg:basis-full">
        <span className="sr-only">Position</span>
        <span>{clock(time)}</span>
        <input
          type="range"
          min={0}
          max={known ? duration : 0}
          step={1}
          value={known ? Math.min(time, duration) : 0}
          disabled={!known}
          onChange={(event) => {
            seekTo(video, Number(event.target.value));
          }}
          className="min-w-0 flex-1 accent-brass"
        />
        <span>{known ? clock(duration) : "–:––"}</span>
      </label>
      <label className="flex items-center gap-2 text-xs text-muted">
        <span>Volume</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={volume}
          onChange={(event) => {
            setVolumeOf(video, Number(event.target.value));
          }}
          className="w-20 accent-brass"
        />
      </label>
      <Button size="sm" onClick={onStop}>
        ■ Stop
      </Button>
    </div>
  );
}
