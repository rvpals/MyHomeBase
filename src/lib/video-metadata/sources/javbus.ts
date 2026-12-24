// JavBus: HTML pages behind an age wall the right cookies get past. Javinizer-Go's
// sixth source; here the third, read in English (Min, 2026-12-23).
//
// The lookup is ported from Javinizer-Go (MIT, Copyright (c) 2026 Javinizer
// contributors), `scraper/javbus/javbus.go` (`GetURL`, `Search`, `fetchPageCtx`):
//
//   1. Search www.javbus.com (censored, then uncensored), then www.javbus.org the same
//      way. The first result list naming the ID (`a.movie-box`, by its <date> or link)
//      wins; two different titles tied there is no pick.
//   2. Read the detail page, in English.
//   3. Refuse a page for a different video.
//
// A driver/age-verification page or a Cloudflare wall is "blocked" at once; so are
// 403/451/429, and the search stops there. Other failures move on to the next search.

import { isCloudflareChallengePage, isJavbusDriverVerifyPage } from "../challenge";
import { movieIdsConflict } from "../movie-id";
import type { HttpReply, MetadataHttp, MovieMetadataSource } from "../ports";
import { ScrapeError, type ScrapedMovie } from "../types";
import {
  JAVBUS_BASE_URL,
  JAVBUS_FALLBACK_BASE_URL,
  JAVBUS_SOURCE,
  findJavbusDetailUrl,
  javbusSearchUrls,
  javbusUrlInLanguage,
  parseJavbusDetailPage,
  type JavbusLanguage,
} from "./javbus-parse";

/** Javinizer's headers: the age-wall cookies, and Japanese first (the page path picks the language). */
export const JAVBUS_HEADERS = {
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "ja,en-US;q=0.8,en;q=0.6,zh;q=0.5",
  Cookie: "age=verified; dv=1; existmag=mag",
  "Upgrade-Insecure-Requests": "1",
};

/** Throws "blocked" for an age wall or a Cloudflare page; otherwise hands the reply back. */
function checkWall(reply: HttpReply, url: string): HttpReply {
  if (isJavbusDriverVerifyPage(reply.status === 200 ? reply.body : "", reply.finalUrl ?? url)) {
    throw new ScrapeError("blocked", "JavBus answered with its age/driver verification page instead (blocked).", reply.status);
  }
  if (reply.status === 200 && isCloudflareChallengePage(reply.body)) {
    throw new ScrapeError("blocked", "JavBus answered with a Cloudflare challenge page (blocked).", reply.status);
  }
  return reply;
}

function refusal(status: number): ScrapeError | undefined {
  if (status === 401 || status === 403 || status === 451) return new ScrapeError("blocked", `JavBus refused the request (HTTP ${status}).`, status);
  if (status === 429) return new ScrapeError("rate_limited", "JavBus is limiting requests (HTTP 429).", status);
  return undefined;
}

export class JavbusSource implements MovieMetadataSource {
  readonly name = JAVBUS_SOURCE;

  constructor(
    private readonly http: MetadataHttp,
    private readonly language: JavbusLanguage = "en",
  ) {}

  async lookup(videoId: string): Promise<ScrapedMovie> {
    const id = videoId.trim();
    if (id === "") throw new ScrapeError("not_found", "There is no video ID to look up.");

    const detailUrl = await this.findDetailUrl(id);
    const url = javbusUrlInLanguage(detailUrl, this.language);
    const reply = checkWall(await this.http.getText(url, JAVBUS_HEADERS), url);
    const refused = refusal(reply.status);
    if (refused) throw refused;
    if (reply.status === 404) throw new ScrapeError("not_found", `JavBus has no page for ${id}.`, 404);
    if (reply.status >= 500) throw new ScrapeError("unavailable", `JavBus is not answering properly (HTTP ${reply.status}).`, reply.status);
    if (reply.status !== 200) throw new ScrapeError("unknown", `JavBus answered HTTP ${reply.status}.`, reply.status);

    const movie = parseJavbusDetailPage(reply.body, reply.finalUrl ?? url, id);
    if (movieIdsConflict(movie.id, id)) throw new ScrapeError("not_found", `The JavBus page is ${movie.id}, not ${id}.`);
    return movie;
  }

  /** The detail page's URL, from the first search that names the ID. */
  private async findDetailUrl(id: string): Promise<string> {
    let lastError: ScrapeError | undefined;
    let anyAnswered = false;
    for (const base of [JAVBUS_BASE_URL, JAVBUS_FALLBACK_BASE_URL]) {
      for (const searchUrl of javbusSearchUrls(base, id)) {
        let reply: HttpReply;
        try {
          reply = checkWall(await this.http.getText(searchUrl, JAVBUS_HEADERS), searchUrl);
        } catch (error) {
          // A wall, or no reply at all: a wall stops the search; no reply tries the next host.
          if (error instanceof ScrapeError && error.kind === "blocked") throw error;
          lastError = error instanceof ScrapeError ? error : new ScrapeError("unavailable", `${new URL(searchUrl).host} could not be reached.`);
          continue;
        }
        const refused = refusal(reply.status);
        if (refused) throw refused;
        if (reply.status !== 200) {
          if (reply.status !== 404) lastError = new ScrapeError(reply.status >= 500 ? "unavailable" : "unknown", `JavBus search answered HTTP ${reply.status}.`, reply.status);
          continue;
        }
        anyAnswered = true;
        const found = findJavbusDetailUrl(reply.body, reply.finalUrl ?? searchUrl, id);
        if (found) return found;
      }
    }
    // A search answered and none named it: not found. Nothing answered: say why.
    if (!anyAnswered && lastError) throw lastError;
    throw new ScrapeError("not_found", `JavBus has no video ${id}.`);
  }
}
