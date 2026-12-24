// r18.dev: a free JSON API over DMM's catalogue, no account and no key. Javinizer-Go's
// default and only source switched on out of the box.
//
// The lookup is ported from Javinizer-Go (MIT, Copyright (c) 2026 Javinizer
// contributors), `scraper/r18dev/r18dev.go` (Search, resolveURLWithErr,
// resolveByContentIDVariations), without its offline dump and its remaster handling:
//
//   1. `dvd_id=<compact id>` for each spelling of the ID. A reply whose own dvd_id is
//      the one asked for gives the content ID; one with no dvd_id whose content ID
//      matches is kept as a fallback.
//   2. Otherwise `combined=<content id>` for each candidate content ID, until one
//      answers for this video.
//   3. Otherwise the fallback from step 1, else not found.
//
// 403/451 (blocked), 429 (still limited after the retries) and 5xx stop the lookup at
// once, as Javinizer does: trying fifteen more URLs at a source that is refusing us
// only makes it worse.

import { contentIdPrefixes, type ContentIdPrefixLookup } from "../content-id-prefixes";
import { compactVideoId, contentIdCandidates, dvdIdVariations, replyMatchesVideoId, contentIdCoreMatch } from "../content-id";
import { movieIdsConflict } from "../movie-id";
import type { HttpReply, MetadataHttp, MovieMetadataSource } from "../ports";
import { ScrapeError, type ScrapedMovie } from "../types";
import { R18DEV_SOURCE, parseR18devReply } from "./r18dev-parse";

export const R18DEV_BASE_URL = "https://r18.dev";

const JSON_HEADERS = {
  Accept: "application/json, text/html, */*",
  "Accept-Language": "en-US,en;q=0.9,ja;q=0.8",
  Referer: "https://r18.dev/",
};

export const r18devDvdIdUrl = (compactId: string) =>
  `${R18DEV_BASE_URL}/videos/vod/movies/detail/-/dvd_id=${encodeURIComponent(compactId)}/json`;
export const r18devCombinedUrl = (contentId: string) =>
  `${R18DEV_BASE_URL}/videos/vod/movies/detail/-/combined=${encodeURIComponent(contentId)}/json`;

/** A 200 that is JSON, read as `{ dvd_id, content_id }`; `undefined` otherwise. */
function idsOf(reply: HttpReply): { dvdId: string; contentId: string } | undefined {
  if (reply.status !== 200 || reply.contentType.includes("text/html")) return undefined;
  try {
    const data = JSON.parse(reply.body) as { dvd_id?: unknown; content_id?: unknown };
    return {
      dvdId: typeof data.dvd_id === "string" ? data.dvd_id : "",
      contentId: typeof data.content_id === "string" ? data.content_id : "",
    };
  } catch {
    return undefined;
  }
}

/** Throws for the statuses that mean "stop asking this source". */
function throwIfSourceRefuses(reply: HttpReply): void {
  const { status } = reply;
  if (status === 401 || status === 403 || status === 451) {
    throw new ScrapeError("blocked", `r18.dev refused the request (HTTP ${status}).`, status);
  }
  if (status === 429) throw new ScrapeError("rate_limited", "r18.dev is limiting requests (HTTP 429). Try again later.", status);
  if (status >= 500) throw new ScrapeError("unavailable", `r18.dev is not answering properly (HTTP ${status}).`, status);
}

export class R18DevSource implements MovieMetadataSource {
  readonly name = R18DEV_SOURCE;

  constructor(
    private readonly http: MetadataHttp,
    private readonly prefixes: () => ContentIdPrefixLookup = contentIdPrefixes,
  ) {}

  async lookup(videoId: string): Promise<ScrapedMovie> {
    const id = videoId.trim();
    if (id === "") throw new ScrapeError("not_found", "There is no video ID to look up.");

    let fallbackContentId: string | undefined;
    for (const variation of dvdIdVariations(id)) {
      const reply = await this.http.getText(r18devDvdIdUrl(variation), JSON_HEADERS);
      throwIfSourceRefuses(reply);
      const ids = idsOf(reply);
      if (!ids || ids.contentId === "") continue;
      if (ids.dvdId !== "" && compactVideoId(ids.dvdId) === variation) return this.fetchCombined(ids.contentId, id);
      if (ids.dvdId === "" && fallbackContentId === undefined && contentIdCoreMatch(ids.contentId, variation)) {
        fallbackContentId = ids.contentId;
      }
    }

    const compactId = compactVideoId(id);
    for (const candidate of contentIdCandidates(id, this.prefixes())) {
      const url = r18devCombinedUrl(candidate);
      const reply = await this.http.getText(url, JSON_HEADERS);
      throwIfSourceRefuses(reply);
      const ids = idsOf(reply);
      if (ids && replyMatchesVideoId(ids, compactId)) return this.guarded(parseR18devReply(reply.body, url), id);
    }

    if (fallbackContentId !== undefined) return this.fetchCombined(fallbackContentId, id);
    throw new ScrapeError("not_found", `r18.dev has no video ${id}.`);
  }

  private async fetchCombined(contentId: string, queryId: string): Promise<ScrapedMovie> {
    const url = r18devCombinedUrl(contentId);
    const reply = await this.http.getText(url, JSON_HEADERS);
    throwIfSourceRefuses(reply);
    if (reply.status === 404) throw new ScrapeError("not_found", `r18.dev has no video ${queryId}.`, 404);
    if (reply.status !== 200) throw new ScrapeError("unknown", `r18.dev answered HTTP ${reply.status}.`, reply.status);
    if (reply.contentType.includes("text/html")) throw new ScrapeError("not_found", `r18.dev has no video ${queryId}.`);
    return this.guarded(parseR18devReply(reply.body, url), queryId);
  }

  /** Javinizer's same-movie guard: an answer for a DIFFERENT video is a miss, never a hit. */
  private guarded(movie: ScrapedMovie, queryId: string): ScrapedMovie {
    if (movie.id !== "" && movieIdsConflict(movie.id, queryId)) {
      throw new ScrapeError("not_found", `r18.dev answered with ${movie.id}, not ${queryId}.`);
    }
    return movie;
  }
}
