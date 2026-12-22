// Video Library → "Capture 2 sample screenshots automatically" (Min, 2026-12-22), and the
// intake Autopilot that uses the same rule.
//
// Where in a video to grab frames without anyone scrubbing: the screen seeks its own
// `<video>` to these times and grabs each one. Pure, so the times are tested here and the
// screens only seek and draw.

/** How many screenshots the button (and Autopilot) takes. */
export const SAMPLE_SCREENSHOT_COUNT = 2;

/**
 * The stretch of the video samples come from, as fractions of its length: the opening
 * and closing 15% are left out, where intros, logos and credits sit.
 */
export const SAMPLE_WINDOW_START = 0.15;
export const SAMPLE_WINDOW_END = 0.85;

/**
 * Autopilot's thumbnail, for a video that arrives without one (Min, 2026-12-22): the 5th
 * frame from the start. A browser does not report a file's frame rate, so it is taken as
 * `ASSUMED_FRAME_RATE`.
 */
export const AUTOPILOT_THUMBNAIL_FRAME = 5;
export const ASSUMED_FRAME_RATE = 30;

/**
 * `count` times, in order, one random point inside each of `count` equal bands of the
 * sample window — so two samples always come from different halves of it. `random`
 * returns [0, 1); tests pass a fixed one.
 */
export function sampleFrameTimes(
  durationSeconds: number,
  count: number = SAMPLE_SCREENSHOT_COUNT,
  random: () => number = Math.random,
): number[] {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    throw new Error("The video's length is not known yet, so no frame can be sampled.");
  }
  if (!Number.isInteger(count) || count < 1) throw new Error("Sample at least one frame.");
  const start = durationSeconds * SAMPLE_WINDOW_START;
  const band = (durationSeconds * (SAMPLE_WINDOW_END - SAMPLE_WINDOW_START)) / count;
  return Array.from({ length: count }, (_, index) => {
    const draw = Math.min(Math.max(random(), 0), 0.999999);
    return start + band * (index + draw);
  });
}

/**
 * The time of a frame by its number from 1, aimed at the middle of the frame so a seek
 * lands on it rather than on the edge of the one before. Never past the video's end.
 */
export function frameNumberTime(
  frameNumber: number,
  durationSeconds: number,
  frameRate: number = ASSUMED_FRAME_RATE,
): number {
  if (!Number.isInteger(frameNumber) || frameNumber < 1) throw new Error("Frames are numbered from 1.");
  if (!Number.isFinite(frameRate) || frameRate <= 0) throw new Error("The frame rate must be above zero.");
  const time = (frameNumber - 0.5) / frameRate;
  return Number.isFinite(durationSeconds) && durationSeconds > 0 ? Math.min(time, durationSeconds) : time;
}
