// Fixture and cases from Javinizer-Go's own tests (MIT, Copyright (c) 2026 Javinizer
// contributors), `internal/scraper/libredmm/libredmm_test.go`.
import { describe, expect, it } from "vitest";
import full from "../fixtures/libredmm_ipx535_response.json";
import { fakeMetadataHttp } from "../fake-http";
import { LIBREDMM_POLL_ATTEMPTS, LibredmmSource, libredmmPollWaitMs } from "./libredmm";
import { libredmmApiUrl, movieFromLibredmm, parseLibredmmReply, stripAnsi } from "./libredmm-parse";

const json = (value: unknown, extra: object = {}) => ({ contentType: "application/json", body: JSON.stringify(value), ...extra });

function source(routes: Parameters<typeof fakeMetadataHttp>[0]) {
  const { http, asked } = fakeMetadataHttp(routes);
  const slept: number[] = [];
  return { source: new LibredmmSource(http, async (ms) => void slept.push(ms)), asked, slept };
}

describe("parse", () => {
  it("maps Javinizer's full reply (IPX-535)", () => {
    const movie = movieFromLibredmm(parseLibredmmReply(JSON.stringify(full)).movie!, "ipx00535");
    expect(movie).toMatchObject({
      source: "libredmm",
      sourceUrl: "https://www.libredmm.com/movies/IPX-535",
      id: "IPX-535",
      contentId: "ipx00535", // the preferred product's
      title: "サンプルタイトル 桜空もも",
      description: "作品の説明テキスト",
      releaseDate: "2020-09-13",
      runtimeMinutes: 119,
      director: "ZAMPA",
      maker: "アイデアポケット",
      label: "ティッシュ",
      series: "いきなりSEX",
      genres: ["4K", "ハイビジョン"],
      coverUrl: "https://pics.dmm.co.jp/digital/video/ipx00535/ipx00535pl.jpg",
      screenshotUrls: [
        "https://pics.dmm.co.jp/digital/video/ipx00535/ipx00535jp-1.jpg",
        "https://pics.dmm.co.jp/digital/video/ipx00535/ipx00535jp-2.jpg",
      ],
    });
    expect(movie.actresses).toEqual([
      { name: "桜空もも", japaneseName: "桜空もも", thumbUrl: "https://pics.dmm.co.jp/mono/actjpgs/sakura_momo4.jpg" },
    ]);
  });

  it("falls back to the small samples, made full size, and to the ID as title", () => {
    const movie = movieFromLibredmm(
      parseLibredmmReply(JSON.stringify({ movie: { code: "ABC-001", sample_images_small: ["https://pics.dmm.co.jp/digital/video/abc00001/abc00001-1.jpg"] } })).movie!,
      "ABC-001",
    );
    expect(movie.title).toBe("ABC-001");
    expect(movie.contentId).toBe("ABC-001");
    expect(movie.screenshotUrls).toEqual(["https://pics.dmm.co.jp/digital/video/abc00001/abc00001jp-1.jpg"]);
  });

  it("strips terminal escapes before the JSON", () => {
    expect(stripAnsi('\u001b[0m\u0007garbage{"a":1}')).toBe('{"a":1}');
  });
});

describe("LibredmmSource.lookup", () => {
  it("finds a video in one request", async () => {
    const { source: libredmm, asked } = source({ [libredmmApiUrl("IPX-535")]: json(full) });
    expect((await libredmm.lookup("IPX-535")).title).toBe("サンプルタイトル 桜空もも");
    expect(asked).toEqual([libredmmApiUrl("IPX-535")]);
  });

  it("waits and asks again while libredmm is still fetching (202)", async () => {
    const { source: libredmm, slept } = source({
      [libredmmApiUrl("IPX-535")]: (attempt) => (attempt < 3 ? { status: 202, ...json({ err: "queued" }), retryAfter: attempt === 1 ? "60" : undefined } : json(full)),
    });
    expect((await libredmm.lookup("IPX-535")).id).toBe("IPX-535");
    // Retry-After 60 s is clamped to 10 s; none given means 1.5 s.
    expect(slept).toEqual([10_000, 1500]);
  });

  it(`gives up as unavailable after ${LIBREDMM_POLL_ATTEMPTS} answers of "still fetching"`, async () => {
    const { source: libredmm, asked } = source({ [libredmmApiUrl("IPX-535")]: { status: 202, ...json({ err: "queued" }) } });
    await expect(libredmm.lookup("IPX-535")).rejects.toMatchObject({ kind: "unavailable" });
    expect(asked).toHaveLength(LIBREDMM_POLL_ATTEMPTS);
  });

  it("asks once more for the first work of an ambiguous ID — and only once (Javinizer's loop guard)", async () => {
    const ambiguous = json({ code: "MIDV-001", works: [{ code: "MIDV-001~1509", base_code: "MIDV-001" }] });
    const { source: libredmm, asked } = source({
      [libredmmApiUrl("MIDV-001")]: ambiguous,
      [libredmmApiUrl("MIDV-001~1509")]: ambiguous,
    });
    await expect(libredmm.lookup("MIDV-001")).rejects.toMatchObject({ kind: "not_found" });
    expect(asked).toEqual([libredmmApiUrl("MIDV-001"), libredmmApiUrl("MIDV-001~1509")]);
  });

  it("maps statuses and bodies to the right kinds", async () => {
    const cases: [Parameters<typeof fakeMetadataHttp>[0][string], string][] = [
      [{ status: 404, ...json({ title: "Not Found", status: 404, detail: "movie not found" }) }, "not_found"],
      [{ status: 429, ...json({ title: "Too Many Requests", detail: "lookup rate limit exceeded" }) }, "rate_limited"],
      [{ status: 503, ...json({ title: "Service Unavailable" }) }, "unavailable"],
      [{ status: 403 }, "blocked"],
      [json({ title: "Unavailable", detail: "catalog maintenance" }), "unknown"],
      [json({}), "not_found"],
      [{ contentType: "text/html; charset=utf-8", body: "<!doctype html><html>app shell</html>" }, "unknown"],
    ];
    for (const [reply, kind] of cases) {
      const { source: libredmm } = source({ [libredmmApiUrl("IPX-535")]: reply });
      await expect(libredmm.lookup("IPX-535")).rejects.toMatchObject({ kind });
    }
  });

  it("refuses an answer for a different video", async () => {
    const other = { movie: { ...full.movie, code: "IPX-536", base_code: "IPX-536" } };
    const { source: libredmm } = source({ [libredmmApiUrl("IPX-535")]: json(other) });
    await expect(libredmm.lookup("IPX-535")).rejects.toThrow("libredmm answered with IPX-536, not IPX-535");
  });

  it("clamps Retry-After to 1-10 s", () => {
    expect(libredmmPollWaitMs("0.2")).toBe(1000);
    expect(libredmmPollWaitMs("5")).toBe(5000);
    expect(libredmmPollWaitMs("600")).toBe(10_000);
    expect(libredmmPollWaitMs(undefined)).toBe(1500);
  });
});
