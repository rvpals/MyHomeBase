// DMM image URL rules: which cover file to ask for, and on which host.
//
// Ported from Javinizer-Go (MIT, Copyright (c) 2026 Javinizer contributors):
// `imageutil.UpgradeCoverResolution`, `UpgradeDMMCoverCDN` (constructAwsimgsrcURL) and the
// scheme fix in `NormalizeDMMScreenshotURL`.
//
// Pure: strings in, strings out.

const PICS_DMM_HOST = "pics.dmm.co.jp";
const AWSIMGSRC_HOSTS = new Set(["awsimgsrc.dmm.com", "awsimgsrc.dmm.co.jp"]);

/** `//pics.dmm.co.jp/...` -> `https://pics.dmm.co.jp/...`; trims. Anything else as is. */
export function withHttpsScheme(url: string): string {
  const trimmed = url.trim();
  return trimmed.startsWith("//") ? `https:${trimmed}` : trimmed;
}

/**
 * The large cover rather than the small one: `…ps.jpg` -> `…pl.jpg`, and `…jp.jpg` ->
 * `…pl.jpg` except for amateur titles, whose `jp.jpg` is already the cover.
 */
export function upgradeCoverResolution(url: string): string {
  if (url.endsWith("ps.jpg")) return `${url.slice(0, -"ps.jpg".length)}pl.jpg`;
  if (!url.includes("/amateur/") && url.endsWith("jp.jpg")) return `${url.slice(0, -"jp.jpg".length)}pl.jpg`;
  return url;
}

function hostOf(url: string): string | undefined {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return undefined;
  }
}

/**
 * The same cover on DMM's awsimgsrc CDN, which serves it larger (800×501 -> 2184×1368 in
 * Javinizer's notes), or `undefined` when the URL is not a DMM `pl.jpg` cover.
 */
export function awsimgsrcCoverUrl(coverUrl: string): string | undefined {
  const host = hostOf(coverUrl);
  if (host === undefined) return undefined;
  if (AWSIMGSRC_HOSTS.has(host)) return coverUrl;
  if (host !== PICS_DMM_HOST) return undefined;
  const match = /\/(\w+)\/(\w+)pl\.jpg$/.exec(coverUrl);
  if (!match) return undefined;
  const contentId = match[2];
  const area = coverUrl.includes("/digital/video/")
    ? "digital/video"
    : coverUrl.includes("/digital/amateur/")
      ? "digital/amateur"
      : coverUrl.includes("/mono/movie/")
        ? "mono/movie"
        : undefined;
  return area === undefined ? undefined : `https://awsimgsrc.dmm.com/dig/${area}/${contentId}/${contentId}pl.jpg`;
}

/**
 * A DMM screenshot as its full-size file (Javinizer's `NormalizeDMMScreenshotURL`): the
 * query dropped, and `ipx00535-1.jpg` (a thumbnail) -> `ipx00535jp-1.jpg`. Other hosts'
 * URLs only get a scheme.
 */
export function normalizeDmmScreenshotUrl(url: string): string {
  const withScheme = withHttpsScheme(url);
  const host = hostOf(withScheme);
  if (host === undefined || !(host.endsWith("dmm.co.jp") || host.endsWith("dmm.com"))) return withScheme;
  const parsed = new URL(withScheme);
  parsed.search = "";
  parsed.hash = "";
  const slash = parsed.pathname.lastIndexOf("/");
  const base = parsed.pathname.slice(slash + 1);
  const lower = base.toLowerCase();
  if (/\.(?:jpe?g|png|webp)$/.test(lower) && base.includes("-") && !lower.includes("jp-") && !lower.endsWith("pl.jpg") && !lower.endsWith("ps.jpg")) {
    parsed.pathname = `${parsed.pathname.slice(0, slash + 1)}${base.replace("-", "jp-")}`;
  }
  return parsed.toString();
}

/** The URLs to try for a cover, best first: the awsimgsrc copy, then the original. */
export function coverDownloadCandidates(coverUrl: string): string[] {
  if (coverUrl.trim() === "") return [];
  const original = withHttpsScheme(coverUrl);
  const upgraded = awsimgsrcCoverUrl(original);
  return upgraded === undefined || upgraded === original ? [original] : [upgraded, original];
}

/** The Referer an image host expects: DMM's hosts want DMM's site, others their origin. */
export function refererFor(url: string): string | undefined {
  const host = hostOf(url);
  if (host === undefined) return undefined;
  if (host === "dmm.co.jp" || host.endsWith(".dmm.co.jp") || host === "dmm.com" || host.endsWith(".dmm.com")) {
    return "https://www.dmm.co.jp/";
  }
  return `${new URL(url).origin}/`;
}
