import Link from "next/link";
import { splitChipOverflow } from "@/lib/shared/chip-overflow";
import type { TintColor } from "@/lib/shared/tint";

// The one way this app draws a user-uploaded icon that stands for a *named
// thing you classify by* — a journal tag or category, a journal location type,
// an expense category, an expense vendor.
//
// Before this existed the same <img> was copy-pasted in six places at three
// different sizes; `CategoryIconThumbnail` and `VendorIconThumbnail` in
// expense-shared were byte-for-byte identical and differed only in name.
//
// Deliberately NOT here: `Cover` in music-player-bar (album art, carries its own
// onError fallback state) and `CardThumbnail` in expense-shared (h-6 w-9 credit
// card art). Those are pictures, not glyphs; folding them in would turn this
// into a generic image box and lose the point.

/**
 * Icon sizes. `sm` is the compact-layout size, `lg` the full-layout one; `md`
 * sits between for rows that can't afford 40px.
 *
 * One table so an icon and its same-size spacer can never drift apart — that
 * pairing is the whole reason the spacer lives in here rather than at the call
 * site, where a size bump used to silently break column alignment.
 */
const SIZES = {
  // Inline with a line of small text — the Journal calendar's day-cell titles.
  xs: "h-3.5 w-3.5",
  sm: "h-7 w-7",
  md: "h-8 w-8",
  lg: "h-10 w-10",
} as const;

export type TaxonomyIconSize = keyof typeof SIZES;

export interface TaxonomyIconProps {
  /** The icon's bytes. Absent means this name has no icon — `fallback` decides. */
  url?: string;
  /** The tag/category/vendor name. Hover hint, and the alt text when `alt="name"`. */
  name: string;
  /** Default `"sm"`. */
  size?: TaxonomyIconSize;
  /**
   * What to draw when there is no `url`. `"none"` (default) renders nothing.
   * `"spacer"` renders an invisible box of the same size, so a column of names
   * beside a column of icons stays aligned when only some rows have one.
   */
  fallback?: "none" | "spacer";
  /**
   * `"none"` (default) marks the image decorative — correct when the row already
   * states the name in text beside it, which is the common case. `"name"` is for
   * when the icon is the only content of its link and a screen reader would
   * otherwise announce nothing.
   */
  alt?: "none" | "name";
  /** Caller-supplied classes, merged last so they win. */
  className?: string;
}

/**
 * A taxonomy icon.
 *
 * `object-contain`, not `cover`: these are glyphs, not photographs, and cover
 * silently crops a non-square upload's edges off. No border either — at these
 * sizes a `border-line` outline competes with the glyph's own edge instead of
 * giving it definition the way it did at 20px.
 *
 * Note the bytes are never resized on upload (`@/lib/shared/image-upload`
 * validates type and byte cap only), so the source is usually much larger than
 * the box and scales down cleanly.
 */
export function TaxonomyIcon({
  url,
  name,
  size = "sm",
  fallback = "none",
  alt = "none",
  className = "",
}: TaxonomyIconProps) {
  if (!url) {
    if (fallback === "none") return null;
    return <span aria-hidden="true" className={`${SIZES[size]} shrink-0 ${className}`} />;
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element -- icon bytes are served from our own DB-backed route, not a static asset next/image can optimize.
    <img
      src={url}
      alt={alt === "name" ? name : ""}
      title={name}
      loading="lazy"
      className={`${SIZES[size]} shrink-0 rounded object-contain ${className}`}
    />
  );
}

export interface TaxonomyChipProps {
  /** The icon's bytes. A chip with no icon still renders — the label carries it. */
  url?: string;
  /** The name, shown as the chip's label. */
  name: string;
  /** Icon size inside the chip. Default `"sm"`. */
  size?: TaxonomyIconSize;
  /**
   * Where the chip goes when clicked. Omit for a non-interactive chip — a real
   * `Link` is used when present so middle-click and ⌘-click open a new tab like
   * any other navigation.
   */
  href?: string;
  /** Hover hint. Falls back to the name. */
  title?: string;
  /**
   * Category or tag. Required: the module's Tags & Categories setting (Admin →
   * Display Settings) picks a style for each kind separately, and this is how the
   * chip knows which one it is.
   */
  kind: TaxonomyKind;
  /** The category's tint key, when it has one. Ignored by Classic. */
  tint?: TintColor | "";
  /**
   * Shows a × that calls this. Use inside a form field (TokenPicker does). Don't
   * combine with `href`: a button inside a link is invalid HTML.
   */
  onRemove?: () => void;
  /**
   * Which pre-setting look Classic keeps. `"chip"` (default) is the bordered pill
   * this component always drew; `"token"` is TokenPicker's brass mono pill. Only
   * matters while the module's style is Classic.
   */
  origin?: "chip" | "token";
  /** Caller-supplied classes, merged last so they win. */
  className?: string;
}

/** Category or tag: the two kinds the module setting styles separately. */
export type TaxonomyKind = "category" | "tag";

// Spelled out rather than interpolated, so Tailwind's scanner and a grep both see
// every class (design.md → Tinted surfaces). Only sets `--clip-tint-hue`.
const TINT_HUE_CLASS: Record<TintColor, string> = {
  rose: "clip-tint-rose",
  amber: "clip-tint-amber",
  sage: "clip-tint-sage",
  ocean: "clip-tint-ocean",
  indigo: "clip-tint-indigo",
  slate: "clip-tint-slate",
};

/**
 * The first character of a name, upper-cased — what a chip with no icon shows in
 * its icon box under the Icon-first style. `Array.from` so a leading emoji or
 * astral character is not cut in half.
 */
export function taxonomyMonogram(name: string): string {
  return (Array.from(name.trim())[0] ?? "?").toLocaleUpperCase();
}

/**
 * The hooks every style in globals.css (`.tx-chip`) reads. Shared with FilterTile
 * so the tile and the chip can never disagree about the contract.
 *
 * - `data-kind`   category | tag — which of the module's two styles applies
 * - `data-origin` chip | token | tile — which Classic look to keep, and the shape
 * - `data-size`   sm | md | lg — density; lg is the filter tile
 */
export function taxonomyChipData(
  kind: TaxonomyKind,
  origin: "chip" | "token" | "tile",
  size: "sm" | "md" | "lg",
  state: { selected?: boolean; unused?: boolean } = {},
) {
  return {
    "data-kind": kind,
    "data-origin": origin,
    "data-size": size,
    "data-selected": state.selected ? "true" : undefined,
    "data-unused": state.unused ? "true" : undefined,
  };
}

export function taxonomyTintClass(tint: TintColor | "" | undefined): string {
  return tint ? TINT_HUE_CLASS[tint] : "";
}

// The two Classic looks, byte-for-byte what each drew before the setting existed.
const CLASSIC_CHIP =
  "inline-flex max-w-full shrink-0 items-center gap-1.5 rounded-full border border-line bg-paper-raised py-0.5 pl-1 pr-2.5 text-xs text-ink";
const CLASSIC_TOKEN =
  "inline-flex items-center gap-1 rounded-full bg-brass-soft px-2 py-0.5 font-mono text-xs font-semibold text-brass-dark";

/**
 * A category or tag chip: icon beside its name, in a pill.
 *
 * What it looks like is the module's choice (Admin → Display Settings → Tags &
 * Categories): the module route wraps its pages in `data-chip-category` /
 * `data-chip-tag`, and `.tx-chip` rules in globals.css draw the picked style. With
 * no setting (Classic) the Tailwind classes below are the whole look, unchanged.
 *
 * Label beside rather than under: under repeats a name that is usually already
 * sitting next to the icon, and it truncates twice on a narrow row.
 */
export function TaxonomyChip({
  url,
  name,
  size = "sm",
  href,
  title,
  kind,
  tint,
  onRemove,
  origin = "chip",
  className = "",
}: TaxonomyChipProps) {
  const body = (
    <>
      {url ? (
        <TaxonomyIcon url={url} name={name} size={size} className="tx-chip-icon" />
      ) : (
        // Hidden in Classic and in the styles that draw a dot instead; Icon-first
        // shows it so an iconless chip keeps the same box as its neighbours.
        <span aria-hidden="true" className="tx-chip-mono hidden">
          {taxonomyMonogram(name)}
        </span>
      )}
      <span className="tx-chip-label truncate">{name}</span>
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${name}`}
          title={`Remove ${name}`}
          className="tx-chip-remove text-brass-dark/60 transition-colors hover:text-red-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
        >
          &times;
        </button>
      ) : null}
    </>
  );

  // `max-w-full` + the truncating label keeps one long name from pushing a row
  // of chips wider than its container.
  const shell = `tx-chip ${taxonomyTintClass(tint)} ${origin === "token" ? CLASSIC_TOKEN : CLASSIC_CHIP} ${className}`;
  const data = taxonomyChipData(kind, origin, size === "sm" ? "sm" : "md");

  if (!href) {
    return (
      <span title={title ?? name} className={shell} {...data}>
        {body}
      </span>
    );
  }

  return (
    <Link
      href={href}
      title={title ?? name}
      className={`${shell} transition-colors hover:border-brass hover:text-brass-dark`}
      {...data}
    >
      {body}
    </Link>
  );
}

/**
 * The first `limit` chips, plus a `+N` marker for the rest.
 *
 * A calendar entry row can carry several categories *and* several tags on one
 * truncating line that already competes with the title and the place name.
 * Chips are much wider than bare icons were, so the row is capped rather than
 * left to wrap — the full set is on the entry itself.
 */
export interface TaxonomyChipRowProps {
  /**
   * Every chip the row *could* show, in display order. An item's own `kind`
   * overrides the row's — for a row that mixes categories and tags.
   */
  items: { name: string; url?: string; href?: string; kind?: TaxonomyKind; tint?: TintColor | "" }[];
  /** The kind of every item that doesn't say otherwise. */
  kind: TaxonomyKind;
  /** How many to draw before collapsing into `+N`. Default `3`. */
  limit?: number;
  /** Icon size inside each chip. Default `"sm"`. */
  size?: TaxonomyIconSize;
  /** Caller-supplied classes, merged last so they win. */
  className?: string;
}

export function TaxonomyChipRow({
  items,
  kind,
  limit = 3,
  size = "sm",
  className = "",
}: TaxonomyChipRowProps) {
  if (items.length === 0) return null;

  // The capping rule is in lib so it can be tested; this file only draws.
  const { shown, hidden } = splitChipOverflow(items, limit);

  return (
    <span className={`flex min-w-0 items-center gap-1 ${className}`}>
      {shown.map((item) => (
        // Kind in the key: a category and a tag may share a name in a mixed row.
        <TaxonomyChip
          key={`${item.kind ?? kind}:${item.name}`}
          url={item.url}
          name={item.name}
          size={size}
          href={item.href}
          kind={item.kind ?? kind}
          tint={item.tint}
        />
      ))}
      {hidden.length > 0 ? (
        // Titled with the names it stands for, so the hidden set is one hover
        // away rather than lost.
        <span
          title={hidden.map((item) => item.name).join(", ")}
          data-size={size === "sm" ? "sm" : "md"}
          className="tx-chip-more shrink-0 rounded-full bg-brass-soft px-1.5 py-0.5 font-mono text-[0.625rem] font-semibold leading-none text-brass-dark"
        >
          +{hidden.length}
        </span>
      ) : null}
    </span>
  );
}
