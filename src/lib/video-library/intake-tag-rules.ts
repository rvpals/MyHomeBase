// Intake Tag parsing (migration 0215): rules that rewrite the tags intake parses out of
// a metadata folder's .nfo (its `<genre>`s) before they prefill the form.
// Callable identically from the web app and the CLI.
//
// One rule per input tag, matched whole and case-insensitively. A rule either maps the
// tag to one or more tags (`AAA` → `BBB`, or `BBB` + `CCC`) or, with "Do not add" on,
// drops it. A tag with no rule passes through unchanged. Rules run once, in a single
// pass: a target is never itself looked up again, so `A → B` and `B → C` turn `A` into
// `B`, not `C`. A rule may name its own input tag as a target (`AAA` → `AAA` + `BBB`),
// which keeps it and adds another.
//
// Only intake-parsed tags are rewritten (Min, 2026-12-22): tags typed on the form, or
// added by a prefill template or a combo, are left alone. The description's
// `Genre = …` line keeps the raw genres, a record of what the file said.

import { z } from "zod";
import type { VideoLibraryRepository } from "./ports";
import { taxonomyListSchema } from "./schema";

export interface IntakeTagRule {
  id: number;
  /** The tag as intake parses it. Unique, case-insensitively. */
  inputTag: string;
  /** "Do not add": the input tag is dropped and `targetTags` is empty. */
  skip: boolean;
  /** What the input tag becomes, in order. Empty only when `skip`. */
  targetTags: string[];
  createdAt: string;
  updatedAt: string;
}

export const INTAKE_TAG_RULE_INPUT_MAX = 100;

/** Creating (no id) or editing (id) a rule. */
export const saveIntakeTagRuleSchema = z
  .object({
    id: z.number().int().positive().optional(),
    inputTag: z
      .string()
      .trim()
      .min(1, "Name the tag intake reads.")
      .max(INTAKE_TAG_RULE_INPUT_MAX, `Keep the input tag under ${INTAKE_TAG_RULE_INPUT_MAX} characters.`),
    skip: z.boolean().default(false),
    targetTags: taxonomyListSchema,
  })
  .transform((rule) => ({
    ...rule,
    // "Do not add" wins: a skipped tag maps to nothing, so stale targets aren't kept.
    targetTags: rule.skip ? [] : uniqueIgnoringCase(rule.targetTags),
  }))
  .refine((rule) => rule.skip || rule.targetTags.length > 0, {
    message: "Pick at least one tag to add instead, or tick Do not add.",
    path: ["targetTags"],
  });
export type SaveIntakeTagRuleInput = z.input<typeof saveIntakeTagRuleSchema>;
/** What the repository persists, after defaults. */
export type IntakeTagRuleWriteData = z.output<typeof saveIntakeTagRuleSchema>;

export function listIntakeTagRules(repo: VideoLibraryRepository): IntakeTagRule[] {
  return repo.listIntakeTagRules();
}

/** Creates or edits a rule. Input tags are unique, case-insensitively. */
export function saveIntakeTagRule(repo: VideoLibraryRepository, input: SaveIntakeTagRuleInput): IntakeTagRule {
  const parsed = saveIntakeTagRuleSchema.parse(input);
  const clash = repo.getIntakeTagRuleByInput(parsed.inputTag);
  if (clash && clash.id !== parsed.id) throw new Error(`There is already a rule for "${clash.inputTag}".`);
  if (parsed.id !== undefined && !repo.getIntakeTagRuleById(parsed.id)) {
    throw new Error(`Rule ${parsed.id} no longer exists.`);
  }
  return repo.saveIntakeTagRule(parsed);
}

/** Deletes a rule. Videos already filed keep the tags they were given. */
export function deleteIntakeTagRule(repo: VideoLibraryRepository, id: number): void {
  if (!Number.isInteger(id) || id <= 0) throw new Error(`A rule id must be a positive whole number, got ${id}.`);
  repo.deleteIntakeTagRule(id);
}

/**
 * Rewrites parsed tags through the rules: mapped, dropped, or passed through. The
 * result keeps first-seen order and holds each tag once, case-insensitively, so two
 * genres mapping to the same tag don't add it twice.
 */
export function applyIntakeTagRules(tags: readonly string[], rules: readonly IntakeTagRule[]): string[] {
  const byInput = new Map(rules.map((rule) => [rule.inputTag.toLowerCase(), rule]));
  const result = tags.flatMap((tag) => {
    const rule = byInput.get(tag.trim().toLowerCase());
    if (!rule) return [tag];
    return rule.skip ? [] : rule.targetTags;
  });
  return uniqueIgnoringCase(result);
}

function uniqueIgnoringCase(names: readonly string[]): string[] {
  const seen = new Set<string>();
  return names.filter((name) => {
    const key = name.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
