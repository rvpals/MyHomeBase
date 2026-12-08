"use client";

import { useSyncExternalStore } from "react";
import { UNPLAYABLE_VIDEO_NOTE, videoContainerOf } from "@/lib/video/formats";

// "May not play in this browser" (V19): a quiet mark on a video file whose container this
// browser says it can't play (`canPlayType` answers ""). Route-local: only the Video
// Library's Intake shows it. Best-effort by nature — a browser that answers "maybe" can
// still fail on the codecs inside, so silence is not a promise.
//
// `useSyncExternalStore` with a server snapshot of "fine", so the server render and the
// first client render agree, and the browser's answer arrives without a setState-in-effect.

const answers = new Map<string, boolean>();

/** Whether this browser claims it can play the type; cached, since the answer never changes. */
function browserCanPlay(type: string): boolean {
  const cached = answers.get(type);
  if (cached !== undefined) return cached;
  const answer = document.createElement("video").canPlayType(type) !== "";
  answers.set(type, answer);
  return answer;
}

const subscribe = () => () => {};

export function VideoPlayHint({ fileName }: { fileName: string }) {
  const container = videoContainerOf(fileName);
  const probe = container?.probeType ?? "video/mp4";
  const canPlay = useSyncExternalStore(subscribe, () => browserCanPlay(probe), () => true);
  if (container === undefined) return null;
  // No browser at all (an AVI): said plainly, not as a "may".
  if (!container.playable) {
    return (
      <span
        className="self-center text-xs text-muted"
        title={`${container.label} files are catalogued here, but no browser plays them: no Preview, no frame grab.`}
      >
        {container.label} — {UNPLAYABLE_VIDEO_NOTE}
      </span>
    );
  }
  if (canPlay) return null;
  return (
    <span
      className="self-center text-xs text-muted"
      title={`This browser says it can't play ${container.label} files. It may still play on another device, such as the headset.`}
    >
      May not play in this browser ({container.label})
    </span>
  );
}
