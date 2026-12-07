"use client";

// The "Prefill Tags & Category Combo" tab on My Journal's Meta Data screen: the
// combo groups (migration 0197), the list of saved combos sectioned by group, an
// editor for one, and the "Add New Combo" card.
//
// A combo is a named pairing of categories and tags that either entry editor can
// fill both taxonomy fields from in one click. Storage and the reasoning are in
// migration 0177; the apply rule (**replace**, not merge) is `applyTaxonomyCombo`
// in `@/lib/journal`. A group is an optional, iconned bucket of combos — the
// entry editors' picker opens on the groups first.
//
// Route-local rather than registered — nothing outside My Journal renders this.
// The pieces it is made of (CollapsibleCard, Button, FileDropzone, TokenPicker,
// TreeIcon) all come from the registry, and `TokenPicker` is deliberately the
// same control the entry editor uses for these two fields, so building a combo
// feels like tagging an entry.
//
// No logic here: what a valid combo or group is, how combos section by group,
// and what applying one does all come from `@/lib/journal`.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { CollapsibleCard } from "@/components/collapsible-card";
import { FileDropzone } from "@/components/file-dropzone";
import { TokenPicker } from "@/components/token-picker";
import { TreeIcon } from "@/components/tree-icons";
import {
  JOURNAL_IMAGE_MIME_TYPES,
  MAX_JOURNAL_ICON_BYTES,
  UNGROUPED_COMBO_LABEL,
  describeTaxonomyCombo,
  groupTaxonomyCombos,
  type JournalTaxonomyCombo,
  type JournalTaxonomyComboGroup,
} from "@/lib/journal";
import {
  clearTaxonomyComboGroupIconAction,
  deleteTaxonomyComboAction,
  deleteTaxonomyComboGroupAction,
  saveTaxonomyComboAction,
  saveTaxonomyComboGroupAction,
  saveTaxonomyComboGroupIconAction,
} from "./journal-combo-actions";
import { ComboGroupIconTile, journalComboGroupIconUrl, readImageFileAsBase64 } from "./journal-shared";

const INPUT_CLASS =
  "w-full rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";

const ROW_EDIT_CLASS =
  "rounded-md p-1 text-brass-dark transition-colors hover:bg-brass-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";
const ROW_DELETE_CLASS =
  "rounded-md p-1 text-red-400 transition-colors hover:bg-red-400/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500";

// --- The group editor (migration 0197) ---------------------------------------

/**
 * Builds or edits one group: name, description and an optional icon.
 *
 * The icon is held as a chosen-but-not-uploaded File and goes up after the save,
 * because it is keyed by the group's id and a new group has none until the save
 * returns one — the same two-step the prefill-template editor uses.
 */
function GroupEditor({
  group,
  onDone,
  onCancel,
}: {
  group?: JournalTaxonomyComboGroup;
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

  const storedIconUrl = group ? journalComboGroupIconUrl(group) : undefined;
  const hasShownIcon = Boolean(iconPreviewUrl ?? (iconCleared ? undefined : storedIconUrl));
  // The tile previews against a nameless/iconless stand-in once cleared, so it
  // stops showing the stored artwork before the refresh lands.
  const tileGroup = group && !iconCleared ? group : { id: 0, name: name || "?", updatedAt: "" };

  function handleIconFile(file: File) {
    setError(undefined);
    if (file.size > MAX_JOURNAL_ICON_BYTES) {
      setError(
        `"${file.name}" is too large — keep it under ${Math.round(MAX_JOURNAL_ICON_BYTES / 1024)} KB.`,
      );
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
      const result = await clearTaxonomyComboGroupIconAction(group.id);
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
      const result = await saveTaxonomyComboGroupAction({ id: group?.id, name, description });
      if (!result.ok || !result.group) {
        setError(result.error ?? "Failed to save the group.");
        return;
      }
      if (iconFile) {
        const base64Data = await readImageFileAsBase64(iconFile);
        const iconResult = await saveTaxonomyComboGroupIconAction(
          result.group.id,
          iconFile.type,
          base64Data,
        );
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
            placeholder="e.g. Medical"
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
          <ComboGroupIconTile group={tileGroup} pendingUrl={iconPreviewUrl} />
          <div className="min-w-0 flex-1">
            <FileDropzone
              accept={JOURNAL_IMAGE_MIME_TYPES.join(",")}
              disabled={isBusy}
              label={
                hasShownIcon
                  ? "Drop a new icon here, or click to browse"
                  : "Drop an icon here, or click to browse"
              }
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
            <button
              type="button"
              disabled={isBusy}
              onClick={handleRemoveIcon}
              className="text-xs text-muted hover:text-red-400"
            >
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
}: {
  groups: JournalTaxonomyComboGroup[];
  combos: JournalTaxonomyCombo[];
}) {
  const router = useRouter();
  const [editingId, setEditingId] = useState<number | undefined>(undefined);
  const [isAdding, setIsAdding] = useState(false);
  const [busyId, setBusyId] = useState<number | undefined>(undefined);
  const [error, setError] = useState<string | undefined>(undefined);

  const countOf = (id: number) => combos.filter((combo) => combo.group?.id === id).length;

  async function handleDelete(group: JournalTaxonomyComboGroup) {
    const count = countOf(group.id);
    const message =
      count === 0
        ? `Delete the group "${group.name}"?`
        : `Delete the group "${group.name}"? Its ${count} ${count === 1 ? "combo moves" : "combos move"} to ${UNGROUPED_COMBO_LABEL} — no combo is deleted.`;
    if (!window.confirm(message)) return;
    setBusyId(group.id);
    setError(undefined);
    try {
      const result = await deleteTaxonomyComboGroupAction(group.id);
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
          A group gathers related combos — say, <strong>Medical</strong> — under one name and icon.
          The combo picker opens on the groups, then lists the combos in the one you pick. A combo
          doesn&rsquo;t need a group; those list under <strong>{UNGROUPED_COMBO_LABEL}</strong>.
        </p>

        {error && <p className="text-sm text-red-400">{error}</p>}

        {groups.length === 0 ? (
          <p className="text-sm text-muted">No groups yet.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {groups.map((group) => (
              <li key={group.id} className="flex flex-col gap-3 rounded-lg border border-line p-3">
                <div className="flex items-center gap-3">
                  <ComboGroupIconTile group={group} />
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
            <GroupEditor onDone={() => setIsAdding(false)} onCancel={() => setIsAdding(false)} />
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

/**
 * Builds or edits one combo.
 *
 * Unlike the prefill-template editor next door, the name and description are
 * inline rather than behind a Save dialog: a combo has a handful of fields and a
 * second step to collect two of them would be ceremony. The template editor needs
 * its dialog because its field list is unbounded.
 */
function ComboEditor({
  /** The combo being edited, or undefined when adding a new one. */
  combo,
  groups,
  categoryOptions,
  tagOptions,
  onDone,
  onCancel,
}: {
  combo?: JournalTaxonomyCombo;
  groups: JournalTaxonomyComboGroup[];
  categoryOptions: string[];
  tagOptions: string[];
  onDone: () => void;
  /** Omitted on the always-open "Add New Combo" card — there is nothing to close. */
  onCancel?: () => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(combo?.name ?? "");
  const [description, setDescription] = useState(combo?.description ?? "");
  const [categories, setCategories] = useState<string[]>(combo?.categories ?? []);
  const [tags, setTags] = useState<string[]>(combo?.tags ?? []);
  // "" = Ungrouped; otherwise the group id as a string, for the <select>.
  const [groupValue, setGroupValue] = useState<string>(
    combo?.group ? String(combo.group.id) : "",
  );
  const [error, setError] = useState<string | undefined>(undefined);
  const [isBusy, setIsBusy] = useState(false);

  function clear() {
    setName("");
    setDescription("");
    setCategories([]);
    setTags([]);
    setError(undefined);
    // The group is kept on purpose: adding several Medical combos in a row
    // shouldn't mean re-picking Medical each time.
  }

  async function handleSave() {
    setIsBusy(true);
    setError(undefined);
    try {
      const result = await saveTaxonomyComboAction({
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
      // Adding leaves the card ready for the next one; editing closes the panel.
      if (!combo) clear();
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
        Pick the categories and tags this combo should apply. Type a name that isn&rsquo;t in
        either list to add it — exactly as on the entry screen. A new name is registered when
        you first save an entry carrying it, not when you save the combo.
      </p>

      {error && <p className="text-sm text-red-400">{error}</p>}

      {/* One column on a phone, two from `sm` up — the same grid the entry
          editor puts these two controls in, so the pair reads the same way in
          both places. */}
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
            placeholder="e.g. Gym session"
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
          <select
            value={groupValue}
            onChange={(event) => setGroupValue(event.target.value)}
            className={INPUT_CLASS}
          >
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
          This combo names nothing, so applying it will <strong>clear</strong> an entry&rsquo;s
          categories and tags. That is allowed — save it if that is what you want.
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

export function JournalTaxonomyCombosView({
  combos,
  groups,
  categoryOptions,
  tagOptions,
}: {
  combos: JournalTaxonomyCombo[];
  /** Every combo group, empty ones included (migration 0197). */
  groups: JournalTaxonomyComboGroup[];
  /** The managed category names, for the picker. Read on the server. */
  categoryOptions: string[];
  tagOptions: string[];
}) {
  const router = useRouter();
  const [editingId, setEditingId] = useState<number | undefined>(undefined);
  const [busyId, setBusyId] = useState<number | undefined>(undefined);
  const [error, setError] = useState<string | undefined>(undefined);

  const editing = combos.find((combo) => combo.id === editingId);
  // Only groups holding a combo get a heading here; empty ones are in the Groups card.
  const sections = groupTaxonomyCombos(combos).filter((section) => section.combos.length > 0);

  async function handleDelete(combo: JournalTaxonomyCombo) {
    // A combo is copied onto an entry at apply-time and nothing links back, so
    // this only ever loses the combo itself — a plain confirm is enough.
    if (!window.confirm(`Delete the combo "${combo.name}"?`)) return;
    setBusyId(combo.id);
    setError(undefined);
    try {
      const result = await deleteTaxonomyComboAction(combo.id);
      if (!result.ok) setError(result.error);
      else router.refresh();
    } finally {
      setBusyId(undefined);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-muted">
        A combo is a named set of categories and tags. Pick one from{" "}
        <strong>Prefill Category/Tags Combo</strong> on the New Entry screen, or in an existing
        entry&rsquo;s editor, and it <strong>replaces</strong> both fields with the combo&rsquo;s
        selection — unlike a prefill template, which only fills blanks.
      </p>

      <GroupsCard groups={groups} combos={combos} />

      {error && <p className="text-sm text-red-400">{error}</p>}

      {combos.length === 0 ? (
        <p className="text-sm text-muted">No combos yet.</p>
      ) : (
        <div className="flex flex-col gap-5">
          {sections.map((section) => (
            <section key={section.group?.id ?? "ungrouped"} className="flex flex-col gap-2">
              {/* Headings only once groups exist — with none, the list reads as it always did. */}
              {groups.length > 0 && (
                <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <ComboGroupIconTile group={section.group} className="h-6 w-6 text-xs" />
                  {section.group?.name ?? UNGROUPED_COMBO_LABEL}
                </h3>
              )}
              <ul className="flex flex-col gap-2">
                {section.combos.map((combo) => (
                  <li
                    key={combo.id}
                    className="flex flex-wrap items-start gap-3 rounded-lg border border-line p-3"
                  >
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
                      {combo.description !== "" && (
                        <p className="mt-0.5 text-sm text-muted">{combo.description}</p>
                      )}
                      {/* The same sentence the CLI prints — see describeTaxonomyCombo
                          on why that summary lives in lib rather than here. */}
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
            // Remounts when a different combo is picked, so the editor's chips
            // reload rather than carrying the previous one's.
            key={editing.id}
            combo={editing}
            groups={groups}
            categoryOptions={categoryOptions}
            tagOptions={tagOptions}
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
          onDone={() => undefined}
        />
      </CollapsibleCard>
    </div>
  );
}
