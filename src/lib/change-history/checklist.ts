import { z } from "zod";
import type { ChangeCheckRepository } from "./ports";
import { readChangeTag } from "./change-history";
import type {
  ChangeChecklist,
  CheckableItem,
  CheckableRelease,
  ReleaseCheckProgress,
} from "./types";

// The Change history checklist (migration 0221): after a deploy, Min ticks each item
// once it has been seen working. The ticks live in `sys_change_checks`; the items
// themselves are read out of CHANGE_HISTORY.md, which carries no ids. An item is
// identified by a fingerprint of its release heading and its own first line. Rewording a
// shipped item therefore drops its tick, which is accepted (Min, 2026-12-29). Old entries
// are effectively never edited.
//
// Pure, and free of `node:` imports, because the About view (a client component) builds
// the same checklist from the markdown it already holds.

/**
 * A `### ` heading that is commentary, not a change. The same closed set the counts in
 * change-history.ts skip, kept in step deliberately.
 */
const NOTE_HEADING_PATTERN = /^(also\b|known issues\b|behaviou?r worth knowing\b)/i;

/**
 * A bullet that only records which docs were touched ("`MyHomeBase_feature.md`,
 * `components.md` updated."). Nothing to look at on screen, so no checkbox.
 */
const HOUSEKEEPING_BULLET_PATTERN = /^`[^`]+\.md`/;

/** Collapse whitespace so a re-indented or re-wrapped line keeps its fingerprint. */
function normalize(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/**
 * cyrb53: a fast 53-bit string hash, returned as 14 hex digits. Not cryptographic, and it
 * needn't be. It only has to tell ~1,500 log lines apart, where a 53-bit space makes a
 * collision vanishingly unlikely. Hand-rolled because `node:crypto` can't follow this
 * file into the browser.
 */
function cyrb53(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const value = 4294967296 * (2097151 & h2) + (h1 >>> 0);
  return value.toString(16).padStart(14, "0");
}

/** The stored id of one item: its release heading and its own text, fingerprinted. */
export function changeItemKey(releaseTitle: string, itemText: string): string {
  return cyrb53(`${normalize(releaseTitle)}\u0000${normalize(itemText)}`);
}

/** A key as `changeItemKey` produces it. Anything else is a malformed request. */
export const CHANGE_ITEM_KEY_PATTERN = /^[0-9a-f]{14}$/;

/**
 * Find the items that can be ticked, with the line each sits on.
 *
 * - A release is a `## ` heading. Nothing before the first one is an item.
 * - In a `### ` section that has top-level bullets, each top-level bullet is an item.
 *   Its sub-bullets and wrapped continuation lines are detail.
 * - A `### ` section of prose only is one item, its heading, unless it is a note heading.
 * - A top-level bullet outside any `### ` (the newer log style) is an item.
 * - A bullet that starts with a `.md` file name is doc housekeeping, never an item.
 * - Lines inside a fenced code block are never items.
 *
 * `line` is the 0-based index into `markdown.split("\n")`, which is how the view
 * finds the line to draw a checkbox on.
 */
export function buildChangeChecklist(markdown: string): ChangeChecklist {
  const lines = markdown.split("\n");
  const releases: CheckableRelease[] = [];
  const items: CheckableItem[] = [];
  let release: CheckableRelease | null = null;
  let inFence = false;

  function add(line: number, text: string) {
    if (!release) return;
    const key = changeItemKey(release.title, text);
    // A release that repeats a line word for word gets one tick for both: the second
    // copy would otherwise collide on the primary key.
    if (release.itemKeys.includes(key)) return;
    release.itemKeys.push(key);
    items.push({ key, release: release.title, line, text: normalize(text) });
  }

  /** True when the `### ` section starting at `from` holds a top-level bullet. */
  function sectionHasBullets(from: number): boolean {
    let fence = false;
    for (let index = from + 1; index < lines.length; index += 1) {
      const line = lines[index].trimEnd();
      if (line.trimStart().startsWith("```")) fence = !fence;
      if (fence) continue;
      if (line.startsWith("## ") || line.startsWith("### ")) return false;
      if (line.startsWith("- ") || line.startsWith("* ")) return true;
    }
    return false;
  }

  lines.forEach((rawLine, index) => {
    const line = rawLine.trimEnd();

    if (line.trimStart().startsWith("```")) {
      inFence = !inFence;
      return;
    }
    if (inFence) return;

    if (line.startsWith("## ")) {
      release = { title: line.slice(3).trim(), line: index, itemKeys: [] };
      releases.push(release);
      return;
    }
    if (!release) return;

    if (line.startsWith("### ")) {
      const body = line.slice(4).trim();
      if (NOTE_HEADING_PATTERN.test(readChangeTag(body).text.trim())) return;
      if (!sectionHasBullets(index)) add(index, body);
      return;
    }

    if (line.startsWith("- ") || line.startsWith("* ")) {
      const body = line.slice(2).trim();
      if (HOUSEKEEPING_BULLET_PATTERN.test(readChangeTag(body).text.trim())) return;
      add(index, body);
    }
  });

  return { releases, items };
}

/** Per release: how many items it has and how many are ticked. File order, newest first. */
export function checklistProgress(
  checklist: ChangeChecklist,
  checkedKeys: ReadonlySet<string>,
): ReleaseCheckProgress[] {
  return checklist.releases.map((release) => ({
    title: release.title,
    line: release.line,
    total: release.itemKeys.length,
    checked: release.itemKeys.filter((key) => checkedKeys.has(key)).length,
  }));
}

/** Every item not yet ticked, in file order (newest release first). */
export function uncheckedItems(
  checklist: ChangeChecklist,
  checkedKeys: ReadonlySet<string>,
): CheckableItem[] {
  return checklist.items.filter((item) => !checkedKeys.has(item.key));
}

/** The keys ticked so far. A key whose item has since been reworded is harmless. */
export function getCheckedKeys(repo: ChangeCheckRepository): string[] {
  return repo.listCheckedKeys();
}

/**
 * Tick or untick one or more items: one checkbox, or a release's "Mark all".
 *
 * Bounded at 5,000 keys, comfortably above the whole log (~1,500 items), so one
 * request can't be made arbitrarily large.
 */
export const changeCheckUpdateSchema = z.object({
  keys: z.array(z.string().regex(CHANGE_ITEM_KEY_PATTERN, "Not a change item key.")).min(1).max(5000),
  checked: z.boolean(),
});

export type ChangeCheckUpdate = z.infer<typeof changeCheckUpdateSchema>;

/**
 * Apply a tick or untick. Returns how many rows changed. Ticking an item that is already
 * ticked, or unticking one that isn't, changes nothing and is not an error: two tabs, or
 * a double tap on a phone, must not surface as one.
 */
export function setChangeChecks(
  repo: ChangeCheckRepository,
  input: unknown,
  checkedBy: number | null,
): number {
  const { keys, checked } = changeCheckUpdateSchema.parse(input);
  const unique = [...new Set(keys)];
  return checked ? repo.check(unique, checkedBy) : repo.uncheck(unique);
}
