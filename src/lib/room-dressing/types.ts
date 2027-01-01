/**
 * Room dressing: what a walk-through room can be dressed in, shared by Picture Gallery
 * → Exhibitions (migrations/0224) and Video Library → Library View (migrations/0227).
 * The option lists live here, as data, so each module's schema, the shared settings
 * fields and the 3D scene all draw from one list. This file imports nothing, so a client
 * component may use these arrays.
 *
 * How each module STORES a room's choices (its columns, its "none" and "theme" values)
 * stays the module's own.
 */

export const FLOOR_KINDS = ["wood", "carpet"] as const;
export type FloorKind = (typeof FLOOR_KINDS)[number];

/** A drawn carpet's pattern. A carpet picture from the texture library replaces it. */
export const CARPET_PATTERNS = ["plain", "stripes", "diamond", "bordered", "medallion", "herringbone"] as const;
export type CarpetPattern = (typeof CARPET_PATTERNS)[number];

/**
 * A drawn carpet's named colours. Each module also offers the theme's own carpet colour
 * (a muted version of the theme's accent), stored as its "none" value.
 */
export const CARPET_COLORS = ["burgundy", "navy", "sage", "charcoal", "sand"] as const;
export type CarpetColor = (typeof CARPET_COLORS)[number];

/** A drawn wall finish. A wall picture from the texture library replaces it. */
export const WALL_TEXTURES = ["plaster", "damask", "stripes", "panelling", "brick", "concrete", "linen"] as const;
export type WallTexture = (typeof WALL_TEXTURES)[number];
