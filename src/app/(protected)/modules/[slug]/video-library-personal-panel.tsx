"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { StarRating } from "@/components/star-rating";
import { notifyResult } from "@/components/toast-notify";
import { VIDEO_PERSONAL_NOTE_MAX } from "@/lib/video-library/schema";
import type { Video } from "@/lib/video-library/types";
import { setVideoPersonalAction } from "./video-library-actions";

// A video's personal rating and personal note (migration 0202) — one shared value per
// video for the household. The Edit screen's Personal tab and the Video Tree's
// picked-video panel both render this. Route-local: it knows a Video and this module's
// action.
//
// Saved apart from the Details form, each on its own: a star on the click (the current
// star again clears it), the note when its box loses focus and has changed. Each save
// names only its own field, so the two can never overwrite each other.
//
// Narrow: the stars and the note box stack full width; nothing here is wider than a phone.

const NOTE_CLASS =
  "w-full rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";

export function VideoPersonalPanel({
  video,
  compact = false,
}: {
  video: Pick<Video, "id" | "title" | "personalRating" | "personalNote">;
  /** The Tree panel's tighter form: no heading text, a shorter box. */
  compact?: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [rating, setRating] = useState(video.personalRating);
  const [note, setNote] = useState(video.personalNote);
  const [savedNote, setSavedNote] = useState(video.personalNote);

  function changeRating(next: number) {
    const previous = rating;
    setRating(next);
    startTransition(async () => {
      const result = await setVideoPersonalAction({ videoId: video.id, rating: next });
      notifyResult(result, next === 0 ? "Rating cleared" : `Rated ${next} of 5`, "save the rating");
      if (result.ok) router.refresh();
      else setRating(previous);
    });
  }

  function saveNote() {
    if (note.trim() === savedNote.trim()) return;
    startTransition(async () => {
      const result = await setVideoPersonalAction({ videoId: video.id, note });
      notifyResult(result, "Note saved", "save the note");
      if (result.ok) {
        setSavedNote(note.trim());
        router.refresh();
      }
    });
  }

  return (
    <div className="flex flex-col gap-4">
      {!compact && (
        <p className="text-sm text-muted">
          Your household&apos;s own rating and note for this video. Each saves by itself — a star when you click it, the
          note when you leave the box — separately from the Details tab&apos;s Save changes.
        </p>
      )}

      <div className="flex flex-col gap-1">
        <span className="text-xs font-medium uppercase tracking-wide text-muted">Personal rating</span>
        <StarRating
          value={rating}
          onChange={changeRating}
          disabled={isPending}
          size={compact ? "sm" : "md"}
          label={`Personal rating for “${video.title}”`}
        />
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-xs font-medium uppercase tracking-wide text-muted">Personal note</span>
        <textarea
          className={`${NOTE_CLASS} ${compact ? "min-h-16" : "min-h-28"}`}
          value={note}
          maxLength={VIDEO_PERSONAL_NOTE_MAX}
          placeholder="Anything worth remembering about this video."
          onChange={(event) => setNote(event.target.value)}
          onBlur={saveNote}
        />
        <span className="self-end text-xs text-muted tabular-nums">
          {note.length} / {VIDEO_PERSONAL_NOTE_MAX}
        </span>
      </label>
    </div>
  );
}
