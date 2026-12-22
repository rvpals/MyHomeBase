// Fixtures: r18.dev replies recorded by Javinizer-Go (MIT, Copyright (c) 2026 Javinizer
// contributors), `internal/scraper/r18dev/testdata/`, copied unchanged.
import { describe, expect, it } from "vitest";
import full from "../fixtures/ipx535_full_response.json";
import legacy from "../fixtures/legacy_format_response.json";
import minimal from "../fixtures/minimal_response.json";
import { ScrapeError } from "../types";
import { cleanText, parseR18devReply } from "./r18dev-parse";

const URL = "https://r18.dev/videos/vod/movies/detail/-/combined=1ipx00535/json";

describe("parseR18devReply", () => {
  it("reads a full reply, English first", () => {
    const movie = parseR18devReply(JSON.stringify(full), URL);
    expect(movie).toMatchObject({
      source: "r18dev",
      sourceUrl: URL,
      id: "IPX-535",
      contentId: "1ipx00535",
      title: "Ultimate Soapland Story Vol.95",
      originalTitle: "極上泡姫物語 Vol.95",
      description: "A blissful time drowning in waves of pleasure with amazing techniques.",
      releaseDate: "2020-08-13",
      runtimeMinutes: 120,
      director: "Taro Yamamoto",
      maker: "Idea Pocket",
      label: "Tissue",
      series: "Ultimate Soapland Story",
      genres: ["Big Tits", "Soapland", "POV"],
      coverUrl: "https://pics.dmm.co.jp/digital/video/ipx00535/ipx00535pl.jpg",
      trailerUrl: "https://cc3001.dmm.co.jp/litevideo/freepv/i/ipx/ipx00535/ipx00535_mhb_w.mp4",
    });
    expect(movie.actresses).toEqual([
      { name: "Momo Sakura", japaneseName: "桜 もも", thumbUrl: "https://pics.dmm.co.jp/mono/actjpgs/sakura_momo.jpg" },
    ]);
    expect(movie.screenshotUrls).toHaveLength(2);
  });

  it("reads the older nested layout (maker.name, images.jacket_image)", () => {
    const movie = parseR18devReply(JSON.stringify(legacy), URL);
    expect(movie.maker).toBe("Prestige");
    expect(movie.label).toBe("Absolutely Beautiful Women");
    expect(movie.series).toBe("Legacy Series");
    expect(movie.title).toBe("レガシー形式テスト"); // no English title: the Japanese one
    expect(movie.genres).toEqual(["Drama", "Beautiful Girl"]);
    expect(movie.coverUrl).toBe("https://pics.dmm.co.jp/digital/video/118abw00001/118abw00001pl2.jpg");
    expect(movie.screenshotUrls).toHaveLength(2);
    expect(movie.trailerUrl).toContain("_mhb_w.mp4");
  });

  it("fills missing fields with blanks", () => {
    const movie = parseR18devReply(JSON.stringify(minimal), URL);
    expect(movie).toMatchObject({ id: "XYZ-999", director: "", genres: [], actresses: [], coverUrl: "", screenshotUrls: [] });
  });

  it("derives the ID from the content ID when dvd_id is missing, and reads null as blank", () => {
    const movie = parseR18devReply(JSON.stringify({ content_id: "118abp00420", dvd_id: null, title_en: null }), URL);
    expect(movie.id).toBe("ABP-420");
    expect(movie.title).toBe("");
  });

  it("upgrades a small cover and adds the scheme", () => {
    const movie = parseR18devReply(JSON.stringify({ jacket_full_url: "//pics.dmm.co.jp/a/b/xps.jpg" }), URL);
    expect(movie.coverUrl).toBe("https://pics.dmm.co.jp/a/b/xpl.jpg");
  });

  it("ignores an invalid release date and a non-positive runtime", () => {
    const movie = parseR18devReply(JSON.stringify({ release_date: "soon", runtime_mins: 0 }), URL);
    expect(movie.releaseDate).toBe("");
    expect(movie.runtimeMinutes).toBe(0);
  });

  it("refuses a body that is not JSON, or not r18.dev's shape", () => {
    expect(() => parseR18devReply("<html>", URL)).toThrow(ScrapeError);
    expect(() => parseR18devReply(JSON.stringify({ title_en: 42 }), URL)).toThrow(/shape/);
  });
});

describe("cleanText", () => {
  it("collapses spaces and non-breaking spaces", () => {
    expect(cleanText("  a\u00a0 b\n c ")).toBe("a b c");
    expect(cleanText(null)).toBe("");
  });
});
