"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@/components/button";
import { CollapsibleCard } from "@/components/collapsible-card";
import { EmptyState } from "@/components/empty-state";
import { HoverThumbnail, type HoverThumbnailAnchor } from "@/components/hover-thumbnail";
import { Modal } from "@/components/modal";
import { PhotoViewer, type ViewerPhoto } from "@/components/photo-viewer";
import { notifyError, notifyResult, notifySuccess, notifyWarning } from "@/components/toast-notify";
import { TreeIcon } from "@/components/tree-icons";
import { useIsCompact } from "@/components/viewport-context";
import { VirtualFileList, type VirtualFileListItem, type VirtualFileListSortKey } from "@/components/virtual-file-list";
// Pure leaves only — the `@/lib/file-center` barrel pulls in `node:fs`.
import { isEmptyQuery, matchesQuery, parseFileQuery, sortEntries, type SortKey } from "@/lib/file-center/filter";
import { inlineContentType } from "@/lib/file-center/kinds";
import { FAVORITE_DESCRIPTION_MAX } from "@/lib/file-center/schema";
import { ENTRY_KINDS, type EntryKind, type FileCenterEntry, type FileCenterFavorite, type FolderListing, type SearchResult } from "@/lib/file-center/types";
import { formatBytes } from "@/lib/system-info/format-bytes";
import {
  addPictureBrowserFavoritesAction,
  listPictureBrowserFolderAction,
  removePictureBrowserFavoriteAction,
  searchPictureBrowserAction,
} from "./gallery-picture-browser-actions";

// Picture Gallery → Picture Browser: the photo archive one folder at a time. A clone of
// Tools → File Center's view (`tools-file-center-view.tsx`), cut down to what reading an
// archive needs — browse, filter, search below, open, download, favorite folders — and
// with one addition: a thumbnail pops up over an image row.
//
// Deliberately NOT here: upload, new folder, copy, move, delete, zip and the jobs that
// run them. The archive holds the household's only copies of these photographs, and
// this module exists to find them, not to manage them (journal-photos/file-store.ts).
//
// The thumbnail: a mouse resting on an image row for a moment, or a finger holding one,
// asks `VirtualFileList` for a preview; `HoverThumbnail` draws it from the browser's
// thumbnail route (the archive's, re-rooted) at the `card` size (an embedded preview when the camera wrote
// one, otherwise a shrink limited across requests — see journal-photos/thumbnail.ts).
//
// Opening a picture (double-click, or a tap when narrow) raises the shared `PhotoViewer`,
// set form, over the pictures in the list as shown — so the arrows walk the folder in
// the order and filter the reader chose. Pictures a browser can't draw still download.
//
// Narrow: the toolbar and filter row wrap, the list drops two columns and grows its rows
// (see VirtualFileList), a tap opens, a hold previews, and the one dialog is the shared
// Modal. Nothing floats beyond the preview card, and there is no extra bottom bar.

const SEARCH_DEBOUNCE_MS = 400;
/** A download link past this many characters risks the server's URL limit. */
const MAX_DOWNLOAD_URL_LENGTH = 7000;

const KIND_ICONS: Record<EntryKind, string> = {
  folder: "folder",
  video: "window",
  image: "photo",
  audio: "vinyl",
  document: "note",
  archive: "copy",
  other: "note",
};

const SORT_KEYS: Record<VirtualFileListSortKey, SortKey> = {
  name: "name",
  size: "size",
  modified: "modifiedAt",
  type: "kind",
};

const dateFormatter = new Intl.DateTimeFormat(undefined, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

function downloadUrl(paths: readonly string[], inline = false): string {
  const params = new URLSearchParams();
  for (const path of paths) params.append("path", path);
  if (inline) params.set("inline", "1");
  return `/api/gallery/picture-browser/download?${params.toString()}`;
}

/**
 * The browser's own thumbnail route, at the size the photo cards use (480px, crisp at
 * 200). Not the archive's `/api/journal/photos/thumb`: the starting folder set on the
 * Configuration section can be anywhere on the NAS, so a path relative to it means
 * nothing to the archive's route.
 */
function thumbnailUrl(path: string): string {
  return `/api/gallery/picture-browser/thumb?${new URLSearchParams({ path, size: "card" }).toString()}`;
}

/** One picture's bytes for the photo viewer's stage: the download route, served inline. */
function photoUrl(path: string): string {
  return downloadUrl([path], true);
}

/** `/2019/06` for a relative path; `/` for the top. */
function displayPath(relative: string): string {
  return `/${relative}`;
}

type Dialog = { kind: "favorite" } | undefined;

export function PictureBrowserView({
  root,
  initialFavorites,
}: {
  /** The starting folder (Configuration section, else the photo archive); blank = not configured. */
  root: string;
  /** The household's favorite folders, shared by everyone with Picture Gallery. */
  initialFavorites: FileCenterFavorite[];
}) {
  const [favorites, setFavorites] = useState<FileCenterFavorite[]>(initialFavorites);
  const [listing, setListing] = useState<FolderListing>();
  const [loadError, setLoadError] = useState<string>();
  const [isLoading, setIsLoading] = useState(root !== "");

  const [query, setQuery] = useState("");
  const [kinds, setKinds] = useState<EntryKind[]>([]);
  const [showHidden, setShowHidden] = useState(false);
  const [includeSubfolders, setIncludeSubfolders] = useState(false);
  const [search, setSearch] = useState<SearchResult>();
  const [searchError, setSearchError] = useState<string>();
  const [isSearching, setIsSearching] = useState(false);

  const [sortKey, setSortKey] = useState<VirtualFileListSortKey>("name");
  const [sortAscending, setSortAscending] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // Tick boxes only when asked for; a click still selects one row without them.
  const [selectMode, setSelectMode] = useState(false);

  const [dialog, setDialog] = useState<Dialog>();
  const [preview, setPreview] = useState<{ path: string; name: string; anchor: HoverThumbnailAnchor }>();
  // The picture open in the photo viewer, as an index into `viewerPhotos`; -1 = closed.
  const [viewerIndex, setViewerIndex] = useState(-1);
  const isCompact = useIsCompact();

  const path = listing?.path ?? "";
  const pathRef = useRef(path);
  useEffect(() => {
    pathRef.current = path;
  }, [path]);

  /** Shows a freshly opened folder: its entries, with the filter and selection reset. */
  const showOpenedFolder = useCallback((result: Awaited<ReturnType<typeof listPictureBrowserFolderAction>>) => {
    setIsLoading(false);
    if (!result.ok || !result.listing) {
      setLoadError(result.error ?? "Could not open that folder.");
      return;
    }
    setLoadError(undefined);
    setListing(result.listing);
    setSelected(new Set());
    setQuery("");
    setIncludeSubfolders(false);
    setSearch(undefined);
  }, []);

  // The latest folder asked for wins: a slow folder answering after a quicker, later
  // one must not drag the reader back to it.
  const openTicket = useRef(0);
  const openFolder = useCallback(
    async (relative: string) => {
      const ticket = ++openTicket.current;
      setIsLoading(true);
      const result = await listPictureBrowserFolderAction(relative);
      if (ticket === openTicket.current) showOpenedFolder(result);
    },
    [showOpenedFolder],
  );

  /** Re-reads the folder shown, keeping the filter and dropping a stale selection. */
  const refresh = useCallback(async () => {
    const shown = pathRef.current;
    const result = await listPictureBrowserFolderAction(shown);
    if (!result.ok || !result.listing || pathRef.current !== shown) return;
    const paths = new Set(result.listing.entries.map((entry) => entry.path));
    setListing(result.listing);
    setSelected((current) => new Set([...current].filter((id) => paths.has(id))));
  }, []);

  // First load. Client-side on purpose: dates are formatted in the reader's time zone,
  // which a server render would disagree with.
  useEffect(() => {
    if (root === "") return;
    let cancelled = false;
    void listPictureBrowserFolderAction("").then((result) => {
      if (!cancelled) showOpenedFolder(result);
    });
    return () => {
      cancelled = true;
    };
  }, [root, showOpenedFolder]);

  // "Include subfolders": a server search, debounced, superseded by the next keystroke.
  const searchTicket = useRef(0);
  useEffect(() => {
    if (!includeSubfolders || query.trim() === "") return;
    const ticket = ++searchTicket.current;
    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      const result = await searchPictureBrowserAction(path, query, showHidden);
      if (ticket !== searchTicket.current) return;
      setIsSearching(false);
      setSearch(result.ok ? result.result : undefined);
      setSearchError(result.ok ? undefined : result.error);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [includeSubfolders, query, path, showHidden]);

  const parsedQuery = useMemo(() => parseFileQuery(query), [query]);
  const searching = includeSubfolders && query.trim() !== "";

  const visibleEntries = useMemo(() => {
    const source: FileCenterEntry[] = searching ? (search?.entries ?? []) : (listing?.entries ?? []);
    const filtered = source.filter(
      (entry) =>
        (showHidden || !entry.hidden) &&
        (kinds.length === 0 || kinds.includes(entry.kind)) &&
        // A server search already applied the query; the open folder is filtered here.
        (searching || isEmptyQuery(parsedQuery) || matchesQuery(parsedQuery, entry)),
    );
    return sortEntries(filtered, { key: SORT_KEYS[sortKey], ascending: sortAscending });
  }, [searching, search, listing, showHidden, kinds, parsedQuery, sortKey, sortAscending]);

  const items = useMemo<VirtualFileListItem[]>(
    () =>
      visibleEntries.map((entry) => ({
        id: entry.path,
        // A search result shows where it is below the folder searched from.
        name: searching && path !== "" ? entry.path.slice(path.length + 1) : searching ? entry.path : entry.name,
        isFolder: entry.isFolder,
        icon: <TreeIcon name={KIND_ICONS[entry.kind]} className="h-4 w-4" />,
        sizeLabel: entry.size === null ? "" : formatBytes(entry.size),
        modifiedLabel: entry.modifiedAt ? dateFormatter.format(new Date(entry.modifiedAt)) : "",
        typeLabel: entry.kind,
        muted: entry.hidden,
      })),
    [visibleEntries, searching, path],
  );

  const entriesById = useMemo(() => new Map(visibleEntries.map((entry) => [entry.path, entry])), [visibleEntries]);
  const selectedEntries = useMemo(() => [...selected].map((id) => entriesById.get(id)).filter((entry): entry is FileCenterEntry => entry !== undefined), [selected, entriesById]);
  const nothingSelected = selected.size === 0;
  const selectedBytes = selectedEntries.reduce((total, entry) => total + (entry.size ?? 0), 0);
  const shownBytes = visibleEntries.reduce((total, entry) => total + (entry.size ?? 0), 0);
  const selectedFolders = selectedEntries.filter((entry) => entry.isFolder);

  /**
   * What the photo viewer walks: the pictures in the list as shown (filter and sort
   * applied), limited to the ones a browser can draw. HEIC, TIFF and camera RAW still
   * download, as before, because the viewer's stage would show nothing for them.
   */
  const viewerPhotos = useMemo<ViewerPhoto[]>(
    () =>
      visibleEntries
        .filter((entry) => entry.kind === "image" && inlineContentType(entry.name) !== undefined)
        .map((entry) => ({ name: entry.name, relativePath: entry.path })),
    [visibleEntries],
  );

  /** Only image rows have a thumbnail; every other row ends any preview showing. */
  const previewItem = useCallback(
    (item: VirtualFileListItem | undefined, anchor?: HoverThumbnailAnchor) => {
      const entry = item ? entriesById.get(item.id) : undefined;
      if (!entry || entry.kind !== "image" || !anchor) {
        setPreview(undefined);
        return;
      }
      setPreview({ path: entry.path, name: entry.name, anchor });
    },
    [entriesById],
  );

  async function removeFavoriteFolder(favorite: FileCenterFavorite) {
    const what = favorite.description ? `${displayPath(favorite.path)} (${favorite.description})` : displayPath(favorite.path);
    if (!window.confirm(`Remove ${what} from the favorite folders? The folder itself is not touched.`)) return;
    const result = await removePictureBrowserFavoriteAction(favorite.id);
    if (result.favorites) setFavorites(result.favorites);
    notifyResult(result, `Removed ${displayPath(favorite.path)} from the favorites`, "remove the favorite");
  }

  function openItem(item: VirtualFileListItem) {
    const entry = entriesById.get(item.id);
    if (!entry) return;
    setPreview(undefined);
    if (entry.isFolder) {
      void openFolder(entry.path);
      return;
    }
    const viewerIndex = viewerPhotos.findIndex((photo) => photo.relativePath === entry.path);
    if (viewerIndex >= 0) {
      setViewerIndex(viewerIndex);
      return;
    }
    if (inlineContentType(entry.name)) window.open(downloadUrl([entry.path], true), "_blank", "noopener");
    else window.location.href = downloadUrl([entry.path]);
  }

  function changeSort(key: VirtualFileListSortKey) {
    if (key === sortKey) setSortAscending((ascending) => !ascending);
    else {
      setSortKey(key);
      setSortAscending(true);
    }
  }

  function downloadSelected() {
    const url = downloadUrl([...selected]);
    if (url.length > MAX_DOWNLOAD_URL_LENGTH) {
      notifyError("download", "Too many items for one download. Select fewer, or download their folder.");
      return;
    }
    window.location.href = url;
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target instanceof HTMLInputElement) return;
    if (event.key === "Escape" && selected.size > 0) setSelected(new Set());
  }

  if (root === "") {
    return <EmptyState>No folder is configured yet — set a starting folder in this module&apos;s Configuration section, or the photo archive in the Journal module&apos;s configuration.</EmptyState>;
  }

  const crumbs = [{ label: listing?.rootName ?? "Top", path: "" }, ...path.split("/").filter(Boolean).map((segment, index, all) => ({ label: segment, path: all.slice(0, index + 1).join("/") }))];

  return (
    <div className="flex flex-col gap-3" onKeyDown={handleKeyDown}>
      <FavoritesCard favorites={favorites} currentPath={path} onOpen={(folder) => void openFolder(folder)} onRemove={(favorite) => void removeFavoriteFolder(favorite)} />

      {/* Where you are. */}
      <div className="flex flex-wrap items-center gap-2">
        <nav aria-label="Folder" className="flex min-w-0 flex-1 flex-wrap items-center gap-1 font-display text-base">
          {crumbs.map((crumb, index) => (
            <span key={crumb.path} className="flex items-center gap-1">
              {index > 0 && <span className="text-line">/</span>}
              <button
                type="button"
                onClick={() => void openFolder(crumb.path)}
                className={`rounded px-1 hover:text-brass ${index === crumbs.length - 1 ? "text-ink" : "text-muted"}`}
              >
                {crumb.label}
              </button>
            </span>
          ))}
          {isLoading && <span className="text-sm text-muted">Loading…</span>}
        </nav>
        <div className="flex flex-wrap gap-2 max-lg:w-full">
          <Button
            size="sm"
            variant="secondary"
            disabled={listing === undefined || listing.parent === null}
            onClick={() => {
              const parent = listing?.parent;
              if (parent !== undefined && parent !== null) void openFolder(parent);
            }}
          >
            ↑ Up
          </Button>
          <Button size="sm" variant="secondary" onClick={() => void refresh()}>
            Refresh
          </Button>
          <Button size="sm" variant={selectMode ? "primary" : "secondary"} ariaPressed={selectMode} onClick={() => setSelectMode((on) => !on)}>
            Select
          </Button>
        </div>
      </div>

      {loadError && <p className="text-sm text-red-400">{loadError}</p>}

      {/* The filter row. */}
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Filter — name, *.jpg, size:>5mb, mod:<30d, type:image"
          aria-label="Filter"
          className="min-w-[14rem] flex-1 rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass max-lg:w-full"
        />
        <div className="flex flex-wrap gap-1" role="group" aria-label="Show only">
          {ENTRY_KINDS.map((kind) => {
            const on = kinds.includes(kind);
            return (
              <button
                key={kind}
                type="button"
                aria-pressed={on}
                onClick={() => setKinds((current) => (on ? current.filter((value) => value !== kind) : [...current, kind]))}
                className={`rounded-full border px-2.5 py-0.5 text-xs ${on ? "border-brass-dark bg-brass-soft text-brass" : "border-line text-muted hover:text-ink"}`}
              >
                {kind}
              </button>
            );
          })}
        </div>
        <label className="flex items-center gap-1.5 text-sm text-muted">
          <input type="checkbox" checked={includeSubfolders} onChange={(event) => setIncludeSubfolders(event.target.checked)} className="accent-brass" />
          Include subfolders
        </label>
        <label className="flex items-center gap-1.5 text-sm text-muted">
          <input type="checkbox" checked={showHidden} onChange={(event) => setShowHidden(event.target.checked)} className="accent-brass" />
          Show hidden
        </label>
      </div>
      {parsedQuery.problems.length > 0 && <p className="text-xs text-muted">Ignored: {parsedQuery.problems.join("; ")}</p>}
      {includeSubfolders && query.trim() === "" && <p className="text-xs text-muted">Type a filter to search every folder below this one.</p>}
      {searchError && searching && <p className="text-sm text-red-400">{searchError}</p>}

      {/* What to do with the selected items. Always shown, never toggled in and out, for
          the same reason as File Center's: a bar appearing on the first click pushed the
          list down under the second click of a double-click. */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-paper-raised px-3 py-2">
        <span className={`mr-auto text-sm max-lg:w-full ${nothingSelected ? "text-muted" : "font-medium text-ink"}`}>
          {nothingSelected
            ? isCompact
              ? selectMode ? "Tap items to tick them. Hold a picture to preview it." : "Tap to open. Hold a picture to preview it."
              : "Double-click to open. Rest on a picture to preview it."
            : `${selected.size.toLocaleString()} selected${selectedBytes > 0 ? ` · ${formatBytes(selectedBytes)}` : ""}`}
        </span>
        <Button size="sm" variant="secondary" disabled={nothingSelected} onClick={downloadSelected}>Download</Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={selectedFolders.length === 0}
          onClick={() => setDialog({ kind: "favorite" })}
          title={nothingSelected || selectedFolders.length > 0 ? "Save the selected folders as favorites" : "Only folders can be favorites"}
        >
          ☆ Favorite
        </Button>
        <Button size="sm" variant="secondary" disabled={nothingSelected} onClick={() => setSelected(new Set())} ariaLabel="Clear the selection">✕</Button>
      </div>

      <VirtualFileList
        items={items}
        selectedIds={selected}
        onSelectionChange={setSelected}
        onOpen={openItem}
        sortKey={sortKey}
        sortAscending={sortAscending}
        onSortChange={changeSort}
        highlight={parsedQuery.words}
        showCheckboxes={selectMode}
        onItemPreview={previewItem}
        ariaLabel="Pictures and folders"
        emptyText={!listing ? "Loading…" : searching && isSearching ? "Searching…" : query || kinds.length ? "Nothing matches the filter." : "This folder is empty."}
      />
      <p className="text-xs text-muted">
        {visibleEntries.length.toLocaleString()} {searching ? "found" : `of ${(listing?.entries.filter((entry) => showHidden || !entry.hidden).length ?? 0).toLocaleString()} items`}
        {shownBytes > 0 ? ` · ${formatBytes(shownBytes)}` : ""}
        {searching && search?.truncated ? " · stopped early — narrow the filter to see the rest" : ""}
        {searching && isSearching ? " · searching…" : ""}
      </p>

      {preview && <HoverThumbnail src={thumbnailUrl(preview.path)} alt={preview.name} anchor={preview.anchor} />}

      {viewerIndex >= 0 && viewerPhotos.length > 0 && (
        <PhotoViewer
          key={viewerIndex}
          photos={viewerPhotos}
          initialIndex={Math.min(viewerIndex, viewerPhotos.length - 1)}
          folderLabel={crumbs[crumbs.length - 1]?.label}
          photoUrl={photoUrl}
          thumbUrl={thumbnailUrl}
          onClose={() => setViewerIndex(-1)}
        />
      )}

      {dialog?.kind === "favorite" && (
        <FavoriteDialog
          folders={selectedFolders.map((entry) => entry.path)}
          skippedFiles={selectedEntries.length - selectedFolders.length}
          existing={favorites}
          onCancel={() => setDialog(undefined)}
          onSave={async (folders) => {
            const result = await addPictureBrowserFavoritesAction({ folders });
            if (result.favorites) setFavorites(result.favorites);
            if (!result.ok) {
              notifyError("save the favorites", result.error);
              return;
            }
            const refused = result.failures ?? [];
            if (refused.length === 0) notifySuccess(`Saved ${folders.length} favorite folder(s)`);
            else notifyWarning(`Saved ${folders.length - refused.length} of ${folders.length} — ${refused.map((failure) => failure.message).join(" ")}`);
            setDialog(undefined);
          }}
        />
      )}
    </div>
  );
}

/**
 * The household's favorite folders in the archive. Always rendered (even empty) so
 * CollapsibleCard's position-keyed remembered state never shifts onto a neighbour.
 *
 * Narrow: each row stacks the description under the path, and ✕ keeps a full tap target.
 */
function FavoritesCard({
  favorites,
  currentPath,
  onOpen,
  onRemove,
}: {
  favorites: FileCenterFavorite[];
  currentPath: string;
  onOpen: (folder: string) => void;
  onRemove: (favorite: FileCenterFavorite) => void;
}) {
  return (
    <CollapsibleCard title={`Favorite folders${favorites.length > 0 ? ` (${favorites.length})` : ""}`} defaultOpen>
      {favorites.length === 0 ? (
        <p className="text-sm text-muted">No favorite folders yet. Select folders below and press ☆ Favorite.</p>
      ) : (
        <ul className="flex max-h-64 flex-col overflow-auto">
          {favorites.map((favorite) => {
            const isHere = favorite.path === currentPath;
            return (
              <li key={favorite.id} className="flex items-center gap-2 border-b border-line last:border-b-0">
                <button
                  type="button"
                  onClick={() => onOpen(favorite.path)}
                  aria-current={isHere ? "location" : undefined}
                  title={`Open ${displayPath(favorite.path)}`}
                  className="flex min-w-0 flex-1 items-center gap-3 rounded px-1 py-1.5 text-left text-sm hover:bg-paper max-lg:flex-col max-lg:items-start max-lg:gap-0.5 max-lg:py-2"
                >
                  <span className="flex min-w-0 items-center gap-2 lg:max-w-[50%] lg:shrink-0">
                    <TreeIcon name="folder" className="h-4 w-4 shrink-0" />
                    <span className={`truncate font-mono ${isHere ? "text-brass" : "text-ink"}`}>{displayPath(favorite.path)}</span>
                  </span>
                  {favorite.description && <span className="min-w-0 truncate text-muted max-lg:whitespace-normal max-lg:pl-6">{favorite.description}</span>}
                </button>
                <button
                  type="button"
                  onClick={() => onRemove(favorite)}
                  aria-label={`Remove ${displayPath(favorite.path)} from the favorites`}
                  title="Remove from the favorites"
                  className="shrink-0 rounded px-2 py-1 text-muted hover:text-red-400 max-lg:min-h-11 max-lg:min-w-11"
                >
                  ✕
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </CollapsibleCard>
  );
}

/** Saving the selected folders as favorites, each with its own optional description. */
function FavoriteDialog({
  folders,
  skippedFiles,
  existing,
  onCancel,
  onSave,
}: {
  folders: string[];
  /** Files in the selection, which can't be favorites. */
  skippedFiles: number;
  existing: FileCenterFavorite[];
  onCancel: () => void;
  onSave: (folders: { path: string; description: string }[]) => Promise<void>;
}) {
  const saved = useMemo(() => new Map(existing.map((favorite) => [favorite.path, favorite])), [existing]);
  const [descriptions, setDescriptions] = useState<Record<string, string>>({});
  const [isBusy, setIsBusy] = useState(false);
  const tooLong = folders.some((folder) => (descriptions[folder] ?? "").trim().length > FAVORITE_DESCRIPTION_MAX);

  return (
    <Modal
      title={`Favorite ${folders.length.toLocaleString()} folder(s)`}
      description="Shared with everyone who uses Picture Gallery. A description is optional."
      onClose={onCancel}
      isBusy={isBusy}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={isBusy}>Cancel</Button>
          <Button
            disabled={isBusy || tooLong}
            onClick={async () => {
              setIsBusy(true);
              await onSave(folders.map((path) => ({ path, description: (descriptions[path] ?? "").trim() })));
              setIsBusy(false);
            }}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {skippedFiles > 0 && <p className="text-xs text-muted">{skippedFiles.toLocaleString()} selected file(s) skipped — only folders can be favorites.</p>}
        {folders.map((folder, index) => {
          const already = saved.get(folder);
          const value = descriptions[folder] ?? "";
          return (
            <label key={folder} className="flex flex-col gap-1 text-sm">
              <span className="flex flex-wrap items-baseline gap-2">
                <span className="truncate font-mono text-ink">{displayPath(folder)}</span>
                {already && <span className="text-xs text-muted">★ already a favorite{already.description ? " — leave blank to keep its description" : ""}</span>}
              </span>
              <input
                autoFocus={index === 0}
                value={value}
                maxLength={FAVORITE_DESCRIPTION_MAX + 50}
                placeholder={already?.description || "Description (optional)"}
                onChange={(event) => setDescriptions((current) => ({ ...current, [folder]: event.target.value }))}
                className="w-full rounded-md border border-line bg-paper px-3 py-1.5 text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
              />
              {value.trim().length > FAVORITE_DESCRIPTION_MAX && <span className="text-xs text-red-400">Keep it under {FAVORITE_DESCRIPTION_MAX} characters.</span>}
            </label>
          );
        })}
      </div>
    </Modal>
  );
}
