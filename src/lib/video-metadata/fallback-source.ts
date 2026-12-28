// The fallback chain (Min, 2026-12-23): ask r18.dev; when it doesn't find the video, or
// is in trouble, ask the next source — libredmm, JavBus, Jav321. The FIRST source that
// finds the video wins. One site per video normally, rather than Javinizer's every
// source at once, which is gentler on all of them.
//
// Each source has its own circuit breaker: after `tripAfter` failures in a row that say
// the SOURCE is in trouble (timed out, blocked, rate limited, 5xx), it is left out for
// the rest of the run, and lookups go straight to the next one. "Not found" is an
// answer, not trouble, and never counts. A run only gives up when every source has
// tripped (`exhausted`). After Javinizer-Go's per-scraper breaker (MIT, Copyright (c)
// 2026 Javinizer contributors), `internal/scrape/circuit_breaker.go`.

import type { MovieMetadataSource } from "./ports";
import { ScrapeError, isSourceTrouble, type ScrapedMovie } from "./types";

/** Failures in a row, per source, that leave it out for the rest of the run. */
export const SOURCE_TRIP_AFTER = 3;

/** What happened when one source was asked. */
export interface SourceAttempt {
  source: string;
  outcome: "found" | "not_found" | "trouble" | "tripped";
  /** Why, in a few words: the source's own error message, or "found". */
  message: string;
}

export interface ChainLookup {
  movie?: ScrapedMovie;
  attempts: SourceAttempt[];
  /** When no source found it: not_found if any source answered, else the trouble. */
  error?: ScrapeError;
}

/** What a run needs from the chain. `FallbackMovieSource` is the real one. */
export interface MovieSourceChain extends MovieMetadataSource {
  /** Every source back in, breakers cleared — at the start of each run. */
  startRun(): void;
  lookupDetailed(videoId: string): Promise<ChainLookup>;
  /** Whether every source has tripped: nothing is left to ask. */
  exhausted(): boolean;
  /** The sources tripped so far, in chain order. */
  trippedSources(): string[];
  /**
   * The OTHER sources' answers for a video, in chain order, skipping `exceptSource` and
   * any tripped one (2026-12-27: when the finding source's cover fails, another's may
   * do). Each is asked only when the caller pulls the next; breakers count as usual.
   */
  alternatives(videoId: string, exceptSource: string): AsyncGenerator<{ attempt: SourceAttempt; movie?: ScrapedMovie }>;
}

export class FallbackMovieSource implements MovieSourceChain {
  readonly name: string;
  private troubleInARow = new Map<string, number>();

  constructor(
    private readonly sources: readonly MovieMetadataSource[],
    private readonly tripAfter = SOURCE_TRIP_AFTER,
  ) {
    this.name = sources.map((source) => source.name).join(" → ");
  }

  startRun(): void {
    this.troubleInARow.clear();
  }

  private isTripped(source: string): boolean {
    return (this.troubleInARow.get(source) ?? 0) >= this.tripAfter;
  }

  exhausted(): boolean {
    return this.sources.length > 0 && this.sources.every((source) => this.isTripped(source.name));
  }

  trippedSources(): string[] {
    return this.sources.filter((source) => this.isTripped(source.name)).map((source) => source.name);
  }

  /** Asks one source, keeping its breaker: what happened, and the movie when found. */
  private async ask(source: MovieMetadataSource, videoId: string): Promise<{ attempt: SourceAttempt; movie?: ScrapedMovie; error?: unknown }> {
    if (this.isTripped(source.name)) {
      return { attempt: { source: source.name, outcome: "tripped", message: `left out after ${this.tripAfter} failures in a row` } };
    }
    try {
      const movie = await source.lookup(videoId);
      this.troubleInARow.set(source.name, 0);
      return {
        attempt: { source: source.name, outcome: "found", message: "found" },
        movie: movie.source === "" ? { ...movie, source: source.name } : movie,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message.replace(/\.$/, "") : String(error);
      if (isSourceTrouble(error)) {
        this.troubleInARow.set(source.name, (this.troubleInARow.get(source.name) ?? 0) + 1);
        return { attempt: { source: source.name, outcome: "trouble", message }, error };
      }
      // An answer (not found, or a page for another video): the source is fine.
      this.troubleInARow.set(source.name, 0);
      return { attempt: { source: source.name, outcome: "not_found", message }, error };
    }
  }

  async *alternatives(videoId: string, exceptSource: string) {
    for (const source of this.sources) {
      if (source.name === exceptSource || this.isTripped(source.name)) continue;
      const { attempt, movie } = await this.ask(source, videoId);
      yield { attempt, movie };
    }
  }

  async lookupDetailed(videoId: string): Promise<ChainLookup> {
    const attempts: SourceAttempt[] = [];
    let trouble: ScrapeError | undefined;
    let anyAnswered = false;
    for (const source of this.sources) {
      const { attempt, movie, error } = await this.ask(source, videoId);
      attempts.push(attempt);
      if (movie) return { movie, attempts };
      if (attempt.outcome === "trouble") trouble = error as ScrapeError;
      if (attempt.outcome === "not_found") anyAnswered = true;
    }
    const summary = attempts.map((attempt) => `${attempt.source}: ${attempt.message}`).join("; ");
    const error =
      anyAnswered || !trouble
        ? new ScrapeError("not_found", `No source has ${videoId} (${summary}).`)
        : new ScrapeError(trouble.kind, `No source could be asked about ${videoId} (${summary}).`, trouble.status);
    return { attempts, error };
  }

  async lookup(videoId: string): Promise<ScrapedMovie> {
    const result = await this.lookupDetailed(videoId);
    if (result.movie) return result.movie;
    throw result.error ?? new ScrapeError("not_found", `No source has ${videoId}.`);
  }
}
