import { describe, expect, it } from "vitest";
import {
  buildChangeChecklist,
  changeItemKey,
  checklistProgress,
  setChangeChecks,
  uncheckedItems,
} from "./checklist";
import type { ChangeCheckRepository } from "./ports";

class FakeChangeCheckRepository implements ChangeCheckRepository {
  readonly rows = new Map<string, number | null>();

  listCheckedKeys(): string[] {
    return [...this.rows.keys()];
  }

  check(keys: string[], checkedBy: number | null): number {
    let added = 0;
    for (const key of keys) {
      if (this.rows.has(key)) continue;
      this.rows.set(key, checkedBy);
      added += 1;
    }
    return added;
  }

  uncheck(keys: string[]): number {
    return keys.filter((key) => this.rows.delete(key)).length;
  }
}

const LOG = [
  "# Change History", //                                   0
  "", //                                                   1
  "## 2026-12-29 — Newer style", //                        2
  "", //                                                   3
  "No migration.", //                                      4
  "", //                                                   5
  "- **Calendar Import** remembers the run date.", //      6
  "  wrapped continuation of the bullet", //               7
  "  - a nested detail", //                                8
  "- `MyHomeBase_feature.md` updated.", //                 9
  "", //                                                   10
  "## 2026-12-06 — Older style", //                        11
  "", //                                                   12
  "### Video Library", //                                  13
  "", //                                                   14
  "- **Prefill combo.** Opens the saved combos.", //       15
  "- [Fixed] Deleting a tag removes it from combos.", //   16
  "", //                                                   17
  "### [Admin] SQL Explorer saves a statement", //         18
  "", //                                                   19
  "Prose about the change.", //                            20
  "", //                                                   21
  "### Also", //                                           22
  "", //                                                   23
  "Commentary only.", //                                   24
  "", //                                                   25
  "```", //                                                26
  "- not a bullet, inside a fence", //                     27
  "```", //                                                28
].join("\n");

describe("buildChangeChecklist", () => {
  const checklist = buildChangeChecklist(LOG);

  it("finds releases with their heading lines", () => {
    expect(checklist.releases.map((release) => [release.title, release.line])).toEqual([
      ["2026-12-29 — Newer style", 2],
      ["2026-12-06 — Older style", 11],
    ]);
  });

  it("ticks top-level bullets and prose-only sections, nothing else", () => {
    expect(checklist.items.map((item) => item.line)).toEqual([6, 15, 16, 18]);
  });

  it("skips doc-housekeeping bullets, note headings, nested bullets and fenced lines", () => {
    const lines = checklist.items.map((item) => item.line);
    for (const skipped of [7, 8, 9, 13, 22, 27]) expect(lines).not.toContain(skipped);
  });

  it("keys an item by its release and its text", () => {
    const item = checklist.items[0];
    expect(item.key).toBe(changeItemKey("2026-12-29 — Newer style", item.text));
    expect(item.key).toMatch(/^[0-9a-f]{14}$/);
  });

  it("keeps a key across re-indentation but not across rewording or another release", () => {
    const key = changeItemKey("R", "Some **change**");
    expect(changeItemKey("  R ", "Some   **change** ")).toBe(key);
    expect(changeItemKey("R", "Some **other** change")).not.toBe(key);
    expect(changeItemKey("Q", "Some **change**")).not.toBe(key);
  });

  it("gives a release that repeats a line one item for both", () => {
    const twice = buildChangeChecklist("## R\n- same\n- same\n");
    expect(twice.items).toHaveLength(1);
    expect(twice.releases[0].itemKeys).toHaveLength(1);
  });

  it("returns nothing for a log with no releases", () => {
    expect(buildChangeChecklist("# Change History\n- stray bullet\n")).toEqual({
      releases: [],
      items: [],
    });
  });
});

describe("checklistProgress and uncheckedItems", () => {
  const checklist = buildChangeChecklist(LOG);
  const checked = new Set([checklist.items[0].key, checklist.items[1].key, "00000000000000"]);

  it("counts ticked items per release, ignoring stale keys", () => {
    expect(checklistProgress(checklist, checked).map((p) => [p.checked, p.total])).toEqual([
      [1, 1],
      [1, 3],
    ]);
  });

  it("lists what is left to check, newest first", () => {
    expect(uncheckedItems(checklist, checked).map((item) => item.line)).toEqual([16, 18]);
  });
});

describe("setChangeChecks", () => {
  const keyA = changeItemKey("R", "a");
  const keyB = changeItemKey("R", "b");

  it("ticks, ticks again harmlessly, then unticks", () => {
    const repo = new FakeChangeCheckRepository();
    expect(setChangeChecks(repo, { keys: [keyA, keyB, keyA], checked: true }, 1)).toBe(2);
    expect(repo.rows.get(keyA)).toBe(1);
    expect(setChangeChecks(repo, { keys: [keyA], checked: true }, 1)).toBe(0);
    expect(setChangeChecks(repo, { keys: [keyA], checked: false }, null)).toBe(1);
    expect(repo.listCheckedKeys()).toEqual([keyB]);
  });

  it("rejects a malformed key, an empty list and a missing flag", () => {
    const repo = new FakeChangeCheckRepository();
    expect(() => setChangeChecks(repo, { keys: ["not-a-key"], checked: true }, 1)).toThrow();
    expect(() => setChangeChecks(repo, { keys: [], checked: true }, 1)).toThrow();
    expect(() => setChangeChecks(repo, { keys: [keyA] }, 1)).toThrow();
    expect(repo.rows.size).toBe(0);
  });
});
