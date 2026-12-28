// Video metadata: looking a video up by its video ID, and writing what was found as a
// `.nfo`. Parts ported from Javinizer-Go (MIT, Copyright (c) 2026 Javinizer
// contributors) — see JAVINIZER_PORTING_PLAN.md. Import from here.
//
// No UI module and no tables of its own: Tools → Video Library Preparation uses it.
// Sources (2026-12-23): r18.dev, then libredmm, JavBus and Jav321 as fallbacks, chained
// by `FallbackMovieSource`.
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
export {
  awsimgsrcCoverUrl,
  coverDownloadCandidates,
  normalizeDmmScreenshotUrl,
  refererFor,
  upgradeCoverResolution,
  withHttpsScheme,
} from "./dmm-urls";
export { MovieIdMatch, MovieIdPicker, matchMovieId, movieIdsConflict, sameMovieId } from "./movie-id";
export { isCloudflareChallengePage, isJavbusDriverVerifyPage, isProxyBlockPage } from "./challenge";
export {
  actressFromName,
  decodeEntities,
  firstOf,
  isJapaneseName,
  parseFlexibleDate,
  resolveUrl,
  uniqueCleaned,
} from "./text";
export {
  FallbackMovieSource,
  SOURCE_TRIP_AFTER,
  type ChainLookup,
  type MovieSourceChain,
  type SourceAttempt,
} from "./fallback-source";
export { LIBREDMM_BASE_URL, LIBREDMM_SOURCE, libredmmApiUrl, movieFromLibredmm, parseLibredmmReply } from "./sources/libredmm-parse";
export { LIBREDMM_POLL_ATTEMPTS, LibredmmSource, libredmmPollWaitMs } from "./sources/libredmm";
export {
  JAVBUS_BASE_URL,
  JAVBUS_SOURCE,
  findJavbusDetailUrl,
  javbusSearchUrls,
  javbusUrlInLanguage,
  parseJavbusDetailPage,
  type JavbusLanguage,
} from "./sources/javbus-parse";
export { JAVBUS_HEADERS, JavbusSource } from "./sources/javbus";
export {
  JAV321_BASE_URL,
  JAV321_SOURCE,
  extractHyphenOrCompactId,
  findJav321DetailUrl,
  parseJav321DetailPage,
} from "./sources/jav321-parse";
export { JAV321_HEADERS, Jav321Source } from "./sources/jav321";
export {
  DMM_PLACEHOLDER_SHA256,
  MIN_COVER_BYTES,
  coverImageProblem,
  downloadCover,
  downloadScreenshot,
  imageFormatOf,
  imageProblem,
  type DownloadedImage,
  type ImageFormat,
} from "./cover-image";
export { escapeXml, writeMovieNfo, type NfoExtras } from "./nfo-writer";
export { createMinimumGapLimiter, type MinimumGapLimiter } from "./rate-limiter";
export { FetchMetadataHttp, METADATA_USER_AGENT, retryAfterMs } from "./http";
export { R18DEV_SOURCE, cleanText, parseR18devReply, r18devReplySchema } from "./sources/r18dev-parse";
export { R18DEV_BASE_URL, R18DevSource, r18devCombinedUrl, r18devDvdIdUrl } from "./sources/r18dev";
