// The dashed "nothing here yet" box a screen or card shows in place of empty content.
//
// Two sizes, because two were already in use everywhere:
//   page -- a whole screen or section has nothing to show (rounded-xl, p-8)
//   card -- one card's body has nothing to show (rounded-md, p-4)
//
// Renders a <p>: the message is a sentence, with at most inline emphasis
// (`<span className="text-ink">`). Put block content somewhere else.

import { type ReactNode } from "react";

type EmptyStateSize = "page" | "card";

export interface EmptyStateProps {
  /** The message: a sentence, inline markup only. */
  children: ReactNode;
  /** `page` for an empty screen or section, `card` inside one card. Default `page`. */
  size?: EmptyStateSize;
  /** Caller-supplied classes (a margin like `mt-2`), merged last. */
  className?: string;
}

const sizeClasses: Record<EmptyStateSize, string> = {
  page: "rounded-xl p-8",
  card: "rounded-md p-4",
};

export function EmptyState({ children, size = "page", className = "" }: EmptyStateProps) {
  return (
    <p
      className={`${sizeClasses[size]} border border-dashed border-line text-center text-sm text-muted ${className}`}
    >
      {children}
    </p>
  );
}
