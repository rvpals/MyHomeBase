import { describe, expect, it } from "vitest";
import { FallbackMovieSource, SOURCE_TRIP_AFTER } from "./fallback-source";
import type { MovieMetadataSource } from "./ports";
import { ScrapeError, type ScrapedMovie } from "./types";

function movie(id: string, source = ""): ScrapedMovie {
  return {
    source,
    sourceUrl: "",
    id,
    contentId: "",
    title: `Title ${id}`,
    originalTitle: "",
    description: "",
    releaseDate: "",
    runtimeMinutes: 0,
    director: "",
    maker: "",
    label: "",
    series: "",
    genres: [],
    actresses: [],
    coverUrl: "",
    screenshotUrls: [],
    trailerUrl: "",
  };
}

/** A source answering with `answer(id)`: a movie, or an error to throw. */
function source(name: string, answer: (id: string) => ScrapedMovie | Error) {
  const asked: string[] = [];
  const fake: MovieMetadataSource & { asked: string[] } = {
    name,
    asked,
    async lookup(id) {
      asked.push(id);
      const result = answer(id);
      if (result instanceof Error) throw result;
      return result;
    },
  };
  return fake;
}

const timedOut = () => new ScrapeError("unavailable", "r18.dev timed out.");
const notFound = (name: string) => () => new ScrapeError("not_found", `${name} has no such video.`);

describe("FallbackMovieSource", () => {
  it("returns the first source's answer and asks no further", async () => {
    const first = source("r18dev", (id) => movie(id, "r18dev"));
    const second = source("libredmm", (id) => movie(id, "libredmm"));
    const chain = new FallbackMovieSource([first, second]);
    const result = await chain.lookupDetailed("ABC-123");
    expect(result.movie?.source).toBe("r18dev");
    expect(result.attempts).toEqual([{ source: "r18dev", outcome: "found", message: "found" }]);
    expect(second.asked).toEqual([]);
    expect(chain.name).toBe("r18dev → libredmm");
  });

  it("falls back on not found and on trouble, naming why", async () => {
    const chain = new FallbackMovieSource([
      source("r18dev", timedOut),
      source("libredmm", notFound("libredmm")),
      source("javbus", (id) => movie(id)),
    ]);
    const result = await chain.lookupDetailed("ABC-123");
    expect(result.movie?.source).toBe("javbus"); // filled in when the source left it blank
    expect(result.attempts.map((attempt) => [attempt.source, attempt.outcome, attempt.message])).toEqual([
      ["r18dev", "trouble", "r18.dev timed out"],
      ["libredmm", "not_found", "libredmm has no such video"],
      ["javbus", "found", "found"],
    ]);
  });

  it("says not found when any source answered, and trouble only when none could be asked", async () => {
    const mixed = new FallbackMovieSource([source("r18dev", timedOut), source("libredmm", notFound("libredmm"))]);
    expect((await mixed.lookupDetailed("ABC-123")).error?.kind).toBe("not_found");
    const allDown = new FallbackMovieSource([source("r18dev", timedOut), source("libredmm", timedOut)]);
    const result = await allDown.lookupDetailed("ABC-123");
    expect(result.error?.kind).toBe("unavailable");
    expect(result.error?.message).toContain("r18dev: r18.dev timed out; libredmm: r18.dev timed out");
    await expect(allDown.lookup("ABC-123")).rejects.toBeInstanceOf(ScrapeError);
  });

  it(`leaves a source out after ${SOURCE_TRIP_AFTER} failures in a row, and is exhausted when all are out`, async () => {
    const down = source("r18dev", timedOut);
    const backup = source("libredmm", (id) => movie(id, "libredmm"));
    const chain = new FallbackMovieSource([down, backup]);
    for (let index = 0; index < SOURCE_TRIP_AFTER + 2; index += 1) await chain.lookupDetailed(`ABC-00${index}`);
    expect(down.asked).toHaveLength(SOURCE_TRIP_AFTER);
    expect(backup.asked).toHaveLength(SOURCE_TRIP_AFTER + 2);
    expect(chain.trippedSources()).toEqual(["r18dev"]);
    expect(chain.exhausted()).toBe(false);
    const tripped = await chain.lookupDetailed("ABC-999");
    expect(tripped.attempts[0]).toMatchObject({ source: "r18dev", outcome: "tripped" });

    const alone = new FallbackMovieSource([source("r18dev", timedOut)]);
    for (let index = 0; index < SOURCE_TRIP_AFTER; index += 1) await alone.lookupDetailed("ABC-123");
    expect(alone.exhausted()).toBe(true);
  });

  it("offers the other sources' answers one at a time, skipping the asked one and tripped ones (2026-12-27)", async () => {
    const down = source("r18dev", timedOut);
    const missing = source("libredmm", notFound("libredmm"));
    const javbus = source("javbus", (id) => movie(id, "javbus"));
    const jav321 = source("jav321", (id) => movie(id, "jav321"));
    const chain = new FallbackMovieSource([down, missing, javbus, jav321], 1);
    await chain.lookupDetailed("ABC-1"); // r18dev trips (limit 1); libredmm misses; javbus finds
    const seen: string[] = [];
    for await (const { attempt, movie: found } of chain.alternatives("ABC-1", "javbus")) {
      seen.push(`${attempt.source}:${attempt.outcome}`);
      if (found) break; // the caller stops at the first usable one
    }
    expect(seen).toEqual(["libredmm:not_found", "jav321:found"]);
    expect(down.asked).toHaveLength(1); // tripped: not asked again
  });

  it("resets a source's count on any answer, and clears every breaker at the start of a run", async () => {
    let failing = true;
    const flaky = source("r18dev", (id) => (failing ? timedOut() : movie(id)));
    const chain = new FallbackMovieSource([flaky], 3);
    await chain.lookupDetailed("A-1");
    await chain.lookupDetailed("A-2");
    failing = false;
    await chain.lookupDetailed("A-3"); // a success resets the count
    failing = true;
    await chain.lookupDetailed("A-4");
    await chain.lookupDetailed("A-5");
    expect(chain.exhausted()).toBe(false);
    await chain.lookupDetailed("A-6");
    expect(chain.exhausted()).toBe(true);
    chain.startRun();
    expect(chain.exhausted()).toBe(false);
  });
});
