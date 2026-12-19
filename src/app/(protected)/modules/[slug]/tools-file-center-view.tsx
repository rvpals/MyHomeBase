"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent } from "react";
import { BulkConfirm } from "@/components/bulk-confirm";
import { Button } from "@/components/button";
import { CollapsibleCard } from "@/components/collapsible-card";
import { EmptyState } from "@/components/empty-state";
import { FolderBrowser } from "@/components/folder-browser";
import { Modal } from "@/components/modal";
import { Progress3D } from "@/components/progress-3d";
import { notifyError, notifyResult, notifySuccess, notifyWarning } from "@/components/toast-notify";
import { TreeIcon } from "@/components/tree-icons";
import { useIsCompact } from "@/components/viewport-context";
import { VirtualFileList, type VirtualFileListItem, type VirtualFileListSortKey } from "@/components/virtual-file-list";
// Pure leaves only — the `@/lib/file-center` barrel pulls in `node:fs`.
import { isEmptyQuery, matchesQuery, parseFileQuery, sortEntries, type SortKey } from "@/lib/file-center/filter";
import { inlineContentType } from "@/lib/file-center/kinds";
import { validateEntryName } from "@/lib/file-center/names";
import { FAVORITE_DESCRIPTION_MAX } from "@/lib/file-center/schema";
import { ENTRY_KINDS, type ConflictPolicy, type EntryKind, type FileCenterEntry, type FileCenterFavorite, type FolderListing, type JobSnapshot, type SearchResult, type ZipCompression } from "@/lib/file-center/types";
import { formatBytes } from "@/lib/system-info/format-bytes";
import {
  addFileCenterFavoritesAction,
  browseFileCenterFoldersAction,
  cancelFileCenterJobAction,
  createFileCenterFolderAction,
  listFileCenterFolderAction,
  listFileCenterJobsAction,
  removeFileCenterFavoriteAction,
  searchFileCenterAction,
  startFileCenterJobAction,
} from "./tools-file-center-actions";

// Tools → File Center: one folder at a time, filtered in the browser as you type, with
// copy / move / delete / zip running as background jobs on the server.
//
// What lives where: the folder listing is fetched whole (names are cheap; the list only
// draws what is on screen), so filtering, sorting and "Show hidden" never round-trip.
// "Include subfolders" is the exception — that search runs on the server. Anything that
// changes files goes through a job, polled once a second while one runs.
//
// Narrow: the toolbar and filter row wrap, the list drops two columns and grows its rows
// (see VirtualFileList), and every dialog is the shared Modal. Nothing floats and there is
// no extra bottom bar — the shared section bar owns the bottom edge.

const JOB_POLL_MS = 1000;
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
  return `/api/tools/file-center/download?${params.toString()}`;
}

/** `/Movies/Old` for a relative path; `/` for the root. */
function displayPath(relative: string): string {
  return `/${relative}`;
}

function todayStamp(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

interface UploadRow {
  id: number;
  name: string;
  sent: number;
  total: number;
  status: "waiting" | "sending" | "done" | "failed";
  message?: string;
}

/** Sends one file with progress. `fetch` can't report upload progress; XHR can. */
function sendFile(folder: string, file: File, onProgress: (sent: number) => void): Promise<{ ok: boolean; error?: string; path?: string; renamed?: boolean }> {
  return new Promise((resolve) => {
    const request = new XMLHttpRequest();
    request.open("POST", `/api/tools/file-center/upload?folder=${encodeURIComponent(folder)}`);
    request.setRequestHeader("x-upload-filename", encodeURIComponent(file.name));
    request.upload.onprogress = (event) => onProgress(event.loaded);
    request.onload = () => {
      try {
        resolve(JSON.parse(request.responseText));
      } catch {
        resolve({ ok: false, error: `The server answered ${request.status}.` });
      }
    };
    request.onerror = () => resolve({ ok: false, error: "The connection dropped." });
    request.send(file);
  });
}

type Dialog = { kind: "copy" | "move" } | { kind: "zip" } | { kind: "delete" } | { kind: "new-folder" } | { kind: "favorite" } | undefined;

export function ToolsFileCenterView({
  root,
  maxUploadBytes,
  initialJobs,
  initialFavorites,
}: {
  /** The admin's root folder; blank = File Center is off. */
  root: string;
  maxUploadBytes: number;
  initialJobs: JobSnapshot[];
  /** The household's favorite folders, shared by everyone with Tools. */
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

  const [jobs, setJobs] = useState<JobSnapshot[]>(initialJobs);
  const [uploads, setUploads] = useState<UploadRow[]>([]);
  const [dialog, setDialog] = useState<Dialog>();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isCompact = useIsCompact();

  const path = listing?.path ?? "";
  // The folder shown NOW, for work that finishes later (an upload, a job): refreshing
  // with the path from when it started would jump the reader back to that folder.
  const pathRef = useRef(path);
  useEffect(() => {
    pathRef.current = path;
  }, [path]);

  /** Shows a freshly opened folder: its entries, with the filter and selection reset. */
  const showOpenedFolder = useCallback((result: Awaited<ReturnType<typeof listFileCenterFolderAction>>) => {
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
      const result = await listFileCenterFolderAction(relative);
      if (ticket === openTicket.current) showOpenedFolder(result);
    },
    [showOpenedFolder],
  );

  /** Re-reads the folder shown, keeping the filter and dropping a stale selection. */
  const refresh = useCallback(async () => {
    const shown = pathRef.current;
    const result = await listFileCenterFolderAction(shown);
    if (!result.ok || !result.listing || pathRef.current !== shown) return;
    const paths = new Set(result.listing.entries.map((entry) => entry.path));
    setListing(result.listing);
    setSelected((current) => new Set([...current].filter((id) => paths.has(id))));
  }, []);

  // First load. Client-side on purpose: dates are formatted in the reader's time zone,
  // which a server render would disagree with.
  // State is set only once the answer arrives, never synchronously in the effect.
  useEffect(() => {
    if (root === "") return;
    let cancelled = false;
    void listFileCenterFolderAction("").then((result) => {
      if (!cancelled) showOpenedFolder(result);
    });
    return () => {
      cancelled = true;
    };
  }, [root, showOpenedFolder]);

  // Polls while a job runs; a job finishing refreshes the folder and says how it went.
  const anyRunning = jobs.some((job) => job.status === "running");
  const runningIdsRef = useRef(new Set(initialJobs.filter((job) => job.status === "running").map((job) => job.id)));
  useEffect(() => {
    if (!anyRunning) return;
    const timer = window.setInterval(async () => {
      const next = await listFileCenterJobsAction();
      setJobs(next);
      for (const job of next) {
        if (!runningIdsRef.current.has(job.id) || job.status === "running") continue;
        runningIdsRef.current.delete(job.id);
        if (job.status === "completed" && job.failureCount === 0) notifySuccess(`${job.label} — done`);
        else if (job.status === "completed") notifyWarning(`${job.label} — done, ${job.failureCount} problem(s)`);
        else if (job.status === "failed") notifyError(job.label.toLowerCase(), job.error);
        void refresh();
      }
    }, JOB_POLL_MS);
    return () => window.clearInterval(timer);
  }, [anyRunning, refresh]);

  // "Include subfolders": a server search, debounced, superseded by the next keystroke.
  const searchTicket = useRef(0);
  useEffect(() => {
    if (!includeSubfolders || query.trim() === "") return;
    const ticket = ++searchTicket.current;
    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      const result = await searchFileCenterAction(path, query, showHidden);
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
  const inRecycle = path.split("/")[0]?.toLowerCase() === "#recycle";
  const selectedFolders = selectedEntries.filter((entry) => entry.isFolder);

  async function removeFavoriteFolder(favorite: FileCenterFavorite) {
    const what = favorite.description ? `${displayPath(favorite.path)} (${favorite.description})` : displayPath(favorite.path);
    if (!window.confirm(`Remove ${what} from the favorite folders? The folder itself is not touched.`)) return;
    const result = await removeFileCenterFavoriteAction(favorite.id);
    if (result.favorites) setFavorites(result.favorites);
    notifyResult(result, `Removed ${displayPath(favorite.path)} from the favorites`, "remove the favorite");
  }

  function openItem(item: VirtualFileListItem) {
    const entry = entriesById.get(item.id);
    if (!entry) return;
    if (entry.isFolder) {
      void openFolder(entry.path);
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
      notifyError("download", "Too many items for one download. Zip them first, then download the zip.");
      return;
    }
    window.location.href = url;
  }

  async function startJob(input: Parameters<typeof startFileCenterJobAction>[0]): Promise<boolean> {
    const result = await startFileCenterJobAction(input);
    if (!result.ok || result.jobId === undefined) {
      notifyError("start that", result.error);
      return false;
    }
    runningIdsRef.current.add(result.jobId);
    setJobs(await listFileCenterJobsAction());
    setSelected(new Set());
    return true;
  }

  async function uploadFiles(files: File[]) {
    if (files.length === 0) return;
    const folder = path;
    const firstId = Date.now();
    const rows: UploadRow[] = files.map((file, index) => ({
      id: firstId + index,
      name: file.name,
      sent: 0,
      total: file.size,
      status: file.size > maxUploadBytes ? "failed" : "waiting",
      message: file.size > maxUploadBytes ? `Bigger than the ${formatBytes(maxUploadBytes)} upload limit.` : undefined,
    }));
    setUploads((current) => [...rows, ...current.filter((row) => row.status === "sending" || row.status === "waiting")]);
    const update = (id: number, patch: Partial<UploadRow>) => setUploads((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));

    // One at a time: several parallel streams to one NAS disk are slower in total.
    let failed = rows.filter((row) => row.status === "failed").length;
    for (const [index, file] of files.entries()) {
      const row = rows[index];
      if (row.status === "failed") continue;
      update(row.id, { status: "sending" });
      const result = await sendFile(folder, file, (sent) => update(row.id, { sent }));
      if (!result.ok) failed += 1;
      update(row.id, result.ok ? { status: "done", sent: file.size, message: result.renamed ? `Saved as ${result.path?.split("/").pop()}` : undefined } : { status: "failed", message: result.error });
    }
    if (failed === 0) notifySuccess(`Uploaded ${files.length} file(s) to ${displayPath(folder)}`);
    else notifyWarning(`${files.length - failed} of ${files.length} file(s) uploaded — see the list for the rest.`);
    if (pathRef.current === folder) void refresh();
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (event.dataTransfer.files.length > 0) void uploadFiles([...event.dataTransfer.files]);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target instanceof HTMLInputElement) return;
    if (event.key === "Delete" && selected.size > 0) setDialog({ kind: "delete" });
    if (event.key === "Escape" && selected.size > 0) setSelected(new Set());
  }

  if (root === "") {
    return (
      <EmptyState>
        File Center is switched off. An administrator can turn it on by choosing its folder at
        Administration → Configuration → Application.
      </EmptyState>
    );
  }

  const crumbs = [{ label: listing?.rootName ?? "Top", path: "" }, ...path.split("/").filter(Boolean).map((segment, index, all) => ({ label: segment, path: all.slice(0, index + 1).join("/") }))];

  return (
    <div className="flex flex-col gap-3" onKeyDown={handleKeyDown}>
      <JobsPanel jobs={jobs} onOpenFolder={(folder) => void openFolder(folder)} />
      <UploadsPanel uploads={uploads} onClear={() => setUploads((current) => current.filter((row) => row.status === "sending" || row.status === "waiting"))} />
      <FavoritesCard favorites={favorites} currentPath={path} onOpen={(folder) => void openFolder(folder)} onRemove={(favorite) => void removeFavoriteFolder(favorite)} />

      {/* Where you are, and what you can add here. */}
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
          <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: "new-folder" })} disabled={!listing}>
            New folder
          </Button>
          <Button size="sm" onClick={() => fileInputRef.current?.click()} disabled={!listing}>
            Upload
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            hidden
            onChange={(event) => {
              void uploadFiles([...(event.target.files ?? [])]);
              event.target.value = "";
            }}
          />
        </div>
      </div>

      {loadError && <p className="text-sm text-red-400">{loadError}</p>}

      {/* The filter row. */}
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Filter — name, *.mkv, size:>1gb, mod:<30d, type:video"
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

      {/* What to do with the selected items. Always shown, never toggled in and out: a bar
          appearing on the first click pushed the list down, so the second click of a
          double-click landed on the row above and opened the wrong folder. */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-paper-raised px-3 py-2">
        <span className={`mr-auto text-sm max-lg:w-full ${nothingSelected ? "text-muted" : "font-medium text-ink"}`}>
          {nothingSelected
            ? isCompact
              ? selectMode ? "Tap items to tick them." : "Tap a folder to open it."
              : "Double-click a folder to open it."
            : `${selected.size.toLocaleString()} selected${selectedBytes > 0 ? ` · ${formatBytes(selectedBytes)}` : ""}`}
        </span>
        <Button size="sm" variant="secondary" disabled={nothingSelected} onClick={() => setDialog({ kind: "copy" })}>Copy to…</Button>
        <Button size="sm" variant="secondary" disabled={nothingSelected} onClick={() => setDialog({ kind: "move" })}>Move to…</Button>
        <Button size="sm" variant="secondary" disabled={nothingSelected} onClick={() => setDialog({ kind: "zip" })}>Zip</Button>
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
        <Button size="sm" variant="danger" disabled={nothingSelected} onClick={() => setDialog({ kind: "delete" })}>Delete</Button>
        <Button size="sm" variant="secondary" disabled={nothingSelected} onClick={() => setSelected(new Set())} ariaLabel="Clear the selection">✕</Button>
      </div>

      <div onDragOver={(event) => event.preventDefault()} onDrop={handleDrop}>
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
          ariaLabel="Files and folders"
          emptyText={!listing ? "Loading…" : searching && isSearching ? "Searching…" : query || kinds.length ? "Nothing matches the filter." : "This folder is empty. Drop files here to upload them."}
        />
      </div>
      <p className="text-xs text-muted">
        {visibleEntries.length.toLocaleString()} {searching ? "found" : `of ${(listing?.entries.filter((entry) => showHidden || !entry.hidden).length ?? 0).toLocaleString()} items`}
        {shownBytes > 0 ? ` · ${formatBytes(shownBytes)}` : ""}
        {searching && search?.truncated ? " · stopped early — narrow the filter to see the rest" : ""}
        {searching && isSearching ? " · searching…" : ""}
      </p>

      {(dialog?.kind === "copy" || dialog?.kind === "move") && (
        <TransferDialog
          mode={dialog.kind}
          count={selected.size}
          startFolder={path}
          onCancel={() => setDialog(undefined)}
          onStart={async (destination, conflict) => {
            if (await startJob({ kind: dialog.kind, sources: [...selected], destination, conflict })) setDialog(undefined);
          }}
        />
      )}
      {dialog?.kind === "zip" && (
        <ZipDialog
          count={selected.size}
          startFolder={path}
          defaultName={`${selectedEntries.length === 1 ? selectedEntries[0].name.replace(/\.[^.]+$/, "") : crumbs[crumbs.length - 1].label}-${todayStamp()}`}
          onCancel={() => setDialog(undefined)}
          onStart={async (destination, archiveName, compression) => {
            if (await startJob({ kind: "zip", sources: [...selected], destination, archiveName, compression })) setDialog(undefined);
          }}
        />
      )}
      {dialog?.kind === "delete" && (
        <DeleteDialog
          count={selected.size}
          folders={selectedEntries.filter((entry) => entry.isFolder).length}
          alwaysPermanent={inRecycle}
          onCancel={() => setDialog(undefined)}
          onConfirm={async (permanent) => {
            if (await startJob({ kind: "delete", sources: [...selected], permanent })) setDialog(undefined);
          }}
        />
      )}
      {dialog?.kind === "favorite" && (
        <FavoriteDialog
          folders={selectedFolders.map((entry) => entry.path)}
          skippedFiles={selectedEntries.length - selectedFolders.length}
          existing={favorites}
          onCancel={() => setDialog(undefined)}
          onSave={async (folders) => {
            const result = await addFileCenterFavoritesAction({ folders });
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
      {dialog?.kind === "new-folder" && (
        <NewFolderDialog
          onCancel={() => setDialog(undefined)}
          onCreate={async (name) => {
            const result = await createFileCenterFolderAction(path, name);
            if (notifyResult(result, `Created ${name}`, "create the folder")) {
              setDialog(undefined);
              void refresh();
            }
            return result.ok ? undefined : result.error;
          }}
        />
      )}
    </div>
  );
}

function JobsPanel({ jobs, onOpenFolder }: { jobs: JobSnapshot[]; onOpenFolder: (folder: string) => void }) {
  const [cancelling, setCancelling] = useState<number>();
  if (jobs.length === 0) return null;
  return (
    <section aria-label="Jobs" className="flex flex-col gap-2 rounded-lg border border-line bg-paper-raised p-3">
      {jobs.slice(0, 5).map((job) => {
        const useBytes = job.totalBytes > 0;
        const resultFolder = job.resultPath?.includes("/") ? job.resultPath.slice(0, job.resultPath.lastIndexOf("/")) : "";
        return (
          <div key={job.id} className="flex flex-col gap-1 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium text-ink">{job.label}</span>
              <span className="flex items-center gap-2 text-xs text-muted">
                {job.status === "running" && (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={cancelling === job.id}
                    onClick={async () => {
                      setCancelling(job.id);
                      notifyResult(await cancelFileCenterJobAction(job.id), "Cancelling…", "cancel the job");
                    }}
                  >
                    Cancel
                  </Button>
                )}
                {job.status === "completed" && (job.failureCount ? `Done, ${job.failureCount} problem(s)` : "Done")}
                {job.status === "cancelled" && "Cancelled"}
                {job.status === "failed" && <span className="text-red-400">Failed: {job.error}</span>}
                {job.resultPath && (
                  <button type="button" className="text-brass-dark hover:underline" onClick={() => onOpenFolder(resultFolder)}>
                    Show
                  </button>
                )}
              </span>
            </div>
            {job.status === "running" && (
              <>
                <Progress3D
                  size="sm"
                  value={job.totalItems === 0 && job.totalBytes === 0 ? undefined : useBytes ? job.doneBytes : job.doneItems}
                  max={useBytes ? job.totalBytes : job.totalItems}
                  ariaLabel={`${job.label} progress`}
                />
                <span className="truncate text-xs text-muted">
                  {job.doneItems.toLocaleString()} / {job.totalItems.toLocaleString()} files
                  {useBytes ? ` · ${formatBytes(job.doneBytes)} / ${formatBytes(job.totalBytes)}` : ""}
                  {job.current ? ` · ${job.current}` : ""}
                </span>
              </>
            )}
            {job.failures.length > 0 && (
              <details className="text-xs text-muted">
                <summary className="cursor-pointer">Problems ({job.failureCount})</summary>
                <ul className="mt-1 max-h-40 overflow-auto pl-4">
                  {job.failures.map((failure, index) => (
                    <li key={index}>
                      <span className="font-mono">/{failure.path}</span> — {failure.message}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        );
      })}
    </section>
  );
}

function UploadsPanel({ uploads, onClear }: { uploads: UploadRow[]; onClear: () => void }) {
  if (uploads.length === 0) return null;
  const busy = uploads.some((row) => row.status === "sending" || row.status === "waiting");
  return (
    <section aria-label="Uploads" className="flex flex-col gap-2 rounded-lg border border-line bg-paper-raised p-3 text-sm">
      <div className="flex items-center justify-between">
        <span className="font-medium text-ink">Uploads</span>
        {!busy && (
          <button type="button" className="text-xs text-brass-dark hover:underline" onClick={onClear}>
            Clear
          </button>
        )}
      </div>
      {uploads.map((row) => (
        <div key={row.id} className="flex flex-col gap-1">
          <div className="flex justify-between gap-2 text-xs">
            <span className="truncate text-ink">{row.name}</span>
            <span className={row.status === "failed" ? "text-red-400" : "text-muted"}>
              {row.status === "failed" ? row.message : row.status === "done" ? (row.message ?? "Done") : row.status === "waiting" ? "Waiting" : `${formatBytes(row.sent)} / ${formatBytes(row.total)}`}
            </span>
          </div>
          {row.status === "sending" && <Progress3D size="sm" value={row.sent} max={row.total} ariaLabel={`Uploading ${row.name}`} />}
        </div>
      ))}
    </section>
  );
}

/** The destination row shared by Copy/Move and Zip: the folder, and a Choose… picker. */
function DestinationField({ value, onChange }: { value: string; onChange: (relative: string) => void }) {
  const [isBrowsing, setIsBrowsing] = useState(false);
  return (
    <div className="flex flex-col gap-1 text-sm">
      <span className="font-medium text-ink">Destination</span>
      <div className="flex items-center gap-2 max-lg:flex-col max-lg:items-stretch">
        <span className="flex-1 truncate rounded-md border border-line bg-paper px-3 py-1.5 font-mono text-ink">{displayPath(value)}</span>
        <Button size="sm" variant="secondary" onClick={() => setIsBrowsing(true)}>
          Choose…
        </Button>
      </div>
      {isBrowsing && (
        <FolderBrowser
          startPath={displayPath(value)}
          onBrowse={browseFileCenterFoldersAction}
          onCancel={() => setIsBrowsing(false)}
          onPick={(picked) => {
            onChange(picked.replace(/^\/+/, ""));
            setIsBrowsing(false);
          }}
          hint="Folders inside the File Center folder."
        />
      )}
    </div>
  );
}

function TransferDialog({
  mode,
  count,
  startFolder,
  onCancel,
  onStart,
}: {
  mode: "copy" | "move";
  count: number;
  startFolder: string;
  onCancel: () => void;
  onStart: (destination: string, conflict: ConflictPolicy) => Promise<void>;
}) {
  const [destination, setDestination] = useState(startFolder);
  const [conflict, setConflict] = useState<ConflictPolicy>("rename");
  const [isBusy, setIsBusy] = useState(false);
  const verb = mode === "copy" ? "Copy" : "Move";
  return (
    <Modal
      title={`${verb} ${count.toLocaleString()} item(s)`}
      onClose={onCancel}
      isBusy={isBusy}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={isBusy}>Cancel</Button>
          <Button
            disabled={isBusy}
            onClick={async () => {
              setIsBusy(true);
              await onStart(destination, conflict);
              setIsBusy(false);
            }}
          >
            {verb}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <DestinationField value={destination} onChange={setDestination} />
        <fieldset className="flex flex-col gap-1.5 text-sm">
          <legend className="mb-1 font-medium text-ink">If an item with the same name is already there</legend>
          {(
            [
              ["rename", "Keep both — the new one gets a (2) name"],
              ["skip", "Skip it"],
              ["overwrite", "Replace it (folders are merged)"],
            ] as const
          ).map(([value, label]) => (
            <label key={value} className="flex items-center gap-2 text-ink">
              <input type="radio" name="conflict" checked={conflict === value} onChange={() => setConflict(value)} className="accent-brass" />
              {label}
            </label>
          ))}
        </fieldset>
        <p className="text-xs text-muted">
          {mode === "move"
            ? "On the same disk a move is instant. Across disks each file is copied first, and the original is removed only once its copy is complete."
            : "Each file is written under a temporary name and renamed when complete, so a half-copied file never appears."}{" "}
          It runs in the background — you can keep working.
        </p>
      </div>
    </Modal>
  );
}

function ZipDialog({
  count,
  startFolder,
  defaultName,
  onCancel,
  onStart,
}: {
  count: number;
  startFolder: string;
  defaultName: string;
  onCancel: () => void;
  onStart: (destination: string, archiveName: string, compression: ZipCompression) => Promise<void>;
}) {
  const [destination, setDestination] = useState(startFolder);
  const [name, setName] = useState(defaultName);
  const [compression, setCompression] = useState<ZipCompression>("auto");
  const [isBusy, setIsBusy] = useState(false);
  const problem = name.trim() === "" ? "Type a name for the zip." : validateEntryName(name.trim());
  return (
    <Modal
      title={`Zip ${count.toLocaleString()} item(s)`}
      onClose={onCancel}
      isBusy={isBusy}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={isBusy}>Cancel</Button>
          <Button
            disabled={isBusy || problem !== undefined}
            onClick={async () => {
              setIsBusy(true);
              await onStart(destination, name.trim(), compression);
              setIsBusy(false);
            }}
          >
            Create zip
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-ink">Name</span>
          <span className="flex items-center gap-1">
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="w-full rounded-md border border-line bg-paper px-3 py-1.5 text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
            />
            <span className="text-muted">.zip</span>
          </span>
          {problem && <span className="text-xs text-red-400">{problem}</span>}
        </label>
        <DestinationField value={destination} onChange={setDestination} />
        <fieldset className="flex flex-col gap-1.5 text-sm">
          <legend className="mb-1 font-medium text-ink">Compression</legend>
          <label className="flex items-center gap-2 text-ink">
            <input type="radio" name="compression" checked={compression === "auto"} onChange={() => setCompression("auto")} className="accent-brass" />
            Automatic — store photos, videos and music as they are, compress the rest
          </label>
          <label className="flex items-center gap-2 text-ink">
            <input type="radio" name="compression" checked={compression === "store"} onChange={() => setCompression("store")} className="accent-brass" />
            None — fastest
          </label>
        </fieldset>
        <p className="text-xs text-muted">
          The zip is written on the NAS while each file is read, so a big folder never has to fit in memory. A name that is taken
          gets a (2). To take files to this device instead, use Download.
        </p>
      </div>
    </Modal>
  );
}

function DeleteDialog({
  count,
  folders,
  alwaysPermanent,
  onCancel,
  onConfirm,
}: {
  count: number;
  folders: number;
  alwaysPermanent: boolean;
  onCancel: () => void;
  onConfirm: (permanent: boolean) => Promise<void>;
}) {
  const [permanent, setPermanent] = useState(alwaysPermanent);
  const [isBusy, setIsBusy] = useState(false);
  return (
    <BulkConfirm
      title="Delete these items?"
      description={
        alwaysPermanent
          ? "These are already in #recycle, so they are deleted for good."
          : "They go to the #recycle folder, keeping their folders, so they can be put back."
      }
      count={count}
      noun={{ one: "item", many: "items" }}
      caveat={
        <div className="flex flex-col gap-2">
          {folders > 0 && <span>{folders} of them {folders === 1 ? "is a folder" : "are folders"} — everything inside goes too.</span>}
          {!alwaysPermanent && (
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={permanent} onChange={(event) => setPermanent(event.target.checked)} className="accent-brass" />
              Delete permanently instead
            </label>
          )}
        </div>
      }
      confirmLabel={permanent ? "Delete permanently" : "Delete"}
      isBusy={isBusy}
      onCancel={onCancel}
      onConfirm={async () => {
        setIsBusy(true);
        await onConfirm(permanent);
        setIsBusy(false);
      }}
    />
  );
}

/**
 * The household's favorite folders. Always rendered (even empty) so CollapsibleCard's
 * position-keyed remembered state never shifts onto a neighbour.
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
      description="Shared with everyone who uses Tools. A description is optional."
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

function NewFolderDialog({ onCancel, onCreate }: { onCancel: () => void; onCreate: (name: string) => Promise<string | undefined> }) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();
  const [isBusy, setIsBusy] = useState(false);
  const problem = name === "" ? undefined : validateEntryName(name.trim());

  async function create() {
    setIsBusy(true);
    setError(await onCreate(name.trim()));
    setIsBusy(false);
  }

  return (
    <Modal
      title="New folder"
      size="sm"
      onClose={onCancel}
      isBusy={isBusy}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={isBusy}>Cancel</Button>
          <Button onClick={() => void create()} disabled={isBusy || name.trim() === "" || problem !== undefined}>
            Create
          </Button>
        </>
      }
    >
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium text-ink">Name</span>
        <input
          autoFocus
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && name.trim() !== "" && !problem) void create();
          }}
          className="w-full rounded-md border border-line bg-paper px-3 py-1.5 text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
        />
        {(problem ?? error) && <span className="text-xs text-red-400">{problem ?? error}</span>}
      </label>
    </Modal>
  );
}
