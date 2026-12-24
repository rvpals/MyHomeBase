import { describe, expect, it } from "vitest";
import {
  actressFromName,
  byteLength,
  decodeEntities,
  isImageUrl,
  isJapaneseName,
  parseFlexibleDate,
  resolveUrl,
  stripTags,
  uniqueCleaned,
} from "./text";

describe("text helpers", () => {
  it("reads the date formats the sources use, refusing impossible dates", () => {
    expect(parseFlexibleDate("2024-01-15")).toBe("2024-01-15");
    expect(parseFlexibleDate("2024/1/5")).toBe("2024-01-05");
    expect(parseFlexibleDate("2024.01.15")).toBe("2024-01-15");
    expect(parseFlexibleDate("01-15-2024")).toBe("2024-01-15");
    expect(parseFlexibleDate("2020-09-13T00:00:00+09:00")).toBe("2020-09-13");
    expect(parseFlexibleDate("2024-02-30")).toBe("");
    expect(parseFlexibleDate("soon")).toBe("");
  });

  it("tells a Japanese name from a romaji one", () => {
    expect(isJapaneseName("桜空もも")).toBe(true);
    expect(isJapaneseName("サクラ")).toBe(true);
    expect(isJapaneseName("Momo Sakura")).toBe(false);
    expect(actressFromName(" Momo  Sakura ")).toEqual({ name: "Momo Sakura", japaneseName: "", thumbUrl: "" });
    expect(actressFromName("桜空もも", "x.jpg")).toEqual({ name: "桜空もも", japaneseName: "桜空もも", thumbUrl: "x.jpg" });
  });

  it("resolves URLs, decodes entities, strips tags, counts bytes", () => {
    expect(resolveUrl("https://www.javbus.com/en/X-1", "/pics/a.jpg")).toBe("https://www.javbus.com/pics/a.jpg");
    expect(resolveUrl("https://a.example/", "//b.example/c.jpg")).toBe("https://b.example/c.jpg");
    expect(resolveUrl("https://a.example/", "  ")).toBe("");
    expect(isImageUrl("https://a.example/x.JPG")).toBe(true);
    expect(isImageUrl("https://a.example/x.html")).toBe(false);
    expect(decodeEntities("A &amp; B &#x54;&#84; &unknown;")).toBe("A & B TT &unknown;");
    expect(stripTags("<a href='x'>Name</a>")).toBe("Name");
    expect(byteLength("あ")).toBe(3);
    expect(uniqueCleaned([" a ", "a", "", null, "b"])).toEqual(["a", "b"]);
  });
});
