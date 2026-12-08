import { formatDuration } from "@/lib/video-library/schema";
import type { ResumePoint } from "@/lib/video-library/types";

// The Video Library's "you stopped here" marks (migration 0201): a thin bar along the
// bottom of a card's thumbnail, and a line with the time on a card or a list row.
// Route-local: they know a ResumePoint, which no other module has.
//
// Both read the screen's data as the page loaded it. The play buttons refresh the page
// when the player closes, so a mark catches up once a viewing ends.

/** "42:10 of 58:30", with "Part 2 · " in front for a split video. */
export function describeResumePoint(resume: ResumePoint): string {
  const time =
    resume.partDurationSeconds > 0
      ? `${formatDuration(resume.positionSeconds)} of ${formatDuration(resume.partDurationSeconds)}`
      : formatDuration(resume.positionSeconds);
  return resume.partCount > 1 ? `Part ${resume.partIndex + 1} · ${time}` : time;
}

/** How far through, as a width. A sliver even at 0, so a saved spot is always visible. */
function progressWidth(resume: ResumePoint): string {
  return `${Math.max(2, Math.round(resume.progress * 100))}%`;
}

/** Along the bottom edge of a thumbnail. The parent must be `relative`. */
export function VideoResumeBar({ resume }: { resume: ResumePoint }) {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-black/50">
      <span className="block h-full bg-brass" style={{ width: progressWidth(resume) }} />
    </span>
  );
}

/** A line under the title: a short bar and "Resume at 42:10 of 58:30". */
export function VideoResumeLabel({ resume, className = "" }: { resume: ResumePoint; className?: string }) {
  const text = describeResumePoint(resume);
  return (
    <span className={`flex items-center gap-2 text-xs text-brass-dark ${className}`} title={`You stopped at ${text}`}>
      <span aria-hidden="true" className="h-1 w-12 shrink-0 overflow-hidden rounded-full bg-line">
        <span className="block h-full bg-brass" style={{ width: progressWidth(resume) }} />
      </span>
      <span className="tabular-nums">Resume at {text}</span>
    </span>
  );
}
