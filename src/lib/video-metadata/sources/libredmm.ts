// libredmm: a free JSON API over DMM's catalogue — Javinizer-Go's second source. Titles
// and names come in Japanese.
//
// The lookup is ported from Javinizer-Go (MIT, Copyright (c) 2026 Javinizer
// contributors), `scraper/libredmm/libredmm.go` (`pollMovieCtx`, `pollWaitDuration`):
//
//   GET /api/v1/movies/<id>
//     200 + movie          -> the result
//     200 + works[] only   -> ask again ONCE for the first work's code (an ambiguous ID)
//     200 + err/detail     -> an error; 200 + nothing -> not found
//     202 (still fetching) -> wait (Retry-After clamped to 1-10 s, else 1.5 s), ask again,
//                             4 tries in all
//     404 -> not found; 401/403/451 -> blocked; 429 -> rate limited; 5xx -> unavailable
//
// One addition of this app's: the same-video guard every other source has.

import { movieIdsConflict } from "../movie-id";
import { retryAfterMs } from "../http";
import type { MetadataHttp, MovieMetadataSource } from "../ports";
import { ScrapeError, type ScrapedMovie } from "../types";
import {
  LIBREDMM_SOURCE,
  isHtmlReply,
  libredmmApiUrl,
  libredmmErrorMessage,
  movieFromLibredmm,
  parseLibredmmReply,
  preferredWorkCode,
} from "./libredmm-parse";

export const LIBREDMM_POLL_ATTEMPTS = 4;
export const LIBREDMM_POLL_INTERVAL_MS = 1500;
const MIN_RETRY_AFTER_MS = 1000;
const MAX_RETRY_AFTER_MS = 10_000;

const HEADERS = { Accept: "application/json, text/plain, */*", "Accept-Language": "ja,en-US;q=0.8,en;q=0.6" };

/** How long to wait after a 202: the server's `Retry-After` clamped to 1-10 s, else 1.5 s. */
export function libredmmPollWaitMs(retryAfter: string | undefined): number {
  const asked = retryAfterMs(retryAfter ?? null);
  if (asked !== undefined && asked > 0) return Math.min(Math.max(asked, MIN_RETRY_AFTER_MS), MAX_RETRY_AFTER_MS);
  return LIBREDMM_POLL_INTERVAL_MS;
}

function statusError(status: number, detail: string): ScrapeError {
  const suffix = detail === "" ? "" : `: ${detail}`;
  if (status === 401 || status === 403 || status === 451) return new ScrapeError("blocked", `libredmm refused the request (HTTP ${status})${suffix}.`, status);
  if (status === 429) return new ScrapeError("rate_limited", `libredmm is limiting requests (HTTP 429)${suffix}.`, status);
  if (status >= 500) return new ScrapeError("unavailable", `libredmm is not answering properly (HTTP ${status})${suffix}.`, status);
  return new ScrapeError("unknown", `libredmm answered HTTP ${status}${suffix}.`, status);
}

export class LibredmmSource implements MovieMetadataSource {
  readonly name = LIBREDMM_SOURCE;

  constructor(
    private readonly http: MetadataHttp,
    private readonly sleep: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  ) {}

  async lookup(videoId: string): Promise<ScrapedMovie> {
    const id = videoId.trim();
    if (id === "") throw new ScrapeError("not_found", "There is no video ID to look up.");

    let asking = id;
    let disambiguated = false;
    for (let attempt = 0; attempt < LIBREDMM_POLL_ATTEMPTS; attempt += 1) {
      const reply = await this.http.getText(libredmmApiUrl(asking), HEADERS);

      if (reply.status === 202) {
        if (attempt === LIBREDMM_POLL_ATTEMPTS - 1) {
          throw new ScrapeError("unavailable", `libredmm is still fetching ${id}; try again in a minute.`, 202);
        }
        await this.sleep(libredmmPollWaitMs(reply.retryAfter));
        continue;
      }
      if (reply.status === 404) throw new ScrapeError("not_found", `libredmm has no video ${id}.`, 404);
      if (reply.status !== 200) {
        let detail = "";
        try {
          detail = libredmmErrorMessage(parseLibredmmReply(reply.body));
        } catch {
          // Not JSON: the status alone says it.
        }
        throw statusError(reply.status, detail);
      }
      if (isHtmlReply(reply.contentType, reply.body)) {
        throw new ScrapeError("unknown", "libredmm sent a web page instead of its JSON (unexpected HTML response).");
      }

      const parsed = parseLibredmmReply(reply.body);
      if (parsed.movie) {
        const movie = movieFromLibredmm(parsed.movie, id);
        if (movie.id !== "" && movieIdsConflict(movie.id, id)) {
          throw new ScrapeError("not_found", `libredmm answered with ${movie.id}, not ${id}.`);
        }
        return movie;
      }
      const workCode = preferredWorkCode(parsed);
      if (workCode !== "" && !disambiguated) {
        // An ambiguous ID: ask once more for the first of its works. Not a poll.
        disambiguated = true;
        asking = workCode;
        attempt -= 1;
        continue;
      }
      const message = libredmmErrorMessage(parsed);
      if (message !== "") throw new ScrapeError("unknown", `libredmm returned an error: ${message}.`);
      throw new ScrapeError("not_found", `libredmm has no video ${id}.`);
    }
    throw new ScrapeError("unavailable", `libredmm is still fetching ${id}; try again in a minute.`);
  }
}
