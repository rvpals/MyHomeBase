"use client";

// Video Library → Meta Data → Intake Tag parsing (migration 0215). The rules that
// rewrite the tags intake parses out of a metadata folder's .nfo genres, before they
// prefill File a video: AAA → BBB, AAA → BBB + CCC, or, with Do not add, AAA dropped.
// The rules themselves run in lib (`applyIntakeTagRules`); this only lists and edits them.
//
// Each rule is a row: edit and delete on the left, as Prefill Tags & Category Combo lays
// them, then the input tag and what it becomes. Edit opens the editor under its row;
// adding is the always-open card below the list.
//
// Narrow: rows wrap, so the target chips drop under the input tag; the editor's two
// fields stack to one column below `sm`.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/button";
import { CollapsibleCard } from "@/components/collapsible-card";
import { TaxonomyChip } from "@/components/taxonomy-icon";
import { TokenPicker } from "@/components/token-picker";
import { TreeIcon } from "@/components/tree-icons";
import type { IntakeTagRule } from "@/lib/video-library/intake-tag-rules";
import { deleteIntakeTagRuleAction, saveIntakeTagRuleAction } from "./video-library-actions";

const INPUT_CLASS =
  "w-full rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";
const ROW_EDIT_CLASS =
  "rounded-md p-1 text-brass-dark transition-colors hover:bg-brass-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";
const ROW_DELETE_CLASS =
  "rounded-md p-1 text-red-400 transition-colors hover:bg-red-400/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500";

/** The datalist the input-tag field suggests from: the library's tags. */
const INPUT_TAG_LIST_ID = "video-library-intake-tag-rule-inputs";

export function VideoLibraryIntakeTagRulesCard({
  rules,
  tagOptions,
}: {
  rules: IntakeTagRule[];
  /** Every tag in the library: suggestions for both fields. */
  tagOptions: string[];
}) {
  const router = useRouter();
  const [editingId, setEditingId] = useState<number | undefined>(undefined);
  const [busyId, setBusyId] = useState<number | undefined>(undefined);
  const [error, setError] = useState<string | undefined>(undefined);

  async function handleDelete(rule: IntakeTagRule) {
    if (!window.confirm(`Delete the rule for "${rule.inputTag}"? Videos already filed keep their tags.`)) return;
    setBusyId(rule.id);
    setError(undefined);
    try {
      const result = await deleteIntakeTagRuleAction(rule.id);
      if (!result.ok) setError(result.error);
      else {
        if (editingId === rule.id) setEditingId(undefined);
        router.refresh();
      }
    } finally {
      setBusyId(undefined);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-muted">
        When intake reads a metadata folder, each <strong>genre</strong> in its .nfo becomes a tag on the File a video
        form. A rule here rewrites one of those tags before the form opens: map it to one or more other tags, or tick{" "}
        <strong>Do not add</strong> to drop it. The Tags field shows the result, so you can still change it before
        saving. A tag with no rule is kept as it is. Matching ignores case. Tags you type, or add from a template or
        combo, are never rewritten, and the description&rsquo;s <code>Genre =</code> line keeps the original genres.
      </p>

      <datalist id={INPUT_TAG_LIST_ID}>
        {tagOptions.map((tag) => (
          <option key={tag} value={tag} />
        ))}
      </datalist>

      {error && <p className="text-sm text-red-400">{error}</p>}

      {rules.length === 0 ? (
        <p className="text-sm text-muted">No rules yet.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {rules.map((rule) => (
            <li key={rule.id} className="flex flex-col gap-3 rounded-lg border border-line p-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setEditingId(editingId === rule.id ? undefined : rule.id)}
                    aria-label={`Edit the rule for "${rule.inputTag}"`}
                    title="Edit"
                    className={ROW_EDIT_CLASS}
                  >
                    <TreeIcon name="pencil" className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(rule)}
                    disabled={busyId === rule.id}
                    aria-label={`Delete the rule for "${rule.inputTag}"`}
                    title="Delete"
                    className={ROW_DELETE_CLASS}
                  >
                    <TreeIcon name="trash" className="h-4 w-4" />
                  </button>
                </span>
                <span className="font-medium text-ink">{rule.inputTag}</span>
                <span aria-hidden className="text-muted">
                  →
                </span>
                {rule.skip ? (
                  <span className="text-sm italic text-muted">Do not add</span>
                ) : (
                  <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                    {rule.targetTags.map((tag) => (
                      <TaxonomyChip key={tag} kind="tag" name={tag} />
                    ))}
                  </span>
                )}
              </div>
              {editingId === rule.id && (
                <RuleEditor
                  key={rule.id}
                  rule={rule}
                  tagOptions={tagOptions}
                  onDone={() => setEditingId(undefined)}
                  onCancel={() => setEditingId(undefined)}
                />
              )}
            </li>
          ))}
        </ul>
      )}

      <CollapsibleCard title="Add a rule" defaultOpen>
        <RuleEditor tagOptions={tagOptions} onDone={() => undefined} />
      </CollapsibleCard>
    </div>
  );
}

function RuleEditor({
  rule,
  tagOptions,
  onDone,
  onCancel,
}: {
  /** The rule being edited, or undefined when adding one. */
  rule?: IntakeTagRule;
  tagOptions: string[];
  onDone: () => void;
  /** Omitted on the always-open "Add a rule" card. */
  onCancel?: () => void;
}) {
  const router = useRouter();
  const [inputTag, setInputTag] = useState(rule?.inputTag ?? "");
  const [skip, setSkip] = useState(rule?.skip ?? false);
  const [targetTags, setTargetTags] = useState<string[]>(rule?.targetTags ?? []);
  const [error, setError] = useState<string | undefined>(undefined);
  const [isBusy, setIsBusy] = useState(false);

  // The same rule lib enforces, so Save is never a round trip to a refusal.
  const canSave = inputTag.trim() !== "" && (skip || targetTags.length > 0);

  async function handleSave() {
    setIsBusy(true);
    setError(undefined);
    try {
      const result = await saveIntakeTagRuleAction({ id: rule?.id, inputTag, skip, targetTags });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      // Adding leaves the card empty for the next rule; editing closes the panel.
      if (!rule) {
        setInputTag("");
        setSkip(false);
        setTargetTags([]);
      }
      onDone();
      router.refresh();
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {error && <p className="text-sm text-red-400">{error}</p>}

      {/* One column on a phone, two from `sm` up. */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-ink">Input tag</span>
            <input
              type="text"
              value={inputTag}
              onChange={(event) => setInputTag(event.target.value)}
              list={INPUT_TAG_LIST_ID}
              placeholder="As intake reads it, e.g. Sci-Fi"
              className={INPUT_CLASS}
            />
          </label>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={skip} onChange={(event) => setSkip(event.target.checked)} />
            Do not add
          </label>
        </div>
        {skip ? (
          <p className="self-center text-sm text-muted">
            Intake drops this tag: it won&rsquo;t be added to the video.
          </p>
        ) : (
          <TokenPicker
            label="Add as"
            kind="tag"
            value={targetTags}
            onChange={setTargetTags}
            options={tagOptions}
            allowCreate
            createPlaceholder="Filter or add a tag…"
            hint="One or more. A new tag is created when the video is saved."
          />
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button onClick={handleSave} disabled={isBusy || !canSave}>
          {isBusy ? "Saving…" : rule ? "Save the rule" : "Add the rule"}
        </Button>
        {onCancel && (
          <Button variant="secondary" onClick={onCancel} disabled={isBusy}>
            Cancel
          </Button>
        )}
      </div>
    </div>
  );
}
