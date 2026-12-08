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
 * The video files the app streams and the Video Library files (V19, 2026-12-07). One list,
 * so the intake listing, the filing check, the upload box and the stream route can't
 * disagree about what a video is.
 *
 * - `contentType` is what the stream route sends. `.mov` goes out as `video/mp4`: it is
 *   the same ISO box family, and browsers that play it do so as MP4, while
 *   `video/quicktime` is a type Chrome doesn't claim.
 * - `probeType` is what to ask `canPlayType` for a "may not play here" hint. Matroska
 *   asks as WebM, its subset: browsers answer "" for `video/x-matroska` even when they
 *   play the file.
 * - `reader` is how the length is read from the file's header.
 * - `playable` is false for a container no browser plays at all. AVI (2026-12-07, Min's
 *   option A) is filed and catalogued, but every Play / Preview / frame grab is replaced
 *   by a note saying so.
 *
 * Whether a given file plays still depends on the codecs inside and on the browser —
 * this decides only what the app will offer to play.
 */
export const VIDEO_CONTAINERS = [
  { extension: ".mp4", label: "MP4", contentType: "video/mp4", probeType: "video/mp4", reader: "mp4", playable: true },
  { extension: ".m4v", label: "MP4 (.m4v)", contentType: "video/mp4", probeType: "video/mp4", reader: "mp4", playable: true },
  { extension: ".mov", label: "QuickTime", contentType: "video/mp4", probeType: "video/mp4", reader: "mp4", playable: true },
  { extension: ".mkv", label: "Matroska", contentType: "video/x-matroska", probeType: "video/webm", reader: "matroska", playable: true },
  { extension: ".webm", label: "WebM", contentType: "video/webm", probeType: "video/webm", reader: "matroska", playable: true },
  { extension: ".avi", label: "AVI", contentType: "video/x-msvideo", probeType: "video/x-msvideo", reader: "avi", playable: false },
] as const;

/** Why an AVI (or any unplayable container) shows no Play: one wording everywhere. */
export const UNPLAYABLE_VIDEO_NOTE = "can't play in a browser";

/** Whether the app offers to play this file: one of ours, and a container browsers play. */
export function isPlayableVideoFileName(name: string): boolean {
  return videoContainerOf(name)?.playable === true;
}

export type VideoContainer = (typeof VIDEO_CONTAINERS)[number];

/** The container a file name says it is, by extension (any case); undefined for anything else. */
export function videoContainerOf(name: string): VideoContainer | undefined {
  const lower = name.toLowerCase();
  return VIDEO_CONTAINERS.find((container) => lower.endsWith(container.extension));
}

/** Whether a file name is one of the video files the app plays. */
export function isVideoFileName(name: string): boolean {
  return videoContainerOf(name) !== undefined;
}

/** The extension as filed, lower-cased (`.mkv`); `.mp4` for a name that has none of ours. */
export function videoExtensionOf(name: string): string {
  return videoContainerOf(name)?.extension ?? ".mp4";
}

/** For a file input's `accept`: every extension, plus their types. */
export const VIDEO_FILE_ACCEPT = [
  ...VIDEO_CONTAINERS.map((container) => container.extension),
  "video/mp4",
  "video/webm",
  "video/x-matroska",
  "video/quicktime",
  "video/x-msvideo",
  "video/avi",
].join(",");

/** ".mp4, .m4v, .mov, .mkv, .webm or .avi" — for messages. */
export const VIDEO_EXTENSIONS_TEXT = (() => {
  const names = VIDEO_CONTAINERS.map((container) => container.extension);
  return `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}`;
})();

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
