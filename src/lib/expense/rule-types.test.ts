import { describe, expect, it } from "vitest";
import {
  ALL_RULE_TYPES_FILTER,
  UNTYPED_RULE_FILTER,
  filterRulesByText,
  filterRulesByType,
  ruleTypeFilterOptions,
  ruleTypeNamesUsedBy,
  rulesSettingVendor,
  sortRules,
} from "./rule-types";
import type { ExpenseRuleType, PostImportRule, RuleActionField } from "./types";

const now = "2026-09-23T00:00:00.000Z";

function rule(id: number, typeName: string, priority = 0): PostImportRule {
  return {
    id,
    name: `rule ${id}`,
    description: "",
    typeName,
    pattern: `%P${id}%`,
    priority,
    isEnabled: true,
    actions: [],
    createdAt: now,
    updatedAt: now,
  };
}

function type(name: string, sortOrder = 0): ExpenseRuleType {
  return { name, description: "", sortOrder, createdAt: now, updatedAt: now };
}

describe("ruleTypeFilterOptions", () => {
  it("puts All first, with the total count", () => {
    const options = ruleTypeFilterOptions([rule(1, "Subs"), rule(2, "Food")], [type("Subs"), type("Food")]);

    expect(options[0]).toEqual({ value: ALL_RULE_TYPES_FILTER, label: "All", count: 2 });
  });

  it("counts the rules under each type", () => {
    const rules = [rule(1, "Subs"), rule(2, "Subs"), rule(3, "Food")];

    const options = ruleTypeFilterOptions(rules, [type("Subs"), type("Food")]);

    expect(options.slice(1)).toEqual([
      { value: "Subs", label: "Subs", count: 2 },
      { value: "Food", label: "Food", count: 1 },
    ]);
  });

  it("preserves the curated order rather than re-sorting it", () => {
    // The repository sorts by sort_order then name; the strip must not undo that.
    const types = [type("Zebra", 0), type("Apple", 1)];

    const options = ruleTypeFilterOptions([], types);

    expect(options.map((option) => option.label)).toEqual(["All", "Zebra", "Apple"]);
  });

  it("keeps a curated type with no rules, showing zero", () => {
    const options = ruleTypeFilterOptions([], [type("Subs")]);

    expect(options).toContainEqual({ value: "Subs", label: "Subs", count: 0 });
  });

  it("offers a type that only a rule references, so no rule is unreachable", () => {
    // The curated row was deleted; the rule still names it.
    const options = ruleTypeFilterOptions([rule(1, "Orphan")], []);

    expect(options).toContainEqual({ value: "Orphan", label: "Orphan", count: 1 });
  });

  it("appends stray types alphabetically, after the curated ones", () => {
    const rules = [rule(1, "Zed"), rule(2, "Ash"), rule(3, "Curated")];

    const options = ruleTypeFilterOptions(rules, [type("Curated")]);

    expect(options.map((option) => option.label)).toEqual(["All", "Curated", "Ash", "Zed"]);
  });

  it("adds Untyped last when something is untyped", () => {
    const options = ruleTypeFilterOptions([rule(1, "Subs"), rule(2, "")], [type("Subs")]);

    expect(options.at(-1)).toEqual({ value: UNTYPED_RULE_FILTER, label: "Untyped", count: 1 });
  });

  it("omits Untyped entirely when every rule has a type", () => {
    const options = ruleTypeFilterOptions([rule(1, "Subs")], [type("Subs")]);

    expect(options.map((option) => option.label)).not.toContain("Untyped");
  });

  it("does not turn the blank type into a pill of its own", () => {
    // '' is Untyped, handled separately — it must never appear as a nameless type.
    const options = ruleTypeFilterOptions([rule(1, "")], []);

    expect(options.map((option) => option.label)).toEqual(["All", "Untyped"]);
  });

  it("offers only All when there are no rules and no types", () => {
    expect(ruleTypeFilterOptions([], [])).toEqual([
      { value: ALL_RULE_TYPES_FILTER, label: "All", count: 0 },
    ]);
  });
});

describe("filterRulesByType", () => {
  const rules = [rule(1, "Subs"), rule(2, ""), rule(3, "Food"), rule(4, "Subs")];

  it("returns everything for the All sentinel", () => {
    expect(filterRulesByType(rules, ALL_RULE_TYPES_FILTER)).toHaveLength(4);
  });

  it("returns only the rules of the chosen type", () => {
    expect(filterRulesByType(rules, "Subs").map((r) => r.id)).toEqual([1, 4]);
  });

  it("treats the blank filter as Untyped", () => {
    expect(filterRulesByType(rules, UNTYPED_RULE_FILTER).map((r) => r.id)).toEqual([2]);
  });

  it("preserves the evaluation order the repository returned", () => {
    // Priority order is what decides which rule wins a match, so filtering must
    // not disturb it.
    const ordered = [rule(9, "Subs", 0), rule(4, "Subs", 5), rule(7, "Subs", 9)];

    expect(filterRulesByType(ordered, "Subs").map((r) => r.id)).toEqual([9, 4, 7]);
  });

  it("yields nothing for a type no rule uses, rather than falling back to all", () => {
    expect(filterRulesByType(rules, "Nope")).toEqual([]);
  });
});

describe("ruleTypeNamesUsedBy", () => {
  it("dedupes the names", () => {
    expect(ruleTypeNamesUsedBy([rule(1, "Subs"), rule(2, "Subs")])).toEqual(["Subs"]);
  });

  it("drops untyped and whitespace-only names", () => {
    expect(ruleTypeNamesUsedBy([rule(1, ""), rule(2, "   "), rule(3, "Food")])).toEqual(["Food"]);
  });

  it("returns an empty list for no rules", () => {
    expect(ruleTypeNamesUsedBy([])).toEqual([]);
  });
});

/** A rule that sets the given fields, in order. */
function ruleSetting(id: number, sets: Partial<Record<RuleActionField, string>>, typeName = ""): PostImportRule {
  return {
    ...rule(id, typeName),
    actions: Object.entries(sets).map(([fieldName, fieldValue], index) => ({
      id: id * 10 + index,
      ruleId: id,
      fieldName: fieldName as RuleActionField,
      fieldValue: fieldValue as string,
      sortOrder: index,
    })),
  };
}

const ids = (rules: PostImportRule[]) => rules.map((r) => r.id);

describe("rulesSettingVendor", () => {
  const rules = [
    ruleSetting(1, { vendor: "TGI Friday", categoryName: "Restaurant" }),
    ruleSetting(2, { vendor: "Uber Eats" }),
    ruleSetting(3, { categoryName: "TGI Friday" }),
    ruleSetting(4, { vendor: "  tgi friday " }),
  ];

  it("finds every rule that sets that vendor, ignoring case and spaces", () => {
    expect(ids(rulesSettingVendor(rules, "TGI Friday"))).toEqual([1, 4]);
  });

  it("matches the whole name, not a part of it", () => {
    expect(rulesSettingVendor(rules, "Uber")).toEqual([]);
  });

  it("ignores the same text set on a field other than vendor", () => {
    expect(ids(rulesSettingVendor([rules[2]], "TGI Friday"))).toEqual([]);
  });

  it("returns nothing for a blank vendor", () => {
    expect(rulesSettingVendor(rules, "   ")).toEqual([]);
  });
});

describe("filterRulesByText", () => {
  const rules = [
    { ...ruleSetting(1, { vendor: "TGI Friday", categoryName: "Restaurant" }), name: "Fridays" },
    { ...ruleSetting(2, { vendor: "Netflix" }, "Subscriptions"), pattern: "%NETFLIX%" },
    ruleSetting(3, { note: "gym fee" }),
  ];

  it("shows every rule for a blank or whitespace query", () => {
    expect(filterRulesByText(rules, "")).toBe(rules);
    expect(filterRulesByText(rules, "   ")).toBe(rules);
  });

  it("matches the name, pattern, type and set values, ignoring case", () => {
    expect(ids(filterRulesByText(rules, "fridays"))).toEqual([1]);
    expect(ids(filterRulesByText(rules, "%netflix%"))).toEqual([2]);
    expect(ids(filterRulesByText(rules, "subscr"))).toEqual([2]);
    expect(ids(filterRulesByText(rules, "RESTAURANT"))).toEqual([1]);
    expect(ids(filterRulesByText(rules, " gym "))).toEqual([3]);
  });

  it("returns nothing when no rule contains the query", () => {
    expect(filterRulesByText(rules, "costco")).toEqual([]);
  });
});

describe("sortRules", () => {
  const rules = [
    ruleSetting(1, { vendor: "walmart", categoryName: "Groceries" }),
    ruleSetting(2, { categoryName: "Auto" }),
    ruleSetting(3, { vendor: "Amazon" }),
    ruleSetting(4, { vendor: "Walmart", categoryName: "Auto" }),
  ];

  it("keeps the incoming (priority) order for priority", () => {
    expect(sortRules(rules, "priority")).toBe(rules);
  });

  it("sorts by vendor A→Z, case-insensitively, rules without a vendor last, ties stable", () => {
    expect(ids(sortRules(rules, "vendor"))).toEqual([3, 1, 4, 2]);
  });

  it("sorts by category, rules without a category last", () => {
    expect(ids(sortRules(rules, "category"))).toEqual([2, 4, 1, 3]);
  });

  it("does not mutate the input", () => {
    sortRules(rules, "vendor");
    expect(ids(rules)).toEqual([1, 2, 3, 4]);
  });
});
