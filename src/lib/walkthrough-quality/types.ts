/**
 * Walk-through graphics quality (2027-01-01): how much a 3D walk-through room (Picture
 * Gallery → Exhibitions, Video Library → Library View) spends on looks, and what each
 * level switches on. Stored once per module, one level for a screen and one for a
 * headset, because a headset draws every frame twice at 72–90 fps and a desktop
 * doesn't.
 *
 * This file imports nothing, so the client (the engine, the settings fields) may use it;
 * reading and saving the setting is `quality.ts`.
 */

export const WALKTHROUGH_QUALITY_LEVELS = ["low", "standard", "high"] as const;
export type WalkthroughQualityLevel = (typeof WALKTHROUGH_QUALITY_LEVELS)[number];

/** How the right thumbstick turns you in a headset. */
export const HEADSET_TURNS = ["snap", "smooth"] as const;
export type HeadsetTurn = (typeof HEADSET_TURNS)[number];

/** The modules that have a walk-through, and so a quality setting. */
export const WALKTHROUGH_MODULE_SLUGS = ["picture-gallery", "video-library"] as const;
export type WalkthroughModuleSlug = (typeof WALKTHROUGH_MODULE_SLUGS)[number];

export interface WalkthroughQuality {
  /** On a monitor, laptop or phone. */
  screen: WalkthroughQualityLevel;
  /** In a VR headset (Go to VR). */
  headset: WalkthroughQualityLevel;
  /** Snap (30° steps) or smooth turning in a headset. */
  headsetTurn: HeadsetTurn;
}

/** A desktop can afford everything; a headset starts at Standard and snap-turns. */
export const DEFAULT_WALKTHROUGH_QUALITY: WalkthroughQuality = {
  screen: "high",
  headset: "standard",
  headsetTurn: "snap",
};

/** What one level draws. The engine and the room builder read these, nothing else. */
export interface WalkthroughFeatures {
  /** The most device pixels per CSS pixel drawn on a screen. */
  maxPixelRatio: number;
  /** A headset's framebuffer size, against its own recommended one. */
  headsetResolution: number;
  /** A soft studio reflection environment over the whole room. */
  reflections: boolean;
  /** Warm point lights under the current room's ceiling panels. */
  panelLights: boolean;
  /** Spotlights on the nearest framed pictures (Exhibitions). */
  pictureLights: boolean;
  /** Bump and roughness maps on floors and walls, so grain and pile catch the light. */
  surfaceDetail: boolean;
}

const FEATURES: Record<WalkthroughQualityLevel, WalkthroughFeatures> = {
  low: {
    maxPixelRatio: 1,
    headsetResolution: 0.75,
    reflections: false,
    panelLights: false,
    pictureLights: false,
    surfaceDetail: false,
  },
  standard: {
    maxPixelRatio: 1.5,
    headsetResolution: 1,
    reflections: true,
    panelLights: true,
    pictureLights: false,
    surfaceDetail: true,
  },
  high: {
    maxPixelRatio: 2,
    headsetResolution: 1,
    reflections: true,
    panelLights: true,
    pictureLights: true,
    surfaceDetail: true,
  },
};

/** What `level` switches on. */
export function walkthroughFeatures(level: WalkthroughQualityLevel): WalkthroughFeatures {
  return FEATURES[level];
}

/** How many point lights follow the visitor from room to room. A fixed count, so moving never recompiles a shader. */
export const PANEL_LIGHT_POOL = 4;

/** How many spotlights follow the visitor along the walls, on High. */
export const PICTURE_LIGHT_POOL = 4;

/** One 30° step of a snap turn. */
export const SNAP_TURN_ANGLE = Math.PI / 6;
