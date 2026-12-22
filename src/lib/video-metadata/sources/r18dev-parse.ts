// Turning an r18.dev JSON reply into a `ScrapedMovie`.
//
// Ported from Javinizer-Go (MIT, Copyright (c) 2026 Javinizer contributors):
// `scraper/r18dev/r18dev.go` (r18Response, parseResponse, resolveMediaURLs) and
// `scraper/r18dev/mapping.go` (applyLocalizedStrings, buildActressInfo,
// selectLocalizedGenre), English first. Left out: the poster probe and the placeholder
// screenshot filter, which this app does not use.
//
// Kept apart from the client, and pure, for the same reason as songfacts-parse.ts: the
// reply's shape is r18.dev's to change, so the parse is one function, tested against
// saved replies with no network.

import { z } from "zod";
import { contentIdToVideoId } from "../content-id";
import { upgradeCoverResolution, withHttpsScheme } from "../dmm-urls";
import { ScrapeError, type ScrapedActress, type ScrapedMovie } from "../types";

export const R18DEV_SOURCE = "r18dev";

// Every field optional and forgiving: r18.dev has carried two layouts (a flat
// `maker_name_en` and a nested `maker.name`), and a missing field must not fail the
// parse. `null` is read as missing, which is what r18.dev sends for an empty field.
const text = z.string().nullish().transform((value) => value ?? "");
const named = z.object({ name: text }).partial().nullish();

export const r18devReplySchema = z.object({
  dvd_id: text,
  content_id: text,
  title_ja: text,
  title_en: text,
  description: text,
  description_en: text,
  release_date: text,
  runtime_mins: z.number().nullish(),
  jacket_full_url: text,
  jacket_thumb_url: text,
  gallery: z.array(z.object({ image_full: text, image_thumb: text }).partial()).nullish(),
  sample_url: text,
  director: text,
  director_en: text,
  directors: z.array(z.object({ name_kanji: text, name_romaji: text }).partial()).nullish(),
  maker: named,
  maker_name_en: text,
  maker_name_ja: text,
  label: named,
  label_name_en: text,
  label_name_ja: text,
  series: named,
  series_name: text,
  series_name_en: text,
  series_name_ja: text,
  categories: z.array(z.object({ name: text, name_en: text, name_ja: text }).partial()).nullish(),
  actresses: z.array(z.object({ image_url: text, name_kanji: text, name_romaji: text }).partial()).nullish(),
  images: z
    .object({
      jacket_image: z.object({ large: text, large2: text }).partial().nullish(),
      sample_images: z.array(z.string()).nullish(),
    })
    .partial()
    .nullish(),
  sample: z.object({ high: text, low: text }).partial().nullish(),
});
export type R18devReply = z.output<typeof r18devReplySchema>;

/** Javinizer's CleanString: non-breaking spaces to spaces, trimmed, runs of space collapsed. */
export function cleanText(value: string | undefined | null): string {
  return (value ?? "").replace(/\u00a0/g, " ").split(/\s+/).filter((word) => word !== "").join(" ");
}

/** The first non-blank value, cleaned, or `""`. */
function firstOf(...values: (string | undefined | null)[]): string {
  for (const value of values) {
    const cleaned = cleanText(value);
    if (cleaned !== "") return cleaned;
  }
  return "";
}

const ACTRESS_PICTURE_BASE = "https://pics.dmm.co.jp/mono/actjpgs/";

function actressOf(actress: { image_url?: string; name_kanji?: string; name_romaji?: string }): ScrapedActress | undefined {
  const romaji = cleanText(actress.name_romaji);
  const kanji = cleanText(actress.name_kanji);
  const name = romaji || kanji;
  if (name === "") return undefined;
  const image = (actress.image_url ?? "").trim();
  return {
    name,
    japaneseName: kanji,
    thumbUrl: image === "" ? "" : image.startsWith("http") ? image : `${ACTRESS_PICTURE_BASE}${image}`,
  };
}

/** Parses a reply body. Throws a `ScrapeError` ("unknown") when it is not r18.dev's JSON. */
export function parseR18devReply(body: string, sourceUrl: string): ScrapedMovie {
  let raw: unknown;
  try {
    raw = JSON.parse(body);
  } catch {
    throw new ScrapeError("unknown", "r18.dev sent something that is not JSON.");
  }
  const parsed = r18devReplySchema.safeParse(raw);
  if (!parsed.success) throw new ScrapeError("unknown", "r18.dev's reply is not in the shape this app reads.");
  return movieFromR18devReply(parsed.data, sourceUrl);
}

/** The movie a validated reply describes. */
export function movieFromR18devReply(data: R18devReply, sourceUrl: string): ScrapedMovie {
  const director = data.directors?.[0];
  const cover = firstOf(data.jacket_full_url, data.images?.jacket_image?.large2, data.images?.jacket_image?.large);
  const gallery = (data.gallery ?? []).map((item) => firstOf(item.image_full)).filter((url) => url !== "");
  const screenshots = gallery.length > 0 ? gallery : (data.images?.sample_images ?? []).map((url) => cleanText(url));

  const genres: string[] = [];
  for (const category of data.categories ?? []) {
    const genre = firstOf(category.name_en, category.name_ja, category.name);
    if (genre !== "" && !genres.some((existing) => existing.toLowerCase() === genre.toLowerCase())) genres.push(genre);
  }

  const releaseDate = /^\d{4}-\d{2}-\d{2}$/.test(data.release_date.trim()) ? data.release_date.trim() : "";
  const runtime = data.runtime_mins ?? 0;

  return {
    source: R18DEV_SOURCE,
    sourceUrl,
    id: firstOf(data.dvd_id) || (data.content_id === "" ? "" : contentIdToVideoId(data.content_id)),
    contentId: cleanText(data.content_id),
    title: firstOf(data.title_en, data.title_ja),
    originalTitle: cleanText(data.title_ja),
    description: firstOf(data.description_en, data.description),
    releaseDate,
    runtimeMinutes: Number.isFinite(runtime) && runtime > 0 ? Math.round(runtime) : 0,
    director: director
      ? firstOf(director.name_romaji, director.name_kanji)
      : firstOf(data.director_en, data.director),
    maker: firstOf(data.maker_name_en, data.maker_name_ja, data.maker?.name),
    label: firstOf(data.label_name_en, data.label_name_ja, data.label?.name),
    series: firstOf(data.series_name_en, data.series_name_ja, data.series?.name, data.series_name),
    genres,
    actresses: (data.actresses ?? []).map(actressOf).filter((actress) => actress !== undefined),
    coverUrl: cover === "" ? "" : upgradeCoverResolution(withHttpsScheme(cover)),
    screenshotUrls: screenshots.filter((url) => url !== "").map(withHttpsScheme),
    trailerUrl: firstOf(data.sample_url, data.sample?.high, data.sample?.low),
  };
}
