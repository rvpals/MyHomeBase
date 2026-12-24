// Turning a libredmm API reply into a `ScrapedMovie`.
//
// Ported from Javinizer-Go (MIT, Copyright (c) 2026 Javinizer contributors),
// `scraper/libredmm/libredmm.go` (the payload structs, `payloadToResult`,
// `stripANSICodes`, `isHTMLResponse`). Left out: its poster probe and placeholder
// screenshot filter (extra requests this app does not need) and the rating.
//
// Pure: a reply body in, a decision out.

import { z } from "zod";
import { normalizeDmmScreenshotUrl, upgradeCoverResolution } from "../dmm-urls";
import { actressFromName, cleanText, firstOf, parseFlexibleDate, resolveUrl, uniqueCleaned } from "../text";
import { ScrapeError, type ScrapedActress, type ScrapedMovie } from "../types";

export const LIBREDMM_SOURCE = "libredmm";
export const LIBREDMM_BASE_URL = "https://www.libredmm.com";

const text = z.string().nullish().transform((value) => value ?? "");
const named = z.array(z.object({ name: text }).partial()).nullish();

const movieSchema = z.object({
  code: text,
  base_code: text,
  title: text,
  release_date: text,
  runtime_minutes: z.number().nullish(),
  description: text,
  cover: z.object({ url: text, thumb_url: text }).partial().nullish(),
  sample_images: z.array(z.string()).nullish(),
  sample_images_small: z.array(z.string()).nullish(),
  actresses: z.array(z.object({ name: text, image_url: text }).partial()).nullish(),
  makers: named,
  labels: named,
  series: named,
  directors: named,
  genres: named,
  products: z.array(z.object({ content_id: text, preferred: z.boolean().nullish() }).partial()).nullish(),
});

export const libredmmReplySchema = z
  .object({
    movie: movieSchema.nullish(),
    code: text,
    works: z.array(z.object({ code: text }).partial()).nullish(),
    title: text,
    detail: text,
    err: text,
  })
  .partial();
export type LibredmmReply = z.output<typeof libredmmReplySchema>;
type LibredmmMovie = z.output<typeof movieSchema>;

/** The URL a lookup asks. The server resolves `IPX-535`, `ipx00535` and the like itself. */
export function libredmmApiUrl(id: string): string {
  return `${LIBREDMM_BASE_URL}/api/v1/movies/${encodeURIComponent(id.trim())}`;
}

/** Whether a reply is an HTML page rather than JSON (Javinizer's `isHTMLResponse`). */
export function isHtmlReply(contentType: string, body: string): boolean {
  if (/text\/html|application\/xhtml/i.test(contentType)) return true;
  return /^\s*(?:<!doctype html|<html)/i.test(body);
}

/** The body with ANSI escapes and control characters removed, from its first `{` or `[`. */
export function stripAnsi(body: string): string {
  // Exactly the terminal escapes and control characters.
  const cleaned = body.replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "");
  const start = cleaned.search(/[{[]/);
  return start < 0 ? cleaned : cleaned.slice(start);
}

/** Parses a 200 reply's body. Throws a `ScrapeError` ("unknown") when it is not libredmm's JSON. */
export function parseLibredmmReply(body: string): LibredmmReply {
  let raw: unknown;
  try {
    raw = JSON.parse(stripAnsi(body));
  } catch {
    throw new ScrapeError("unknown", "libredmm sent something that is not JSON.");
  }
  const parsed = libredmmReplySchema.safeParse(raw);
  if (!parsed.success) throw new ScrapeError("unknown", "libredmm's reply is not in the shape this app reads.");
  return parsed.data;
}

/** The first non-empty `works[].code` — the one Javinizer asks for when a code is ambiguous. */
export function preferredWorkCode(reply: LibredmmReply): string {
  return firstOf(...(reply.works ?? []).map((work) => work.code));
}

/** The error a reply carries instead of a movie (`err`, else `detail`, else `title`), or `""`. */
export function libredmmErrorMessage(reply: LibredmmReply): string {
  return firstOf(reply.err, reply.detail, reply.title);
}

const firstName = (list: { name?: string }[] | null | undefined) => firstOf(...(list ?? []).map((entry) => entry.name));

/** The movie a reply's `movie` describes. `fallbackId` is the ID asked for. */
export function movieFromLibredmm(movie: LibredmmMovie, fallbackId: string): ScrapedMovie {
  const id = firstOf(movie.base_code, movie.code, fallbackId);
  const products = movie.products ?? [];
  const contentId = firstOf(
    products.find((product) => product.preferred && cleanText(product.content_id) !== "")?.content_id,
    ...products.map((product) => product.content_id),
    id,
  );
  const coverRaw = firstOf(movie.cover?.url, movie.cover?.thumb_url);
  const cover = resolveUrl(LIBREDMM_BASE_URL, coverRaw);
  const samples = (movie.sample_images ?? []).length > 0 ? (movie.sample_images ?? []) : (movie.sample_images_small ?? []);

  const actresses: ScrapedActress[] = [];
  for (const actress of movie.actresses ?? []) {
    const name = cleanText(actress.name);
    if (name === "" || actresses.some((existing) => existing.name === name)) continue;
    const thumb = resolveUrl(LIBREDMM_BASE_URL, actress.image_url).replace(/^http:\/\//i, "https://");
    actresses.push(actressFromName(name, thumb));
  }

  const runtime = movie.runtime_minutes ?? 0;
  const code = firstOf(movie.code, id);
  return {
    source: LIBREDMM_SOURCE,
    sourceUrl: `${LIBREDMM_BASE_URL}/movies/${encodeURIComponent(code)}`,
    id,
    contentId,
    title: firstOf(movie.title, id),
    originalTitle: firstOf(movie.title),
    description: cleanText(movie.description),
    releaseDate: parseFlexibleDate(movie.release_date),
    runtimeMinutes: Number.isFinite(runtime) && runtime > 0 ? Math.round(runtime) : 0,
    director: firstName(movie.directors),
    maker: firstName(movie.makers),
    label: firstName(movie.labels),
    series: firstName(movie.series),
    genres: uniqueCleaned((movie.genres ?? []).map((genre) => genre.name)),
    actresses,
    coverUrl: cover === "" ? "" : upgradeCoverResolution(cover),
    screenshotUrls: uniqueCleaned(samples.map((url) => normalizeDmmScreenshotUrl(resolveUrl(LIBREDMM_BASE_URL, url)))),
    trailerUrl: "",
  };
}
