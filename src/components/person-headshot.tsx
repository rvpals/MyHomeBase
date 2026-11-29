// A journal person's headshot (migration 0189), or an initials circle when they
// have none. The Journal sibling of `Avatar`: same shape, but the bytes come
// from /api/journal/persons/[id]/photo and the fallback shows two initials,
// because people in a journal are far more likely than app users to share a
// first letter.
//
// Pure presentation: the src is a URL built from `personId`. `personInitials` is
// a pure string function from the journal library — the one rule for initials,
// shared with the CLI.

import { personInitials } from "@/lib/journal";

type Size = "xs" | "sm" | "md" | "lg";

export interface PersonHeadshotProps {
  personId: number;
  displayName: string;
  /** Set when a headshot is stored; otherwise the initials circle renders. */
  headshotMimeType?: string;
  /** Cache-buster — pass the person's `updatedAt`, so a replaced photo isn't served stale. */
  version?: string;
  size?: Size;
  className?: string;
}

const SIZE_CLASSES: Record<Size, string> = {
  xs: "h-5 w-5 text-[9px]",
  sm: "h-7 w-7 text-[11px]",
  md: "h-10 w-10 text-sm",
  lg: "h-20 w-20 text-xl",
};

export function PersonHeadshot({
  personId,
  displayName,
  headshotMimeType,
  version,
  size = "sm",
  className = "",
}: PersonHeadshotProps) {
  if (headshotMimeType) {
    const base = `/api/journal/persons/${personId}/photo`;
    const src = version ? `${base}?v=${encodeURIComponent(version)}` : base;
    return (
      // eslint-disable-next-line @next/next/no-img-element -- bytes come from our own DB-backed route, not a static asset next/image can optimize.
      <img
        src={src}
        alt=""
        className={`shrink-0 rounded-full object-cover ${SIZE_CLASSES[size]} ${className}`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full bg-brass-soft font-semibold text-brass-dark ${SIZE_CLASSES[size]} ${className}`}
    >
      {personInitials(displayName)}
    </span>
  );
}
