"use client";

// Walks the SERVER's folders inside one root and lets the reader tick FILES — the
// file-picking sibling of `FolderBrowser`, which only picks folders.
//
// Inline, not a modal: a folder of a few hundred files needs the page's room and a
// filter box, and the choice made here is shown right under it. Like `FolderBrowser`,
// the listing comes from the caller's own `onBrowse` action, so this file imports no
// module's lib or action and each screen keeps its own access check at its boundary.
//
// Paths are whatever the caller's action speaks — the Video Library passes paths
// RELATIVE to its intake folder, with `""` as the top and `parent: null` there, so the
// "Up" button simply stops at the root.
//
// Ticks are kept IN TICK ORDER (the order means something to a caller filing a video's
// parts) and cleared on every navigation: a selection always belongs to one folder.
//
// Narrow: every row is full width with a large tap target; the filter sits above the
// list; the path breadcrumb wraps.

import { useState, type ReactNode } from "react";
import { Button } from "@/components/button";

/** One file the browser can tick. A caller's file type may carry more (see `renderDetail`). */
export interface ServerFileBrowserFile {
  /** Its name in the folder — also its identity in the selection. */
  fileName: string;
}

/** One level, as the caller's action returns it. */
export interface ServerFileBrowserListing<F extends ServerFileBrowserFile> {
  /** The folder shown, in the caller's own path form. */
  path: string;
  /** The level above, or `null` at the root (Up is then disabled). */
  parent: string | null;
  /** Sub-folder names, in the order to show. */
  folders: string[];
  /** The tickable files, in the order to show. */
  files: F[];
}

export interface ServerFileBrowserResult<F extends ServerFileBrowserFile> {
  ok: boolean;
  listing?: ServerFileBrowserListing<F>;
  error?: string;
}

export interface ServerFileBrowserProps<F extends ServerFileBrowserFile> {
  /** Where it opens. */
  startPath: string;
  /** Lists one folder on the server — the caller's own action. */
  onBrowse: (path: string) => Promise<ServerFileBrowserResult<F>>;
  /** Raised on every tick, untick and navigation: the folder and its ticked files, in tick order. */
  onSelectionChange: (folder: string, files: F[]) => void;
  /** What the root is called in the breadcrumb. */
  rootLabel?: string;
  /** Allow more than one tick. Default `true`. */
  multiple?: boolean;
  /** An extra line under a file's name — its size, what the caller found for it. */
  renderDetail?: (file: F) => ReactNode;
  /**
   * A control at the right end of a file's row — a ▶ preview, say — with the folder the
   * file is in. It sits beside the row's label, not in it, so pressing it never ticks.
   */
  renderAction?: (file: F, folder: string) => ReactNode;
  /** Shown when a folder has no files at all. */
  emptyText?: string;
  /**
   * Offer "Tick all shown" and "Untick all" above the list (needs `multiple`). "All shown"
   * means the files the filter lets through, in list order. Default `false`.
   */
  selectAll?: boolean;
  /** Number the ticks 1., 2., … when there are several. Default `true`; off when order means nothing. */
  numberTicks?: boolean;
  /**
   * Change it to re-read the folder shown (ticks cleared), e.g. after the caller moved
   * some of its files away. Unset or unchanged: nothing happens.
   */
  reloadKey?: number;
  className?: string;
}

const INPUT_CLASS =
  "w-full rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";

/**
 * Every word of the filter must appear in the name, any case: `abp desc` finds `ABP-4444 (my desc).mp4`.
 * Exported so `FolderBrowser`'s filter box matches exactly the same way.
 */
export function matchesFilter(name: string, filter: string): boolean {
  const words = filter.toLowerCase().split(/\s+/).filter((word) => word !== "");
  const lower = name.toLowerCase();
  return words.every((word) => lower.includes(word));
}

export function ServerFileBrowser<F extends ServerFileBrowserFile>({
  startPath,
  onBrowse,
  onSelectionChange,
  rootLabel = "Top",
  multiple = true,
  renderDetail,
  renderAction,
  emptyText = "No files here.",
  selectAll = false,
  numberTicks = true,
  reloadKey,
  className = "",
}: ServerFileBrowserProps<F>) {
  const [listing, setListing] = useState<ServerFileBrowserListing<F>>();
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [filter, setFilter] = useState("");
  const [ticked, setTicked] = useState<string[]>([]);
  // One load in flight, owned here — the same flag pattern as `FolderBrowser`.
  const [requested, setRequested] = useState<string>();

  async function open(path: string) {
    setIsLoading(true);
    setError(undefined);
    const result = await onBrowse(path);
    setIsLoading(false);
    if (!result.ok || !result.listing) {
      setError(result.error ?? "Could not open that folder.");
      return;
    }
    setListing(result.listing);
    setFilter("");
    setTicked([]);
    onSelectionChange(result.listing.path, []);
  }

  if (requested === undefined) {
    setRequested(startPath);
    void open(startPath);
  }

  // A changed `reloadKey` re-reads the folder shown — adjusted during render, the same
  // pattern as the first load above.
  const [seenReloadKey, setSeenReloadKey] = useState(reloadKey);
  if (reloadKey !== seenReloadKey) {
    setSeenReloadKey(reloadKey);
    if (listing) void open(listing.path);
  }

  function setTicks(next: string[]) {
    if (!listing) return;
    setTicked(next);
    onSelectionChange(
      listing.path,
      next.map((name) => listing.files.find((file) => file.fileName === name)).filter((file): file is F => !!file),
    );
  }

  function toggle(fileName: string) {
    setTicks(
      ticked.includes(fileName)
        ? ticked.filter((name) => name !== fileName)
        : multiple
          ? [...ticked, fileName]
          : [fileName],
    );
  }

  /** Adds every file the filter shows, after the ticks already made. */
  function tickAllShown() {
    setTicks([...ticked, ...files.map((file) => file.fileName).filter((name) => !ticked.includes(name))]);
  }

  const childPath = (name: string) => (listing && listing.path !== "" ? `${listing.path}/${name}` : name);
  const segments = listing && listing.path !== "" ? listing.path.split("/") : [];
  const folders = (listing?.folders ?? []).filter((name) => matchesFilter(name, filter));
  const files = (listing?.files ?? []).filter((file) => matchesFilter(file.fileName, filter));

  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      {/* Where we are: a breadcrumb whose every step opens that level. */}
      <nav aria-label="Folder" className="flex flex-wrap items-center gap-1 text-sm">
        <Button
          size="sm"
          variant="secondary"
          disabled={isLoading || !listing || listing.parent === null}
          onClick={() => listing?.parent !== null && listing?.parent !== undefined && open(listing.parent)}
        >
          ↑ Up
        </Button>
        <button
          type="button"
          className="rounded px-1 text-brass hover:underline disabled:text-muted"
          disabled={isLoading || segments.length === 0}
          onClick={() => open("")}
        >
          {rootLabel}
        </button>
        {segments.map((segment, index) => (
          <span key={`${index}-${segment}`} className="flex items-center gap-1">
            <span className="text-muted">/</span>
            <button
              type="button"
              className="break-all rounded px-1 text-brass hover:underline disabled:text-ink"
              disabled={isLoading || index === segments.length - 1}
              onClick={() => open(segments.slice(0, index + 1).join("/"))}
            >
              {segment}
            </button>
          </span>
        ))}
      </nav>

      <label className="flex flex-col gap-1">
        <span className="sr-only">Filter the files</span>
        <input
          type="search"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder="Filter by name — every word must match…"
          className={INPUT_CLASS}
        />
      </label>

      {error && (
        <p role="alert" className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
          {error}
        </p>
      )}

      {isLoading ? (
        <p className="text-sm text-muted">Reading the folder…</p>
      ) : (
        listing && (
          <>
            <p className="text-xs text-muted">
              {filter.trim() === ""
                ? `${listing.folders.length} folder(s), ${listing.files.length} file(s)`
                : `${folders.length} of ${listing.folders.length} folder(s), ${files.length} of ${listing.files.length} file(s) match`}
              {ticked.length > 0 && ` · ${ticked.length} ticked`}
            </p>
            {selectAll && multiple && listing.files.length > 0 && (
              <div className="flex flex-wrap gap-2 max-lg:[&>*]:flex-1">
                <Button size="sm" variant="secondary" disabled={files.length === 0} onClick={tickAllShown}>
                  Tick all shown ({files.length})
                </Button>
                <Button size="sm" variant="secondary" disabled={ticked.length === 0} onClick={() => setTicks([])}>
                  Untick all
                </Button>
              </div>
            )}
            <ul className="panel-inset flex max-h-[28rem] flex-col overflow-auto rounded-md bg-paper max-lg:max-h-[60vh]">
              {folders.map((name) => (
                <li key={`folder:${name}`}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-ink hover:bg-paper-raised max-lg:py-3"
                    onClick={() => open(childPath(name))}
                  >
                    <span aria-hidden className="text-muted">
                      ▸
                    </span>
                    <span className="break-all">{name}/</span>
                  </button>
                </li>
              ))}
              {files.map((file) => {
                const order = ticked.indexOf(file.fileName);
                return (
                  <li key={`file:${file.fileName}`} className="flex items-start hover:bg-paper-raised">
                    <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2 px-3 py-2 text-sm hover:bg-paper-raised max-lg:py-3">
                      <input
                        type={multiple ? "checkbox" : "radio"}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-brass max-lg:h-5 max-lg:w-5"
                        checked={order >= 0}
                        onChange={() => toggle(file.fileName)}
                      />
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="break-all text-ink">
                          {multiple && numberTicks && ticked.length > 1 && order >= 0 && (
                            <span className="mr-1 font-medium text-brass">{order + 1}.</span>
                          )}
                          {file.fileName}
                        </span>
                        {renderDetail && <span className="text-xs text-muted">{renderDetail(file)}</span>}
                      </span>
                    </label>
                    {renderAction && (
                      <span className="flex shrink-0 items-center self-center pr-2">{renderAction(file, listing.path)}</span>
                    )}
                  </li>
                );
              })}
              {listing.folders.length === 0 && listing.files.length === 0 && (
                <li className="px-3 py-2 text-sm text-muted">{emptyText}</li>
              )}
              {(listing.folders.length > 0 || listing.files.length > 0) && folders.length === 0 && files.length === 0 && (
                <li className="px-3 py-2 text-sm text-muted">Nothing here matches the filter.</li>
              )}
            </ul>
          </>
        )
      )}
    </div>
  );
}
