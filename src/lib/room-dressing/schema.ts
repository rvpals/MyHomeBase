import { z } from "zod";
import { CARPET_COLORS, CARPET_PATTERNS, FLOOR_KINDS, WALL_TEXTURES } from "./types";

export const floorKindSchema = z.enum(FLOOR_KINDS, { message: "Choose a wooden floor or carpet." });

export const carpetPatternSchema = z.enum(CARPET_PATTERNS, {
  message: `Choose a carpet pattern: ${CARPET_PATTERNS.join(", ")}.`,
});

/** A named carpet colour. The theme's colour is each module's own "none" value. */
export const carpetColorSchema = z.enum(CARPET_COLORS, {
  message: `Choose a carpet colour: ${CARPET_COLORS.join(", ")}.`,
});

export const wallTextureSchema = z.enum(WALL_TEXTURES, {
  message: `Choose a wall texture: ${WALL_TEXTURES.join(", ")}.`,
});
