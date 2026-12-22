// Domain types for looking a video up by its video ID on a metadata source (Min,
// 2026-12-22). Ported in part from Javinizer-Go (MIT, Copyright (c) 2026 Javinizer
// contributors): the shape follows its `models.ScraperResult`, cut down to what this
// app writes into a `.nfo`. See JAVINIZER_PORTING_PLAN.md.
//
// Pure: no I/O, no React, no Next.

/** One performer as a source lists them. */
export interface ScrapedActress {
  /** The name to show: the romaji name, or the Japanese one when there is no romaji. */
  name: string;
  /** The Japanese (kanji) name, or `""`. */
  japaneseName: string;
  /** A picture of them, or `""`. */
  thumbUrl: string;
}

/** What a source knows about one video. Missing text is `""`, missing lists `[]`. */
export interface ScrapedMovie {
  /** Which source answered, e.g. `r18dev`. */
  source: string;
  /** The URL the data came from. */
  sourceUrl: string;
  /** The display video ID, e.g. `IPX-535`. */
  id: string;
  /** DMM's content ID, e.g. `1ipx00535`, or `""`. */
  contentId: string;
  /** English title when the source has one, else the Japanese one. */
  title: string;
  /** The Japanese title, or `""`. */
  originalTitle: string;
  description: string;
  /** `YYYY-MM-DD`, or `""`. */
  releaseDate: string;
  /** Minutes; 0 when unknown. */
  runtimeMinutes: number;
  director: string;
  maker: string;
  label: string;
  series: string;
  genres: string[];
  actresses: ScrapedActress[];
  /** The landscape cover (DMM's `pl.jpg`), or `""`. */
  coverUrl: string;
  screenshotUrls: string[];
  trailerUrl: string;
}

/**
 * Why a lookup failed. The names are Javinizer's own error kinds, so the two speak the
 * same language: `not_found` (404, or no answer matched), `blocked` (401/403/451),
 * `rate_limited` (429 after the retries), `unavailable` (5xx, a timeout, no network),
 * `unknown` (anything else, such as a reply that is not what the source documents).
 */
export type ScrapeErrorKind = "not_found" | "blocked" | "rate_limited" | "unavailable" | "unknown";

export class ScrapeError extends Error {
  constructor(
    readonly kind: ScrapeErrorKind,
    message: string,
    /** The HTTP status, when there was one. */
    readonly status?: number,
  ) {
    super(message);
    this.name = "ScrapeError";
  }
}

/** Whether a failure says the SOURCE is in trouble, rather than this one video. */
export function isSourceTrouble(error: unknown): boolean {
  return error instanceof ScrapeError && (error.kind === "blocked" || error.kind === "rate_limited" || error.kind === "unavailable");
}
