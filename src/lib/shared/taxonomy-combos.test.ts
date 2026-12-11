import { describe, expect, it } from "vitest";
import {
  applyTaxonomyCombo,
  describeTaxonomyCombo,
  groupTaxonomyCombos,
  parseStoredComboNames,
  saveTaxonomyComboSchema,
  searchTaxonomyCombos,
  comboPickerNeedsGroupStep,
  withoutComboName,
  withComboNamesReplaced,
  type TaxonomyComboGroupRef,
  type TaxonomyCombo,
} from "./taxonomy-combos";

const SPORT: TaxonomyComboGroupRef = { id: 1, name: "Sport", updatedAt: "t" };
const ART: TaxonomyComboGroupRef = { id: 2, name: "art", updatedAt: "t" };

function combo(overrides: Partial<TaxonomyCombo>): TaxonomyCombo {
  return {
    id: 1,
    name: "Combo",
    description: "",
    categories: [],
    tags: [],
    group: null,
    createdAt: "t",
    updatedAt: "t",
    ...overrides,
  };
}

describe("applyTaxonomyCombo", () => {
  it("returns the combo's lists as fresh arrays", () => {
    const source = combo({ categories: ["Drama"], tags: ["Beach"] });
    const applied = applyTaxonomyCombo(source);
    expect(applied).toEqual({ categories: ["Drama"], tags: ["Beach"] });
    applied.tags.push("Sea");
    expect(source.tags).toEqual(["Beach"]);
  });

  it("returns empty lists for a combo that names nothing — which clears the record", () => {
    expect(applyTaxonomyCombo(combo({}))).toEqual({ categories: [], tags: [] });
  });
});

describe("describeTaxonomyCombo", () => {
  it("names both lists, or says it clears them", () => {
    expect(describeTaxonomyCombo(combo({ categories: ["A"], tags: ["B", "C"] }))).toBe("Categories: A · Tags: B, C");
    expect(describeTaxonomyCombo(combo({}))).toBe("Clears both categories and tags.");
  });
});

describe("searchTaxonomyCombos", () => {
  const combos = [
    combo({ id: 1, name: "Surf", tags: ["Beach"], group: SPORT }),
    combo({ id: 2, name: "Gallery", description: "museum day" }),
  ];

  it("matches the name, description, group and member names, ignoring case", () => {
    expect(searchTaxonomyCombos(combos, "beach").map((c) => c.id)).toEqual([1]);
    expect(searchTaxonomyCombos(combos, "MUSEUM").map((c) => c.id)).toEqual([2]);
    expect(searchTaxonomyCombos(combos, "sport").map((c) => c.id)).toEqual([1]);
  });

  it("returns everything for a blank query and nothing for a miss", () => {
    expect(searchTaxonomyCombos(combos, "  ")).toHaveLength(2);
    expect(searchTaxonomyCombos(combos, "zzz")).toEqual([]);
  });
});

describe("groupTaxonomyCombos", () => {
  it("sections by group name ignoring case, Ungrouped last", () => {
    const sections = groupTaxonomyCombos([
      combo({ id: 1, group: SPORT }),
      combo({ id: 2 }),
      combo({ id: 3, group: ART }),
    ]);
    expect(sections.map((s) => s.group?.name ?? null)).toEqual(["art", "Sport", null]);
    expect(comboPickerNeedsGroupStep(sections)).toBe(true);
  });

  it("includes empty groups only when they are passed", () => {
    expect(groupTaxonomyCombos([], [SPORT]).map((s) => s.group?.name)).toEqual(["Sport"]);
    expect(groupTaxonomyCombos([])).toEqual([]);
  });

  it("skips the group step when every combo is Ungrouped", () => {
    expect(comboPickerNeedsGroupStep(groupTaxonomyCombos([combo({})]))).toBe(false);
  });
});

describe("saveTaxonomyComboSchema", () => {
  it("trims and de-duplicates names case-insensitively, keeping the first spelling", () => {
    const parsed = saveTaxonomyComboSchema.parse({ name: " Surf ", categories: ["Drama", "drama"], tags: [" Sea "] });
    expect(parsed).toMatchObject({ name: "Surf", categories: ["Drama"], tags: ["Sea"] });
    expect(parsed.groupId).toBeUndefined();
  });

  it("refuses a blank name and a blank member", () => {
    expect(() => saveTaxonomyComboSchema.parse({ name: " " })).toThrow("Give the combo a name.");
    expect(() => saveTaxonomyComboSchema.parse({ name: "X", tags: [""] })).toThrow("blank name");
  });
});

describe("parseStoredComboNames / withoutComboName", () => {
  it("reads a stored list forgivingly", () => {
    expect(parseStoredComboNames('["A"," b ",3,"a"]')).toEqual(["A", "b"]);
    expect(parseStoredComboNames("not json")).toEqual([]);
    expect(parseStoredComboNames('{"a":1}')).toEqual([]);
  });

  it("drops a name ignoring case", () => {
    expect(withoutComboName(["Drama", "Beach"], "drama")).toEqual(["Beach"]);
    expect(withoutComboName(["Beach"], "Sea")).toEqual(["Beach"]);
  });
});

describe("withComboNamesReplaced", () => {
  it("swaps the merged names for one replacement, in the first one's place", () => {
    expect(withComboNamesReplaced(["Sea", "funny", "Beach", "LOL"], ["Funny", "lol"], "Comedy")).toEqual([
      "Sea",
      "Comedy",
      "Beach",
    ]);
  });

  it("keeps the replacement once when the list already holds it", () => {
    expect(withComboNamesReplaced(["comedy", "Funny"], ["Funny"], "Comedy")).toEqual(["comedy"]);
  });

  it("leaves a list naming none of them alone", () => {
    expect(withComboNamesReplaced(["Sea"], ["Funny"], "Comedy")).toEqual(["Sea"]);
  });
});
