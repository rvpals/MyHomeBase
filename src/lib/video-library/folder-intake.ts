// "Intake from a folder that contains meta data" (Min, 2026-12-07): a folder anywhere on
// the NAS holding a release — its .mp4 part(s), a `<ID>.nfo` and a `fanart.jpg` — filed
// as one video. This file is the pure part: reading the folder's name, parsing the .nfo
// and building the description. Tested without a disk; the reads are in video-library.ts.
//
// The folder name:   `ABP-073 [Prestige] - some text description`
//   -> video ID `ABP-073`, the `[...]` (the studio) ignored, and the text after ` - `
//      the TITLE (Min's call).
// The .nfo (Kodi-style XML): `title`, `plot`, `tagline`, every `genre`, and every
//   `<actor><name>…</name></actor>` go into the DESCRIPTION as `key = value` lines. The
//   genres ALSO prefill the form's TAGS (Min, 2026-12-09 — reversing the 12-07 call); a
//   `<genre>` holding `a, b, c` is split into three. Unknown tags are created on save.
// `<ID>.jpg` is the thumbnail (2026-12-09), else `fanart.jpg`. Both stay in the folder,
// as do its other files.

import { isVideoFileName } from "@/lib/video/formats";
import { guessVideoCodeFromFileName } from "./library-layout";
import { VIDEO_DESCRIPTION_MAX_LENGTH, VIDEO_PERSONAL_NOTE_MAX } from "./schema";

/** What a metadata folder's name says. Any part may be `""`. */
export interface IntakeFolderName {
  videoCode: string;
  /** The `[...]` part, without the brackets. Read but not used. */
  company: string;
  /** The text after ` - `: the video's title. */
  description: string;
}

/** The fields this app reads from a `.nfo`. Missing ones are `""` / `[]`. */
export interface VideoNfo {
  title: string;
  plot: string;
  tagline: string;
  genres: string[];
  actors: string[];
  /**
   * `<personal_note>` (Min, 2026-12-22): this app's own element, written by Tools →
   * Video Library Preparation from the note in a file name's brackets. It becomes the
   * New Video form's Personal note — never a description line. Uncut here: the prefill
   * fits it to `VIDEO_PERSONAL_NOTE_MAX` and says so when it had to.
   */
  personalNote: string;
}

/** A clear video ID: letters/digits, a dash, letters/digits — `ABP-073`, `3DVR-344`. */
const CODE_PATTERN = /^[A-Za-z0-9]{1,12}-[A-Za-z0-9]{1,12}$/;

/**
 * Splits `ABP-073 [Prestige] - some text` into its three parts. The company and the
 * ` - description` are each optional. When the first word is not a clear ID, the ID is
 * guessed from the whole name the way an intake file's is, and the description is
 * whatever follows the first ` - ` (or nothing).
 */
export function parseIntakeFolderName(name: string): IntakeFolderName {
  const trimmed = name.trim();
  const match = /^([^\s[]+)\s*(?:\[([^\]]*)\])?\s*(?:[-–—]\s*(.*?))?\s*$/.exec(trimmed);
  if (match && CODE_PATTERN.test(match[1])) {
    return { videoCode: match[1].toUpperCase(), company: (match[2] ?? "").trim(), description: (match[3] ?? "").trim() };
  }
  const dash = trimmed.search(/\s[-–—]\s/);
  return {
    videoCode: guessVideoCodeFromFileName(trimmed),
    company: /\[([^\]]*)\]/.exec(trimmed)?.[1]?.trim() ?? "",
    description: dash < 0 ? "" : trimmed.slice(dash + 3).trim(),
  };
}

/** The last segment of a server path, `/` or `\` separated. */
export function folderBaseName(folderPath: string): string {
  const segments = folderPath.split(/[\\/]+/).filter((segment) => segment !== "");
  return segments.at(-1) ?? "";
}

/**
 * Whether `child` is `parent` or inside it. Separators and case are ignored — the share
 * is reached as SMB, which is case-insensitive — so this errs towards "inside", which is
 * the safe answer for the one thing it guards (filing from inside the library).
 */
export function isPathInside(parent: string, child: string): boolean {
  const norm = (value: string) => value.replace(/[\\/]+/g, "/").replace(/\/+$/, "").toLowerCase();
  const p = norm(parent);
  const c = norm(child);
  return p !== "" && (c === p || c.startsWith(`${p}/`));
}

/** `ABP-073.nfo` (any case), else the folder's only `.nfo`, else undefined. */
export function findNfoFileName(fileNames: readonly string[], videoCode: string): string | undefined {
  const nfos = fileNames.filter((name) => /\.nfo$/i.test(name));
  if (videoCode !== "") {
    const exact = nfos.find((name) => name.toLowerCase() === `${videoCode.toLowerCase()}.nfo`);
    if (exact) return exact;
  }
  return nfos.length === 1 ? nfos[0] : undefined;
}

/**
 * The picture that becomes the thumbnail: `<ID>.jpg` / `<ID>.jpeg` first (Min,
 * 2026-12-09 — the release's own cover), else `fanart.jpg` / `fanart.jpeg`. Any case;
 * undefined when neither is there (or there is no ID and no fanart).
 */
export function findThumbnailFileName(fileNames: readonly string[], videoCode: string): string | undefined {
  if (videoCode !== "") {
    const id = videoCode.toLowerCase();
    const cover = fileNames.find((name) => name.toLowerCase() === `${id}.jpg` || name.toLowerCase() === `${id}.jpeg`);
    if (cover) return cover;
  }
  return fileNames.find((name) => /^fanart\.jpe?g$/i.test(name));
}

/** `ABP-073_SS_01.jpg`: a downloaded screenshot's name, any case, `.jpg` or `.jpeg`. */
const SCREENSHOT_FILE = /^(.+)_SS_(\d{2})\.jpe?g$/i;

/** Whether a file is a screenshot named `<anything>_SS_##.jpg` — never a thumbnail. */
export function isScreenshotFileName(fileName: string): boolean {
  return SCREENSHOT_FILE.test(fileName);
}

/**
 * A metadata folder's screenshots (Min, 2026-12-27): `<ID>_SS_##.jpg` / `.jpeg`, any
 * case — what Tools → Video Library Preparation downloads — in number order, at most
 * `max`. Another video's `_SS_` files are not this one's. None without an ID.
 */
export function findScreenshotFileNames(fileNames: readonly string[], videoCode: string, max: number): string[] {
  if (videoCode.trim() === "") return [];
  const id = videoCode.trim().toLowerCase();
  return fileNames
    .map((name) => ({ name, match: SCREENSHOT_FILE.exec(name) }))
    .filter((entry) => entry.match !== null && entry.match[1].toLowerCase() === id)
    .sort((a, b) => Number(a.match![2]) - Number(b.match![2]) || a.name.localeCompare(b.name))
    .slice(0, Math.max(0, max))
    .map((entry) => entry.name);
}

// ---------------------------------------------------------------------------
// Picking files on the NAS (Min, 2026-12-10): one folder holding many releases side by
// side — `ABP-4444 (my description).mp4`, `ABP-4444.nfo`, `ABP-4444.jpg`, and the next
// release's files beside them. A video's related files are found by its ID alone.
// ---------------------------------------------------------------------------

/** A picked video's related files, found by its ID. Either may be absent. */
export interface RelatedFiles {
  nfoFileName?: string;
  thumbnailFileName?: string;
}

/**
 * How closely `fileName` carries `videoCode`, or undefined when it does not at all.
 * 0: the stem is the ID (`ABP-073.jpg`); 1: it starts with it (`ABP-073-poster.jpg`,
 * `ABP-073 (text).nfo`); 2: the ID is somewhere in it (`[HD] ABP-073.jpg`).
 *
 * Fuzzy on the separator — `ABP-073`, `abp073`, `ABP_073` and `ABP 073` all match — but
 * the ID must stand alone on both sides, so `ABP-073` never matches `ABP-0730.jpg` or
 * `XABP-073.jpg`.
 */
export function relatedFileRank(fileName: string, videoCode: string): 0 | 1 | 2 | undefined {
  const tokens = videoCode.split(/[^A-Za-z0-9]+/).filter((token) => token !== "");
  if (tokens.length === 0) return undefined;
  const escaped = tokens.map((token) => token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const pattern = new RegExp(`(^|[^A-Za-z0-9])(${escaped.join("[-_ .]?")})(?![A-Za-z0-9])`, "i");
  const stem = fileName.replace(/\.[^.]+$/, "");
  const match = pattern.exec(stem);
  if (!match) return undefined;
  if (match.index === 0 && match[1] === "") return match[2].length === stem.length ? 0 : 1;
  return 2;
}

/** The best of `fileNames` with one of `extensions` for `videoCode`: closest rank, then A–Z. */
function bestRelated(fileNames: readonly string[], videoCode: string, extensions: RegExp): string | undefined {
  let best: { name: string; rank: number } | undefined;
  for (const name of fileNames) {
    if (!extensions.test(name)) continue;
    // `<ID>_SS_01.jpg` is a screenshot, never the thumbnail — which is deleted after filing.
    if (isScreenshotFileName(name)) continue;
    const rank = relatedFileRank(name, videoCode);
    if (rank === undefined) continue;
    if (!best || rank < best.rank || (rank === best.rank && name.localeCompare(best.name) < 0)) best = { name, rank };
  }
  return best?.name;
}

/**
 * A picked video's `.nfo` and `.jpg`/`.jpeg` among the folder's files, by its ID. No
 * `fanart.jpg` fallback: in a folder of many releases it belongs to none of them.
 * Nothing is found for a video with no ID.
 */
export function findRelatedFiles(fileNames: readonly string[], videoCode: string): RelatedFiles {
  if (videoCode.trim() === "") return {};
  return {
    nfoFileName: bestRelated(fileNames, videoCode, /\.nfo$/i),
    thumbnailFileName: bestRelated(fileNames, videoCode, /\.jpe?g$/i),
  };
}

/** A file name less its last extension: `A123.part.srt` -> `A123.part`. */
function stemOf(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  return dot > 0 ? fileName.slice(0, dot) : fileName;
}

/**
 * The files named exactly like `videoFileName` but for the extension — `A123.mp4` finds
 * `A123.srt` and `A123.txt`, never `A1234.srt` or `A123-poster.jpg` (Min, 2026-12-15).
 * Compared ignoring case, as SMB does. Video files are left out: one beside it is a
 * part to tick, not a companion — and in the library, another video's file. So are the
 * video itself and `exclude` (the `.nfo` and `.jpg` other rules already handle). A–Z.
 */
export function findSameNameFiles(
  fileNames: readonly string[],
  videoFileName: string,
  exclude: readonly (string | undefined)[] = [],
): string[] {
  const stem = stemOf(videoFileName).toLowerCase();
  const skipped = new Set([videoFileName, ...exclude].filter((name) => name !== undefined).map((name) => name.toLowerCase()));
  return fileNames
    .filter((name) => name.lastIndexOf(".") > 0 && stemOf(name).toLowerCase() === stem)
    .filter((name) => !skipped.has(name.toLowerCase()) && !isVideoFileName(name))
    .sort((a, b) => a.localeCompare(b));
}

/**
 * A picked video's description: the file name's `( … )` text first, then the `.nfo`'s
 * `key = value` lines after a blank line. Kept under the description's length cap.
 */
export function describePickedVideo(fileNameText: string, nfoLines: string): string {
  const text = [fileNameText.trim(), nfoLines.trim()].filter((part) => part !== "").join("\n\n");
  return text.length <= VIDEO_DESCRIPTION_MAX_LENGTH ? text : `${text.slice(0, VIDEO_DESCRIPTION_MAX_LENGTH - 1)}…`;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** A tag's inner text as plain text: CDATA unwrapped, inner tags dropped, entities decoded, spaces collapsed. */
function plainText(inner: string): string {
  return inner
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]*>/g, " ")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
      if (code[0] === "#") {
        const value = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
        return Number.isFinite(value) && value > 0 && value <= 0x10ffff ? String.fromCodePoint(value) : whole;
      }
      return ENTITIES[code.toLowerCase()] ?? whole;
    })
    .replace(/\s+/g, " ")
    .trim();
}

/** Every `<tag>…</tag>` inside `xml`, as plain text, blanks dropped. Case-insensitive. */
function allTags(xml: string, tag: string): string[] {
  const pattern = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}\\s*>`, "gi");
  return [...xml.matchAll(pattern)].map((match) => plainText(match[1])).filter((text) => text !== "");
}

/** Case-insensitive de-duplication, keeping the first spelling and the order. */
function unique(values: readonly string[]): string[] {
  const seen = new Set<string>();
  return values.filter((value) => {
    const key = value.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Reads the fields this app uses from a Kodi-style `.nfo`. Forgiving: not a parser of
 * all XML, just these tags, so a malformed file yields what it can rather than an error.
 *
 * `title`, `plot`, `tagline` and `personal_note` are the first of each OUTSIDE any
 * `<actor>` block (an actor may carry tags of its own). `genre`, the actors' `name`s and
 * `artist` are all of them.
 */
export function parseVideoNfo(xml: string): VideoNfo {
  const actorBlocks = [...xml.matchAll(/<actor(?:\s[^>]*)?>([\s\S]*?)<\/actor\s*>/gi)].map((match) => match[1]);
  const outside = xml.replace(/<actor(?:\s[^>]*)?>[\s\S]*?<\/actor\s*>/gi, " ");
  return {
    title: allTags(outside, "title")[0] ?? "",
    plot: allTags(outside, "plot")[0] ?? "",
    tagline: allTags(outside, "tagline")[0] ?? "",
    // One genre per `<genre>` normally, but some scrapers pack a list into one:
    // `<genre>Drama, Romance</genre>`. Split on commas (ASCII, full-width, ideographic).
    genres: unique(
      allTags(outside, "genre")
        .flatMap((genre) => genre.split(/[,，、]/))
        .map((genre) => genre.trim())
        .filter((genre) => genre !== ""),
    ),
    // Each `<actor>`'s first `<name>`, then any `<artist>` (Min, 2026-12-10 — some
    // scrapers name the performer that way), one list without repeats.
    actors: unique([...actorBlocks.flatMap((block) => allTags(block, "name").slice(0, 1)), ...allTags(outside, "artist")]),
    personalNote: allTags(outside, "personal_note")[0] ?? "",
  };
}

/**
 * The `.nfo`'s personal note fitted to the field (2,000 characters): cut, not refused
 * (Min, 2026-12-22), with `cut` set so the form can say it was. A lone high surrogate
 * left at the cut is dropped, so no character is split in half.
 */
export function fitNfoPersonalNote(text: string): { personalNote: string; cut: boolean } {
  const trimmed = text.trim();
  if (trimmed.length <= VIDEO_PERSONAL_NOTE_MAX) return { personalNote: trimmed, cut: false };
  let cut = trimmed.slice(0, VIDEO_PERSONAL_NOTE_MAX);
  if (/[\ud800-\udbff]$/.test(cut)) cut = cut.slice(0, -1);
  return { personalNote: cut.trimEnd(), cut: true };
}

/**
 * The description built from a `.nfo`: one `key = value` line per field that has a
 * value, in a fixed order. Lists are comma-joined. Kept under the description's length
 * cap, cutting the end with `…` rather than refusing the form.
 */
export function describeVideoNfo(nfo: VideoNfo): string {
  const lines: string[] = [];
  if (nfo.title !== "") lines.push(`Title = ${nfo.title}`);
  if (nfo.tagline !== "") lines.push(`Tagline = ${nfo.tagline}`);
  if (nfo.plot !== "") lines.push(`Plot = ${nfo.plot}`);
  if (nfo.genres.length > 0) lines.push(`Genre = ${nfo.genres.join(", ")}`);
  if (nfo.actors.length > 0) lines.push(`Actor = ${nfo.actors.join(", ")}`);
  const text = lines.join("\n");
  return text.length <= VIDEO_DESCRIPTION_MAX_LENGTH ? text : `${text.slice(0, VIDEO_DESCRIPTION_MAX_LENGTH - 1)}…`;
}
