// ComboGroupTile — a taxonomy-combo group's square tile: its uploaded icon, or its
// initial when it has none, so a tile is never blank. `group: null` is the Ungrouped
// bucket, which shows a dash. Decorative (`aria-hidden`): the caller labels it.
//
// Used by TaxonomyComboPicker and TaxonomyComboManager, in My Journal, the Video Library
// and the Document Library. Registered in components.md.

import type { TaxonomyComboGroupRef } from "@/lib/shared/taxonomy-combos";

export interface ComboGroupTileProps {
  /** The group, or `null` for Ungrouped. */
  group: TaxonomyComboGroupRef | null;
  /** Where the group's icon is served from, or undefined when it has none. */
  iconUrl?: string;
  /** An object URL for a chosen-but-not-uploaded file, shown in place of the icon. */
  pendingUrl?: string;
  /** Size and any extra classes. Defaults to a 40px tile. */
  className?: string;
}

export function ComboGroupTile({ group, iconUrl, pendingUrl, className = "h-10 w-10" }: ComboGroupTileProps) {
  const url = pendingUrl ?? iconUrl;
  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- icon bytes come from a DB-backed route, not a static asset next/image can optimize.
      <img src={url} alt="" aria-hidden className={`${className} shrink-0 rounded-lg border border-line object-cover`} />
    );
  }
  return (
    <span
      aria-hidden
      className={`${className} flex shrink-0 items-center justify-center rounded-lg border border-line bg-brass-soft font-semibold text-brass-dark`}
    >
      {group ? group.name.trim().charAt(0).toUpperCase() : "–"}
    </span>
  );
}
