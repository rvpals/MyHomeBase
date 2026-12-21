// A brand's badge: its logo beside its name, in a pill. First used by Household → Home
// Products (migration 0212) on the list, the cards and CoverFlow.
//
// Not `TaxonomyChip`: that chip takes the module's category/tag theme and assumes the
// page's own background. This badge is also laid over product photographs (the
// `overlay` variant), where it needs a solid, slightly lifted surface to stay readable
// against any picture.
//
// A brand with no logo is a name-only pill (Min, 2026-12-20), so the badge never
// disappears just because no logo was uploaded.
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
   * hairline border. `"overlay"` for a corner of a picture: solid, shadowed, so a busy
   * photograph behind it can't swallow it.
   */
  variant?: Variant;
  /** `"sm"` (default) for list rows and card corners, `"md"` for the CoverFlow cover. */
  size?: Size;
  /** Caller-supplied classes, merged last so they win (e.g. absolute positioning). */
  className?: string;
}

const VARIANT_CLASSES: Record<Variant, string> = {
  inline: "border border-line bg-paper",
  overlay: "border border-line bg-paper/95 shadow-sm backdrop-blur-sm",
};

/**
 * Per size: the pill's text and padding, its tighter left padding when a round logo
 * sits at the edge, and the logo's box.
 */
const SIZE_CLASSES: Record<Size, { pill: string; left: string; leftWithLogo: string; logo: string }> = {
  sm: { pill: "gap-1.5 py-0.5 pr-2 text-xs", left: "pl-2", leftWithLogo: "pl-1", logo: "h-5 w-5" },
  md: { pill: "gap-2 py-1 pr-2.5 text-sm", left: "pl-2.5", leftWithLogo: "pl-1.5", logo: "h-6 w-6" },
};

export function BrandBadge({
  name,
  logoUrl,
  variant = "inline",
  size = "sm",
  className = "",
}: BrandBadgeProps) {
  const sizes = SIZE_CLASSES[size];
  return (
    <span
      title={name}
      className={`inline-flex max-w-full items-center rounded-full font-medium text-ink ${sizes.pill} ${
        logoUrl ? sizes.leftWithLogo : sizes.left
      } ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {logoUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- logo bytes come from our own DB-backed route, not a static asset next/image can optimize.
        <img
          src={logoUrl}
          alt=""
          loading="lazy"
          draggable={false}
          className={`${sizes.logo} shrink-0 rounded-full object-contain`}
        />
      )}
      <span className="truncate">{name}</span>
    </span>
  );
}
