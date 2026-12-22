import { describe, expect, it } from "vitest";
import {
  applyIntakeTagRules,
  deleteIntakeTagRule,
  listIntakeTagRules,
  saveIntakeTagRule,
  type IntakeTagRule,
} from "./intake-tag-rules";
import { FakeVideoLibraryRepository } from "./test-fakes";

function rule(inputTag: string, targetTags: string[], skip = false): IntakeTagRule {
  return { id: 1, inputTag, skip, targetTags, createdAt: "", updatedAt: "" };
}

describe("applyIntakeTagRules", () => {
  it("maps a tag to one tag, or to several", () => {
    const rules = [rule("AAA", ["BBB"]), rule("Sci-Fi", ["Science Fiction", "Space"])];
    expect(applyIntakeTagRules(["AAA", "Sci-Fi"], rules)).toEqual(["BBB", "Science Fiction", "Space"]);
  });

  it("drops a Do not add tag and passes an unmatched tag through", () => {
    expect(applyIntakeTagRules(["Junk", "Drama"], [rule("junk", [], true)])).toEqual(["Drama"]);
  });

  it("matches the input tag whole and ignoring case and surrounding spaces", () => {
    const rules = [rule("Drama", ["Story"])];
    expect(applyIntakeTagRules([" drama ", "Dramatic"], rules)).toEqual(["Story", "Dramatic"]);
  });

  it("holds each resulting tag once, ignoring case, in first-seen order", () => {
    const rules = [rule("A", ["Same"]), rule("B", ["same", "Other"])];
    expect(applyIntakeTagRules(["A", "B", "Other"], rules)).toEqual(["Same", "Other"]);
  });

  it("runs once: a target is not looked up again", () => {
    expect(applyIntakeTagRules(["A"], [rule("A", ["B"]), rule("B", ["C"])])).toEqual(["B"]);
  });

  it("returns the tags unchanged when there are no rules", () => {
    expect(applyIntakeTagRules(["X", "Y"], [])).toEqual(["X", "Y"]);
  });
});

describe("intake tag rules", () => {
  it("saves, lists by input tag, edits in place and deletes", () => {
    const repo = new FakeVideoLibraryRepository();
    const aaa = saveIntakeTagRule(repo, { inputTag: " AAA ", targetTags: [" BBB ", "CCC", "bbb", ""] });
    saveIntakeTagRule(repo, { inputTag: "0Junk", skip: true });
    expect(aaa).toMatchObject({ inputTag: "AAA", skip: false, targetTags: ["BBB", "CCC"] });
    expect(listIntakeTagRules(repo).map((entry) => entry.inputTag)).toEqual(["0Junk", "AAA"]);

    const edited = saveIntakeTagRule(repo, { id: aaa.id, inputTag: "aaa", targetTags: ["DDD"] });
    expect(edited).toMatchObject({ id: aaa.id, inputTag: "aaa", targetTags: ["DDD"] });
    expect(listIntakeTagRules(repo)).toHaveLength(2);

    deleteIntakeTagRule(repo, aaa.id);
    expect(listIntakeTagRules(repo).map((entry) => entry.inputTag)).toEqual(["0Junk"]);
  });

  it("clears the targets of a Do not add rule", () => {
    const repo = new FakeVideoLibraryRepository();
    expect(saveIntakeTagRule(repo, { inputTag: "AAA", skip: true, targetTags: ["BBB"] }).targetTags).toEqual([]);
  });

  it("refuses a rule that neither maps nor skips", () => {
    const repo = new FakeVideoLibraryRepository();
    expect(() => saveIntakeTagRule(repo, { inputTag: "AAA", targetTags: [" "] })).toThrow(/at least one tag/);
  });

  it("refuses a blank input tag", () => {
    const repo = new FakeVideoLibraryRepository();
    expect(() => saveIntakeTagRule(repo, { inputTag: "  ", skip: true })).toThrow(/Name the tag/);
  });

  it("refuses a second rule for the same input tag, ignoring case", () => {
    const repo = new FakeVideoLibraryRepository();
    saveIntakeTagRule(repo, { inputTag: "AAA", targetTags: ["BBB"] });
    expect(() => saveIntakeTagRule(repo, { inputTag: "aaa", skip: true })).toThrow(/already a rule for "AAA"/);
  });

  it("refuses to edit a rule that no longer exists", () => {
    const repo = new FakeVideoLibraryRepository();
    expect(() => saveIntakeTagRule(repo, { id: 9, inputTag: "AAA", skip: true })).toThrow(/no longer exists/);
  });

  it("refuses a bad id on delete", () => {
    const repo = new FakeVideoLibraryRepository();
    expect(() => deleteIntakeTagRule(repo, 0)).toThrow(/positive whole number/);
  });

  it("rewrites intake tags through the stored rules, as the prefill callers do", () => {
    const repo = new FakeVideoLibraryRepository();
    saveIntakeTagRule(repo, { inputTag: "AAA", targetTags: ["BBB", "CCC"] });
    saveIntakeTagRule(repo, { inputTag: "Junk", skip: true });
    expect(applyIntakeTagRules(["AAA", "Junk", "Drama"], listIntakeTagRules(repo))).toEqual(["BBB", "CCC", "Drama"]);
  });
});
