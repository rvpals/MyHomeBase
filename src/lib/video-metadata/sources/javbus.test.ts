// Pages and cases from Javinizer-Go's own tests (MIT, Copyright (c) 2026 Javinizer
// contributors), `internal/scraper/javbus/javbus_test.go`. They are small hand-made
// pages, not captured ones: these tests prove the port matches Javinizer's rules, not
// that JavBus's live pages still look this way.
import { describe, expect, it } from "vitest";
import { fakeMetadataHttp } from "../fake-http";
import { JAVBUS_HEADERS, JavbusSource } from "./javbus";
import { findJavbusDetailUrl, javbusSearchUrls, javbusUrlInLanguage, parseJavbusDetailPage } from "./javbus-parse";

const DETAIL_PAGE =
  '<!DOCTYPE html><html><head><title>ABC-123</title></head><body><div class="container"><h3>ABC-123 标题</h3><div id="info"><p><span class="header">品番:</span> <a href="/">ABC-123</a></p><p><span class="header">発売日:</span> 2024-01-15</p><p><span class="header">収録時間:</span> 120</p><p><span class="header">監督:</span> Director Name</p><p><span class="header">メーカー:</span> <a href="/">Maker Name</a></p><p><span class="header">レーベル:</span> <a href="/">Label Name</a></p><p><span class="header">ジャンル:</span> <a href="/">Genre1</a> <a href="/">Genre2</a></p><p><span class="header">出演者:</span> <a href="/">Actress A</a></p></div><a class="bigImage" href="https://example.com/cover.jpg"><img src="https://example.com/cover.jpg" title="ABC-123"></a></div></body></html>';

describe("parseJavbusDetailPage (Javinizer's page)", () => {
  it("reads the info rows, the title and the cover", () => {
    const movie = parseJavbusDetailPage(DETAIL_PAGE, "https://www.javbus.com/en/ABC-123", "ABC-123");
    expect(movie).toMatchObject({
      source: "javbus",
      id: "ABC-123",
      title: "ABC-123 标题", // no "ID title - JavBus" <title>: the h3, as Javinizer takes it
      releaseDate: "2024-01-15",
      runtimeMinutes: 120,
      director: "Director Name", // a row with no link: its text
      maker: "Maker Name",
      label: "Label Name",
      coverUrl: "https://example.com/cover.jpg",
    });
  });

  it("takes the ID and title from a real-style <title>", () => {
    const movie = parseJavbusDetailPage("<html><head><title>IPX-535 Some Title - JavBus</title></head></html>", "https://www.javbus.com/en/IPX-535", "IPX-535");
    expect(movie.id).toBe("IPX-535");
    expect(movie.title).toBe("Some Title");
  });

  it("reads performers with their pictures, dropping placeholders", () => {
    const withPicture = parseJavbusDetailPage(
      '<div id="star-div"><div id="avatar-waterfall"><a class="avatar-box" href="https://www.javbus.com/star/abc"><div class="photo-frame"><img src="https://img.example/star.jpg" title="河合あすな"></div></a></div></div>',
      "https://www.javbus.com/en/X-1",
      "X-1",
    );
    expect(withPicture.actresses).toEqual([{ name: "河合あすな", japaneseName: "河合あすな", thumbUrl: "https://img.example/star.jpg" }]);
    const placeholders = parseJavbusDetailPage(
      '<div id="star-div"><div id="avatar-waterfall"><a class="avatar-box" href="https://www.javbus.com/star/12no"><span>画像を拡大</span></a></div></div>',
      "https://www.javbus.com/en/X-1",
      "X-1",
    );
    expect(placeholders.actresses).toEqual([]);
  });

  it("reads genres, de-duplicated, and screenshots, full size", () => {
    const movie = parseJavbusDetailPage(
      '<div id="genre-toggle"><a>Genre1</a><a>Genre2</a><a>Genre1</a></div><div id="info"><a href="/genre/abc">Genre3</a></div>' +
        '<div id="sample-waterfall"><a class="sample-box" href="https://pics.dmm.co.jp/digital/video/abc001/abc001jp-1.jpg"></a></div>',
      "https://www.javbus.com/ja/ABC-001",
      "ABC-001",
    );
    expect(movie.genres).toEqual(["Genre1", "Genre2", "Genre3"]);
    expect(movie.screenshotUrls).toEqual(["https://pics.dmm.co.jp/digital/video/abc001/abc001jp-1.jpg"]);
  });

  it("finds a lazy-loaded cover and makes it absolute", () => {
    const movie = parseJavbusDetailPage('<a class="bigImage"><img data-src="/pics/cover/abc_b.jpg"></a>', "https://www.javbus.com/IPX-535", "IPX-535");
    expect(movie.coverUrl).toBe("https://www.javbus.com/pics/cover/abc_b.jpg");
  });
});

describe("search and language", () => {
  it("picks the result whose <date> or link names the ID, and refuses a tie", () => {
    const list = '<a class="movie-box" href="/ABF-342"><date>ABF-342</date></a><a class="movie-box" href="/BF-342"><date>BF-342</date></a>';
    expect(findJavbusDetailUrl(list, "https://www.javbus.com", "BF-342")).toBe("https://www.javbus.com/BF-342");
    expect(findJavbusDetailUrl('<a class="movie-box" href="/ABF-342"><date>ABF-342</date></a>', "https://www.javbus.com", "BF-342")).toBeUndefined();
  });

  it("reads a detail page in the chosen language", () => {
    expect(javbusUrlInLanguage("https://www.javbus.com/ja/IPX-535", "en")).toBe("https://www.javbus.com/en/IPX-535");
    expect(javbusUrlInLanguage("https://www.javbus.com/IPX-535", "en")).toBe("https://www.javbus.com/en/IPX-535");
    expect(javbusUrlInLanguage("https://www.javbus.com/en/IPX-535", "zh")).toBe("https://www.javbus.com/IPX-535");
  });
});

describe("JavbusSource.lookup", () => {
  const [censored, uncensored] = javbusSearchUrls("https://www.javbus.com", "ABC-123");

  it("searches, opens the English page, and parses it", async () => {
    const { http, asked } = fakeMetadataHttp({
      [censored]: { body: '<a class="movie-box" href="/ABC-123"><date>ABC-123</date></a>' },
      "https://www.javbus.com/en/ABC-123": { body: DETAIL_PAGE },
    });
    const movie = await new JavbusSource(http).lookup("ABC-123");
    expect(movie.maker).toBe("Maker Name");
    expect(asked).toEqual([censored, "https://www.javbus.com/en/ABC-123"]);
  });

  it("tries uncensored, then javbus.org, before saying not found", async () => {
    const { http, asked } = fakeMetadataHttp({});
    await expect(new JavbusSource(http).lookup("ABC-123")).rejects.toMatchObject({ kind: "not_found" });
    expect(asked).toEqual([censored, uncensored, ...javbusSearchUrls("https://www.javbus.org", "ABC-123")]);
  });

  it("stops at once on the age wall or a 403, as blocked", async () => {
    const wall = fakeMetadataHttp({ [censored]: { body: "<html><title>Age Verification JavBus - JavBus</title></html>" } });
    await expect(new JavbusSource(wall.http).lookup("ABC-123")).rejects.toMatchObject({ kind: "blocked" });
    expect(wall.asked).toHaveLength(1);
    const redirected = fakeMetadataHttp({ [censored]: { finalUrl: "https://www.javbus.com/doc/driver-verify?referer=/search" } });
    await expect(new JavbusSource(redirected.http).lookup("ABC-123")).rejects.toMatchObject({ kind: "blocked" });
    const refused = fakeMetadataHttp({ [censored]: { status: 403 } });
    await expect(new JavbusSource(refused.http).lookup("ABC-123")).rejects.toMatchObject({ kind: "blocked" });
  });

  it("refuses a detail page for another title (Javinizer's BF-342 case)", async () => {
    const [search] = javbusSearchUrls("https://www.javbus.com", "BF-342");
    const { http } = fakeMetadataHttp({
      [search]: { body: '<a class="movie-box" href="/BF-342"><date>BF-342</date></a>' },
      "https://www.javbus.com/en/BF-342": {
        body: '<html><head><title>ABF-342 Other - JavBus</title></head><body><p><span class="header">識別碼:</span> <span>ABF-342</span></p></body></html>',
      },
    });
    await expect(new JavbusSource(http).lookup("BF-342")).rejects.toMatchObject({ kind: "not_found" });
  });

  it("sends the age-wall cookies", () => {
    expect(JAVBUS_HEADERS.Cookie).toBe("age=verified; dv=1; existmag=mag");
  });
});
