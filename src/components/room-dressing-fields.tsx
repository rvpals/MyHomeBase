"use client";

// How a walk-through room is dressed, as form fields (2026-12-31), shared by Picture
// Gallery → Exhibitions → Room settings and Video Library → Library View → Library
// settings: the room's size, its floor (wood, or a drawn carpet in a pattern and colour,
// or a carpet picture from the texture library), its walls (a drawn finish, or a wall
// picture, in the theme's colour or a chosen one), and its furniture and plants.
//
// Fields only: the module's form around it owns the draft's saving, its buttons, its
// busy state and where it sits (a dialog, a tab). Each module turns its own settings
// into a `RoomDressing` and back, so how it STORES them stays its own.
//
// Narrow behaviour: the same fields. The choice rows wrap; the picture grids step down
// to four columns (TextureTileGrid's own grid).

import { Button } from "@/components/button";
import { ColorField } from "@/components/color-field";
import { TextureTileGrid } from "@/components/texture-tile-grid";
import { ToggleSwitch } from "@/components/toggle-switch";
import type { DashboardTextureItem } from "@/lib/dashboard-texture";
import {
  CARPET_COLORS,
  CARPET_PATTERNS,
  WALL_TEXTURES,
  type CarpetColor,
  type CarpetPattern,
  type FloorKind,
  type WallTexture,
} from "@/lib/room-dressing";

/** One room's dressing, as the fields edit it. */
export interface RoomDressing<Size extends string = string> {
  size: Size;
  floor: FloorKind;
  carpetPattern: CarpetPattern;
  /** Undefined for the theme's own carpet colour. */
  carpetColor: CarpetColor | undefined;
  /** A `carpet` picture in the texture library, replacing the drawn carpet; undefined for none. */
  carpetPictureId: number | undefined;
  wallTexture: WallTexture;
  /** A `wall` picture in the texture library, replacing the drawn finish; undefined for none. */
  wallPictureId: number | undefined;
  /** The wall colour as typed (`#rrggbb` once valid), or undefined for the theme's. */
  wallColor: string | undefined;
  furniture: boolean;
  plants: boolean;
}

const PATTERN_LABELS: Record<CarpetPattern, string> = {
  plain: "Plain",
  stripes: "Stripes",
  diamond: "Diamond",
  bordered: "Bordered",
  medallion: "Persian medallion",
  herringbone: "Herringbone weave",
};

const COLOR_LABELS: Record<CarpetColor, string> = {
  burgundy: "Burgundy",
  navy: "Navy",
  sage: "Sage",
  charcoal: "Charcoal",
  sand: "Sand",
};

const WALL_TEXTURE_LABELS: Record<WallTexture, string> = {
  plaster: "Plaster",
  damask: "Damask wallpaper",
  stripes: "Striped wallpaper",
  panelling: "Wood panelling",
  brick: "Brick",
  concrete: "Concrete",
  linen: "Linen",
};

/** The colour the picker starts on when the walls leave the theme's colour. */
const FIRST_WALL_COLOR = "#e8e0d0";

const isHex = (value: string) => /^#[0-9a-fA-F]{6}$/.test(value);

/** What's wrong with a draft, if anything: a module's Save waits until it's undefined. */
export function roomDressingError(dressing: RoomDressing): string | undefined {
  return dressing.wallColor !== undefined && !isHex(dressing.wallColor) ? "Give the colour as #rrggbb." : undefined;
}

/**
 * A picture deleted from the texture library since it was chosen reads as none, as the
 * room draws it, and is cleared on save rather than refused.
 */
export function pictureStillInLibrary(pictures: readonly DashboardTextureItem[], id: number | undefined) {
  return id !== undefined && pictures.some((picture) => picture.id === id) ? id : undefined;
}

/** A row of mutually exclusive choices, as buttons. Also used by `WalkthroughQualityFields`. */
export function Choices<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  disabled: boolean;
}) {
  return (
    <fieldset>
      <legend className="text-xs font-medium text-ink">{label}</legend>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {options.map((option) => (
          <Button
            key={option.value}
            size="sm"
            variant={option.value === value ? "primary" : "secondary"}
            ariaPressed={option.value === value}
            onClick={() => onChange(option.value)}
            disabled={disabled}
          >
            {option.label}
          </Button>
        ))}
      </div>
    </fieldset>
  );
}

export interface RoomDressingFieldsProps<Size extends string> {
  value: RoomDressing<Size>;
  onChange: (next: RoomDressing<Size>) => void;
  /** The module's room sizes, in order. */
  sizes: readonly { value: Size; label: string }[];
  /** Under the sizes: how a size behaves in this module. */
  sizeHint: string;
  /** The texture library's `carpet` and `wall` pictures (Admin → App Texture). */
  carpetPictures: readonly DashboardTextureItem[];
  wallPictures: readonly DashboardTextureItem[];
  /** Whether the wall colour tints a wall picture, or it shows exactly as uploaded. */
  wallPictureTinted: boolean;
  /** What "Furniture" puts in this module's rooms. */
  furnitureHint: string;
  /** What "Potted plants" does in this module's rooms. */
  plantsHint?: string;
  disabled?: boolean;
}

export function RoomDressingFields<Size extends string>({
  value,
  onChange,
  sizes,
  sizeHint,
  carpetPictures,
  wallPictures,
  wallPictureTinted,
  furnitureHint,
  plantsHint,
  disabled = false,
}: RoomDressingFieldsProps<Size>) {
  const patch = (next: Partial<RoomDressing<Size>>) => onChange({ ...value, ...next });
  const carpetPictureId = pictureStillInLibrary(carpetPictures, value.carpetPictureId);
  const wallPictureId = pictureStillInLibrary(wallPictures, value.wallPictureId);
  const emptyLibrary = (what: "carpet" | "wall") => (
    <p className="mt-2 rounded-md border border-dashed border-line px-3 py-2 text-xs text-muted">
      No {what} pictures yet. An admin adds them under Administration → Configuration → App Texture, as the{" "}
      {what === "carpet" ? "Carpet" : "Wall"} type.
    </p>
  );

  return (
    <div className="space-y-5">
      <div>
        <Choices label="Room size" options={sizes} value={value.size} onChange={(size) => patch({ size })} disabled={disabled} />
        <p className="mt-1.5 text-xs text-muted">{sizeHint}</p>
      </div>

      <div className="space-y-3">
        <Choices
          label="Floor"
          options={[
            { value: "wood", label: "Wooden floor" },
            { value: "carpet", label: "Carpet" },
          ]}
          value={value.floor}
          onChange={(floor) => patch({ floor })}
          disabled={disabled}
        />
        {value.floor === "carpet" && (
          <>
            <Choices
              label="Carpet pattern"
              options={CARPET_PATTERNS.map((pattern) => ({ value: pattern, label: PATTERN_LABELS[pattern] }))}
              value={value.carpetPattern}
              onChange={(carpetPattern) => patch({ carpetPattern })}
              disabled={disabled}
            />
            <Choices
              label="Carpet colour"
              options={[
                { value: "theme", label: "Theme colour" },
                ...CARPET_COLORS.map((color) => ({ value: color, label: COLOR_LABELS[color] })),
              ]}
              value={value.carpetColor ?? "theme"}
              onChange={(color) => patch({ carpetColor: color === "theme" ? undefined : color })}
              disabled={disabled}
            />
            <div>
              <p className="text-xs font-medium text-ink">Carpet picture</p>
              <p className="text-xs text-muted">A picture from the texture library replaces the pattern.</p>
              {carpetPictures.length === 0 ? (
                emptyLibrary("carpet")
              ) : (
                <TextureTileGrid
                  textures={carpetPictures}
                  selectedId={carpetPictureId}
                  onSelect={(id) => patch({ carpetPictureId: id })}
                  noneTitle="Use the pattern"
                  disabled={disabled}
                  className="mt-2"
                />
              )}
            </div>
          </>
        )}
      </div>

      <div className="space-y-3">
        <Choices
          label="Wall finish"
          options={WALL_TEXTURES.map((texture) => ({ value: texture, label: WALL_TEXTURE_LABELS[texture] }))}
          value={value.wallTexture}
          onChange={(wallTexture) => patch({ wallTexture })}
          disabled={disabled}
        />
        <div>
          <p className="text-xs font-medium text-ink">Wall picture</p>
          <p className="text-xs text-muted">
            A picture from the texture library replaces the finish
            {wallPictureTinted ? ", tinted by the wall colour." : ", shown exactly as uploaded."}
          </p>
          {wallPictures.length === 0 ? (
            emptyLibrary("wall")
          ) : (
            <TextureTileGrid
              textures={wallPictures}
              selectedId={wallPictureId}
              onSelect={(id) => patch({ wallPictureId: id })}
              noneTitle="Use the finish"
              disabled={disabled}
              className="mt-2"
            />
          )}
        </div>
        <div>
          <Choices
            label="Wall colour"
            options={[
              { value: "theme", label: "Theme colour" },
              { value: "chosen", label: "Choose a colour" },
            ]}
            value={value.wallColor === undefined ? "theme" : "chosen"}
            onChange={(choice) => patch({ wallColor: choice === "theme" ? undefined : (value.wallColor ?? FIRST_WALL_COLOR) })}
            disabled={disabled}
          />
          {value.wallColor !== undefined && (
            <ColorField
              label="Colour"
              value={value.wallColor}
              onChange={(wallColor) => patch({ wallColor })}
              hint="The wall finish is painted or tinted this colour."
              error={roomDressingError(value)}
              disabled={disabled}
              className="mt-2 max-w-xs"
            />
          )}
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <ToggleSwitch
          label="Furniture"
          description={furnitureHint}
          checked={value.furniture}
          onChange={(furniture) => patch({ furniture })}
          disabled={disabled}
        />
        <ToggleSwitch
          label="Potted plants"
          description={plantsHint}
          checked={value.plants}
          onChange={(plants) => patch({ plants })}
          disabled={disabled}
        />
      </div>
    </div>
  );
}
