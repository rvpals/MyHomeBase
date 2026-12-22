import { describe, expect, it } from "vitest";
import {
  compactVideoId,
  contentIdCandidates,
  contentIdCoreMatch,
  contentIdToVideoId,
  dvdIdVariations,
  replyMatchesVideoId,
  sameVideoId,
  splitSeriesAndNumber,
  stripDmmPrefix,
} from "./content-id";
import { contentIdPrefixes, parseContentIdPrefixes } from "./content-id-prefixes";

const table = parseContentIdPrefixes("abp\t118\nipx\t,4,5\nzzpv\t");

describe("compactVideoId / stripDmmPrefix / dvdIdVariations", () => {
  it("lower-cases and drops dashes and spaces", () => {
    expect(compactVideoId("NSIS-0449")).toBe("nsis0449");
    expect(compactVideoId(" IPX 535 ")).toBe("ipx535");
  });

  it("drops a numeric label prefix only", () => {
    expect(stripDmmPrefix("118abp00420")).toBe("abp00420");
    expect(stripDmmPrefix("abp00420")).toBe("abp00420");
  });

  it("tries the ID as given and without its label prefix, once each", () => {
    expect(dvdIdVariations("NSIS-0449")).toEqual(["nsis0449"]);
    expect(dvdIdVariations("259LUXU-1683")).toEqual(["259luxu1683", "luxu1683"]);
  });
});

describe("splitSeriesAndNumber", () => {
  it("splits a dashed ID and a compact one", () => {
    expect(splitSeriesAndNumber("START-575")).toEqual(["START", "575"]);
    expect(splitSeriesAndNumber("ipx535")).toEqual(["ipx", "535"]);
    expect(splitSeriesAndNumber("118abp00420")).toEqual(["abp", "00420"]);
  });

  it("gives up on shapes that are not series + number", () => {
    expect(splitSeriesAndNumber("FC2-PPV-1234567")).toEqual(["", ""]);
    expect(splitSeriesAndNumber("hello")).toEqual(["", ""]);
  });
});

describe("contentIdCandidates", () => {
  it("uses the default prefixes for a series the table doesn't know", () => {
    expect(contentIdCandidates("NSIS-0449", table)).toEqual(["nsis00449", "nsis449", "1nsis00449", "1nsis449", "nsis0449"]);
  });

  it("uses the table's prefixes, an empty one included", () => {
    expect(contentIdCandidates("ABP-420", table)).toEqual(["118abp00420", "118abp420", "abp420"]);
    expect(contentIdCandidates("IPX-535", table).slice(0, 4)).toEqual(["ipx00535", "ipx535", "4ipx00535", "4ipx535"]);
  });

  it("puts a raw content ID first", () => {
    expect(contentIdCandidates("118abp00420", table)[0]).toBe("118abp00420");
  });

  it("returns nothing for an ID with no series + number", () => {
    expect(contentIdCandidates("FC2-PPV-1234567", table)).toEqual([]);
  });

  it("reads the bundled 24k-row table", () => {
    const bundled = contentIdPrefixes();
    expect(bundled.size).toBe(24271);
    expect(bundled.get("abp")).toEqual(["118"]);
    expect(bundled.get("ipx")).toEqual(["", "4", "5", "6", "7", "9", "77", "88"]);
  });
});

describe("matching a reply to the ID asked for", () => {
  it("matches content IDs ignoring label prefix and padding", () => {
    expect(contentIdCoreMatch("1ipx00535", "ipx535")).toBe(true);
    expect(contentIdCoreMatch("nsis00449", "nsis0449")).toBe(true);
    expect(contentIdCoreMatch("1ipx00536", "ipx535")).toBe(false);
    expect(contentIdCoreMatch("1ipxx00535", "ipx535")).toBe(false);
    expect(contentIdCoreMatch("", "ipx535")).toBe(false);
  });

  it("lets the reply's own dvd_id decide when it has one", () => {
    expect(replyMatchesVideoId({ dvdId: "IPX-535", contentId: "" }, "ipx535")).toBe(true);
    expect(replyMatchesVideoId({ dvdId: "NSIS-449", contentId: "nsis00449" }, "nsis0449")).toBe(true);
    expect(replyMatchesVideoId({ dvdId: "IPX-536", contentId: "ipx00536" }, "ipx535")).toBe(false);
  });

  it("compares display IDs ignoring separators and padding", () => {
    expect(sameVideoId("NSIS-449", "NSIS-0449")).toBe(true);
    expect(sameVideoId("LUXU-1683", "259LUXU-1683")).toBe(true);
    expect(sameVideoId("NSIS-450", "NSIS-0449")).toBe(false);
  });
});

describe("contentIdToVideoId", () => {
  it("turns a content ID back into a display ID", () => {
    expect(contentIdToVideoId("118abp00420")).toBe("ABP-420");
    expect(contentIdToVideoId("abp00000")).toBe("ABP-000");
    expect(contentIdToVideoId("h_1472smkcx003")).toBe("SMKCX-003");
  });
});
