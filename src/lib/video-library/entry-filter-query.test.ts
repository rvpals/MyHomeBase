import { describe, expect, it } from "vitest";
import type { VideoEntryFilter } from "./entry-filter";
import {
  formatVideoFilterQuery,
  parseVideoFilterQuery,
  tryParseVideoFilterQuery,
  videoFilterQueryForName,
} from "./entry-filter-query";

describe("parseVideoFilterQuery", () => {
  it("reads one group without brackets, with lists, negation and aliases", () => {
    expect(parseVideoFilterQuery("category = Drama, Comedy and tags != Spam and vr = no")).toEqual({
      join: "AND",
      groups: [
        {
          join: "AND",
          conditions: [
            { field: "category", operator: "hasAny", values: ["Drama", "Comedy"] },
            { field: "tag", operator: "hasNone", values: ["Spam"] },
            { field: "vr", operator: "is", value: "false" },
          ],
        },
      ],
    });
  });

  it("reads bracketed groups, ranges, comparisons, empties and quoted values", () => {
    expect(parseVideoFilterQuery('(actor = "Aoi, Sora" or title ~ "cats and dogs") and length = 30..60')).toEqual({
      join: "AND",
      groups: [
        {
          join: "OR",
          conditions: [
            { field: "actor", operator: "hasAny", values: ["Aoi, Sora"] },
            { field: "title", operator: "contains", value: "cats and dogs" },
          ],
        },
        { join: "AND", conditions: [{ field: "length", operator: "between", value: "30", valueTo: "60" }] },
      ],
    });
    expect(parseVideoFilterQuery("rating >= 4 and updated < 2026-01-01 and tag is empty").groups[0].conditions).toEqual([
      { field: "rating", operator: "atLeast", value: "4" },
      { field: "updated", operator: "lessThan", value: "2026-01-01" },
      { field: "tag", operator: "isEmpty" },
    ]);
    // The first comparator from the left wins: the `=` belongs to the value.
    expect(parseVideoFilterQuery("title ~ a=b").groups[0].conditions[0]).toEqual({ field: "title", operator: "contains", value: "a=b" });
  });

  it("refuses what it can't read, with a message meant for the reader", () => {
    expect(() => parseVideoFilterQuery("colour = red")).toThrow('Unknown field "colour"');
    expect(() => parseVideoFilterQuery("a = 1 and b = 2 or c = 3")).toThrow("ambiguous");
    expect(() => parseVideoFilterQuery("rating >= lots")).toThrow("takes a number");
    expect(() => parseVideoFilterQuery("updated > yesterday")).toThrow("takes a date");
    expect(() => parseVideoFilterQuery("vr = maybe")).toThrow("yes or no");
    expect(() => parseVideoFilterQuery("text = beach")).toThrow("supports ~");
    expect(() => parseVideoFilterQuery("((tag = a))")).toThrow("nested");
    expect(() => parseVideoFilterQuery('title ~ "open')).toThrow("Unclosed");
    expect(() => parseVideoFilterQuery("")).toThrow("empty");
    expect(tryParseVideoFilterQuery("category = Drama and")).toEqual({ ok: false, error: expect.stringContaining("Empty condition") });
  });
});

describe("formatVideoFilterQuery", () => {
  it("round-trips a builder-made filter, quoting what bare text would break", () => {
    const filter: VideoEntryFilter = {
      join: "OR",
      groups: [
        {
          join: "AND",
          conditions: [
            { field: "title", operator: "contains", value: "cats and dogs (live)" },
            { field: "actor", operator: "hasNone", values: ["Aoi, Sora", "Yua"] },
            { field: "created", operator: "between", valueTo: "2026-03-31" },
          ],
        },
        { join: "OR", conditions: [{ field: "favorite", operator: "is", value: "true" }, { field: "note", operator: "isNotEmpty" }] },
      ],
    };
    const text = formatVideoFilterQuery(filter);
    expect(text).toBe(
      '(title ~ "cats and dogs (live)" and actor != "Aoi, Sora", Yua and filed = ..2026-03-31) or (favorite = yes or note is not empty)',
    );
    expect(parseVideoFilterQuery(text)).toEqual(filter);
  });

  it("builds one-name links that parse back, quoting a name with a comma", () => {
    expect(videoFilterQueryForName("category", "Drama")).toBe("category = Drama");
    expect(videoFilterQueryForName("actor", "Aoi, Sora")).toBe('actor = "Aoi, Sora"');
    expect(parseVideoFilterQuery(videoFilterQueryForName("tag", "Rock and Roll")).groups[0].conditions[0]).toEqual({
      field: "tag",
      operator: "hasAny",
      values: ["Rock and Roll"],
    });
  });

  it("leaves out half-built conditions, and writes nothing for an empty filter", () => {
    expect(
      formatVideoFilterQuery({
        join: "AND",
        groups: [{ join: "AND", conditions: [{ field: "title", operator: "contains", value: "" }, { field: "vr", operator: "is", value: "true" }] }],
      }),
    ).toBe("vr = yes");
    expect(formatVideoFilterQuery({ join: "AND", groups: [{ join: "AND", conditions: [] }] })).toBe("");
  });
});
