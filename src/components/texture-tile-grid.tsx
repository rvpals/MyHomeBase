"use client";

// The tile grid a texture picker chooses from: a "None" tile, then one thumbnail
// per picture in the dashboard texture library.
//
// Only the grid. Each picker keeps its own heading, empty-library message and
// Strength slider, because those genuinely differ per screen (the slider's label,
// whether it shows, the help text under it).
//
// "None" is a tile rather than a Clear button beside the grid, so turning a texture
// off is the same gesture as choosing one.

import type { DashboardTextureItem } from "@/lib/dashboard-texture";

export interface TextureTileGridProps {
  /** The library's pictures. Render the caller's own empty message when this is empty. */
  textures: readonly DashboardTextureItem[];
  /** The chosen picture's id, or `undefined` for none. */
  selectedId: number | undefined;
  /** Raised with the picked id, or `undefined` when "None" is pressed. */
  onSelect: (id: number | undefined) => void;
  disabled?: boolean;
  /** The "None" tile's tooltip. Default "No texture". */
  noneTitle?: string;
  /** Caller-supplied classes (a top margin), merged last. */
  className?: string;
}

const TILE_SELECTED = "border-brass ring-2 ring-brass";
const TILE_IDLE = "border-line hover:border-brass/50";

function thumbnailUrl(item: DashboardTextureItem): string {
  return `/api/dashboard/texture?id=${item.id}&v=${encodeURIComponent(item.updatedAt)}`;
}

export function TextureTileGrid({
  textures,
  selectedId,
  onSelect,
  disabled = false,
  noneTitle = "No texture",
  className = "",
}: TextureTileGridProps) {
  return (
    <div className={`grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8 ${className}`}>
      <button
        type="button"
        onClick={() => onSelect(undefined)}
        disabled={disabled}
        title={noneTitle}
        aria-pressed={selectedId === undefined}
        className={`flex aspect-square items-center justify-center rounded-md border bg-paper text-xs text-muted transition-colors ${
          selectedId === undefined ? TILE_SELECTED : TILE_IDLE
        }`}
      >
        None
      </button>

      {textures.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => onSelect(item.id)}
          disabled={disabled}
          // The picture's name, because a tile of an abstract texture at 48px is not
          // something a reader can identify by sight.
          title={item.name}
          aria-pressed={selectedId === item.id}
          className={`overflow-hidden rounded-md border transition-colors ${
            selectedId === item.id ? TILE_SELECTED : TILE_IDLE
          }`}
        >
          {/* A plain `img`, not `next/image`: these are session-gated bytes from a
              route that already sets its own caching, and the optimizer cannot read
              them. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={thumbnailUrl(item)} alt={item.name} className="aspect-square w-full object-cover" />
        </button>
      ))}
    </div>
  );
}
