// Turning JavBus pages into a `ScrapedMovie`: the search result list and the detail page.
//
// Ported from Javinizer-Go (MIT, Copyright (c) 2026 Javinizer contributors),
// `scraper/javbus/javbus.go` (`parseDetailPage`, `findDetailURL`,
// `extractInfoParagraph`, `extractActresses`, `extractCoverURL`,
// `extractScreenshotURLs`, `applyLanguageToURL`) and `scraperutil.LabelContainsAny`.
// Left out: the poster probe (an extra request this app does not need).
//
// Pure: HTML in, data out. Tested on Javinizer's own (hand-made) pages.

import { load, type CheerioAPI } from "cheerio";
import { normalizeDmmScreenshotUrl, upgradeCoverResolution } from "../dmm-urls";
import { MovieIdPicker } from "../movie-id";
import { actressFromName, cleanText, firstOf, isImageUrl, parseFlexibleDate, resolveUrl, uniqueCleaned } from "../text";
import type { ScrapedActress, ScrapedMovie } from "../types";

export const JAVBUS_SOURCE = "javbus";
export const JAVBUS_BASE_URL = "https://www.javbus.com";
export const JAVBUS_FALLBACK_BASE_URL = "https://www.javbus.org";

/** The language path JavBus pages are read in (Min, 2026-12-23: English titles). */
export type JavbusLanguage = "en" | "ja" | "zh";

/** The searches tried on one host, in order: censored, then uncensored. */
export function javbusSearchUrls(base: string, id: string): string[] {
  const escaped = encodeURIComponent(id.trim());
  return [`${base}/search/${escaped}&type=0&parent=uc`, `${base}/uncensored/search/${escaped}&type=0&parent=uc`];
}

/** A detail URL in the chosen language: any language segment swapped for `/en/` or `/ja/` (none for zh). */
export function javbusUrlInLanguage(rawUrl: string, language: JavbusLanguage): string {
  try {
    const url = new URL(rawUrl);
    const parts = url.pathname.replace(/^\/+|\/+$/g, "").split("/");
    if (["en", "ja", "zh", "cn", "tw"].includes(parts[0] ?? "")) parts.shift();
    if (language === "en" || language === "ja") parts.unshift(language);
    url.pathname = `/${parts.join("/")}`;
    return url.toString();
  } catch {
    return rawUrl;
  }
}

/** The detail page a search result list offers for `id`, or `undefined` (none, or two titles tie). */
export function findJavbusDetailUrl(html: string, base: string, id: string): string | undefined {
  const $ = load(html);
  const picker = new MovieIdPicker(id);
  $("a.movie-box[href]").each((_, element) => {
    const anchor = $(element);
    const href = anchor.attr("href") ?? "";
    if (href === "") return;
    const dateId = cleanText(anchor.find("date").first().text());
    let pathId = "";
    try {
      pathId = new URL(href, base).pathname.replace(/\/+$/, "").split("/").pop() ?? "";
    } catch {
      // A broken href: only its <date> can name it.
    }
    picker.offer(resolveUrl(base, href), dateId, pathId);
  });
  return picker.pick();
}

/** `LabelContainsAny`: the label lower-cased, trailing colons off, containing any key. */
function labelContainsAny(label: string, keys: readonly string[]): boolean {
  const normalized = cleanText(label).replace(/[:：]+$/, "").toLowerCase();
  return keys.some((key) => normalized.includes(key.toLowerCase()));
}

/** One `#info p` row's value: its first link's text (`preferLink`), else its text after the label. */
function infoValue($: CheerioAPI, labels: readonly string[], preferLink: boolean): string {
  let value = "";
  $("#info p, .info p").each((_, element) => {
    const row = $(element);
    const header = cleanText(row.find("span.header").first().text());
    if (!labelContainsAny(header, labels)) {
      if (preferLink) return;
      const parts = cleanText(row.text()).split(":");
      if (parts.length < 2 || !labelContainsAny(parts[0], labels)) return;
    }
    if (preferLink) {
      const link = cleanText(row.find("a").first().text());
      if (link !== "") {
        value = link;
        return false;
      }
    }
    const rowText = cleanText(row.text());
    const rest = rowText.startsWith(header) ? rowText.slice(header.length) : rowText;
    value = cleanText(rest.trim().replace(/^[:： ]+/, ""));
    return false;
  });
  return value;
}

const INVALID_ACTRESS = new Set(["出演者", "演員", "演员"]);

function isInvalidActressName(name: string): boolean {
  const trimmed = name.trim();
  if (trimmed === "" || INVALID_ACTRESS.has(trimmed)) return true;
  const lower = trimmed.toLowerCase();
  return ["<", ">", "click to enlarge"].some((bad) => lower.includes(bad)) || ["画像を拡大", "点击放大", "點擊放大"].some((bad) => trimmed.includes(bad));
}

function actressesOf($: CheerioAPI, base: string): ScrapedActress[] {
  const out: ScrapedActress[] = [];
  const add = (rawName: string, thumb: string) => {
    const name = cleanText(rawName);
    if (isInvalidActressName(name) || out.some((existing) => existing.name === name)) return;
    out.push(actressFromName(name, cleanText(thumb) === "" ? "" : resolveUrl(base, cleanText(thumb))));
  };
  $("#star-div a[href*='/star/'], #avatar-waterfall a[href*='/star/'], .star-show a[href*='/star/'], .star-name a[href*='/star/']").each((_, element) => {
    const anchor = $(element);
    const image = anchor.find("img");
    add(image.attr("title") || anchor.attr("title") || anchor.text(), image.attr("src") ?? "");
  });
  $("#info a[href*='/star/'], .info a[href*='/star/']").each((_, element) => add($(element).text(), ""));
  return out;
}

function coverOf($: CheerioAPI, base: string): string {
  const specs: [string, string][] = [
    ["a.bigImage[href]", "href"],
    ["a.bigImage img[src]", "src"],
    ["a.bigImage img[data-src]", "data-src"],
    ["a.bigImage img[data-original]", "data-original"],
    ["#cover img[src]", "src"],
    ["#cover img[data-src]", "data-src"],
    ["#cover img[data-original]", "data-original"],
  ];
  for (const [selector, attribute] of specs) {
    const raw = cleanText($(selector).first().attr(attribute));
    if (raw === "") continue;
    const url = resolveUrl(base, raw);
    if (isImageUrl(url)) return url;
  }
  return "";
}

function screenshotsOf($: CheerioAPI, base: string): string[] {
  const out: string[] = [];
  const add = (raw: string | undefined) => {
    const value = cleanText(raw);
    if (value === "") return;
    const url = normalizeDmmScreenshotUrl(resolveUrl(base, value));
    if (url !== "" && !out.includes(url) && isImageUrl(url)) out.push(url);
  };
  $("a.sample-box[href], #sample-waterfall a[href]").each((_, element) => add($(element).attr("href")));
  if (out.length === 0) {
    for (const attribute of ["src", "data-src", "data-original"]) {
      $(`a.sample-box img[${attribute}], #sample-waterfall img[${attribute}], .photo-frame img[${attribute}]`).each((_, element) =>
        add($(element).attr(attribute)),
      );
    }
  }
  return out;
}

const TITLE_PATTERN = /^([a-z0-9_-]+)\s+(.*?)\s*-\s*javbus/i;

/** A JavBus detail page as a movie. `fallbackId` is the ID asked for. */
export function parseJavbusDetailPage(html: string, sourceUrl: string, fallbackId: string): ScrapedMovie {
  const $ = load(html);
  const titleText = cleanText($("title").first().text());
  let id = "";
  let title = "";
  const match = TITLE_PATTERN.exec(titleText.toLowerCase());
  if (match) {
    id = match[1].trim().toUpperCase();
    title = cleanText(titleText.slice(match[1].length)).replace(/ - JavBus$/, "");
  }
  if (id === "") id = infoValue($, ["品番", "識別碼", "识别码", "id"], false).toUpperCase();
  if (id === "") id = fallbackId.trim().toUpperCase();
  if (title === "") title = firstOf($("h3").first().text(), $("a.bigImage img").first().attr("title"), id);

  const runtime = /(\d+)/.exec(infoValue($, ["収録時間", "長度", "长度", "runtime", "length"], false))?.[1];
  const cover = coverOf($, sourceUrl);
  return {
    source: JAVBUS_SOURCE,
    sourceUrl,
    id,
    contentId: id,
    title,
    originalTitle: title,
    description: firstOf($("meta[name='description']").attr("content"), $("meta[property='og:description']").attr("content")),
    releaseDate: parseFlexibleDate(infoValue($, ["発売日", "發行日期", "发行日期", "date"], false)),
    runtimeMinutes: runtime === undefined ? 0 : Number(runtime),
    director: infoValue($, ["監督", "導演", "导演", "director"], true),
    maker: infoValue($, ["メーカー", "製作商", "制作商", "maker", "studio"], true),
    label: infoValue($, ["レーベル", "發行商", "发行商", "label"], true),
    series: infoValue($, ["シリーズ", "系列", "series"], true),
    genres: uniqueCleaned([
      ...$("#genre-toggle a").map((_, element) => $(element).text()).get(),
      ...$("#info a[href*='/genre/'], .info a[href*='/genre/']").map((_, element) => $(element).text()).get(),
    ]),
    actresses: actressesOf($, sourceUrl),
    coverUrl: cover === "" ? "" : upgradeCoverResolution(cover),
    screenshotUrls: screenshotsOf($, sourceUrl),
    trailerUrl: cleanText($("video source[src]").first().attr("src")),
  };
}
