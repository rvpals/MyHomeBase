// Jav321: HTML pages, searched with a form POST. Javinizer-Go's seventh source; here the
// fourth and last. Titles come in Japanese; no director, label or performer photos.
//
// The lookup is ported from Javinizer-Go (MIT, Copyright (c) 2026 Javinizer
// contributors), `scraper/jav321/jav321.go` (`GetURL`, `Search`):
//
//   1. POST /search with `sn=<id>`. Landing on a /video/ page is the answer (unless it is
//      for a different video); otherwise pick the ID's link from the result list.
//   2. Read the detail page; refuse it when it is for a different video.

import { isCloudflareChallengePage } from "../challenge";
import { movieIdsConflict } from "../movie-id";
import type { HttpReply, MetadataHttp, MovieMetadataSource } from "../ports";
import { ScrapeError, type ScrapedMovie } from "../types";
import { JAV321_BASE_URL, JAV321_SOURCE, findJav321DetailUrl, jav321PageId, parseJav321DetailPage, videoIdFromPath } from "./jav321-parse";

export const JAV321_HEADERS = {
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "ja,en-US;q=0.8,en;q=0.6",
  "Upgrade-Insecure-Requests": "1",
};

function statusError(status: number, what: string): ScrapeError {
  if (status === 401 || status === 403 || status === 451) return new ScrapeError("blocked", `Jav321 refused the ${what} (HTTP ${status}).`, status);
  if (status === 429) return new ScrapeError("rate_limited", "Jav321 is limiting requests (HTTP 429).", status);
  if (status === 404) return new ScrapeError("not_found", `Jav321 has no such ${what} (HTTP 404).`, status);
  if (status >= 500) return new ScrapeError("unavailable", `Jav321 is not answering properly (HTTP ${status}).`, status);
  return new ScrapeError("unknown", `Jav321 answered HTTP ${status} to the ${what}.`, status);
}

function checkWall(reply: HttpReply): HttpReply {
  if (reply.status === 200 && isCloudflareChallengePage(reply.body)) {
    throw new ScrapeError("blocked", "Jav321 answered with a Cloudflare challenge page (blocked).", reply.status);
  }
  return reply;
}

export class Jav321Source implements MovieMetadataSource {
  readonly name = JAV321_SOURCE;

  constructor(private readonly http: MetadataHttp) {}

  async lookup(videoId: string): Promise<ScrapedMovie> {
    const id = videoId.trim();
    if (id === "") throw new ScrapeError("not_found", "There is no video ID to look up.");

    const detailUrl = await this.findDetailUrl(id);
    const reply = checkWall(await this.http.getText(detailUrl, JAV321_HEADERS));
    if (reply.status !== 200) throw statusError(reply.status, "page");

    const sourceUrl = reply.finalUrl ?? detailUrl;
    const movie = parseJav321DetailPage(reply.body, sourceUrl, id);
    const pageId = jav321PageId(reply.body, movie.id);
    if (movieIdsConflict(pageId, id)) throw new ScrapeError("not_found", `The Jav321 page is ${pageId}, not ${id}.`);
    return movie;
  }

  private async findDetailUrl(id: string): Promise<string> {
    const reply = checkWall(await this.http.postForm(`${JAV321_BASE_URL}/search`, { sn: id }, JAV321_HEADERS));
    if (reply.status < 200 || reply.status >= 400) throw statusError(reply.status, "search");

    const finalUrl = reply.finalUrl ?? "";
    if (finalUrl.includes("/video/")) {
      const pathId = videoIdFromPath(new URL(finalUrl).pathname);
      if (movieIdsConflict(pathId, id)) throw new ScrapeError("not_found", `The Jav321 search for ${id} led to ${pathId}.`);
      return finalUrl;
    }
    const found = findJav321DetailUrl(reply.body, id);
    if (!found) throw new ScrapeError("not_found", `Jav321 has no video ${id}.`);
    return found;
  }
}
