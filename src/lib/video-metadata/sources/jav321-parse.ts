// Turning Jav321 pages into a `ScrapedMovie`: the search result list and the detail page.
//
// Ported from Javinizer-Go (MIT, Copyright (c) 2026 Javinizer contributors),
// `scraper/jav321/jav321.go` (`parseDetailPage`, the labelled-section regexes,
// `extractActresses`, `stripTitleID`, `preferPrefixedVideoPathID`, `isUsableDescription`)
// and `scraperutil.ExtractHyphenOrCompactID`. Most fields are read by regex over the
// page's HTML, as Javinizer does — the page is `<b>Label</b>: value<br>` rows.
//
// Pure: HTML in, data out. Tested on Javinizer's own (hand-made) pages.

import { load, type CheerioAPI } from "cheerio";
import { MovieIdMatch, MovieIdPicker, matchMovieId } from "../movie-id";
import {
  actressFromName,
  byteLength,
  cleanText,
  decodeEntities,
  firstOf,
  isJapaneseName,
  parseFlexibleDate,
  resolveUrl,
  stripTags,
  uniqueCleaned,
} from "../text";
import type { ScrapedActress, ScrapedMovie } from "../types";

export const JAV321_SOURCE = "jav321";
export const JAV321_BASE_URL = "https://jp.jav321.com";

const ID_LABELS = ["品番", "識別碼", "识别码", "ID"];
const ID_HYPHEN = /\b([A-Za-z0-9]*[A-Za-z][A-Za-z0-9]*-\d+[A-Za-z]*)\b/i;
const ID_COMPACT = /\b([A-Za-z]+\d+[A-Za-z]*)\b/i;
const LEADING_ID = /^[A-Za-z0-9]*[A-Za-z][A-Za-z0-9]*-\d+[A-Za-z]*(?:\s+|$)/i;
const TRAILING_ID = /(?:^|\s+)[A-Za-z0-9]*[A-Za-z][A-Za-z0-9]*-\d+[A-Za-z]*$/i;
const LINK = /<a[^>]*>([\s\S]*?)<\/a>/gi;
const AD_MARKERS = ["adsbyjuicy", "adzone", "juicyads", "jads.js", "adxadserv", "window.ads", "videojs(", "$(document", "function(", "push({'adzone'"];

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** `ABC-123` (else a compact `ABC123`) found in text or a URL's path, upper-cased, or `""`. */
export function extractHyphenOrCompactId(value: string): string {
  let text = value.trim();
  try {
    if (/^https?:\/\//i.test(text)) text = new URL(text).pathname;
  } catch {
    // Not a URL after all: read it as text.
  }
  const hyphen = ID_HYPHEN.exec(text)?.[1];
  if (hyphen) return hyphen.toUpperCase();
  return (ID_COMPACT.exec(text)?.[1] ?? "").toUpperCase();
}

/** `/video/abc00123` -> `ABC00123`; `""` for any other path. */
export function videoIdFromPath(path: string): string {
  const trimmed = path.replace(/^\/+|\/+$/g, "");
  return trimmed.startsWith("video/") ? trimmed.slice("video/".length).toUpperCase() : "";
}

/** The raw HTML after `<b>LABEL</b> :` up to `end`, or `""`. */
function labeledSection(html: string, label: string, end: string): string {
  const pattern = new RegExp(`<b>\\s*${escapeRegex(label)}\\s*</b>\\s*:\\s*([\\s\\S]*?)${end}`, "i");
  return pattern.exec(html)?.[1] ?? "";
}

/** The first labelled value as plain text, entities decoded. */
function labeledValue(html: string, labels: readonly string[]): string {
  for (const label of labels) {
    const section = labeledSection(html, label, "<br");
    if (section !== "") return cleanText(decodeEntities(stripTags(section)));
  }
  return "";
}

/** The first link's text in a labelled value. */
function labeledAnchorValue(html: string, labels: readonly string[]): string {
  for (const label of labels) {
    const section = labeledSection(html, label, "(?:<br|</div>|</p>|$)");
    if (section === "") continue;
    const link = new RegExp(LINK.source, "i").exec(section);
    if (link) return cleanText(decodeEntities(stripTags(link[1])));
  }
  return "";
}

/** Splits a plain list of names on `, 、 / | ・ &` and whitespace. */
function splitValues(raw: string): string[] {
  return raw.split(/[,、/|・&\s]+/).filter((part) => part !== "");
}

function actressesOf(html: string): ScrapedActress[] {
  const labels = ["出演者", "女優", "女优", "演員", "演员", "actress", "actor"];
  const names: string[] = [];
  const add = (raw: string) => {
    const value = cleanText(raw);
    if (value !== "" && !names.includes(value)) names.push(value);
  };
  for (const label of labels) {
    const section = labeledSection(html, label, "<br");
    if (section === "") continue;
    for (const link of section.matchAll(new RegExp(LINK.source, "gi"))) add(decodeEntities(stripTags(link[1])));
    if (names.length === 0) for (const value of splitValues(decodeEntities(stripTags(section)))) add(value);
  }
  if (names.length === 0) {
    const raw = labeledValue(html, labels);
    if (raw !== "") for (const value of splitValues(raw)) add(value);
  }

  const out: ScrapedActress[] = [];
  for (const raw of names) {
    let name = cleanText(raw);
    if (name === "" || byteLength(name) > 80 || out.some((existing) => existing.name === name)) continue;
    if (isJapaneseName(name)) name = name.replace(/（/g, "(").replace(/）/g, ")");
    out.push(actressFromName(name));
  }
  return out;
}

function isUsableDescription(value: string): boolean {
  const cleaned = cleanText(value);
  if (byteLength(cleaned) < 20) return false;
  const lower = cleaned.toLowerCase();
  return !AD_MARKERS.some((marker) => lower.includes(marker));
}

function stripTitleId(title: string, movieId: string): string {
  let out = cleanText(cleanText(title).replace(LEADING_ID, "").replace(TRAILING_ID, ""));
  const id = movieId.trim();
  if (id === "") return out;
  out = out.replace(new RegExp(`^${escapeRegex(id)}(?:\\s+|$)`, "i"), "").replace(new RegExp(`(?:^|\\s+)${escapeRegex(id)}$`, "i"), "");
  return cleanText(out);
}

function stripSiteName(value: string): string {
  let out = cleanText(value);
  for (const suffix of [" - JAV321", " | JAV321", " - Jav321"]) {
    if (out.toLowerCase().endsWith(suffix.toLowerCase())) out = out.slice(0, -suffix.length).trim();
  }
  return cleanText(out);
}

/** `/video/261ara-193` beats a page ID of `ARA-193`: the label prefix is the real ID. */
function preferPrefixedPathId(sourceUrl: string, pageId: string): string {
  if (pageId === "" || /^\d/.test(pageId)) return pageId;
  let pathId = "";
  try {
    pathId = videoIdFromPath(new URL(sourceUrl).pathname);
  } catch {
    return pageId;
  }
  if (pathId === "" || !pathId.includes("-") || !/^\d/.test(pathId)) return pageId;
  return matchMovieId(pathId, pageId) === MovieIdMatch.PrefixMissing ? pathId : pageId;
}

function resolvedAll($: CheerioAPI, base: string, selector: string, attribute: string): string[] {
  return uniqueCleaned($(selector).map((_, element) => resolveUrl(base, $(element).attr(attribute))).get());
}

/** The detail page's ID, for the same-video guard: the labelled ID's first word, else the parsed one. */
export function jav321PageId(html: string, parsedId: string): string {
  const fields = labeledValue(load(html).html(), ID_LABELS).split(/\s+/).filter((word) => word !== "");
  return fields[0] ?? parsedId;
}

/** A Jav321 detail page as a movie. `fallbackId` is the ID asked for. */
export function parseJav321DetailPage(rawHtml: string, sourceUrl: string, fallbackId: string): ScrapedMovie {
  const $ = load(rawHtml);
  // Javinizer runs its regexes over the re-serialised document, as `$.html()` gives it.
  const html = $.html();
  const heading = cleanText($(".panel-heading h3").first().text());

  let id = "";
  const labeledId = labeledValue(html, ID_LABELS);
  if (labeledId !== "") id = extractHyphenOrCompactId(labeledId).toUpperCase();
  if (id === "") id = (ID_HYPHEN.exec(heading.trim())?.[1] ?? "").toUpperCase();
  if (id === "") id = fallbackId.trim().toUpperCase();
  const pageId = id;
  id = preferPrefixedPathId(sourceUrl, id);

  let title = "";
  if (heading !== "") {
    title = stripTitleId(heading, id);
    if (pageId !== "" && pageId !== id) title = stripTitleId(title, pageId);
  }
  if (title === "") title = stripSiteName(firstOf($("meta[property='og:title']").attr("content"), $("title").first().text()));
  if (id === "") id = preferPrefixedPathId(sourceUrl, (ID_HYPHEN.exec(title)?.[1] ?? "").toUpperCase());
  if (title === "") title = id;

  const dateRaw = labeledValue(html, ["発売日", "配信開始日", "日期", "date"]);
  const runtimeRaw = labeledValue(html, ["収録時間", "長度", "长度", "length", "runtime"]);
  const runtime = /(\d+)\s*(?:minutes|min|分)?/.exec(runtimeRaw)?.[1];
  const description = [
    cleanText($("meta[name='description']").attr("content")),
    cleanText($("meta[property='og:description']").attr("content")),
    labeledValue(html, ["説明", "介紹", "介绍", "内容", "description"]),
  ].find(isUsableDescription);

  const cover = firstOf(
    resolveUrl(sourceUrl, $("a[href*='/snapshot/'] img[src]").first().attr("src")),
    resolveUrl(sourceUrl, $("meta[property='og:image']").attr("content")),
  );
  const screenshotImages = resolvedAll($, sourceUrl, "a[href*='/snapshot/'] img[src]", "src");

  return {
    source: JAV321_SOURCE,
    sourceUrl,
    id,
    contentId: id,
    title,
    originalTitle: title,
    description: description ?? "",
    releaseDate: parseFlexibleDate(/(\d{4}-\d{2}-\d{2})/.exec(dateRaw)?.[1] ?? ""),
    runtimeMinutes: runtime === undefined ? 0 : Number(runtime),
    director: "",
    maker: labeledAnchorValue(html, ["メーカー", "片商", "maker", "studio"]),
    label: "",
    series: labeledAnchorValue(html, ["シリーズ", "系列", "series"]),
    genres: uniqueCleaned($("a[href*='/genre/']").map((_, element) => $(element).text()).get()),
    actresses: actressesOf(html),
    coverUrl: cover,
    screenshotUrls: screenshotImages.length > 0 ? screenshotImages : resolvedAll($, sourceUrl, "a[href*='/snapshot/']", "href"),
    trailerUrl: "",
  };
}

/** The detail page a search result list offers for `id`, or `undefined` (none, or two titles tie). */
export function findJav321DetailUrl(html: string, id: string): string | undefined {
  const $ = load(html);
  const picker = new MovieIdPicker(id);
  $("a[href*='/video/']").each((_, element) => {
    const anchor = $(element);
    const href = (anchor.attr("href") ?? "").trim();
    if (href === "") return;
    let candidate = extractHyphenOrCompactId(cleanText(anchor.parent().text()));
    if (candidate === "") candidate = extractHyphenOrCompactId(anchor.text());
    let pathId = "";
    try {
      pathId = videoIdFromPath(new URL(href, JAV321_BASE_URL).pathname);
    } catch {
      // Only the text can name it.
    }
    picker.offer(resolveUrl(JAV321_BASE_URL, href), candidate, pathId);
  });
  return picker.pick();
}
