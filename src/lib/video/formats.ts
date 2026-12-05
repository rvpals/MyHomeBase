// The video modes: a regular (flat) video, or a VR layout -- how a frame maps onto a
// sphere and which half goes to which eye.
//
// Shared by every screen that plays video -- the `VideoPlayer` component takes one of
// these ids as its `mode`. Pure, so a client component may import it.

export type VrStereoLayout = "mono" | "top-bottom" | "side-by-side";

export interface VrVideoFormat {
  id: string;
  label: string;
  fieldOfView: 180 | 360;
  stereo: VrStereoLayout;
}

/** The VR layouts the player can map onto a sphere. The ids are what callers store. */
export const VR_VIDEO_FORMATS = [
  { id: "sbs-180", label: "180° side-by-side (stereo)", fieldOfView: 180, stereo: "side-by-side" },
  { id: "tb-360", label: "360° top-bottom (stereo)", fieldOfView: 360, stereo: "top-bottom" },
  { id: "mono-360", label: "360° mono", fieldOfView: 360, stereo: "mono" },
  { id: "sbs-360", label: "360° side-by-side (stereo)", fieldOfView: 360, stereo: "side-by-side" },
  { id: "mono-180", label: "180° mono", fieldOfView: 180, stereo: "mono" },
] as const satisfies readonly VrVideoFormat[];

export type VrVideoFormatId = (typeof VR_VIDEO_FORMATS)[number]["id"];

/** A regular video: plays as itself, in the window. */
export const FLAT_VIDEO_MODE = { id: "flat", label: "Flat (regular video)" } as const;

/** Every mode, flat first. What a mode picker offers. */
export const VIDEO_MODES = [FLAT_VIDEO_MODE, ...VR_VIDEO_FORMATS] as const;

export type VideoModeId = typeof FLAT_VIDEO_MODE.id | VrVideoFormatId;

/** The most common headset VR video: 180° stereo, left eye on the left. */
export const DEFAULT_VR_VIDEO_FORMAT: VrVideoFormatId = "sbs-180";

export function vrVideoFormatOf(id: string): VrVideoFormat {
  return VR_VIDEO_FORMATS.find((format) => format.id === id) ?? VR_VIDEO_FORMATS[0];
}

export function isVrMode(id: string): id is VrVideoFormatId {
  return VR_VIDEO_FORMATS.some((format) => format.id === id);
}

/** A mode's label; an unknown id reads as the VR default rather than nothing. */
export function videoModeLabel(id: string): string {
  return id === FLAT_VIDEO_MODE.id ? FLAT_VIDEO_MODE.label : vrVideoFormatOf(id).label;
}

export function isMp4FileName(name: string): boolean {
  return /\.mp4$/i.test(name);
}

/**
 * The likely VR layout from the file name. Cameras and editors mark it there more often
 * than in metadata: `_180_LR`, `_TB`, `360`, `_mono`.
 */
export function guessVrFormatFromName(name: string): VrVideoFormatId {
  const lower = name.toLowerCase();
  const is360 = /(^|[^0-9])360([^0-9]|$)/.test(lower);
  const is180 = /(^|[^0-9])180([^0-9]|$)/.test(lower);
  const isTopBottom = /(^|[^a-z])(tb|ou|top[-_ ]?bottom|over[-_ ]?under)([^a-z]|$)/.test(lower);
  const isSideBySide = /(^|[^a-z])(sbs|lr|3dh|side[-_ ]?by[-_ ]?side)([^a-z]|$)/.test(lower);
  const isMono = /(^|[^a-z])(mono|2d)([^a-z]|$)/.test(lower);

  if (is360 && !is180) {
    if (isTopBottom) return "tb-360";
    if (isSideBySide) return "sbs-360";
    if (isMono) return "mono-360";
    // A bare "360" is far more often mono (phone and action-camera exports) than stereo.
    return "mono-360";
  }
  if (isMono) return "mono-180";
  return DEFAULT_VR_VIDEO_FORMAT;
}
