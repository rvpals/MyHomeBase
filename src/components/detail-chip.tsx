"use client";

// A tappable pill that stands for a group of fields on a compact form: empty, it
// shows the group's name with a dashed edge ("Tags"); filled, it goes solid and
// shows a summary of what is in it ("beach · winter +1"). Tapping it opens
// wherever those fields are edited — the caller decides (the phone entry form
// opens a bottom sheet).
//
// Pure presentation: the summary text is the caller's, computed in lib
// (`summarizeNames` and friends in src/lib/journal), so the chip never decides
// what a field's value "says".

import { type ReactNode } from "react";

export interface DetailChipProps {
  /** The group's name, shown when empty and always announced to screen readers. */
  label: string;
  /** What the group holds now. Empty string means "nothing yet". */
  summary?: string;
  /** How many items the summary left out; rendered as "+N" when above zero. */
  more?: number;
  /** A small glyph before the text — a `SlotIcon` at the call site. */
  icon?: ReactNode;
  /** Marks the group as needing attention (an invalid value inside). */
  isInvalid?: boolean;
  onClick: () => void;
  disabled?: boolean;
  /** Caller-supplied classes, merged last so they win. */
  className?: string;
}

export function DetailChip({
  label,
  summary = "",
  more = 0,
  icon,
  isInvalid = false,
  onClick,
  disabled = false,
  className = "",
}: DetailChipProps) {
  const isSet = summary !== "";

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      // The visible text is the summary once set, so the group's name has to be
      // in the accessible name or "beach · winter" reads with no context.
      aria-label={isSet ? `${label}: ${summary}${more > 0 ? ` and ${more} more` : ""}` : `Add ${label.toLowerCase()}`}
      className={`inline-flex h-9 max-w-full shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass disabled:opacity-50 ${
        isInvalid
          ? "border border-red-400 text-ink"
          : isSet
            ? "border border-brass-dark bg-brass-soft text-ink"
            : "border border-dashed border-line text-muted hover:text-ink"
      } ${className}`}
    >
      {icon && (
        <span aria-hidden className={`flex shrink-0 ${isSet ? "text-brass" : ""}`}>
          {icon}
        </span>
      )}
      <span className="truncate">{isSet ? summary : label}</span>
      {more > 0 && <span className="shrink-0 text-[11px] font-semibold text-brass">+{more}</span>}
    </button>
  );
}
