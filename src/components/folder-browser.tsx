"use client";

// A modal that walks the SERVER's folders one level at a time, so a reader can
// pick a directory the server can actually write to.
//
// The server's, not the reader's: a browser file dialog never hands the page a real
// path, and the folders being chosen here (a receipt root, a backup destination) have
// to be ones the server can reach anyway. Only folders are listed — the choice being
// made is a folder.
//
// Lifted out of `household-configuration-view.tsx`, where it was a private function,
// when the Backup Data screen needed the same control. The one coupling it had was a
// direct import of the household module's `browseFoldersAction`; that is now the
// `onBrowse` prop, so this file imports no lib and no action. Each caller passes its
// own action, which is also what keeps each screen's own `requireAdmin()` check at the
// boundary where it belongs rather than inside a shared component.
//
// `multiple` (2026-12-17) ticks several folders instead of choosing one: tick boxes on
// each row, ticks kept while walking, "Tick all shown" for the filter's matches.
// Narrow: the tick box and the row grow taller tap targets.

import { useState } from "react";
import { Button } from "@/components/button";
import { Modal } from "@/components/modal";
import { matchesFilter } from "@/components/server-file-browser";

/**
 * One level of the server's folder tree.
 *
 * Structurally identical to `FolderListing` in `src/lib/household/receipt-store.ts`
 * and declared again here rather than imported: a component may import types from
 * `lib`, but duplicating three fields keeps this file free of any module's domain
 * and lets a second caller supply the same shape from its own port.
 */
export interface FolderBrowserListing {
  /** The folder being shown, as the server resolved it. */
  path: string;
  /** Its parent, or `null` at a filesystem root. */
  parent: string | null;
  /** Sub-folder names, alphabetical. */
  folders: string[];
}

/** What a caller's browse action must return. Mirrors the existing action results. */
export interface FolderBrowserResult {
  ok: boolean;
  listing?: FolderBrowserListing;
  error?: string;
}

interface FolderBrowserCommonProps {
  /** Where the dialog opens. Blank starts at the server's filesystem root. */
  startPath: string;
  /**
   * Lists one folder on the server. Supplied by the caller so this component is
   * tied to no module and no action — see the note at the top of the file.
   */
  onBrowse: (path: string) => Promise<FolderBrowserResult>;
  onCancel: () => void;
  /**
   * One line under the list, for a caller that needs to say what *kind* of folder
   * is wanted (the HSA screen asks for the parent of the year folders). Omitted
   * when the folder's purpose is already obvious from the screen.
   */
  hint?: string;
}

/** The usual mode: walk to one folder and choose it. */
interface FolderBrowserSingleProps extends FolderBrowserCommonProps {
  multiple?: false;
  onPick: (path: string) => void;
}

/**
 * Tick several folders (2026-12-17, the Video Library intake queue): each row grows a
 * tick box, ticks survive moving between levels, and the footer hands back every ticked
 * full path, in the order ticked.
 */
interface FolderBrowserMultipleProps extends FolderBrowserCommonProps {
  multiple: true;
  onPickMany: (paths: string[]) => void;
  /** Full paths shown ticked and locked — already chosen elsewhere (queued). */
  lockedPaths?: readonly string[];
  /** The footer button's text for a count; default "Use N folders". */
  pickManyLabel?: (count: number) => string;
}

export type FolderBrowserProps = FolderBrowserSingleProps | FolderBrowserMultipleProps;

function childPathOf(parent: string, name: string): string {
  return `${parent.replace(/[/\\]+$/, "")}/${name}`;
}

/** Locked paths compare without a trailing separator, so `/a/b/` locks `/a/b`. */
function samePath(left: string, right: string): boolean {
  return left.replace(/[/\\]+$/, "") === right.replace(/[/\\]+$/, "");
}

export function FolderBrowser(props: FolderBrowserProps) {
  const { startPath, onBrowse, onCancel, hint } = props;
  const isMultiple = props.multiple === true;
  const lockedPaths = props.multiple === true ? (props.lockedPaths ?? []) : [];
  // Multiple mode: the ticked full paths, in tick order, across every level visited.
  const [ticked, setTicked] = useState<string[]>([]);
  const [listing, setListing] = useState<FolderBrowserListing>();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string>();
  // Loads on first render and on every navigation. `useState` + this flag rather than
  // `useEffect`: there is exactly one load in flight and the dialog owns it.
  const [requested, setRequested] = useState<string>();
  // Narrows the current level only, and is cleared on every navigation: a filter
  // typed for one folder's children means nothing one level down.
  const [filter, setFilter] = useState("");

  async function open(path: string) {
    setIsLoading(true);
    setError(undefined);
    setFilter("");
    const result = await onBrowse(path);
    setIsLoading(false);
    if (!result.ok || !result.listing) {
      setError(result.error ?? "Could not open that folder.");
      return;
    }
    setListing(result.listing);
  }

  if (requested === undefined) {
    setRequested(startPath);
    void open(startPath);
  }

  const allFolders = listing?.folders ?? [];
  const folders = allFolders.filter((name) => matchesFilter(name, filter));
  const isFiltering = filter.trim() !== "";

  const isLocked = (path: string) => lockedPaths.some((locked) => samePath(locked, path));
  function toggle(path: string) {
    setTicked((current) => (current.includes(path) ? current.filter((entry) => entry !== path) : [...current, path]));
  }
  // "Tick all shown": the filter's matches at this level, skipping locked ones.
  const shownPaths = listing ? folders.map((name) => childPathOf(listing.path, name)).filter((path) => !isLocked(path)) : [];
  const allShownTicked = shownPaths.length > 0 && shownPaths.every((path) => ticked.includes(path));

  return (
    <Modal
      title={isMultiple ? "Choose folders" : "Choose a folder"}
      description={listing?.path ?? "Loading…"}
      size="lg"
      onClose={onCancel}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          {props.multiple === true ? (
            <Button variant="primary" disabled={ticked.length === 0} onClick={() => props.onPickMany(ticked)}>
              {props.pickManyLabel ? props.pickManyLabel(ticked.length) : `Use ${ticked.length} folder${ticked.length === 1 ? "" : "s"}`}
            </Button>
          ) : (
            <Button
              variant="primary"
              disabled={!listing || isLoading}
              onClick={() => listing && props.onPick(listing.path)}
            >
              Use this folder
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-2">
        {error && (
          <p role="alert" className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            disabled={isLoading || !listing?.parent}
            onClick={() => listing?.parent && open(listing.parent)}
          >
            ↑ Up one level
          </Button>
          {isMultiple && (
            <>
              <Button
                size="sm"
                variant="secondary"
                disabled={isLoading || shownPaths.length === 0}
                onClick={() =>
                  setTicked((current) =>
                    allShownTicked
                      ? current.filter((path) => !shownPaths.includes(path))
                      : [...current, ...shownPaths.filter((path) => !current.includes(path))],
                  )
                }
              >
                {allShownTicked ? "Untick all shown" : "Tick all shown"}
              </Button>
              <span className="text-xs text-muted">{ticked.length} ticked</span>
            </>
          )}
        </div>

        <label className="flex flex-col gap-1">
          <span className="sr-only">Filter the folders</span>
          <input
            type="search"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder="Filter folders — every word must match…"
            className="w-full rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
          />
        </label>

        {isLoading ? (
          <p className="text-sm text-muted">Reading the folder…</p>
        ) : (
          <>
          {isFiltering && listing && (
            <p className="text-xs text-muted">
              {folders.length} of {allFolders.length} folder(s) match
            </p>
          )}
          <ul className="panel-inset flex max-h-80 flex-col overflow-auto rounded-md bg-paper">
            {listing && allFolders.length === 0 && (
              <li className="px-3 py-2 text-sm text-muted">
                {isMultiple
                  ? "No sub-folders here."
                  : <>No sub-folders here. &ldquo;Use this folder&rdquo; chooses it as it is.</>}
              </li>
            )}
            {allFolders.length > 0 && folders.length === 0 && (
              <li className="px-3 py-2 text-sm text-muted">No folder here matches the filter.</li>
            )}
            {listing && folders.map((name) => {
              const path = childPathOf(listing.path, name);
              const locked = isMultiple && isLocked(path);
              return (
                <li key={name} className="flex items-center">
                  {isMultiple && (
                    // Its own tap target, apart from the name that opens the folder.
                    <label className="flex shrink-0 cursor-pointer items-center self-stretch pl-3 pr-1 max-lg:pl-4 max-lg:pr-2">
                      <span className="sr-only">Tick {name}</span>
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-[var(--brass)] max-lg:h-5 max-lg:w-5"
                        checked={locked || ticked.includes(path)}
                        disabled={locked}
                        onChange={() => toggle(path)}
                      />
                    </label>
                  )}
                  <button
                    type="button"
                    className="min-w-0 flex-1 px-3 py-2 text-left text-sm text-ink hover:bg-paper-raised max-lg:py-3"
                    onClick={() => open(path)}
                  >
                    <span className="break-words">{name}</span>
                    {locked && <span className="ml-2 text-xs text-muted">queued</span>}
                  </button>
                </li>
              );
            })}
          </ul>
          </>
        )}

        {hint && <p className="text-xs text-muted">{hint}</p>}
      </div>
    </Modal>
  );
}
