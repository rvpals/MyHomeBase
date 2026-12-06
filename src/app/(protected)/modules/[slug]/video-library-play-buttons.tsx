"use client";

import { useIsCompact } from "@/components/viewport-context";
import { VideoPlayer } from "@/components/video-player";
import { guessVrFormatFromName } from "@/lib/video/formats";
import type { Video } from "@/lib/video-library/types";

// The Video Library's Play control, shared by its Home screen, Video Tree and Edit.
// Route-local rather than in src/components: it knows a Video's shape and this module's
// phone rule, which no other screen shares.
//
// - One part: a single "▶ Play" (or "▶ Play in VR").
// - Several parts: "▶ Part 1 · ▶ Part 2 …", each starting there and running on through
//   the rest (the player moves to the next part by itself).
// - Compact layout + VR video: no player — a phone browser cannot do VR justice, so the
//   button says so instead (Min, 2026-12-05). Flat videos play on the phone as normal.

export function VideoLibraryPlayButtons({
  video,
  playPaths,
  className = "",
}: {
  video: Pick<Video, "isVr" | "files">;
  /** Each part's full server path, in play order. Empty when no library folder is set. */
  playPaths: string[];
  className?: string;
}) {
  const isCompact = useIsCompact();
  if (playPaths.length === 0) return null;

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

  // The layout from the first part's original name, where cameras and studios mark it
  // (`_180_LR`, `_TB`) — the library name (`CODE.mp4`) has lost those markers.
  const mode = video.isVr ? guessVrFormatFromName(video.files[0]?.originalFileName ?? "") : "flat";
  const verb = video.isVr ? "▶ Play in VR" : "▶ Play";

  if (playPaths.length === 1) {
    return <VideoPlayer file={playPaths[0]} mode={mode} label={verb} className={className} />;
  }

  return (
    <div className={`flex flex-wrap gap-1.5 ${className}`}>
      {playPaths.map((path, index) => (
        <VideoPlayer key={path} file={path} parts={playPaths} mode={mode} label={`▶ Part ${index + 1}`} />
      ))}
    </div>
  );
}
