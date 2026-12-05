// The pure files, not "@/lib/music": the client imports this file, and the music index
// re-exports its node:fs store.
import { isSafeRelativePath, normaliseRelativePath } from "@/lib/music/paths";
import { contentRangeHeader, parseRangeHeader } from "@/lib/music/range";
import type { ByteRange } from "@/lib/music/range";
import { inspectMp4, type Mp4Facts, type StereoLayout } from "./mp4-inspect";

// Code Tester -> VR Video: can a VR .mp4 on the NAS be streamed and played in VR here?
//
// Everything is confined to ONE folder, the `code_tester_vr_video_root` app setting
// (see vr-video-settings.ts; the store arrives already built over it). Paths the screen sees are "/"-rooted views of that folder -- "/" is the
// root itself, "/Trips/Alps.mp4" a file under it -- so the FolderBrowser can show them,
// and none of them can name anything outside it: `..`, drive letters and NUL bytes are
// refused by the music module's own traversal guard.

/** The video layouts the player can map onto a sphere. */
export const VR_VIDEO_FORMATS = [
  { id: "sbs-180", label: "180° side-by-side (stereo)", fieldOfView: 180, stereo: "side-by-side" },
  { id: "tb-360", label: "360° top-bottom (stereo)", fieldOfView: 360, stereo: "top-bottom" },
  { id: "mono-360", label: "360° mono", fieldOfView: 360, stereo: "mono" },
  { id: "sbs-360", label: "360° side-by-side (stereo)", fieldOfView: 360, stereo: "side-by-side" },
  { id: "mono-180", label: "180° mono", fieldOfView: 180, stereo: "mono" },
] as const satisfies readonly VrVideoFormat[];

export interface VrVideoFormat {
  id: string;
  label: string;
  fieldOfView: 180 | 360;
  stereo: StereoLayout;
}

export type VrVideoFormatId = (typeof VR_VIDEO_FORMATS)[number]["id"];

/** The most common headset VR video: 180° stereo, left eye on the left. */
export const DEFAULT_VR_VIDEO_FORMAT: VrVideoFormatId = "sbs-180";

export function vrVideoFormatOf(id: string): VrVideoFormat {
  return VR_VIDEO_FORMATS.find((format) => format.id === id) ?? VR_VIDEO_FORMATS[0];
}

/** What the store needs. READ-ONLY: nothing here can write, move or delete. */
export interface VrVideoFileStore {
  isRootAvailable(): Promise<boolean>;
  /** One folder's sub-folders and files; `relative` "" is the root. Undefined when unreadable. */
  listFolder(relative: string): Promise<{ folders: string[]; files: { name: string; bytes: number }[] } | undefined>;
  /** A file's size, or undefined when it is missing or not a file. */
  statFile(relative: string): Promise<{ bytes: number } | undefined>;
  read(relative: string, start: number, length: number): Promise<Uint8Array>;
  openRange(relative: string, start: number, end: number): Promise<ReadableStream<Uint8Array>>;
}

export interface VrVideoFile {
  name: string;
  /** The "/"-rooted path to pass back to the stream route and the inspector. */
  path: string;
  bytes: number;
  /** A guess from the file name alone; the inspector's metadata overrides it. */
  suggestedFormat: VrVideoFormatId;
}

export interface VrVideoFolderListing {
  /** "/" or "/a/b". */
  path: string;
  /** The parent in the same form, or null at the root -- the browser cannot climb out. */
  parent: string | null;
  folders: string[];
}

export type VrVideoResult<T> = { ok: true } & T | { ok: false; error: string };

export const VR_VIDEO_NOT_CONFIGURED =
  "No VR video folder is set, or the server can't open it. Choose one at Administration → Configuration → Application → VR video folder.";

/**
 * A "/"-rooted screen path as a path relative to the root ("" for the root itself),
 * or undefined when it tries to leave the root.
 */
export function toVrRelativePath(path: string): string | undefined {
  const stripped = path.replace(/\\/g, "/").replace(/^\/+/, "");
  if (stripped.trim() === "") return "";
  if (!isSafeRelativePath(stripped)) return undefined;
  return normaliseRelativePath(stripped);
}

/** The screen form of a relative path: "/" for the root, "/a/b" below it. */
export function toVrScreenPath(relative: string): string {
  return `/${relative}`;
}

export function isMp4FileName(name: string): boolean {
  return /\.mp4$/i.test(name);
}

/**
 * The likely layout from the file name. Cameras and editors mark it there more often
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

/** The layout the file's own spherical metadata declares, when it declares one. */
export function formatFromMetadata(facts: Mp4Facts): VrVideoFormatId | undefined {
  const video = facts.video;
  if (video?.stereo === undefined && video?.fieldOfView === undefined) return undefined;
  const fieldOfView = video.fieldOfView ?? 360;
  const stereo = video.stereo ?? "mono";
  const match = VR_VIDEO_FORMATS.find((format) => format.fieldOfView === fieldOfView && format.stereo === stereo);
  return match?.id;
}

/** One level of the VR folder: sub-folders for the FolderBrowser, .mp4 files for the picker. */
export async function browseVrVideoFolder(
  store: VrVideoFileStore,
  path: string,
): Promise<VrVideoResult<{ listing: VrVideoFolderListing; files: VrVideoFile[] }>> {
  if (!(await store.isRootAvailable())) return { ok: false, error: VR_VIDEO_NOT_CONFIGURED };
  const relative = toVrRelativePath(path);
  if (relative === undefined) return { ok: false, error: "That path is outside the VR video folder." };

  const contents = await store.listFolder(relative);
  if (contents === undefined) return { ok: false, error: `Could not read ${toVrScreenPath(relative)}.` };

  const slash = relative.lastIndexOf("/");
  const parent = relative === "" ? null : toVrScreenPath(slash === -1 ? "" : relative.slice(0, slash));
  const files = contents.files
    .filter((file) => isMp4FileName(file.name))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((file) => ({
      name: file.name,
      path: toVrScreenPath(relative === "" ? file.name : `${relative}/${file.name}`),
      bytes: file.bytes,
      suggestedFormat: guessVrFormatFromName(file.name),
    }));

  return {
    ok: true,
    listing: { path: toVrScreenPath(relative), parent, folders: [...contents.folders].sort((a, b) => a.localeCompare(b)) },
    files,
  };
}

/** Reads one file's header and index. Gigabytes of media data are never touched. */
export async function inspectVrVideo(
  store: VrVideoFileStore,
  path: string,
): Promise<VrVideoResult<{ facts: Mp4Facts; metadataFormat?: VrVideoFormatId }>> {
  const resolved = await resolveVrVideoFile(store, path);
  if (!resolved.ok) return resolved;
  const facts = await inspectMp4((start, length) => store.read(resolved.relative, start, length), resolved.bytes);
  return { ok: true, facts, metadataFormat: formatFromMetadata(facts) };
}

export type VrVideoStream =
  | { kind: "missing" }
  | { kind: "unsatisfiable"; fileSize: number }
  | { kind: "full"; fileSize: number; open: () => Promise<ReadableStream<Uint8Array>> }
  | { kind: "partial"; fileSize: number; range: ByteRange; contentRange: string; open: () => Promise<ReadableStream<Uint8Array>> };

/**
 * What the stream route should answer for one Range request. Anything outside the root,
 * missing, or not an .mp4 is `missing` -- a 404, never an unchecked read.
 */
export async function resolveVrVideoStream(
  store: VrVideoFileStore,
  path: string,
  rangeHeader: string | null,
): Promise<VrVideoStream> {
  const resolved = await resolveVrVideoFile(store, path);
  if (!resolved.ok) return { kind: "missing" };
  const { relative, bytes: fileSize } = resolved;

  const range = parseRangeHeader(rangeHeader, fileSize);
  if (range.kind === "unsatisfiable") return { kind: "unsatisfiable", fileSize };
  if (range.kind === "full") {
    return { kind: "full", fileSize, open: () => store.openRange(relative, 0, Math.max(0, fileSize - 1)) };
  }
  return {
    kind: "partial",
    fileSize,
    range: range.range,
    contentRange: contentRangeHeader(range.range, fileSize),
    open: () => store.openRange(relative, range.range.start, range.range.end),
  };
}

async function resolveVrVideoFile(
  store: VrVideoFileStore,
  path: string,
): Promise<{ ok: true; relative: string; bytes: number } | { ok: false; error: string }> {
  if (!(await store.isRootAvailable())) return { ok: false, error: VR_VIDEO_NOT_CONFIGURED };
  const relative = toVrRelativePath(path);
  if (relative === undefined || relative === "") return { ok: false, error: "That path is outside the VR video folder." };
  if (!isMp4FileName(relative)) return { ok: false, error: "Only .mp4 files can be tested." };
  const stat = await store.statFile(relative);
  if (stat === undefined) return { ok: false, error: `${toVrScreenPath(relative)} isn't there any more.` };
  return { ok: true, relative, bytes: stat.bytes };
}

// --- Will it play here? ---------------------------------------------------------------

/** What the browser reported about itself. Gathered in the component; judged here. */
export interface VrBrowserCapabilities {
  isSecureContext: boolean;
  /** `navigator.xr.isSessionSupported("immersive-vr")`; undefined when there is no `navigator.xr`. */
  isImmersiveVrSupported?: boolean;
  /** `video.canPlayType('video/mp4; codecs="…"')`. */
  canPlayType: "" | "maybe" | "probably";
  /** `navigator.mediaCapabilities.decodingInfo`, when the browser has it. */
  decoding?: { supported: boolean; smooth: boolean; powerEfficient: boolean };
  /** WebGL's MAX_TEXTURE_SIZE; undefined when WebGL is unavailable. */
  maxTextureSize?: number;
}

export type VrCheckStatus = "pass" | "warn" | "fail";

export interface VrCheck {
  status: VrCheckStatus;
  label: string;
  detail: string;
}

/**
 * The pre-flight verdict for one file on this device. Pure, so every 4K/8K/codec
 * combination is tested without a headset.
 */
export function judgeVrPlayback(facts: Mp4Facts, caps: VrBrowserCapabilities): VrCheck[] {
  const checks: VrCheck[] = [];
  const video = facts.video;

  if (facts.problems.length > 0) {
    checks.push({ status: "fail", label: "File", detail: facts.problems.join(" ") });
  }
  if (video === undefined) {
    checks.push({ status: "fail", label: "Video track", detail: "No video track was found in the file." });
    return checks;
  }

  const size = `${video.width}×${video.height}`;
  const codec = video.codecString ?? video.fourcc;
  const sizeClass = resolutionClass(video.width, video.height);

  if (caps.decoding !== undefined) {
    if (!caps.decoding.supported) {
      checks.push({
        status: "fail",
        label: "Decode",
        detail: `This device says it cannot decode ${codec} at ${size}${sizeClass ? ` (${sizeClass})` : ""}. ${decodeAdvice(video.fourcc, video.width)}`,
      });
    } else if (!caps.decoding.smooth) {
      checks.push({
        status: "warn",
        label: "Decode",
        detail: `${codec} at ${size} decodes here, but the device does not expect it to be smooth; expect dropped frames.`,
      });
    } else {
      checks.push({
        status: "pass",
        label: "Decode",
        detail: `${codec} at ${size} decodes smoothly${caps.decoding.powerEfficient ? " in hardware" : " (in software, so it may run hot)"}.`,
      });
    }
  } else if (caps.canPlayType === "") {
    checks.push({ status: "fail", label: "Decode", detail: `This browser does not recognise ${codec}. ${decodeAdvice(video.fourcc, video.width)}` });
  } else {
    checks.push({
      status: "warn",
      label: "Decode",
      detail: `The browser ${caps.canPlayType === "probably" ? "probably" : "might"} play ${codec}, but cannot say whether ${size} is too big for it.`,
    });
  }

  if (caps.maxTextureSize === undefined) {
    checks.push({ status: "fail", label: "WebGL", detail: "WebGL is unavailable, so the video cannot be mapped onto a sphere." });
  } else if (Math.max(video.width, video.height) > caps.maxTextureSize) {
    checks.push({
      status: "fail",
      label: "WebGL",
      detail: `The frame (${size}) is larger than this GPU's largest texture (${caps.maxTextureSize}px).`,
    });
  } else {
    checks.push({ status: "pass", label: "WebGL", detail: `Frames fit the GPU's ${caps.maxTextureSize}px texture limit.` });
  }

  if (!caps.isSecureContext) {
    checks.push({ status: "warn", label: "VR mode", detail: "The page is not on HTTPS, so the browser will not offer VR. It plays in drag-to-look mode." });
  } else if (caps.isImmersiveVrSupported === true) {
    checks.push({ status: "pass", label: "VR mode", detail: "This browser can start an immersive VR session." });
  } else {
    checks.push({
      status: "warn",
      label: "VR mode",
      detail: "No VR headset here (WebXR immersive-vr unsupported). It plays in drag-to-look mode; tilt the phone to look around.",
    });
  }

  if (facts.isFastStart === false) {
    checks.push({
      status: "warn",
      label: "Streaming",
      detail: "The index sits at the end of the file, so the browser must fetch it before playing. Re-mux once with `ffmpeg -i in.mp4 -c copy -movflags +faststart out.mp4`.",
    });
  }
  if (facts.bitrateMbps !== undefined && facts.bitrateMbps > 100) {
    checks.push({
      status: "warn",
      label: "Bitrate",
      detail: `${facts.bitrateMbps} Mbps average. Over Wi-Fi from the NAS this may buffer; 8K VR is usually 60–100 Mbps.`,
    });
  }
  return checks;
}

function resolutionClass(width: number, height: number): string | undefined {
  const long = Math.max(width, height);
  if (long >= 7680) return "8K";
  if (long >= 5760) return "6K";
  if (long >= 3840) return "4K";
  return undefined;
}

function decodeAdvice(fourcc: string, width: number): string {
  if (width > 4096 && (fourcc === "avc1" || fourcc === "avc3")) {
    return "H.264 hardware decoders stop at 4096 wide; 8K needs an HEVC or AV1 encode.";
  }
  if (fourcc === "hvc1" || fourcc === "hev1") {
    return width > 4096
      ? "Try a 4K encode, or a device with an 8K HEVC decoder (Quest 3, recent phones, desktop with HEVC extension)."
      : "HEVC needs hardware or OS support (Chrome on Windows needs the HEVC extension; Firefox has none).";
  }
  return "Try an H.264 (4K) or HEVC encode.";
}

// --- The copyable report --------------------------------------------------------------

/** The file's facts as label/value rows, for the card and the report alike. */
export function describeMp4Facts(facts: Mp4Facts): { label: string; value: string }[] {
  const rows: { label: string; value: string }[] = [];
  const video = facts.video;
  rows.push({ label: "Size", value: `${(facts.fileSize / 1024 / 1024).toFixed(1)} MB` });
  if (video !== undefined) {
    rows.push({ label: "Video", value: `${video.codecString ?? video.fourcc} · ${video.width}×${video.height}` });
    if (video.frameRate !== undefined) rows.push({ label: "Frame rate", value: `${video.frameRate} fps` });
  }
  if (facts.durationSeconds !== undefined) rows.push({ label: "Duration", value: `${facts.durationSeconds} s` });
  if (facts.bitrateMbps !== undefined) rows.push({ label: "Bitrate", value: `${facts.bitrateMbps} Mbps average` });
  rows.push({ label: "Audio", value: facts.audioFourcc ?? "none" });
  if (facts.isFastStart !== undefined) {
    rows.push({ label: "Stream-optimised", value: facts.isFastStart ? "yes (index first)" : "no (index at the end)" });
  }
  const spherical = [video?.projection, video?.fieldOfView && `${video.fieldOfView}°`, video?.stereo].filter(Boolean);
  rows.push({ label: "VR metadata", value: spherical.length > 0 ? spherical.join(", ") : "none in the file" });
  if (facts.majorBrand !== undefined) rows.push({ label: "Brand", value: facts.majorBrand });
  return rows;
}

export interface VrVideoReportInput {
  path: string;
  formatId: string;
  facts?: Mp4Facts;
  checks: VrCheck[];
  events: { at: number; status: string; text: string }[];
  summary?: {
    mode: string;
    timeToFirstFrameMs?: number;
    framesShown?: number;
    framesDropped?: number;
    bufferingCount: number;
    watchedSeconds: number;
  };
  userAgent: string;
}

/** Plain text for the Copy button: everything a later look at "why didn't it play" needs. */
export function formatVrVideoReport(input: VrVideoReportInput): string {
  const lines = [`VR video test: ${input.path}`, `Format: ${vrVideoFormatOf(input.formatId).label}`, `Browser: ${input.userAgent}`, ""];
  if (input.facts !== undefined) {
    lines.push("File");
    for (const row of describeMp4Facts(input.facts)) lines.push(`  ${row.label}: ${row.value}`);
    for (const problem of input.facts.problems) lines.push(`  Problem: ${problem}`);
    lines.push("");
  }
  if (input.checks.length > 0) {
    lines.push("Pre-flight");
    for (const check of input.checks) lines.push(`  [${check.status.toUpperCase()}] ${check.label}: ${check.detail}`);
    lines.push("");
  }
  if (input.events.length > 0) {
    lines.push("Playback");
    for (const event of input.events) lines.push(`  ${String(event.at).padStart(7)} ms  ${event.status.padEnd(4)}  ${event.text}`);
    lines.push("");
  }
  const summary = input.summary;
  if (summary !== undefined) {
    const dropped =
      summary.framesShown !== undefined && summary.framesDropped !== undefined
        ? `${summary.framesDropped} of ${summary.framesShown} frames dropped${summary.framesShown > 0 ? ` (${((summary.framesDropped / summary.framesShown) * 100).toFixed(1)}%)` : ""}`
        : "frame counts unavailable";
    lines.push(
      "Result",
      `  Mode: ${summary.mode}`,
      `  First frame: ${summary.timeToFirstFrameMs === undefined ? "never played" : `${summary.timeToFirstFrameMs} ms after the click`}`,
      `  Watched: ${summary.watchedSeconds} s · buffered ${summary.bufferingCount} time(s) · ${dropped}`,
    );
  }
  return lines.join("\n").trimEnd();
}
