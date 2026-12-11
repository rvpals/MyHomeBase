"use client";

// Video Library → Library Entries → the filter builder: a dialog of groups, each a list
// of `FilterCriteriaRow`s joined by AND or OR, plus a name, category and description
// for saving. Journal's builder, for videos (journal-filter-builder.tsx).
//
// Three ways out:
//   - Apply: show the list through this filter now, unsaved. The caller puts it in the
//     URL as `?filter=` text.
//   - Save (or Save as new when editing): store it, then the caller opens `?saved=<id>`.
//   - Cancel.
//
// Each row keeps its boxes as raw text. The library converts them at Apply/Save
// (`videoFilterConditionFromInputs`), so typing "Drama, " isn't trimmed mid-keystroke.
//
// Narrow: `FilterCriteriaRow` stacks its four cells below 1024px, and the group header
// and footer wrap. Nothing here reads the viewport.

import { useState, useTransition } from "react";
import { Button } from "@/components/button";
import {
  FilterCriteriaRow,
  type FilterCriteriaColumnOption,
  type FilterCriteriaOperatorOption,
} from "@/components/filter-criteria-row";
import { Modal } from "@/components/modal";
import { notifyResult } from "@/components/toast-notify";
// Pure leaves, not the barrel: the barrel re-exports the server-only repository.
import {
  VIDEO_FILTER_FIELDS,
  VIDEO_FILTER_FIELD_LABELS,
  VIDEO_FILTER_OPERATORS_BY_FIELD,
  describeVideoFilter,
  videoFilterConditionFromInputs,
  videoFilterFieldKind,
  videoFilterInputsFromCondition,
  videoFilterOperatorArity,
  videoFilterOperatorForField,
  videoFilterOperatorLabel,
  type VideoEntryFilter,
  type VideoFilterField,
  type VideoFilterJoin,
  type VideoFilterOperator,
} from "@/lib/video-library/entry-filter";
import { SAVED_VIDEO_FILTER_NAME_MAX, type SavedVideoFilter } from "@/lib/video-library/saved-filters";
import { saveVideoFilterAction } from "./video-library-actions";

const INPUT_CLASS =
  "w-full rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";

interface RowState {
  key: number;
  field: VideoFilterField;
  operator: VideoFilterOperator;
  inputs: string[];
}

interface GroupState {
  key: number;
  join: VideoFilterJoin;
  rows: RowState[];
}

let nextKey = 1;
const newKey = () => nextKey++;

function newRow(): RowState {
  return { key: newKey(), field: "title", operator: "contains", inputs: [""] };
}

function toGroups(filter: VideoEntryFilter): GroupState[] {
  const groups = filter.groups.map((group) => ({
    key: newKey(),
    join: group.join,
    rows: group.conditions.map((condition) => ({
      key: newKey(),
      field: condition.field,
      operator: condition.operator,
      // A boolean keeps its yes/no in the one box; its operator options carry it on screen.
      inputs: videoFilterFieldKind(condition.field) === "boolean" ? [condition.value === "false" ? "false" : "true"] : videoFilterInputsFromCondition(condition),
    })),
  }));
  return groups.length > 0 ? groups : [{ key: newKey(), join: "AND", rows: [newRow()] }];
}

function toFilter(join: VideoFilterJoin, groups: GroupState[]): VideoEntryFilter {
  return {
    join,
    groups: groups.map((group) => ({
      join: group.join,
      conditions: group.rows.map((row) => videoFilterConditionFromInputs(row.field, row.operator, row.inputs)),
    })),
  };
}

const COLUMN_OPTIONS: FilterCriteriaColumnOption[] = VIDEO_FILTER_FIELDS.map((field) => ({
  value: field,
  label: VIDEO_FILTER_FIELD_LABELS[field],
}));

/** A boolean's two "operators" are really is-yes / is-no, so the row needs no value box. */
const BOOLEAN_OPTIONS: FilterCriteriaOperatorOption[] = [
  { value: "is:true", label: "is yes", arity: "none" },
  { value: "is:false", label: "is no", arity: "none" },
];

function operatorOptions(field: VideoFilterField): FilterCriteriaOperatorOption[] {
  if (videoFilterFieldKind(field) === "boolean") return BOOLEAN_OPTIONS;
  return VIDEO_FILTER_OPERATORS_BY_FIELD[field].map((operator) => ({
    value: operator,
    label: videoFilterOperatorLabel(field, operator),
    arity: videoFilterOperatorArity(operator),
  }));
}

function listHint(field: VideoFilterField): string {
  if (field === "language") return "japanese, chinese, english";
  return "Comma-separated, e.g. Drama, Comedy";
}

export function VideoLibraryFilterBuilder({
  initialFilter,
  editing,
  categories,
  onClose,
  onApply,
  onSaved,
}: {
  /** Where the builder opens: the saved filter's tree, the applied `?filter=`, or empty. */
  initialFilter: VideoEntryFilter;
  /** The saved filter being edited, if any. Absent: Save creates a new one. */
  editing?: SavedVideoFilter;
  /** Categories already in use, offered while typing one. */
  categories: string[];
  onClose: () => void;
  /** Show this filter now, unsaved. */
  onApply: (filter: VideoEntryFilter) => void;
  /** A filter was saved; open it. */
  onSaved: (id: number) => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState(editing?.name ?? "");
  const [category, setCategory] = useState(editing?.category ?? "");
  const [description, setDescription] = useState(editing?.description ?? "");
  const [join, setJoin] = useState<VideoFilterJoin>(initialFilter.join);
  const [groups, setGroups] = useState<GroupState[]>(() => toGroups(initialFilter));
  const [error, setError] = useState<string>();

  const filter = toFilter(join, groups);

  function updateGroup(groupKey: number, change: (group: GroupState) => GroupState) {
    setGroups((current) => current.map((group) => (group.key === groupKey ? change(group) : group)));
  }

  function updateRow(groupKey: number, rowKey: number, change: (row: RowState) => RowState) {
    updateGroup(groupKey, (group) => ({ ...group, rows: group.rows.map((row) => (row.key === rowKey ? change(row) : row)) }));
  }

  function changeField(row: RowState, value: string): RowState {
    const field = (VIDEO_FILTER_FIELDS as readonly string[]).includes(value) ? (value as VideoFilterField) : "title";
    if (videoFilterFieldKind(field) === "boolean") return { ...row, field, operator: "is", inputs: ["true"] };
    // Leaving a boolean, its "true" must not become the new field's value.
    const inputs = videoFilterFieldKind(row.field) === "boolean" ? [""] : row.inputs;
    return { ...row, field, operator: videoFilterOperatorForField(field, row.operator), inputs };
  }

  function changeOperator(row: RowState, value: string): RowState {
    if (value.startsWith("is:")) return { ...row, operator: "is", inputs: [value.slice(3)] };
    return { ...row, operator: value as VideoFilterOperator };
  }

  function removeRow(groupKey: number, rowKey: number) {
    setGroups((current) =>
      current
        .map((group) => (group.key === groupKey ? { ...group, rows: group.rows.filter((row) => row.key !== rowKey) } : group))
        // A group left with no rows goes too, unless it is the last one.
        .filter((group, _, all) => group.rows.length > 0 || all.length === 1),
    );
  }

  function save(asNew: boolean) {
    setError(undefined);
    startTransition(async () => {
      const result = await saveVideoFilterAction({
        id: asNew ? undefined : editing?.id,
        name,
        category,
        description,
        filter,
      });
      notifyResult(result, "Filter saved", "save the filter");
      if (!result.ok || result.id === undefined) {
        setError(result.error ?? "Could not save that filter.");
        return;
      }
      onSaved(result.id);
    });
  }

  return (
    <Modal
      title={editing ? `Edit filter: ${editing.name}` : "New filter"}
      size="lg"
      onClose={() => {
        if (!isPending) onClose();
      }}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" disabled={isPending} onClick={onClose}>
            Cancel
          </Button>
          <Button variant="secondary" disabled={isPending} onClick={() => onApply(filter)}>
            Apply without saving
          </Button>
          {editing && (
            <Button variant="secondary" disabled={isPending || name.trim() === ""} onClick={() => save(true)}>
              Save as new
            </Button>
          )}
          <Button variant="primary" disabled={isPending || name.trim() === ""} onClick={() => save(false)}>
            {isPending ? "Saving…" : "Save"}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4 text-sm">
        <div className="grid grid-cols-2 gap-3 max-lg:grid-cols-1">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium uppercase tracking-wide text-muted">Name (to save)</span>
            <input
              className={INPUT_CLASS}
              value={name}
              maxLength={SAVED_VIDEO_FILTER_NAME_MAX}
              placeholder="e.g. VR dramas"
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium uppercase tracking-wide text-muted">Category</span>
            <input
              className={INPUT_CLASS}
              value={category}
              list="video-filter-categories"
              placeholder="Optional, to group filters"
              onChange={(event) => setCategory(event.target.value)}
            />
            <datalist id="video-filter-categories">
              {categories.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
          </label>
        </div>
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium uppercase tracking-wide text-muted">Description</span>
          <input
            className={INPUT_CLASS}
            value={description}
            placeholder="Optional: what the filter is for"
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>

        {groups.length > 1 && (
          <label className="flex items-center gap-2">
            <span className="text-ink">Show videos matching</span>
            <select className={`${INPUT_CLASS} w-auto`} value={join} onChange={(event) => setJoin(event.target.value as VideoFilterJoin)}>
              <option value="AND">every group</option>
              <option value="OR">any group</option>
            </select>
          </label>
        )}

        {groups.map((group, groupIndex) => (
          <fieldset key={group.key} className="flex flex-col gap-2 rounded-lg border border-line p-3">
            <legend className="px-1 text-xs font-medium uppercase tracking-wide text-muted">Group {groupIndex + 1}</legend>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2">
                <span className="text-ink">Match</span>
                <select
                  className={`${INPUT_CLASS} w-auto`}
                  value={group.join}
                  onChange={(event) => updateGroup(group.key, (current) => ({ ...current, join: event.target.value as VideoFilterJoin }))}
                >
                  <option value="AND">all of these</option>
                  <option value="OR">any of these</option>
                </select>
              </label>
              {groups.length > 1 && (
                <Button size="sm" variant="secondary" onClick={() => setGroups((current) => current.filter((item) => item.key !== group.key))}>
                  Remove group
                </Button>
              )}
            </div>

            {group.rows.map((row) => (
              <FilterCriteriaRow
                key={row.key}
                columns={COLUMN_OPTIONS}
                operators={operatorOptions(row.field)}
                column={row.field}
                operator={row.operator === "is" ? `is:${row.inputs[0] === "false" ? "false" : "true"}` : row.operator}
                values={row.inputs}
                listHint={listHint(row.field)}
                disabled={isPending}
                onColumnChange={(value) => updateRow(group.key, row.key, (current) => changeField(current, value))}
                onOperatorChange={(value) => updateRow(group.key, row.key, (current) => changeOperator(current, value))}
                onValuesChange={(inputs) => updateRow(group.key, row.key, (current) => ({ ...current, inputs }))}
                onRemove={() => removeRow(group.key, row.key)}
              />
            ))}

            <div>
              <Button size="sm" variant="secondary" onClick={() => updateGroup(group.key, (current) => ({ ...current, rows: [...current.rows, newRow()] }))}>
                + Condition
              </Button>
            </div>
          </fieldset>
        ))}

        <div>
          <Button size="sm" variant="secondary" onClick={() => setGroups((current) => [...current, { key: newKey(), join: "AND", rows: [newRow()] }])}>
            + Group
          </Button>
        </div>

        <div className="rounded-md border border-line bg-paper px-3 py-2">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Reads as</p>
          <p className="text-ink">{describeVideoFilter(filter)}</p>
          <p className="mt-1 text-xs text-muted">Length is in minutes; dates are written 2026-01-31. Half-filled rows are ignored.</p>
        </div>

        {error && (
          <p role="alert" className="rounded-md border border-line bg-paper px-3 py-2 text-ink">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
