"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/button";
import { Modal } from "@/components/modal";
import { notifyResult } from "@/components/toast-notify";
import { useVideoPlayback } from "@/components/video-player";
import { useIsCompact } from "@/components/viewport-context";
import { formatBytes } from "@/lib/system-info/format-bytes";
import { guessVrFormatFromName, isPlayableVideoFileName } from "@/lib/video/formats";
import type { Video } from "@/lib/video-library/types";
import { deleteVideoAction } from "./video-library-actions";

// Video Review's per-row ▶ / ✕. Route-local: it knows this screen's row and nothing else.
//
// - ▶ previews THIS file from the start: no resume save, no bookmarks — a quick look at
//   a possible duplicate shouldn't move the reader's resume spot. Hidden when there is
//   nothing to play (a missing file, no library folder), for an AVI, and for VR on a
//   phone — the same rules as the library's Play button.
// - ✕ deletes the whole video FOR GOOD — entry, every part's file, screenshots (Min,
//   2026-12-17) — after one confirm. Not the bin: this screen exists to free duplicates.

export function VideoLibraryReviewRowActions({
  video,
  playPath,
  originalFileName,
}: {
  video: Pick<Video, "id" | "title" | "videoCode" | "isVr" | "fileSizeBytes"> & { partCount: number };
  /** This row's file, full server path; `""` when it can't be played. */
  playPath: string;
  /** The row's original name, where VR layout markers (`_180_LR`) survive. */
  originalFileName: string;
}) {
  const router = useRouter();
  const isCompact = useIsCompact();
  const [isConfirming, setIsConfirming] = useState(false);
  const [error, setError] = useState<string>();
  const [isPending, startTransition] = useTransition();
  const playback = useVideoPlayback({
    mode: video.isVr ? guessVrFormatFromName(originalFileName) : "flat",
  });

  const canPlay = playPath !== "" && isPlayableVideoFileName(playPath) && !(video.isVr && isCompact);

  function confirmDelete() {
    setError(undefined);
    startTransition(async () => {
      const result = await deleteVideoAction(video.id, true);
      notifyResult(result, "Video deleted", "delete the video");
      if (!result.ok) {
        setError(result.error ?? "Could not delete that video.");
        return;
      }
      setIsConfirming(false);
      router.refresh();
    });
  }

  return (
    <div className="flex shrink-0 items-center gap-1.5">
      {canPlay && (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => playback.play(playPath)}
          disabled={playback.isPlaying}
          title={video.isVr ? "Preview in VR" : "Preview"}
          ariaLabel={`Preview ${video.title}`}
          className="max-lg:min-h-11 max-lg:min-w-11"
        >
          ▶
        </Button>
      )}
      <Button
        size="sm"
        variant="danger"
        onClick={() => setIsConfirming(true)}
        disabled={isPending}
        title="Delete this video for good"
        ariaLabel={`Delete ${video.title}`}
        className="max-lg:min-h-11 max-lg:min-w-11"
      >
        ✕
      </Button>

      {isConfirming && (
        <Modal
          title="Delete this video for good?"
          onClose={() => {
            if (!isPending) setIsConfirming(false);
          }}
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="secondary" disabled={isPending} onClick={() => setIsConfirming(false)}>
                Cancel
              </Button>
              <Button variant="danger" disabled={isPending} onClick={confirmDelete}>
                {isPending ? "Deleting…" : "Delete for good"}
              </Button>
            </div>
          }
        >
          <div className="flex flex-col gap-3 text-sm">
            <p className="text-ink">
              <strong>{video.title}</strong>
              {video.videoCode !== "" && ` (${video.videoCode})`}
            </p>
            <p className="text-xs text-muted">
              {`The entry, ${video.partCount === 1 ? "its video file" : `all ${video.partCount} of its video files`} (${formatBytes(video.fileSizeBytes)}) and its screenshots are removed permanently. This cannot be undone.`}
            </p>
            {error && (
              <p role="alert" className="rounded-md border border-line bg-paper px-3 py-2 text-ink">
                {error}
              </p>
            )}
          </div>
        </Modal>
      )}

      {playback.player}
    </div>
  );
}
