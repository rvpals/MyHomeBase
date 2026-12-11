import { describe, expect, it } from "vitest";
import {
  describeVideoFilter,
  emptyVideoFilter,
  filterVideos,
  isVideoFilterEmpty,
  matchesVideoFilter,
  parseStoredVideoFilter,
  videoFilterConditionFromInputs,
  videoFilterInputsFromCondition,
  videoFilterOperatorForField,
  type VideoEntryFilter,
  type VideoFilterCondition,
} from "./entry-filter";
import { testVideo } from "./test-videos";

const drama = testVideo(1, {
  title: "Beach Day",
  videoCode: "ABP-001",
  categories: ["Drama"],
  tags: ["Sea", "4K"],
  actors: ["Aoi Sora"],
  isVr: true,
  personalRating: 4,
  durationSeconds: 95 * 60 + 30,
  language: "english",
  updatedAt: "2026-03-15 10:00:00",
  createdAt: "2026-01-02 09:00:00",
});
const comedy = testVideo(2, {
  title: "Mountain",
  categories: ["Comedy"],
  tags: [],
  personalNote: "watch with grandma",
  durationSeconds: 20 * 60,
  updatedAt: "2026-05-01 10:00:00",
});

function one(condition: VideoFilterCondition): VideoEntryFilter {
  return { join: "AND", groups: [{ join: "AND", conditions: [condition] }] };
}

function ids(filter: VideoEntryFilter): number[] {
  return filterVideos([drama, comedy], filter).map((video) => video.id);
}

describe("matchesVideoFilter", () => {
  it("passes everything for an empty filter, or one whose conditions are all half-built", () => {
    expect(ids(emptyVideoFilter())).toEqual([1, 2]);
    expect(ids(one({ field: "title", operator: "contains", value: "  " }))).toEqual([1, 2]);
    expect(ids(one({ field: "category", operator: "hasAny", values: [] }))).toEqual([1, 2]);
    expect(isVideoFilterEmpty(one({ field: "rating", operator: "atLeast", value: "x" }))).toBe(true);
    expect(isVideoFilterEmpty(one({ field: "vr", operator: "is", value: "true" }))).toBe(false);
  });

  it("tests text case-insensitively, and 'any text' reaches the note and the actors", () => {
    expect(ids(one({ field: "title", operator: "contains", value: "BEACH" }))).toEqual([1]);
    expect(ids(one({ field: "title", operator: "notContains", value: "beach" }))).toEqual([2]);
    expect(ids(one({ field: "code", operator: "equals", value: "abp-001" }))).toEqual([1]);
    expect(ids(one({ field: "text", operator: "contains", value: "grandma" }))).toEqual([2]);
    expect(ids(one({ field: "text", operator: "contains", value: "aoi" }))).toEqual([1]);
    expect(ids(one({ field: "note", operator: "isEmpty" }))).toEqual([1]);
  });

  it("tests lists as any-of / none-of, and finds the untagged", () => {
    expect(ids(one({ field: "tag", operator: "hasAny", values: ["sea", "nothing"] }))).toEqual([1]);
    expect(ids(one({ field: "category", operator: "hasNone", values: ["Drama"] }))).toEqual([2]);
    expect(ids(one({ field: "tag", operator: "isEmpty" }))).toEqual([2]);
    expect(ids(one({ field: "language", operator: "hasAny", values: ["English"] }))).toEqual([1]);
    expect(ids(one({ field: "language", operator: "hasAny", values: ["japanese"] }))).toEqual([2]);
  });

  it("tests flags, numbers (length in whole minutes) and dates", () => {
    expect(ids(one({ field: "vr", operator: "is", value: "false" }))).toEqual([2]);
    expect(ids(one({ field: "rating", operator: "atLeast", value: "4" }))).toEqual([1]);
    expect(ids(one({ field: "length", operator: "equals", value: "95" }))).toEqual([1]);
    expect(ids(one({ field: "length", operator: "between", value: "10", valueTo: "30" }))).toEqual([2]);
    expect(ids(one({ field: "length", operator: "between", valueTo: "30" }))).toEqual([2]);
    expect(ids(one({ field: "updated", operator: "lessThan", value: "2026-04-01" }))).toEqual([1]);
    expect(ids(one({ field: "created", operator: "equals", value: "2026-01-02" }))).toEqual([1]);
    // Not a date: the condition is dropped, not treated as a miss.
    expect(ids(one({ field: "updated", operator: "lessThan", value: "April" }))).toEqual([1, 2]);
  });

  it("drops an operator the field does not take rather than guessing", () => {
    expect(ids(one({ field: "vr", operator: "contains", value: "x" }))).toEqual([1, 2]);
  });

  it("combines groups with their joins", () => {
    const filter: VideoEntryFilter = {
      join: "OR",
      groups: [
        { join: "AND", conditions: [{ field: "vr", operator: "is", value: "true" }, { field: "rating", operator: "atLeast", value: "5" }] },
        { join: "OR", conditions: [{ field: "category", operator: "hasAny", values: ["Comedy"] }] },
      ],
    };
    expect(ids(filter)).toEqual([2]);
    expect(matchesVideoFilter(drama, { ...filter, join: "AND" })).toBe(false);
  });
});

describe("the builder's rows", () => {
  it("converts boxes to conditions and back, splitting a list on commas", () => {
    expect(videoFilterConditionFromInputs("tag", "hasAny", ["Sea, 4K, "])).toEqual({ field: "tag", operator: "hasAny", values: ["Sea", "4K"] });
    expect(videoFilterConditionFromInputs("length", "between", [" 10", "30 "])).toEqual({
      field: "length",
      operator: "between",
      value: "10",
      valueTo: "30",
    });
    expect(videoFilterConditionFromInputs("note", "isEmpty", ["ignored"])).toEqual({ field: "note", operator: "isEmpty" });
    expect(videoFilterInputsFromCondition({ field: "tag", operator: "hasNone", values: ["A", "B"] })).toEqual(["A, B"]);
    expect(videoFilterInputsFromCondition({ field: "rating", operator: "atLeast", value: "3" })).toEqual(["3"]);
  });

  it("keeps the operator across a field change when it can, else takes the field's first", () => {
    expect(videoFilterOperatorForField("description", "contains")).toBe("contains");
    expect(videoFilterOperatorForField("category", "contains")).toBe("hasAny");
  });
});

describe("describeVideoFilter", () => {
  it("reads in English, with dates worded as dates and half-built rows shown as …", () => {
    expect(
      describeVideoFilter({
        join: "AND",
        groups: [
          { join: "OR", conditions: [{ field: "tag", operator: "hasAny", values: ["Sea", "4K"] }, { field: "title", operator: "contains", value: "" }] },
          { join: "AND", conditions: [{ field: "updated", operator: "greaterThan", value: "2026-01-01" }] },
        ],
      }),
    ).toBe("(Tag is any of Sea, 4K OR Title contains …) AND Updated is after 2026-01-01");
    expect(describeVideoFilter(emptyVideoFilter())).toBe("No conditions: matches every video.");
  });
});

describe("parseStoredVideoFilter", () => {
  it("reads a good row, keeps the valid conditions of a bad one, and survives garbage", () => {
    const good = one({ field: "vr", operator: "is", value: "true" });
    expect(parseStoredVideoFilter(JSON.stringify(good))).toEqual(good);
    expect(
      parseStoredVideoFilter(
        JSON.stringify({ join: "OR", groups: [{ join: "AND", conditions: [{ field: "nope", operator: "is" }, good.groups[0].conditions[0]] }] }),
      ),
    ).toEqual({ join: "OR", groups: [{ join: "AND", conditions: [good.groups[0].conditions[0]] }] });
    expect(parseStoredVideoFilter("not json")).toEqual({ join: "AND", groups: [] });
  });
});
