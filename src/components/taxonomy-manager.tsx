"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "./button";
import { FileDropzone } from "./file-dropzone";
import { TaxonomyIcon, type TaxonomyIconSize } from "./taxonomy-icon";
import { notifyResult } from "./toast-notify";
import { readFileAsBase64 } from "@/components/read-file";

// One managed list of names — a module's categories, or its tags — with Add, Delete,
// and optionally Rename, a per-row icon, and how many records use each name.
//
// Extracted from four near-identical copies (Documents, Video Library, Clips, Code
// Library) so the lists stop drifting apart. Each module still lays out its own screen
// — two cards, a grid, headed sections — and renders this once per list; only the list
// itself is shared. The optional features are switched on by passing their handlers:
//
//   icons      → an Icon button per row with a drop zone (Documents, Video Library)
//   onRename   → a Rename button that edits the name in place (Code Library)
//   usageCount → on the items, shown per row and quoted by the delete warning
//
// Pure presentation: props in, events out. The handlers are the module's server
// actions; this only calls them, then refreshes the route so the page re-reads.
//
// Narrow: the add row stacks (`max-lg:flex-col`), and each row wraps its buttons.

const INPUT_CLASS =
  "rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";

/** What an action returns. Every module's taxonomy actions already have this shape. */
export interface TaxonomyActionResult {
  ok: boolean;
  error?: string;
}

/** One name in the list. Only `name` and `description` are required. */
export interface TaxonomyManagerItem {
  name: string;
  description: string;
  /** Whether an icon has been uploaded. Read only when `icons` is passed. */
  hasIcon?: boolean;
  /** How many records carry this name. Shown, and quoted when deleting. */
  usageCount?: number;
}

/** Turns on per-row icons. Omit for a module whose taxonomy has none. */
export interface TaxonomyManagerIcons<T extends TaxonomyManagerItem> {
  /** Where an item's icon is served from, or undefined when it has none. */
  urlFor: (item: T) => string | undefined;
  onSave: (name: string, mimeType: string, base64Data: string) => Promise<TaxonomyActionResult>;
  onClear: (name: string) => Promise<TaxonomyActionResult>;
  /** The accepted image types, for the drop zone. */
  accept: string;
  /** The line under the drop zone: the allowed types and size. */
  hint: string;
}

export interface TaxonomyManagerProps<T extends TaxonomyManagerItem> {
  items: T[];
  /** `"category"` or `"tag"` — used in placeholders, toasts and confirmations. */
  noun: string;
  /** What the records are called, for the usage count: `{ one: "clip", many: "clips" }`. */
  recordNoun: { one: string; many: string };
  onSave: (name: string, description: string) => Promise<TaxonomyActionResult>;
  onDelete: (name: string) => Promise<TaxonomyActionResult>;
  /** Turns on in-place renaming. */
  onRename?: (previousName: string, newName: string) => Promise<TaxonomyActionResult>;
  /**
   * Turns on merging: a checkbox per row, and once two or more are ticked a bar that
   * asks for the one name to replace them with. The callback does the whole merge —
   * retag every record, then delete the old names. Off when omitted.
   */
  onMerge?: (names: string[], target: string) => Promise<TaxonomyActionResult>;
  icons?: TaxonomyManagerIcons<T>;
  /**
   * How big each row's icon is drawn. Default `"sm"` (28px), which every module used
   * before this prop existed; the Video Library passes `"lg"` (40px).
   */
  iconSize?: TaxonomyIconSize;
  /**
   * Turns on a link per row, to a screen listing the records filed under that name
   * (the Video Library's Library Entries, 2026-12-10). Return undefined for a row that
   * gets no link. Off when omitted.
   */
  itemLink?: { hrefFor: (item: T) => string | undefined; label: string };
  /** Shown when the list is empty. */
  emptyText?: string;
  className?: string;
}

/**
 * The dashed "no icon yet" box per icon size. `sm` keeps the 20px box it always had, so
 * modules on the default look exactly as before; the bigger sizes match their icon.
 */
const EMPTY_ICON_SIZES: Record<TaxonomyIconSize, string> = {
  xs: "h-3.5 w-3.5",
  sm: "h-5 w-5",
  md: "h-8 w-8",
  lg: "h-10 w-10",
};

export function TaxonomyManager<T extends TaxonomyManagerItem>({
  items,
  noun,
  recordNoun,
  onSave,
  onDelete,
  onRename,
  onMerge,
  icons,
  iconSize = "sm",
  itemLink,
  emptyText,
  className = "",
}: TaxonomyManagerProps<T>) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string>();
  /** Which row's icon drop zone is open. */
  const [editingIcon, setEditingIcon] = useState<string>();
  /** Which row is being renamed, and the name being typed. */
  const [renaming, setRenaming] = useState<{ from: string; to: string }>();
  /** The rows ticked for a merge. Read through `selectedNames`, which drops vanished rows. */
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  /** The merge form's target name; undefined while the form is closed. */
  const [mergeTarget, setMergeTarget] = useState<string>();
  const capitalised = `${noun[0]?.toUpperCase() ?? ""}${noun.slice(1)}`;
  const selectedNames = onMerge ? items.filter((item) => selected.has(item.name)).map((item) => item.name) : [];
  const canMerge = selectedNames.length >= 2;

  function toggleSelected(itemName: string, checked: boolean) {
    setSelected((previous) => {
      const next = new Set(previous);
      if (checked) next.add(itemName);
      else next.delete(itemName);
      return next;
    });
  }

  function clearSelection() {
    setSelected(new Set());
    setMergeTarget(undefined);
  }

  function handleMerge() {
    if (!onMerge || mergeTarget === undefined || !canMerge) return;
    const target = mergeTarget.trim();
    if (target === "") return;
    const kept = selectedNames.find((itemName) => itemName.toLowerCase() === target.toLowerCase());
    const removed = selectedNames.filter((itemName) => itemName !== kept);
    const ok = window.confirm(
      [
        `Merge ${selectedNames.map((itemName) => `“${itemName}”`).join(", ")} into “${target}”?`,
        `Every ${recordNoun.one} carrying any of them will carry “${target}” instead.`,
        `Then ${removed.map((itemName) => `“${itemName}”`).join(", ")} will be deleted. No ${recordNoun.many} are deleted.`,
      ].join("\n\n"),
    );
    if (ok) run(() => onMerge(selectedNames, target), `Merged into “${target}”`, clearSelection);
  }

  function run(work: () => Promise<TaxonomyActionResult>, success: string, after?: () => void) {
    setError(undefined);
    startTransition(async () => {
      const result = await work();
      notifyResult(result, success, `save that ${noun}`);
      if (!result.ok) {
        setError(result.error ?? `Could not save that ${noun}.`);
        return;
      }
      after?.();
      router.refresh();
    });
  }

  async function handleIconFile(itemName: string, file: File) {
    if (!icons) return;
    let base64Data: string;
    try {
      base64Data = await readFileAsBase64(file);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not read that image.");
      return;
    }
    run(() => icons.onSave(itemName, file.type, base64Data), "Icon saved", () => setEditingIcon(undefined));
  }

  function handleDelete(item: T) {
    // Said in full, with the count when there is one: deleting a name in use strips it
    // off every record carrying it, and a bare "are you sure" hides that. The records
    // themselves are never deleted.
    const usage =
      item.usageCount !== undefined && item.usageCount > 0
        ? `It is on ${item.usageCount} ${item.usageCount === 1 ? recordNoun.one : recordNoun.many}, which will lose it.`
        : "";
    const ok = window.confirm(
      [`Delete the ${noun} “${item.name}”?`, usage, `No ${recordNoun.many} are deleted.`].filter((line) => line !== "").join("\n\n"),
    );
    if (ok) run(() => onDelete(item.name), `${capitalised} deleted`);
  }

  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      <div className="flex gap-2 max-lg:flex-col">
        <input
          className={`${INPUT_CLASS} flex-1`}
          value={name}
          placeholder={`New ${noun}`}
          onChange={(event) => setName(event.target.value)}
        />
        <input
          className={`${INPUT_CLASS} flex-1`}
          value={description}
          placeholder="Description (optional)"
          onChange={(event) => setDescription(event.target.value)}
        />
        <Button
          variant="primary"
          disabled={isPending || name.trim() === ""}
          onClick={() =>
            run(() => onSave(name, description), `${capitalised} saved`, () => {
              setName("");
              setDescription("");
            })
          }
        >
          Add
        </Button>
      </div>

      {error && (
        <p role="alert" className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
          {error}
        </p>
      )}

      {canMerge && (
        <div className="flex flex-col gap-2 rounded-md border border-line bg-paper px-3 py-2 text-sm">
          {mergeTarget === undefined ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-ink">
                {selectedNames.length} {noun}s selected
              </span>
              <span className="flex items-center gap-2">
                <Button size="sm" variant="primary" disabled={isPending} onClick={() => setMergeTarget("")}>
                  Merge…
                </Button>
                <Button size="sm" variant="secondary" disabled={isPending} onClick={clearSelection}>
                  Clear
                </Button>
              </span>
            </div>
          ) : (
            <div className="flex gap-2 max-lg:flex-col">
              <input
                className={`${INPUT_CLASS} min-w-0 flex-1`}
                value={mergeTarget}
                autoFocus
                placeholder={`${capitalised} to replace these ${selectedNames.length}`}
                aria-label={`${capitalised} to replace the selected ${noun}s`}
                onChange={(event) => setMergeTarget(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") handleMerge();
                  if (event.key === "Escape") setMergeTarget(undefined);
                }}
              />
              <span className="flex items-center gap-2">
                <Button size="sm" variant="primary" disabled={isPending || mergeTarget.trim() === ""} onClick={handleMerge}>
                  Merge
                </Button>
                <Button size="sm" variant="secondary" disabled={isPending} onClick={() => setMergeTarget(undefined)}>
                  Cancel
                </Button>
              </span>
            </div>
          )}
        </div>
      )}

      {items.length === 0 ? (
        <p className="text-sm text-muted">{emptyText ?? `No ${noun} yet.`}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {items.map((item) => {
            const url = icons?.urlFor(item);
            const isEditingIcon = editingIcon === item.name;
            const isRenaming = renaming?.from === item.name;
            return (
              <li key={item.name} className="flex flex-col gap-2 rounded-md border border-line bg-paper px-3 py-1.5 text-sm">
                {isRenaming && onRename ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      className={`${INPUT_CLASS} min-w-0 flex-1`}
                      value={renaming.to}
                      aria-label={`New name for ${item.name}`}
                      onChange={(event) => setRenaming({ from: item.name, to: event.target.value })}
                    />
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={isPending || renaming.to.trim() === ""}
                      onClick={() => run(() => onRename(item.name, renaming.to), `${capitalised} renamed`, () => setRenaming(undefined))}
                    >
                      Save
                    </Button>
                    <Button size="sm" variant="secondary" disabled={isPending} onClick={() => setRenaming(undefined)}>
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="flex min-w-0 items-center gap-2">
                      {onMerge && (
                        <input
                          type="checkbox"
                          checked={selected.has(item.name)}
                          disabled={isPending}
                          aria-label={`Select ${item.name} to merge`}
                          onChange={(event) => toggleSelected(item.name, event.target.checked)}
                          className="shrink-0 accent-brass max-lg:h-5 max-lg:w-5"
                        />
                      )}
                      {icons &&
                        (url ? (
                          <TaxonomyIcon url={url} name={item.name} size={iconSize} />
                        ) : (
                          <span
                            aria-hidden="true"
                            className={`${EMPTY_ICON_SIZES[iconSize]} shrink-0 rounded border border-dashed border-line`}
                          />
                        ))}
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate text-ink">{item.name}</span>
                        {item.description !== "" && <span className="truncate text-xs text-muted">{item.description}</span>}
                      </span>
                    </span>

                    <span className="flex shrink-0 items-center gap-2">
                      {item.usageCount !== undefined && (
                        <span className="text-xs text-muted">
                          {item.usageCount} {item.usageCount === 1 ? recordNoun.one : recordNoun.many}
                        </span>
                      )}
                      {itemLink && itemLink.hrefFor(item) && (
                        <Button
                          size="sm"
                          variant="secondary"
                          href={itemLink.hrefFor(item)}
                          ariaLabel={`${itemLink.label}: ${item.name}`}
                          title={`${itemLink.label} filed under ${item.name}`}
                        >
                          {itemLink.label}
                        </Button>
                      )}
                      {onRename && (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={isPending}
                          onClick={() => setRenaming({ from: item.name, to: item.name })}
                        >
                          Rename
                        </Button>
                      )}
                      {icons && (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={isPending}
                          ariaLabel={`${item.hasIcon ? "Change" : "Add"} the icon for ${item.name}`}
                          title={`${item.hasIcon ? "Change" : "Add"} icon`}
                          ariaExpanded={isEditingIcon}
                          onClick={() => setEditingIcon(isEditingIcon ? undefined : item.name)}
                        >
                          Icon
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={isPending}
                        ariaLabel={`Delete ${item.name}`}
                        title={`Delete ${item.name} — ${recordNoun.many} filed under it are not deleted`}
                        onClick={() => handleDelete(item)}
                      >
                        ×
                      </Button>
                    </span>
                  </div>
                )}

                {icons && isEditingIcon && (
                  <div className="flex flex-col gap-2 border-t border-line pt-2">
                    <FileDropzone
                      accept={icons.accept}
                      disabled={isPending}
                      label={item.hasIcon ? "Drop a new icon here, or click to browse" : "Drop an icon here, or click to browse"}
                      onFile={(file) => handleIconFile(item.name, file)}
                    />
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-xs text-muted">{icons.hint}</span>
                      {item.hasIcon && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => run(() => icons.onClear(item.name), "Icon removed", () => setEditingIcon(undefined))}
                          className="text-xs text-muted hover:text-red-400"
                        >
                          Remove icon
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
