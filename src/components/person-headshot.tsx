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

type Size = "xs" | "sm" | "md" | "lg" | "xl";

export interface PersonHeadshotProps {
  /** A journal person: builds /api/journal/persons/[id]/photo. Omit when passing `src`. */
  personId?: number;
  /**
   * Any other person's headshot URL, with its own `?v=` cache-buster — the Video
   * Library's actors (migration 0206). When set, the picture renders from it and
   * `personId`, `headshotMimeType` and `version` are ignored.
   */
  src?: string;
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
  xl: "h-32 w-32 text-3xl",
};

export function PersonHeadshot({
  personId,
  src: givenSrc,
  displayName,
  headshotMimeType,
  version,
  size = "sm",
  className = "",
}: PersonHeadshotProps) {
  const journalSrc =
    headshotMimeType && personId !== undefined
      ? `/api/journal/persons/${personId}/photo${version ? `?v=${encodeURIComponent(version)}` : ""}`
      : undefined;
  const src = givenSrc ?? journalSrc;
  if (src) {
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
