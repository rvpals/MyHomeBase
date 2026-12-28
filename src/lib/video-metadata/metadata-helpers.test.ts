import { describe, expect, it } from "vitest";
import { parseVideoNfo } from "@/lib/video-library";
import {
  DMM_PLACEHOLDER_SHA256,
  MIN_COVER_BYTES,
  coverImageProblem,
  downloadCover,
  downloadScreenshot,
  imageFormatOf,
  imageProblem,
} from "./cover-image";
import { awsimgsrcCoverUrl, coverDownloadCandidates, refererFor, upgradeCoverResolution } from "./dmm-urls";
import { retryAfterMs } from "./http";
import { escapeXml, writeMovieNfo } from "./nfo-writer";
import type { MetadataHttp } from "./ports";
import { createMinimumGapLimiter } from "./rate-limiter";
import type { ScrapedMovie } from "./types";

const movie: ScrapedMovie = {
  source: "r18dev",
  sourceUrl: "https://r18.dev/x",
  id: "NSIS-0449",
  contentId: "nsis00449",
  title: "A <great> & \"fine\" title",
  originalTitle: "日本語のタイトル",
  description: "The plot.",
  releaseDate: "2024-03-01",
  runtimeMinutes: 120,
  director: "Someone",
  maker: "Maker Co",
  label: "Label",
  series: "Series",
  genres: ["Drama", "Romance"],
  actresses: [
    { name: "Momo Sakura", japaneseName: "桜 もも", thumbUrl: "https://pics.dmm.co.jp/mono/actjpgs/sakura_momo.jpg" },
    { name: "Solo", japaneseName: "", thumbUrl: "" },
  ],
  coverUrl: "https://pics.dmm.co.jp/digital/video/nsis00449/nsis00449pl.jpg",
  screenshotUrls: ["https://pics.dmm.co.jp/digital/video/nsis00449/nsis00449jp-1.jpg"],
  trailerUrl: "",
};

describe("dmm-urls", () => {
  it("asks for the large cover", () => {
    expect(upgradeCoverResolution("https://x/abcps.jpg")).toBe("https://x/abcpl.jpg");
    expect(upgradeCoverResolution("https://x/digital/video/abcjp.jpg")).toBe("https://x/digital/video/abcpl.jpg");
    expect(upgradeCoverResolution("https://x/digital/amateur/abcjp.jpg")).toBe("https://x/digital/amateur/abcjp.jpg");
  });

  it("rewrites a pics.dmm.co.jp cover onto awsimgsrc, and tries it first", () => {
    const original = "https://pics.dmm.co.jp/digital/video/ipx00535/ipx00535pl.jpg";
    const upgraded = "https://awsimgsrc.dmm.com/dig/digital/video/ipx00535/ipx00535pl.jpg";
    expect(awsimgsrcCoverUrl(original)).toBe(upgraded);
    expect(awsimgsrcCoverUrl("https://pics.dmm.co.jp/mono/movie/x/xpl.jpg")).toBe("https://awsimgsrc.dmm.com/dig/mono/movie/x/xpl.jpg");
    expect(awsimgsrcCoverUrl("https://example.com/xpl.jpg")).toBeUndefined();
    expect(coverDownloadCandidates(original)).toEqual([upgraded, original]);
    expect(coverDownloadCandidates("https://example.com/c.jpg")).toEqual(["https://example.com/c.jpg"]);
    expect(coverDownloadCandidates("")).toEqual([]);
  });

  it("sends DMM's Referer to DMM hosts, the origin elsewhere", () => {
    expect(refererFor("https://awsimgsrc.dmm.com/dig/x.jpg")).toBe("https://www.dmm.co.jp/");
    expect(refererFor("https://pics.dmm.co.jp/x.jpg")).toBe("https://www.dmm.co.jp/");
    expect(refererFor("https://example.com/a/b.jpg")).toBe("https://example.com/");
  });
});

/** A JPEG-looking buffer of `size` bytes, its tail varied by `seed`. */
function fakeJpeg(size: number, seed = 1): Uint8Array {
  const bytes = new Uint8Array(size).fill(seed);
  bytes.set([0xff, 0xd8, 0xff]);
  return bytes;
}

describe("cover-image", () => {
  it("accepts a real-sized JPEG and refuses everything else", () => {
    expect(coverImageProblem(fakeJpeg(MIN_COVER_BYTES))).toBeUndefined();
    expect(coverImageProblem(new Uint8Array(MIN_COVER_BYTES))).toMatch(/not a JPEG/);
    expect(coverImageProblem(fakeJpeg(100))).toMatch(/too small/);
    expect(DMM_PLACEHOLDER_SHA256.size).toBe(1);
  });

  it("downloads the best candidate that is a usable cover", async () => {
    const asked: { url: string; referer?: string }[] = [];
    const http: MetadataHttp = {
      getText: async () => ({ status: 404, contentType: "", body: "" }),
      getBytes: async (url, headers) => {
        asked.push({ url, referer: headers?.Referer });
        return url.includes("awsimgsrc")
          ? { status: 404, contentType: "text/html", bytes: new Uint8Array() }
          : { status: 200, contentType: "image/jpeg", bytes: fakeJpeg(MIN_COVER_BYTES * 2) };
      },
      postForm: async () => ({ status: 404, contentType: "", body: "" }),
    };
    const cover = await downloadCover(http, movie.coverUrl);
    expect(cover.url).toBe(movie.coverUrl);
    expect(asked.map((entry) => entry.url)).toEqual([awsimgsrcCoverUrl(movie.coverUrl), movie.coverUrl]);
    expect(asked.every((entry) => entry.referer === "https://www.dmm.co.jp/")).toBe(true);
  });

  it("recognises JPEG, PNG and WebP, and refuses anything else (2026-12-27)", () => {
    const png = new Uint8Array(MIN_COVER_BYTES).fill(1);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const webp = new Uint8Array(MIN_COVER_BYTES).fill(1);
    webp.set([...new TextEncoder().encode("RIFF"), 0, 0, 0, 0, ...new TextEncoder().encode("WEBP")]);
    expect(imageFormatOf(fakeJpeg(10))).toBe("jpeg");
    expect(imageFormatOf(png)).toBe("png");
    expect(imageFormatOf(webp)).toBe("webp");
    expect(imageFormatOf(new TextEncoder().encode("<html>"))).toBeUndefined();
    expect(coverImageProblem(png)).toBeUndefined();
    expect(imageProblem(fakeJpeg(100), "screenshot")).toBe("it is too small to be a screenshot");
  });

  it("downloads one screenshot with the same checks, naming why when it fails", async () => {
    const http: MetadataHttp = {
      getText: async () => ({ status: 404, contentType: "", body: "" }),
      getBytes: async (url) =>
        url.includes("good")
          ? { status: 200, contentType: "image/jpeg", bytes: fakeJpeg(MIN_COVER_BYTES) }
          : { status: 404, contentType: "", bytes: new Uint8Array() },
      postForm: async () => ({ status: 404, contentType: "", body: "" }),
    };
    expect((await downloadScreenshot(http, "//pics.dmm.co.jp/good-1.jpg")).url).toBe("https://pics.dmm.co.jp/good-1.jpg");
    await expect(downloadScreenshot(http, "https://pics.dmm.co.jp/gone.jpg")).rejects.toThrow("answered HTTP 404");
  });

  it("says why when no candidate is usable", async () => {
    const http: MetadataHttp = {
      getText: async () => ({ status: 404, contentType: "", body: "" }),
      getBytes: async () => ({ status: 200, contentType: "image/jpeg", bytes: fakeJpeg(50) }),
      postForm: async () => ({ status: 404, contentType: "", body: "" }),
    };
    await expect(downloadCover(http, movie.coverUrl)).rejects.toThrow(/too small/);
    await expect(downloadCover(http, "")).rejects.toMatchObject({ kind: "not_found" });
  });
});

describe("nfo-writer", () => {
  it("escapes text and drops characters XML forbids", () => {
    expect(escapeXml(`a<b>&"c"'d'\u0001`)).toBe("a&lt;b&gt;&amp;&quot;c&quot;&apos;d&apos;");
  });

  it("writes Javinizer's elements plus personal_note right after plot", () => {
    const xml = writeMovieNfo(movie, { personalNote: "hotel room & bar" });
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<movie>\n')).toBe(true);
    expect(xml).toContain("  <title>A &lt;great&gt; &amp; &quot;fine&quot; title</title>");
    expect(xml).toContain('  <uniqueid type="contentid" default="true">nsis00449</uniqueid>');
    expect(xml).toMatch(/<plot>The plot\.<\/plot>\n {2}<personal_note>hotel room &amp; bar<\/personal_note>\n {2}<runtime>120<\/runtime>/);
    expect(xml).toContain("  <year>2024</year>");
    expect(xml).toContain("    <altname>桜 もも</altname>");
    expect(xml).toContain("  <set>\n    <name>Series</name>\n  </set>");
    expect(xml).toContain('  <thumb aspect="poster">https://pics.dmm.co.jp/digital/video/nsis00449/nsis00449pl.jpg</thumb>');
    expect(xml).not.toContain("<trailer>");
    expect(xml.endsWith("</movie>\n")).toBe(true);
  });

  it("leaves personal_note out when there is no note", () => {
    expect(writeMovieNfo(movie)).not.toContain("personal_note");
    expect(writeMovieNfo(movie, { personalNote: "   " })).not.toContain("personal_note");
  });

  it("reads back through the Video Library's own .nfo reader", () => {
    const nfo = parseVideoNfo(writeMovieNfo(movie, { personalNote: "note" }));
    expect(nfo.title).toBe('A <great> & "fine" title');
    expect(nfo.plot).toBe("The plot.");
    expect(nfo.genres).toEqual(["Drama", "Romance"]);
    expect(nfo.actors).toEqual(["Momo Sakura", "Solo"]);
  });
});

describe("retryAfterMs", () => {
  it("reads seconds and HTTP dates", () => {
    expect(retryAfterMs("3")).toBe(3000);
    expect(retryAfterMs("Wed, 21 Oct 2015 07:28:10 GMT", Date.parse("Wed, 21 Oct 2015 07:28:00 GMT"))).toBe(10_000);
    expect(retryAfterMs(null)).toBeUndefined();
    expect(retryAfterMs("soon")).toBeUndefined();
  });
});

describe("createMinimumGapLimiter", () => {
  it("spaces callers one gap apart and honours a cooldown", async () => {
    let now = 1000;
    const slept: number[] = [];
    const limiter = createMinimumGapLimiter(500, {
      now: () => now,
      sleep: async (ms) => {
        slept.push(ms);
        now += ms;
      },
    });
    await limiter.wait(); // first: no wait
    await limiter.wait(); // second: one gap
    limiter.cooldown(5000);
    await limiter.wait();
    expect(slept).toEqual([500, 5000]);
  });
});
