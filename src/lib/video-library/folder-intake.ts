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

import { guessVideoCodeFromFileName } from "./library-layout";
import { VIDEO_DESCRIPTION_MAX_LENGTH } from "./schema";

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
 * `title`, `plot` and `tagline` are the first of each OUTSIDE any `<actor>` block (an
 * actor may carry tags of its own). `genre` and the actors' `name`s are all of them.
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
    actors: unique(actorBlocks.flatMap((block) => allTags(block, "name").slice(0, 1))),
  };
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
