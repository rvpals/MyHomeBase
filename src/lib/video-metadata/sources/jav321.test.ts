// Pages and cases from Javinizer-Go's own tests (MIT, Copyright (c) 2026 Javinizer
// contributors), `internal/scraper/jav321/jav321_test.go`. Small hand-made pages, not
// captured ones: these prove the port matches Javinizer's rules, not that Jav321's live
// pages still look this way.
import { describe, expect, it } from "vitest";
import { fakeMetadataHttp } from "../fake-http";
import { Jav321Source } from "./jav321";
import { extractHyphenOrCompactId, findJav321DetailUrl, parseJav321DetailPage } from "./jav321-parse";

const SEARCH = "POST https://jp.jav321.com/search";

describe("parseJav321DetailPage (Javinizer's pages)", () => {
  it("reads labelled rows, skips an ad-script description, and falls back to og:title", () => {
    const movie = parseJav321DetailPage(
      '<html><head><meta property="og:title" content="Fallback Title - JAV321"><meta name="description" content="short"><meta property="og:description" content="window.ads should be ignored because it looks like ad markup"></head><body><b>ID</b> : XYZ-999<br><b>description</b> : This fallback description is long enough to pass validation.<br><b>actor</b> : Jane Doe | 花子<br><a href="/snapshot/a"></a><a href="/snapshot/b"></a></body></html>',
      "https://jp.jav321.com/video/xyz999",
      "XYZ-999",
    );
    expect(movie.id).toBe("XYZ-999");
    expect(movie.description).toBe("This fallback description is long enough to pass validation.");
    expect(movie.title).toBe("Fallback Title");
    expect(movie.screenshotUrls).toEqual(["https://jp.jav321.com/snapshot/a", "https://jp.jav321.com/snapshot/b"]);
    expect(movie.actresses.map((actress) => actress.name)).toEqual(["Jane", "Doe", "花子"]);
  });

  it("strips the ID from the heading and normalises a Japanese name's brackets", () => {
    const movie = parseJav321DetailPage(
      '<html><body><div class="panel-heading"><h3>H90 Busty Part1 S1 T28-623</h3></div><div><b>品番</b>: T28-623<br><b>出演者</b>: <a href="/star/1">桜もも（別名）</a><br></div></body></html>',
      "https://jp.jav321.com/video/t28623",
      "T28-623",
    );
    expect(movie.id).toBe("T28-623");
    expect(movie.title).toBe("H90 Busty Part1 S1");
    expect(movie.actresses).toEqual([{ name: "桜もも(別名)", japaneseName: "桜もも(別名)", thumbUrl: "" }]);
  });

  it("keeps a numeric label prefix from the page's path (261ARA-193)", () => {
    const movie = parseJav321DetailPage(
      '<html><body><div class="panel-heading"><h3>Riri-chan ara-193</h3></div><b>品番</b>: ara-193<br></body></html>',
      "https://www.jav321.com/video/261ara-193",
      "ARA-193",
    );
    expect(movie.id).toBe("261ARA-193");
    expect(movie.title).toBe("Riri-chan");
  });

  it("reads the date, the runtime, the maker link and the genres", () => {
    const movie = parseJav321DetailPage(
      '<div class="panel-heading"><h3>Title</h3></div><b>発売日</b> : 2023-01-15<br><b>収録時間</b> : 120分<br><b>メーカー</b>: <a href="/maker/1">Maker &amp; Co</a><br><a href="/genre/1">Genre1</a><a href="/genre/2">Genre2</a><a href="/genre/1">Genre1</a>',
      "https://jp.jav321.com/video/abp00420",
      "ABP-420",
    );
    expect(movie.releaseDate).toBe("2023-01-15");
    expect(movie.runtimeMinutes).toBe(120);
    expect(movie.maker).toBe("Maker & Co");
    expect(movie.genres).toEqual(["Genre1", "Genre2"]);
  });

  it("uses og:image for the cover when there is no snapshot", () => {
    const movie = parseJav321DetailPage('<html><head><meta property="og:image" content="https://example.com/cover.jpg"></head></html>', "https://jp.jav321.com/video/x1", "X-1");
    expect(movie.coverUrl).toBe("https://example.com/cover.jpg");
  });
});

describe("search", () => {
  it("picks the ID's link from a result list", () => {
    expect(findJav321DetailUrl('<html><body><a href="/video/IPX-456">IPX-456 テスト映画</a></body></html>', "IPX-456")).toBe(
      "https://jp.jav321.com/video/IPX-456",
    );
    expect(findJav321DetailUrl('<a href="/video/abf00342">ABF-342</a>', "BF-342")).toBeUndefined();
  });

  it("extracts a hyphenated ID before a compact one", () => {
    expect(extractHyphenOrCompactId("IPX-456 テスト")).toBe("IPX-456");
    expect(extractHyphenOrCompactId("see abc123 here")).toBe("ABC123");
    expect(extractHyphenOrCompactId("https://jp.jav321.com/video/ipx-456")).toBe("IPX-456");
  });
});

describe("Jav321Source.lookup", () => {
  it("posts the search and reads the page it lists", async () => {
    const { http, asked } = fakeMetadataHttp({
      [`${SEARCH} sn=IPX-456`]: { body: '<html><body><a href="/video/IPX-456">IPX-456 テスト映画</a></body></html>' },
      "https://jp.jav321.com/video/IPX-456": { body: '<html><body><div class="col-md-12"><h3>IPX-456 テスト映画</h3></div></body></html>' },
    });
    const movie = await new Jav321Source(http).lookup("IPX-456");
    expect(movie.id).toBe("IPX-456");
    expect(asked).toEqual([`${SEARCH} sn=IPX-456`, "https://jp.jav321.com/video/IPX-456"]);
  });

  it("follows a search that lands straight on the page, unless it is another video", async () => {
    const landed = fakeMetadataHttp({
      [`${SEARCH} sn=IPX-456`]: { finalUrl: "https://jp.jav321.com/video/ipx00456" },
      "https://jp.jav321.com/video/ipx00456": { body: '<div class="panel-heading"><h3>A Title</h3></div><b>品番</b>: IPX-456<br>' },
    });
    expect((await new Jav321Source(landed.http).lookup("IPX-456")).title).toBe("A Title");

    const other = fakeMetadataHttp({ [`${SEARCH} sn=BF-342`]: { finalUrl: "https://jp.jav321.com/video/abf00342" } });
    await expect(new Jav321Source(other.http).lookup("BF-342")).rejects.toMatchObject({ kind: "not_found" });
  });

  it("refuses a page for another title, and maps a 5xx to unavailable", async () => {
    const wrong = fakeMetadataHttp({
      [`${SEARCH} sn=BF-342`]: { finalUrl: "https://jp.jav321.com/video/bf00342" },
      "https://jp.jav321.com/video/bf00342": { body: "<b>品番</b>: ABF-342<br>" },
    });
    await expect(new Jav321Source(wrong.http).lookup("BF-342")).rejects.toThrow("The Jav321 page is ABF-342, not BF-342");

    const down = fakeMetadataHttp({ [`${SEARCH} sn=ABC-123`]: { status: 502 } });
    await expect(new Jav321Source(down.http).lookup("ABC-123")).rejects.toMatchObject({ kind: "unavailable" });
  });
});
