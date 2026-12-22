// Video metadata: looking a video up by its video ID, and writing what was found as a
// `.nfo`. Parts ported from Javinizer-Go (MIT, Copyright (c) 2026 Javinizer
// contributors) — see JAVINIZER_PORTING_PLAN.md. Import from here.
//
// No UI module and no tables of its own: Tools → Video Library Preparation uses it.
// Server-only as a whole (`http.ts`, `cover-image.ts` use Node); a client component may
// import the pure leaf `types.ts` directly.

export { ScrapeError, isSourceTrouble, type ScrapeErrorKind, type ScrapedActress, type ScrapedMovie } from "./types";
export type { HttpReply, MetadataHttp, MovieMetadataSource } from "./ports";
export {
  compactVideoId,
  contentIdCandidates,
  contentIdCoreMatch,
  contentIdToVideoId,
  dvdIdVariations,
  replyMatchesVideoId,
  sameVideoId,
  splitSeriesAndNumber,
  stripDmmPrefix,
} from "./content-id";
export { contentIdPrefixes, parseContentIdPrefixes, type ContentIdPrefixLookup } from "./content-id-prefixes";
export { awsimgsrcCoverUrl, coverDownloadCandidates, refererFor, upgradeCoverResolution, withHttpsScheme } from "./dmm-urls";
export { DMM_PLACEHOLDER_SHA256, MIN_COVER_BYTES, coverImageProblem, downloadCover } from "./cover-image";
export { escapeXml, writeMovieNfo, type NfoExtras } from "./nfo-writer";
export { createMinimumGapLimiter, type MinimumGapLimiter } from "./rate-limiter";
export { FetchMetadataHttp, METADATA_USER_AGENT, retryAfterMs } from "./http";
export { R18DEV_SOURCE, cleanText, parseR18devReply, r18devReplySchema } from "./sources/r18dev-parse";
export { R18DEV_BASE_URL, R18DevSource, r18devCombinedUrl, r18devDvdIdUrl } from "./sources/r18dev";
