"use client";

// TaxonomyComboManager — the "Prefill Tags & Category Combo" tab of a module's Meta Data
// screen: the combo groups (each with an optional uploaded icon), the saved combos
// sectioned by group, an editor for one, and an always-open "Add New Combo" card.
//
// Pure presentation: every write goes through the `actions` the module passes in — its
// own server actions, which authorise against its own slug — and the page refreshes
// after each. What a valid combo or group is lives in the module's use-cases; the
// sectioning and the one-line summary are `@/lib/shared/taxonomy-combos`.
//
// Narrow: every two-column grid drops to one below `sm`, and the icon tile stacks above
// its dropzone.
//
// Used by My Journal, the Video Library and the Document Library. Registered in
// components.md.

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { CollapsibleCard } from "@/components/collapsible-card";
import { ComboGroupTile } from "@/components/combo-group-tile";
import { FileDropzone } from "@/components/file-dropzone";
import { TokenPicker } from "@/components/token-picker";
import { TreeIcon } from "@/components/tree-icons";
import { IMAGE_UPLOAD_MIME_TYPES } from "@/lib/shared/image-upload";
import {
  MAX_COMBO_GROUP_ICON_BYTES,
  UNGROUPED_COMBO_LABEL,
  describeTaxonomyCombo,
  groupTaxonomyCombos,
  type SaveTaxonomyComboInput,
  type TaxonomyCombo,
  type TaxonomyComboGroup,
  type TaxonomyComboGroupRef,
} from "@/lib/shared/taxonomy-combos";

/** What every action hands back. `error` is a sentence to show. */
export interface ComboActionResult {
  ok: boolean;
  error?: string;
}

/** A group save also returns the group, whose id the icon upload needs. */
export interface ComboGroupSaveResult extends ComboActionResult {
  group?: { id: number };
}

/** The module's server actions. Each must authorise on its first line. */
export interface TaxonomyComboManagerActions {
  saveCombo: (input: SaveTaxonomyComboInput) => Promise<ComboActionResult>;
  deleteCombo: (id: number) => Promise<ComboActionResult>;
  saveGroup: (input: { id?: number; name: string; description: string }) => Promise<ComboGroupSaveResult>;
  /** Deletes the group; its combos move to Ungrouped. */
  deleteGroup: (id: number) => Promise<ComboActionResult>;
  saveGroupIcon: (id: number, mimeType: string, base64Data: string) => Promise<ComboActionResult>;
  clearGroupIcon: (id: number) => Promise<ComboActionResult>;
}

export interface TaxonomyComboManagerProps {
  combos: TaxonomyCombo[];
  /** Every group, empty ones included. */
  groups: TaxonomyComboGroup[];
  /** The module's category and tag names, for the two chip pickers. */
  categoryOptions: string[];
  tagOptions: string[];
  actions: TaxonomyComboManagerActions;
  /** Where a group's icon is served from, or undefined when it has none. */
  groupIconUrl: (group: TaxonomyComboGroupRef) => string | undefined;
  /** What a record is called: "entry", "video", "document". */
  recordNoun: string;
  /** Placeholder examples, in the module's own vocabulary. */
  examples: { group: string; combo: string };
  /** Anything module-specific to add to the opening paragraph. */
  introNote?: ReactNode;
  className?: string;
}

const INPUT_CLASS =
  "w-full rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";
const ROW_EDIT_CLASS =
  "rounded-md p-1 text-brass-dark transition-colors hover:bg-brass-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";
const ROW_DELETE_CLASS =
  "rounded-md p-1 text-red-400 transition-colors hover:bg-red-400/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500";

/** Reads a File as bare base64 (no data-URL prefix), which the icon action wants. */
function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      resolve(result.slice(result.indexOf(",") + 1));
    };
    reader.onerror = () => reject(reader.error ?? new Error("Failed to read the image."));
    reader.readAsDataURL(file);
  });
}

// --- The group editor --------------------------------------------------------

/**
 * Builds or edits one group. The icon is held until Save, because it is keyed by the
 * group's id and a new group has none until the save returns one.
 */
function GroupEditor({
  group,
  actions,
  groupIconUrl,
  example,
  onDone,
  onCancel,
}: {
  group?: TaxonomyComboGroup;
  actions: TaxonomyComboManagerActions;
  groupIconUrl: TaxonomyComboManagerProps["groupIconUrl"];
  example: string;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(group?.name ?? "");
  const [description, setDescription] = useState(group?.description ?? "");
  const [iconFile, setIconFile] = useState<File | undefined>(undefined);
  const [iconPreviewUrl, setIconPreviewUrl] = useState<string | undefined>(undefined);
  const [iconCleared, setIconCleared] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const [isBusy, setIsBusy] = useState(false);

  // Object URLs leak per file chosen unless revoked.
  useEffect(() => {
    if (!iconPreviewUrl) return;
    return () => URL.revokeObjectURL(iconPreviewUrl);
  }, [iconPreviewUrl]);

  const storedIconUrl = group ? groupIconUrl(group) : undefined;
  const hasShownIcon = Boolean(iconPreviewUrl ?? (iconCleared ? undefined : storedIconUrl));
  // Once cleared, the tile previews a nameless stand-in so the stored artwork goes at once.
  const tileGroup = group && !iconCleared ? group : { id: 0, name: name || "?", updatedAt: "" };

  function handleIconFile(file: File) {
    setError(undefined);
    if (file.size > MAX_COMBO_GROUP_ICON_BYTES) {
      setError(`"${file.name}" is too large — keep it under ${Math.round(MAX_COMBO_GROUP_ICON_BYTES / 1024)} KB.`);
      return;
    }
    setIconFile(file);
    setIconPreviewUrl(URL.createObjectURL(file));
    setIconCleared(false);
  }

  async function handleRemoveIcon() {
    if (!group) return;
    setError(undefined);
    setIsBusy(true);
    try {
      const result = await actions.clearGroupIcon(group.id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setIconFile(undefined);
      setIconPreviewUrl(undefined);
      setIconCleared(true);
      router.refresh();
    } finally {
      setIsBusy(false);
    }
  }

  async function handleSave() {
    setIsBusy(true);
    setError(undefined);
    try {
      const result = await actions.saveGroup({ id: group?.id, name, description });
      if (!result.ok || !result.group) {
        setError(result.error ?? "Could not save the group.");
        return;
      }
      if (iconFile) {
        const base64Data = await readFileAsBase64(iconFile);
        const iconResult = await actions.saveGroupIcon(result.group.id, iconFile.type, base64Data);
        if (!iconResult.ok) {
          setError(`The group was saved, but its icon was not: ${iconResult.error ?? "unknown error"}`);
          router.refresh();
          return;
        }
      }
      if (!group) {
        setName("");
        setDescription("");
        setIconFile(undefined);
        setIconPreviewUrl(undefined);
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

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-ink">Group name</span>
          <input
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={`e.g. ${example}`}
            className={INPUT_CLASS}
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-ink">Description</span>
          <input
            type="text"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="What belongs in it."
            className={INPUT_CLASS}
          />
        </label>
      </div>

      {/* Stacks on a phone: a 40px tile beside a dropzone needs more than 390px. */}
      <div className="text-sm">
        <span className="mb-1 block font-medium text-ink">Icon (optional)</span>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <ComboGroupTile
            group={tileGroup}
            iconUrl={group && !iconCleared ? storedIconUrl : undefined}
            pendingUrl={iconPreviewUrl}
          />
          <div className="min-w-0 flex-1">
            <FileDropzone
              accept={IMAGE_UPLOAD_MIME_TYPES.join(",")}
              disabled={isBusy}
              label={hasShownIcon ? "Drop a new icon here, or click to browse" : "Drop an icon here, or click to browse"}
              onFile={handleIconFile}
            />
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <span className="text-xs text-muted">
            {iconFile
              ? "Uploaded when you press Save."
              : "Shown on this group's tile in the combo picker. Without one, the tile shows the group's initial."}
          </span>
          {group && storedIconUrl && !iconCleared && (
            <button type="button" disabled={isBusy} onClick={handleRemoveIcon} className="text-xs text-muted hover:text-red-400">
              Remove icon
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button onClick={handleSave} disabled={isBusy || name.trim() === ""}>
          {isBusy ? "Saving…" : group ? "Save the group" : "Add the group"}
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

/** The Groups card: every group (empty ones too), with edit/delete, and an add form. */
function GroupsCard({
  groups,
  combos,
  actions,
  groupIconUrl,
  example,
}: {
  groups: TaxonomyComboGroup[];
  combos: TaxonomyCombo[];
  actions: TaxonomyComboManagerActions;
  groupIconUrl: TaxonomyComboManagerProps["groupIconUrl"];
  example: string;
}) {
  const router = useRouter();
  const [editingId, setEditingId] = useState<number | undefined>(undefined);
  const [isAdding, setIsAdding] = useState(false);
  const [busyId, setBusyId] = useState<number | undefined>(undefined);
  const [error, setError] = useState<string | undefined>(undefined);

  const countOf = (id: number) => combos.filter((combo) => combo.group?.id === id).length;

  async function handleDelete(group: TaxonomyComboGroup) {
    const count = countOf(group.id);
    const message =
      count === 0
        ? `Delete the group "${group.name}"?`
        : `Delete the group "${group.name}"? Its ${count} ${count === 1 ? "combo moves" : "combos move"} to ${UNGROUPED_COMBO_LABEL} — no combo is deleted.`;
    if (!window.confirm(message)) return;
    setBusyId(group.id);
    setError(undefined);
    try {
      const result = await actions.deleteGroup(group.id);
      if (!result.ok) setError(result.error);
      else {
        if (editingId === group.id) setEditingId(undefined);
        router.refresh();
      }
    } finally {
      setBusyId(undefined);
    }
  }

  return (
    <CollapsibleCard title="Groups" defaultOpen>
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted">
          A group gathers related combos — say, <strong>{example}</strong> — under one name and icon. The combo picker
          opens on the groups, then lists the combos in the one you pick. A combo doesn&rsquo;t need a group; those
          list under <strong>{UNGROUPED_COMBO_LABEL}</strong>.
        </p>

        {error && <p className="text-sm text-red-400">{error}</p>}

        {groups.length === 0 ? (
          <p className="text-sm text-muted">No groups yet.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {groups.map((group) => (
              <li key={group.id} className="flex flex-col gap-3 rounded-lg border border-line p-3">
                <div className="flex items-center gap-3">
                  <ComboGroupTile group={group} iconUrl={groupIconUrl(group)} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-ink">{group.name}</p>
                    <p className="text-xs text-muted">
                      {countOf(group.id)} {countOf(group.id) === 1 ? "combo" : "combos"}
                      {group.description !== "" && ` · ${group.description}`}
                    </p>
                  </div>
                  <span className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setEditingId(editingId === group.id ? undefined : group.id)}
                      aria-label={`Edit the group "${group.name}"`}
                      title="Edit"
                      className={ROW_EDIT_CLASS}
                    >
                      <TreeIcon name="pencil" className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(group)}
                      disabled={busyId === group.id}
                      aria-label={`Delete the group "${group.name}"`}
                      title="Delete"
                      className={ROW_DELETE_CLASS}
                    >
                      <TreeIcon name="trash" className="h-4 w-4" />
                    </button>
                  </span>
                </div>
                {editingId === group.id && (
                  <GroupEditor
                    key={group.id}
                    group={group}
                    actions={actions}
                    groupIconUrl={groupIconUrl}
                    example={example}
                    onDone={() => setEditingId(undefined)}
                    onCancel={() => setEditingId(undefined)}
                  />
                )}
              </li>
            ))}
          </ul>
        )}

        {isAdding ? (
          <div className="rounded-lg border border-dashed border-line p-3">
            <GroupEditor
              actions={actions}
              groupIconUrl={groupIconUrl}
              example={example}
              onDone={() => setIsAdding(false)}
              onCancel={() => setIsAdding(false)}
            />
          </div>
        ) : (
          <div>
            <Button size="sm" variant="secondary" onClick={() => setIsAdding(true)}>
              Add a group
            </Button>
          </div>
        )}
      </div>
    </CollapsibleCard>
  );
}

// --- The combo editor --------------------------------------------------------

function ComboEditor({
  combo,
  groups,
  categoryOptions,
  tagOptions,
  actions,
  recordNoun,
  example,
  onDone,
  onCancel,
}: {
  /** The combo being edited, or undefined when adding one. */
  combo?: TaxonomyCombo;
  groups: TaxonomyComboGroup[];
  categoryOptions: string[];
  tagOptions: string[];
  actions: TaxonomyComboManagerActions;
  recordNoun: string;
  example: string;
  onDone: () => void;
  /** Omitted on the always-open "Add New Combo" card. */
  onCancel?: () => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(combo?.name ?? "");
  const [description, setDescription] = useState(combo?.description ?? "");
  const [categories, setCategories] = useState<string[]>(combo?.categories ?? []);
  const [tags, setTags] = useState<string[]>(combo?.tags ?? []);
  // "" = Ungrouped; otherwise the group id as a string, for the <select>.
  const [groupValue, setGroupValue] = useState<string>(combo?.group ? String(combo.group.id) : "");
  const [error, setError] = useState<string | undefined>(undefined);
  const [isBusy, setIsBusy] = useState(false);

  async function handleSave() {
    setIsBusy(true);
    setError(undefined);
    try {
      const result = await actions.saveCombo({
        id: combo?.id,
        name,
        description,
        categories,
        tags,
        groupId: groupValue === "" ? null : Number(groupValue),
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      // Adding leaves the card ready for the next one (the group is kept on purpose, so
      // several combos in one group need no re-picking); editing closes the panel.
      if (!combo) {
        setName("");
        setDescription("");
        setCategories([]);
        setTags([]);
      }
      onDone();
      router.refresh();
    } finally {
      setIsBusy(false);
    }
  }

  const isEmpty = categories.length === 0 && tags.length === 0;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">
        Pick the categories and tags this combo should apply. Type a name that isn&rsquo;t in either list to add it —
        exactly as on the {recordNoun} form. A new name is registered when you first save a {recordNoun} carrying it,
        not when you save the combo.
      </p>

      {error && <p className="text-sm text-red-400">{error}</p>}

      {/* One column on a phone, two from `sm` up. */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TokenPicker
          label="Categories"
          value={categories}
          onChange={setCategories}
          options={categoryOptions}
          allowCreate
          createPlaceholder="Filter or add a category…"
        />
        <TokenPicker
          label="Tags"
          value={tags}
          onChange={setTags}
          options={tagOptions}
          allowCreate
          createPlaceholder="Filter or add a tag…"
        />
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-ink">Name</span>
          <input
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={`e.g. ${example}`}
            className={INPUT_CLASS}
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-ink">Description</span>
          <input
            type="text"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="When to reach for this one."
            className={INPUT_CLASS}
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-ink">Group</span>
          <select value={groupValue} onChange={(event) => setGroupValue(event.target.value)} className={INPUT_CLASS}>
            <option value="">{UNGROUPED_COMBO_LABEL}</option>
            {groups.map((group) => (
              <option key={group.id} value={String(group.id)}>
                {group.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {isEmpty && (
        <p className="text-xs text-muted">
          This combo names nothing, so applying it will <strong>clear</strong> a {recordNoun}&rsquo;s categories and
          tags. That is allowed — save it if that is what you want.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button onClick={handleSave} disabled={isBusy || name.trim() === ""}>
          {isBusy ? "Saving…" : combo ? "Save the combo" : "Save the new combo"}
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

// --- The tab -----------------------------------------------------------------

export function TaxonomyComboManager({
  combos,
  groups,
  categoryOptions,
  tagOptions,
  actions,
  groupIconUrl,
  recordNoun,
  examples,
  introNote,
  className = "",
}: TaxonomyComboManagerProps) {
  const router = useRouter();
  const [editingId, setEditingId] = useState<number | undefined>(undefined);
  const [busyId, setBusyId] = useState<number | undefined>(undefined);
  const [error, setError] = useState<string | undefined>(undefined);

  const editing = combos.find((combo) => combo.id === editingId);
  // Only groups holding a combo get a heading here; empty ones are in the Groups card.
  const sections = groupTaxonomyCombos(combos).filter((section) => section.combos.length > 0);

  async function handleDelete(combo: TaxonomyCombo) {
    // Applying a combo copies its names; nothing links back, so this loses only the combo.
    if (!window.confirm(`Delete the combo "${combo.name}"?`)) return;
    setBusyId(combo.id);
    setError(undefined);
    try {
      const result = await actions.deleteCombo(combo.id);
      if (!result.ok) setError(result.error);
      else router.refresh();
    } finally {
      setBusyId(undefined);
    }
  }

  return (
    <div className={`flex flex-col gap-6 ${className}`}>
      <p className="text-sm text-muted">
        A combo is a named set of categories and tags. Pick one from <strong>Prefill Category/Tags Combo</strong> on a
        new {recordNoun} or while editing one, and it <strong>replaces</strong> both fields with the combo&rsquo;s
        selection — unlike a prefill template, which only fills blanks.{introNote && <> {introNote}</>}
      </p>

      <GroupsCard groups={groups} combos={combos} actions={actions} groupIconUrl={groupIconUrl} example={examples.group} />

      {error && <p className="text-sm text-red-400">{error}</p>}

      {combos.length === 0 ? (
        <p className="text-sm text-muted">No combos yet.</p>
      ) : (
        <div className="flex flex-col gap-5">
          {sections.map((section) => (
            <section key={section.group?.id ?? "ungrouped"} className="flex flex-col gap-2">
              {/* Headings only once groups exist — with none, the list reads flat. */}
              {groups.length > 0 && (
                <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <ComboGroupTile
                    group={section.group}
                    iconUrl={section.group ? groupIconUrl(section.group) : undefined}
                    className="h-6 w-6 text-xs"
                  />
                  {section.group?.name ?? UNGROUPED_COMBO_LABEL}
                </h3>
              )}
              <ul className="flex flex-col gap-2">
                {section.combos.map((combo) => (
                  <li key={combo.id} className="flex flex-wrap items-start gap-3 rounded-lg border border-line p-3">
                    <span className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setEditingId(editingId === combo.id ? undefined : combo.id)}
                        aria-label={`Edit the combo "${combo.name}"`}
                        title="Edit"
                        className={ROW_EDIT_CLASS}
                      >
                        <TreeIcon name="pencil" className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(combo)}
                        disabled={busyId === combo.id}
                        aria-label={`Delete the combo "${combo.name}"`}
                        title="Delete"
                        className={ROW_DELETE_CLASS}
                      >
                        <TreeIcon name="trash" className="h-4 w-4" />
                      </button>
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-ink">{combo.name}</p>
                      {combo.description !== "" && <p className="mt-0.5 text-sm text-muted">{combo.description}</p>}
                      <p className="mt-1 text-xs text-muted">{describeTaxonomyCombo(combo)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      {editing && (
        <CollapsibleCard title={`Edit “${editing.name}”`} defaultOpen>
          <ComboEditor
            // Remounts when a different combo is picked, so the chips reload.
            key={editing.id}
            combo={editing}
            groups={groups}
            categoryOptions={categoryOptions}
            tagOptions={tagOptions}
            actions={actions}
            recordNoun={recordNoun}
            example={examples.combo}
            onDone={() => setEditingId(undefined)}
            onCancel={() => setEditingId(undefined)}
          />
        </CollapsibleCard>
      )}

      <CollapsibleCard title="Add New Combo" defaultOpen>
        <ComboEditor
          groups={groups}
          categoryOptions={categoryOptions}
          tagOptions={tagOptions}
          actions={actions}
          recordNoun={recordNoun}
          example={examples.combo}
          onDone={() => undefined}
        />
      </CollapsibleCard>
    </div>
  );
}
