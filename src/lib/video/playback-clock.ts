// A player's running clock: `0:00`, `10:55`, `1:20:44`.
//
// Not `formatDuration` (video-library/schema.ts): that one is for a stored length and
// shows `—` for zero, which is wrong for a clock that starts at zero. Seconds are
// floored, not rounded, so the clock never reads a second the video hasn't reached.

/** `0` -> `0:00`; `655` -> `10:55`; `4844` -> `1:20:44`. Unknown or negative -> `0:00`. */
export function formatPlaybackClock(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return "0:00";
  const whole = Math.floor(totalSeconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const seconds = whole % 60;
  const twoDigits = (value: number) => String(value).padStart(2, "0");
  return hours > 0 ? `${hours}:${twoDigits(minutes)}:${twoDigits(seconds)}` : `${minutes}:${twoDigits(seconds)}`;
}

/** `current + delta`, kept inside `0..duration` (an unknown duration caps nothing above). */
export function clampSeekTime(current: number, delta: number, duration: number): number {
  const target = Math.max(0, current + delta);
  return Number.isFinite(duration) && duration > 0 ? Math.min(target, duration) : target;
}
