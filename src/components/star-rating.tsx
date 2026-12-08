"use client";

// A row of stars for a 0–N rating: editable (each star a button) or read-only (a quiet
// mark on a card or a row).
//
//   <StarRating value={rating} onChange={setRating} label="Personal rating" />
//   <StarRating value={rating} size="sm" />          // read-only: no onChange
//
// Clicking the star that is already the rating clears it (0), so a rating can be taken
// back without a separate control. Pure presentation: the caller decides what a change
// means and saves it.
//
// The stars are a state glyph (how many are lit), so a bare TreeIcon, not an icon slot —
// see coding-guide.md → "Icons: use a slot, not a bare glyph name".

import { TreeIcon } from "@/components/tree-icons";

type Size = "sm" | "md";

export interface StarRatingProps {
  /** Lit stars, 0 = none. Clamped into 0..max. */
  value: number;
  /** Raised with the new rating (0 when the current star is clicked again). Omit for read-only. */
  onChange?: (value: number) => void;
  /** How many stars. Defaults to 5. */
  max?: number;
  /** `sm` for cards and rows, `md` (default) for an editor. */
  size?: Size;
  disabled?: boolean;
  /** The control's accessible name, e.g. "Personal rating". */
  label?: string;
  /** Caller-supplied classes, merged last so they win. */
  className?: string;
}

const sizeClasses: Record<Size, string> = {
  sm: "h-3.5 w-3.5",
  md: "h-6 w-6",
};

export function StarRating({
  value,
  onChange,
  max = 5,
  size = "md",
  disabled = false,
  label = "Rating",
  className = "",
}: StarRatingProps) {
  const lit = Math.max(0, Math.min(max, Math.round(value)));
  const stars = Array.from({ length: max }, (_, index) => index + 1);

  if (onChange === undefined) {
    return (
      <span role="img" aria-label={`${label}: ${lit} of ${max}`} className={`inline-flex gap-0.5 text-brass ${className}`}>
        {stars.map((star) => (
          <TreeIcon
            key={star}
            name={star <= lit ? "star-filled" : "star"}
            className={`${sizeClasses[size]} ${star <= lit ? "" : "text-muted opacity-50"}`}
          />
        ))}
      </span>
    );
  }

  return (
    <span role="group" aria-label={label} className={`inline-flex gap-1 ${className}`}>
      {stars.map((star) => (
        <button
          key={star}
          type="button"
          disabled={disabled}
          aria-pressed={star <= lit}
          aria-label={star === lit ? `${star} of ${max} — press to clear` : `${star} of ${max}`}
          title={star === lit ? "Clear the rating" : `${star} star${star === 1 ? "" : "s"}`}
          onClick={() => onChange(star === lit ? 0 : star)}
          className="rounded text-brass transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none"
        >
          <TreeIcon
            name={star <= lit ? "star-filled" : "star"}
            className={`${sizeClasses[size]} ${star <= lit ? "" : "text-muted"}`}
          />
        </button>
      ))}
    </span>
  );
}
