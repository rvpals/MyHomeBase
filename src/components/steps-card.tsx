// A numbered how-to: the steps a reader follows somewhere else (another app's
// settings, a device) before coming back to finish here.
//
// Calm surface, per design.md → "cards are calm": hairline border on the raised
// paper, no hover treatment, because nothing in it is clickable as a whole. The
// numbers are brass-soft chips so the sequence reads at a glance.
//
// Phone: unchanged in shape, it's a single column already; the padding steps
// down one notch below 1024px via `max-lg:`.

import { type ReactNode } from "react";

export interface StepsCardProps {
  /** Optional heading above the steps. */
  title?: ReactNode;
  /** The steps, in order. Each may hold inline markup (bold, a link, a code span). */
  steps: ReactNode[];
  /** Optional line under the steps — a caution or a "why", in muted text. */
  note?: ReactNode;
  /** Caller-supplied classes, merged last so they win. */
  className?: string;
}

export function StepsCard({ title, steps, note, className = "" }: StepsCardProps) {
  return (
    <div
      className={`rounded-xl border border-line bg-paper-raised px-4 py-3 max-lg:px-3 ${className}`}
    >
      {title && <p className="mb-2 text-sm font-medium text-ink">{title}</p>}
      <ol className="flex flex-col gap-2">
        {steps.map((step, index) => (
          <li key={index} className="flex items-start gap-2 text-sm text-ink">
            <span
              aria-hidden="true"
              className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brass-soft text-xs font-medium text-brass-dark"
            >
              {index + 1}
            </span>
            <span className="min-w-0 [overflow-wrap:anywhere]">{step}</span>
          </li>
        ))}
      </ol>
      {note && <p className="mt-3 text-xs text-muted">{note}</p>}
    </div>
  );
}
