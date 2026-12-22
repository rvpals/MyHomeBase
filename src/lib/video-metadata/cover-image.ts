// Fetching a video's cover, and refusing what is not one.
//
// The placeholder rule is Javinizer-Go's (MIT, Copyright (c) 2026 Javinizer
// contributors), `scraper/image/placeholder`: DMM answers a missing picture with a small
// "NOW PRINTING" JPEG, recognised by its SHA-256. Javinizer applies it to screenshots;
// here it guards the cover, which becomes `fanart.jpg`.

import { createHash } from "node:crypto";
import { coverDownloadCandidates, refererFor } from "./dmm-urls";
import type { MetadataHttp } from "./ports";
import { ScrapeError } from "./types";

/** DMM's "NOW PRINTING" placeholder (Javinizer's `placeholder/hashes.go`). */
export const DMM_PLACEHOLDER_SHA256 = new Set(["efea457c7fc0fae1eb0ec93f4f719189e38b0679cac47c11b829740d9b5675d8"]);

/** Smaller than this is never a real cover. Javinizer's placeholder threshold is 10 KB. */
export const MIN_COVER_BYTES = 10 * 1024;

/** The largest cover accepted: an awsimgsrc cover is ~1 MB; 25 MB is a broken reply. */
export const MAX_COVER_BYTES = 25 * 1024 * 1024;

const isJpeg = (bytes: Uint8Array) => bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;

/** Why these bytes are not a usable cover, or `undefined` when they are. Pure. */
export function coverImageProblem(bytes: Uint8Array): string | undefined {
  if (!isJpeg(bytes)) return "it is not a JPEG picture";
  if (bytes.length > MAX_COVER_BYTES) return "it is too large to be a cover";
  if (DMM_PLACEHOLDER_SHA256.has(createHash("sha256").update(bytes).digest("hex"))) {
    return "DMM has no cover yet (its NOW PRINTING placeholder)";
  }
  if (bytes.length < MIN_COVER_BYTES) return "it is too small to be a cover";
  return undefined;
}

/**
 * The cover as JPEG bytes: the large awsimgsrc copy first, then the URL the source gave.
 * Throws a `ScrapeError` ("not_found") when neither is a usable cover, naming why.
 */
export async function downloadCover(http: MetadataHttp, coverUrl: string): Promise<{ bytes: Uint8Array; url: string }> {
  const candidates = coverDownloadCandidates(coverUrl);
  if (candidates.length === 0) throw new ScrapeError("not_found", "The source lists no cover for this video.");
  const problems: string[] = [];
  for (const url of candidates) {
    const referer = refererFor(url);
    const reply = await http.getBytes(url, {
      Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
      ...(referer ? { Referer: referer } : {}),
    });
    if (reply.status !== 200) {
      problems.push(`${new URL(url).host} answered HTTP ${reply.status}`);
      continue;
    }
    const problem = coverImageProblem(reply.bytes);
    if (problem === undefined) return { bytes: reply.bytes, url };
    problems.push(`${new URL(url).host}: ${problem}`);
  }
  throw new ScrapeError("not_found", `No usable cover (${problems.join("; ")}).`);
}
