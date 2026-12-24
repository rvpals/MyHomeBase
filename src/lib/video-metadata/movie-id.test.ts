// The cases are Javinizer-Go's own (MIT, Copyright (c) 2026 Javinizer contributors),
// `internal/scraperutil/movie_id_test.go`.
import { describe, expect, it } from "vitest";
import { MovieIdMatch, MovieIdPicker, matchMovieId, movieIdsConflict, sameMovieId } from "./movie-id";

const { Exact, PrefixMissing, Conflict, SuffixDiffers, Unknown } = MovieIdMatch;

const CASES: [string, string, MovieIdMatch][] = [
  ["ABF-342", "abf342", Exact], ["ABF-342", "abf00342", Exact],
  ["SQTE-386", "sqte00386", Exact], ["IPX-535Z", "ipx535z", Exact],
  ["IPX-535HD", "ipx00535hd", Exact], ["T28-001", "T28-1", Exact],
  ["T28-623", "t2800623", Exact], ["ABC-000", "abc00000", Exact],
  ["122019_001", "122019_001", Exact], ["FC2-PPV-1234567", "fc2ppv1234567", Exact],
  ["IPX-535H", "IPX-535HD", Exact], ["IPX-535H", "ipx00535hd", Exact],
  ["T28-123", "t28123", Exact], ["T-28123", "t28123", Exact],
  ["ABF-342", "118abf342", PrefixMissing], ["ABF-342", "118abf00342", PrefixMissing],
  ["LUXU-1500", "259LUXU-1500", PrefixMissing], ["STARS-138", "1stars00138", PrefixMissing],
  ["START-276-V", "1start276v", PrefixMissing], ["T28-623", "55t2800623", PrefixMissing],
  ["T28-123", "9t28123", PrefixMissing], ["NACR-123", "h_237nacr00123", PrefixMissing],
  ["BF-342", "ABF-342", Conflict], ["PX-535", "IPX-535", Conflict],
  ["DV-959", "MIDV-959", Conflict], ["259LUXU-593", "259LUXU-1593", Conflict],
  ["259LUXU-1500", "300LUXU-1500", Conflict], ["T28-623", "T-28623", Conflict],
  ["T28-12", "T2-812", Conflict], ["82", "ADN-823", Conflict],
  ["FC2-PPV-123", "ADN-823", Conflict], ["ADN-823", "060317_439", Conflict],
  ["ABC-123", "abc", Conflict], ["ABC", "abc123", Conflict],
  ["IPX-535", "IPX-535Z", SuffixDiffers], ["IPX-535", "IPX-535AI", SuffixDiffers],
  ["IPX-535", "IPX-535H", SuffixDiffers], ["IPX-535", "IPX-535HD", SuffixDiffers],
  ["START-276", "START-276-V", SuffixDiffers], ["RD-245", "149rd245r", SuffixDiffers],
  ["MIAD-226", "miad226a", SuffixDiffers], ["RD-246", "149rd245r", Conflict],
  ["259LUXU-1500", "300LUXU-1500Z", Conflict], ["060317-439", "060317_439", Unknown],
  ["FC2-PPV-123", "FC2-PPV-124", Unknown], ["", "ABC-123", Unknown], ["", "", Unknown],
];

describe("matchMovieId (Javinizer's table)", () => {
  it.each(CASES)("%s vs %s", (a, b, want) => {
    expect(matchMovieId(a, b)).toBe(want);
    // Symmetric.
    expect(matchMovieId(b, a)).toBe(want);
  });

  it("derives sameMovieId and movieIdsConflict from the grade", () => {
    expect(sameMovieId("LUXU-1500", "259LUXU-1500")).toBe(true);
    expect(sameMovieId("IPX-535", "IPX-535Z")).toBe(false);
    expect(movieIdsConflict("BF-342", "ABF-342")).toBe(true);
    expect(movieIdsConflict("", "ABC-123")).toBe(false);
  });
});

describe("MovieIdPicker (Javinizer's table)", () => {
  const PICKS: [string, [string, string][], string | undefined][] = [
    ["259LUXU-1500", [["a", "LUXU-1500"], ["b", "259LUXU-1500"]], "b"],
    ["ABF-342", [["a", "118abf00342"], ["b", "ABF-342"]], "b"],
    ["ABF-342", [["a", "BF-342"], ["b", "118abf00342"]], "b"],
    ["LUXU-1500", [["a", "259LUXU-1500"], ["b", "300LUXU-1500"]], undefined],
    ["ABF-342", [["a", "ABF-342"], ["b", "abf00342"]], "a"],
    ["LUXU-1500", [["a", "259LUXU-1500"], ["b", "300LUXU-1500"], ["c", "LUXU-1500"]], "c"],
    ["BF-342", [["a", "ABF-342"], ["b", "BF-3420"]], undefined],
    ["060317-439", [["a", "060317_439"]], undefined],
    ["IPX-535", [["a", "IPX-535Z"], ["b", "149ipx535r"]], undefined],
  ];

  it.each(PICKS)("wanting %s", (want, offers, picked) => {
    const picker = new MovieIdPicker(want);
    for (const [value, id] of offers) picker.offer(value, id);
    expect(picker.pick()).toBe(picked);
  });

  it("takes several ids per result (its text and its link)", () => {
    const picker = new MovieIdPicker("ADN-574");
    picker.offer("/x", "nothing-here", "ADN-574");
    expect(picker.pick()).toBe("/x");
  });
});
