"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { DataGrid, type DataGridColumn } from "@/components/data-grid";
import { Modal } from "@/components/modal";
import { StarRating } from "@/components/star-rating";
import { notifyResult } from "@/components/toast-notify";
import { TokenPicker } from "@/components/token-picker";
// Pure leaves, not the barrel.
import {
  VIDEO_PREFILL_FIELDS,
  VIDEO_PREFILL_FIELD_INFO,
  describeVideoPrefillFields,
  splitPrefillList,
  type VideoPrefillField,
  type VideoPrefillTemplate,
} from "@/lib/video-library/prefill";
import { VIDEO_LANGUAGES, VIDEO_LANGUAGE_LABELS } from "@/lib/video-library/schema";
import { PAGE_CONTAINER } from "../../page-container";
import { deleteTemplateAction, saveTemplateAction, setTemplateEnabledAction } from "./video-library-actions";

// Video Library → Manage → Custom View (was "Prefill Templates"): named sets of field values the File a video form
// can start from. The list, plus an editor dialog where each of the eight fields is
// either left out of the template or given a value. Narrow: the list's compact layout,
// and the dialog's fields stack.

const INPUT_CLASS =
  "rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";
const LABEL_CLASS = "text-xs font-medium uppercase tracking-wide text-muted";

/** The dialog's working copy: every field present, with whether the template holds it. */
interface Draft {
  id?: number;
  name: string;
  description: string;
  isEnabled: boolean;
  included: Record<VideoPrefillField, boolean>;
  values: Record<VideoPrefillField, string>;
}

const DEFAULT_VALUES: Record<VideoPrefillField, string> = {
  description: "",
  categories: "",
  tags: "",
  language: "japanese",
  isVr: "yes",
  hasCaptions: "yes",
  personalRating: "3",
  personalNote: "",
};

function draftFrom(template?: VideoPrefillTemplate): Draft {
  const included = Object.fromEntries(VIDEO_PREFILL_FIELDS.map((field) => [field, false])) as Record<VideoPrefillField, boolean>;
  const values = { ...DEFAULT_VALUES };
  for (const entry of template?.fields ?? []) {
    included[entry.field] = true;
    values[entry.field] = entry.value;
  }
  return {
    id: template?.id,
    name: template?.name ?? "",
    description: template?.description ?? "",
    isEnabled: template?.isEnabled ?? true,
    included,
    values,
  };
}

export function VideoLibraryTemplatesView({
  templates,
  categoryNames,
  tagNames,
}: {
  templates: VideoPrefillTemplate[];
  categoryNames: string[];
  tagNames: string[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [draft, setDraft] = useState<Draft>();
  const [error, setError] = useState<string>();

  function run(work: () => Promise<{ ok: boolean; error?: string }>, success: string, failure: string, after?: () => void) {
    setError(undefined);
    startTransition(async () => {
      const result = await work();
      notifyResult(result, success, failure);
      if (!result.ok) {
        setError(result.error ?? `Could not ${failure}.`);
        return;
      }
      after?.();
      router.refresh();
    });
  }

  function save() {
    if (!draft) return;
    const fields = VIDEO_PREFILL_FIELDS.filter((field) => draft.included[field]).map((field) => ({
      field,
      value: draft.values[field],
    }));
    run(
      () =>
        saveTemplateAction({
          id: draft.id,
          name: draft.name,
          description: draft.description,
          isEnabled: draft.isEnabled,
          fields,
        }),
      "Custom view saved",
      "save the custom view",
      () => setDraft(undefined),
    );
  }

  const columns: DataGridColumn<VideoPrefillTemplate>[] = [
    {
      key: "name",
      compact: "title",
      header: "Custom view",
      value: (row) => row.name,
      searchValue: (row) => row.description,
      render: (row) => (
        <div className="flex flex-col">
          <span className={row.isEnabled ? "text-ink" : "text-muted line-through"}>{row.name}</span>
          {row.description !== "" && <span className="text-xs text-muted">{row.description}</span>}
        </div>
      ),
    },
    {
      key: "fields",
      compact: "meta",
      header: "Fills in",
      value: (row) => describeVideoPrefillFields(row.fields),
      render: (row) => <span className="text-xs text-muted">{describeVideoPrefillFields(row.fields)}</span>,
    },
    {
      key: "actions",
      compact: "detail",
      header: "",
      excludeFromRecordView: true,
      value: () => "",
      render: (row) => (
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" variant="secondary" disabled={isPending} onClick={() => setDraft(draftFrom(row))}>
            Edit
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={isPending}
            onClick={() =>
              run(
                () => setTemplateEnabledAction(row.id, !row.isEnabled),
                row.isEnabled ? "Custom view disabled" : "Custom view enabled",
                "change the custom view",
              )
            }
          >
            {row.isEnabled ? "Disable" : "Enable"}
          </Button>
          <Button
            size="sm"
            variant="danger"
            disabled={isPending}
            onClick={() => {
              if (window.confirm(`Delete the custom view “${row.name}”? Videos filed from it are not changed.`)) {
                run(() => deleteTemplateAction(row.id), "Custom view deleted", "delete the custom view");
              }
            }}
          >
            Delete
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className={PAGE_CONTAINER}>
      <div className="flex flex-col gap-4">
        <div className="flex justify-end">
          <Button variant="primary" onClick={() => setDraft(draftFrom())}>
            New custom view
          </Button>
        </div>
        {error && !draft && (
          <p role="alert" className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
            {error}
          </p>
        )}
        <DataGrid
          compactLayout="list"
          columns={columns}
          rows={templates}
          getRowKey={(row) => row.id}
          storageKey="video-library-templates"
          emptyMessage="No custom views yet. A custom view saves retyping the same language, flags and tags for a series."
          exportFileName="video-templates"
        />
      </div>

      {draft && (
        <Modal
          title={draft.id === undefined ? "New custom view" : `Edit “${draft.name}”`}
          onClose={() => {
            if (!isPending) setDraft(undefined);
          }}
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="secondary" disabled={isPending} onClick={() => setDraft(undefined)}>
                Cancel
              </Button>
              <Button variant="primary" disabled={isPending || draft.name.trim() === ""} onClick={save}>
                {isPending ? "Saving…" : "Save custom view"}
              </Button>
            </div>
          }
        >
          <div className="flex flex-col gap-3">
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLASS}>Name</span>
              <input className={INPUT_CLASS} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
            </label>
            <label className="flex flex-col gap-1">
              <span className={LABEL_CLASS}>Note (optional)</span>
              <input
                className={INPUT_CLASS}
                value={draft.description}
                onChange={(event) => setDraft({ ...draft, description: event.target.value })}
              />
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={draft.isEnabled}
                onChange={(event) => setDraft({ ...draft, isEnabled: event.target.checked })}
                className="size-4 accent-[var(--brass)]"
              />
              <span className="text-sm text-ink">Offered on the File a video form</span>
            </label>

            <p className="text-xs text-muted">
              Tick the fields this custom view fills. Text and lists only fill when empty on the form; language and the two
              flags are set.
            </p>

            {VIDEO_PREFILL_FIELDS.map((field) => (
              <FieldEditor
                key={field}
                field={field}
                included={draft.included[field]}
                value={draft.values[field]}
                suggestions={field === "categories" ? categoryNames : field === "tags" ? tagNames : []}
                onIncludedChange={(included) => setDraft({ ...draft, included: { ...draft.included, [field]: included } })}
                onValueChange={(value) => setDraft({ ...draft, values: { ...draft.values, [field]: value } })}
              />
            ))}

            {error && (
              <p role="alert" className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
                {error}
              </p>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}

/** One field: whether the template holds it, and its value in the right control. */
function FieldEditor({
  field,
  included,
  value,
  suggestions,
  onIncludedChange,
  onValueChange,
}: {
  field: VideoPrefillField;
  included: boolean;
  value: string;
  suggestions: string[];
  onIncludedChange: (included: boolean) => void;
  onValueChange: (value: string) => void;
}) {
  const info = VIDEO_PREFILL_FIELD_INFO[field];
  return (
    <div className="flex flex-col gap-1.5 rounded-md border border-line px-3 py-2">
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={included}
          onChange={(event) => onIncludedChange(event.target.checked)}
          className="size-4 accent-[var(--brass)]"
        />
        <span className="text-sm text-ink">{info.label}</span>
        <span className="text-xs text-muted">— {info.hint}</span>
      </label>
      {included && info.kind === "multiline" && (
        <textarea className={`${INPUT_CLASS} min-h-20`} value={value} onChange={(event) => onValueChange(event.target.value)} />
      )}
      {included && info.kind === "list" && (
        <TokenPicker
          label={info.label}
          kind={field === "categories" ? "category" : "tag"}
          value={splitPrefillList(value)}
          onChange={(names) => onValueChange(names.join(", "))}
          options={suggestions}
          allowCreate
          createPlaceholder={`Filter or add ${info.label.toLowerCase()}…`}
        />
      )}
      {included && info.kind === "language" && (
        <select className={INPUT_CLASS} value={value} onChange={(event) => onValueChange(event.target.value)}>
          {VIDEO_LANGUAGES.map((option) => (
            <option key={option} value={option}>
              {VIDEO_LANGUAGE_LABELS[option]}
            </option>
          ))}
        </select>
      )}
      {included && info.kind === "yesno" && (
        <select className={INPUT_CLASS} value={value} onChange={(event) => onValueChange(event.target.value)}>
          <option value="yes">Yes</option>
          <option value="no">No</option>
        </select>
      )}
      {included && info.kind === "rating" && (
        <StarRating
          value={Number(value) || 0}
          // A template's rating is 1–5: clicking the current star keeps it rather than clearing.
          onChange={(stars) => {
            if (stars > 0) onValueChange(String(stars));
          }}
          label={info.label}
        />
      )}
    </div>
  );
}
