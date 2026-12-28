// Fetching a video's cover, and refusing what is not one.
//
// The placeholder rule is Javinizer-Go's (MIT, Copyright (c) 2026 Javinizer
// contributors), `scraper/image/placeholder`: DMM answers a missing picture with a small
// "NOW PRINTING" JPEG, recognised by its SHA-256. Javinizer applies it to screenshots;
// here it guards the cover, which becomes `fanart.jpg`.

import { createHash } from "node:crypto";
import { coverDownloadCandidates, refererFor, withHttpsScheme } from "./dmm-urls";
import type { MetadataHttp } from "./ports";
import { ScrapeError } from "./types";

/** DMM's "NOW PRINTING" placeholder (Javinizer's `placeholder/hashes.go`). */
export const DMM_PLACEHOLDER_SHA256 = new Set(["efea457c7fc0fae1eb0ec93f4f719189e38b0679cac47c11b829740d9b5675d8"]);

/** Smaller than this is never a real cover. Javinizer's placeholder threshold is 10 KB. */
export const MIN_COVER_BYTES = 10 * 1024;

/** The largest cover accepted: an awsimgsrc cover is ~1 MB; 25 MB is a broken reply. */
export const MAX_COVER_BYTES = 25 * 1024 * 1024;

/** The picture formats accepted (2026-12-27: PNG and WebP too — the caller converts them to JPEG). */
export type ImageFormat = "jpeg" | "png" | "webp";

/** A picture's format, from its first bytes, or `undefined` when it is none of the three. */
export function imageFormatOf(bytes: Uint8Array): ImageFormat | undefined {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "png";
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.slice(start, end));
  if (bytes.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "webp";
  return undefined;
}

/**
 * Why these bytes are not a usable picture, or `undefined` when they are. Pure.
 * `what` names it in the reason ("cover", "screenshot").
 */
export function imageProblem(bytes: Uint8Array, what = "cover"): string | undefined {
  if (imageFormatOf(bytes) === undefined) return "it is not a JPEG, PNG or WebP picture";
  if (bytes.length > MAX_COVER_BYTES) return `it is too large to be a ${what}`;
  if (DMM_PLACEHOLDER_SHA256.has(createHash("sha256").update(bytes).digest("hex"))) {
    return `DMM has no ${what} yet (its NOW PRINTING placeholder)`;
  }
  if (bytes.length < MIN_COVER_BYTES) return `it is too small to be a ${what}`;
  return undefined;
}

/** Why these bytes are not a usable cover, or `undefined` when they are. Pure. */
export function coverImageProblem(bytes: Uint8Array): string | undefined {
  return imageProblem(bytes, "cover");
}

/** A downloaded picture: its bytes, where they came from, and their format. */
export interface DownloadedImage {
  bytes: Uint8Array;
  url: string;
  format: ImageFormat;
}

/** GETs one picture URL with its host's Referer. A reason string when it is unusable. */
async function fetchImage(http: MetadataHttp, url: string, what: string): Promise<DownloadedImage | string> {
  const referer = refererFor(url);
  const reply = await http.getBytes(url, {
    Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
    ...(referer ? { Referer: referer } : {}),
  });
  if (reply.status !== 200) return `${new URL(url).host} answered HTTP ${reply.status}`;
  const problem = imageProblem(reply.bytes, what);
  if (problem !== undefined) return `${new URL(url).host}: ${problem}`;
  return { bytes: reply.bytes, url, format: imageFormatOf(reply.bytes)! };
}

/**
 * The cover: the large awsimgsrc copy first, then the URL the source gave. Throws a
 * `ScrapeError` ("not_found") when neither is a usable cover, naming why.
 */
export async function downloadCover(http: MetadataHttp, coverUrl: string): Promise<DownloadedImage> {
  const candidates = coverDownloadCandidates(coverUrl);
  if (candidates.length === 0) throw new ScrapeError("not_found", "The source lists no cover for this video.");
  const problems: string[] = [];
  for (const url of candidates) {
    const result = await fetchImage(http, url, "cover");
    if (typeof result !== "string") return result;
    problems.push(result);
  }
  throw new ScrapeError("not_found", `No usable cover (${problems.join("; ")}).`);
}

/**
 * One screenshot (2026-12-27), with the same checks as a cover. Throws a `ScrapeError`
 * ("not_found") naming why when it is not usable.
 */
export async function downloadScreenshot(http: MetadataHttp, url: string): Promise<DownloadedImage> {
  const result = await fetchImage(http, withHttpsScheme(url), "screenshot");
  if (typeof result === "string") throw new ScrapeError("not_found", `Not a usable screenshot (${result}).`);
  return result;
}
