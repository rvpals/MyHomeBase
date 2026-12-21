// A brand's badge. First used by Household → Home Products (migration 0212) on the list,
// the cards and CoverFlow.
//
// Two shapes (Min, 2026-12-21):
//   - With a logo: a rounded-square tile, the logo large (3× the old round thumbnail)
//     with the name centred under it.
//   - Without a logo: a name-only pill, its text 2× the old size, so the badge never
//     disappears just because no logo was uploaded (Min, 2026-12-20).
// Both carry a layered drop shadow so the badge reads as lifted off the page (3D).
//
// Not `TaxonomyChip`: that chip takes the module's category/tag theme and assumes the
// page's own background. This badge is also laid over product photographs (the
// `overlay` variant), where it needs a solid, lifted surface to stay readable against
// any picture.
//
// Pure presentation: props in, nothing out. Same on a phone; the size is a prop, not a
// viewport read.

type Variant = "inline" | "overlay";
type Size = "sm" | "md";

export interface BrandBadgeProps {
  /** The brand's name, always shown. */
  name: string;
  /** The logo's URL. Absent means a name-only pill. */
  logoUrl?: string;
  /**
   * `"inline"` (default) for a list cell or caption: the page's paper surface with a
   * hairline border. `"overlay"` for a corner of a picture: solid, more strongly
   * shadowed, so a busy photograph behind it can't swallow it.
   */
  variant?: Variant;
  /** `"sm"` (default) for list rows and card corners, `"md"` for the CoverFlow cover. */
  size?: Size;
  /** Caller-supplied classes, merged last so they win (e.g. absolute positioning). */
  className?: string;
}

// The 3D lift: a tight contact shadow plus a soft, offset ambient one.
const VARIANT_CLASSES: Record<Variant, string> = {
  inline:
    "border border-line bg-paper shadow-[0_1px_1px_rgb(0_0_0/0.08),0_4px_8px_-2px_rgb(0_0_0/0.18)]",
  overlay:
    "border border-line bg-paper/95 backdrop-blur-sm shadow-[0_1px_2px_rgb(0_0_0/0.15),0_8px_16px_-4px_rgb(0_0_0/0.35)]",
};

// The logo tile's own lift inside the badge, plus a faint ring so a white logo still
// has an edge.
const LOGO_DEPTH =
  "ring-1 ring-black/5 shadow-[0_1px_1px_rgb(0_0_0/0.10),0_3px_6px_-1px_rgb(0_0_0/0.22)]";

/**
 * Per size. `logo*`: the tile (logo 60px / 72px, 3× the old 20px / 24px) and the name's
 * text under it. `text`: the name-only pill (text 2× the old xs / sm).
 */
const SIZE_CLASSES: Record<
  Size,
  { tile: string; logo: string; logoName: string; text: string }
> = {
  sm: {
    tile: "gap-1 rounded-xl p-1.5",
    logo: "h-15 w-15 rounded-lg",
    logoName: "text-xs",
    text: "px-4 py-1 text-2xl",
  },
  md: {
    tile: "gap-1.5 rounded-2xl p-2",
    logo: "h-18 w-18 rounded-xl",
    logoName: "text-sm",
    text: "px-5 py-1.5 text-[1.75rem]",
  },
};

export function BrandBadge({
  name,
  logoUrl,
  variant = "inline",
  size = "sm",
  className = "",
}: BrandBadgeProps) {
  const sizes = SIZE_CLASSES[size];

  if (!logoUrl) {
    return (
      <span
        title={name}
        className={`inline-flex max-w-full items-center rounded-full font-medium leading-tight text-ink ${sizes.text} ${VARIANT_CLASSES[variant]} ${className}`}
      >
        <span className="truncate">{name}</span>
      </span>
    );
  }

  return (
    <span
      title={name}
      className={`inline-flex max-w-full flex-col items-center font-medium text-ink ${sizes.tile} ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- logo bytes come from our own DB-backed route, not a static asset next/image can optimize. */}
      <img
        src={logoUrl}
        alt=""
        loading="lazy"
        draggable={false}
        className={`${sizes.logo} ${LOGO_DEPTH} shrink-0 bg-paper object-contain`}
      />
      <span className={`max-w-full truncate text-center leading-tight ${sizes.logoName}`}>{name}</span>
    </span>
  );
}
