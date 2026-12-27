"use client";

// The Library section: nine ways of looking at the same catalog.
//
// One component rather than nine routes, because the views share their whole apparatus --
// the track list, the pager, the player queue -- and differ only in how they group. The
// active view lives in the URL (`?view=`) so a view is linkable and survives a reload,
// which is the same reasoning the Journal module applies to its filter.
//
// Each grouping view is a two-step: pick a group (artist, genre, year, folder), then see
// its tracks. The chosen group also travels in the URL.
//
// Narrow screens keep the same components and restyle with `max-lg:`; the tab strip
// scrolls horizontally rather than becoming a select, so all nine stay one tap away.

import { useCallback, useEffect, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/button";
import { SlotIcon } from "@/components/slot-icon";
import { TreeIcon } from "@/components/tree-icons";
import { ViewModeSwitch, type ViewModeOption } from "@/components/view-mode-switch";
import { getIconSlot, tabSlotId } from "@/lib/icons";
import {
  LIBRARY_VIEWS,
  LIBRARY_VIEW_ICONS,
  LIBRARY_VIEW_INFO,
  isLibraryView,
  movePlaylistEntry,
  parseLibraryColumns,
  type LibraryColumnCount,
  type LibraryFolder,
  type LibraryFolderNode,
  type LibraryGroup,
  type LibraryView,
  type Playlist,
  type Album,
} from "@/lib/music";
import {
  createPlaylistAction,
  deletePlaylistAction,
  getPlaylistTracksAction,
  listAlbumsAction,
  listArtistsAction,
  listFolderTreeAction,
  listFoldersFlatAction,
  listGenresAction,
  listGroupTracksAction,
  listMostPlayedAction,
  listPlaylistsAction,
  listYearsAction,
  removeFromPlaylistAction,
  renamePlaylistAction,
  reorderPlaylistAction,
  searchTracksAction,
} from "./music-actions";
import { PlaylistSelectionBar, useTrackSelection } from "./music-selection";
import { Pager, TrackList, type TrackListRow } from "./music-track-list";

/**
 * One view tab's glyph, as an override-aware slot.
 *
 * Derived rather than named per tab: the strip renders from `LIBRARY_VIEW_ICONS`, so there
 * are eight rows and no call site to name. Falls back to the plain concept if the derived
 * id isn't registered, so adding a view without a slot still draws something.
 */
function LibraryTabIcon({ view, className }: { view: LibraryView; className?: string }) {
  const slot = getIconSlot(tabSlotId("music", view));
  if (slot) return <SlotIcon slot={slot} className={className} />;
  return <TreeIcon name={LIBRARY_VIEW_ICONS[view]} className={className} />;
}

const PAGE_SIZE = 50;

/**
 * The column switcher's options.
 *
 * Bare numerals: the label beside the control already says "Columns", so spelling out
 * "2 columns" on each segment would repeat it three times. Short enough to keep the
 * segmented row on a phone rather than falling back to a full-width picker, which is
 * what `compact="segments"` is for.
 */
const COLUMN_OPTIONS: readonly ViewModeOption<string>[] = [
  { key: "1", label: "1", hint: "One track per row" },
  { key: "2", label: "2", hint: "Two tracks per row" },
  { key: "3", label: "3", hint: "Three tracks per row (two on a narrow screen)" },
];

/** The views whose body is a track list, and so the only ones the switcher applies to. */
const COLUMN_AWARE_VIEWS: readonly LibraryView[] = [
  "all-songs",
  "most-played",
  "artists",
  "genres",
  "years",
  "folders",
  "albums",
  "playlists",
];

export function MusicLibraryView() {
  const router = useRouter();
  const params = useSearchParams();

  const rawView = params.get("view") ?? "all-songs";
  const view: LibraryView = isLibraryView(rawView) ? rawView : "all-songs";
  // `null` means "no group chosen yet"; '' is a real group (the untagged one), so the two
  // cannot be collapsed.
  const groupKey = params.get("group");
  // Parsed in src/lib/music rather than here, so a hand-edited `?cols=12` lands on the
  // default instead of reaching a Tailwind class that doesn't exist.
  const columns = parseLibraryColumns(params.get("cols"));

  // A plain function, not a `useCallback`. The compiler could not preserve the
  // manual memo and so skipped optimizing this whole component — and the memo
  // was buying nothing anyway: `setParams` is only ever called from an event
  // handler, never passed as a dependency to another hook, so a fresh identity
  // per render costs no re-render. Letting the compiler memoize the component
  // is worth more than hand-memoizing one callback inside it.
  const setParams = (next: {
    view?: LibraryView;
    group?: string | null;
    columns?: LibraryColumnCount;
    /** All Songs' search term; "" drops it. */
    q?: string;
  }) => {
      const updated = new URLSearchParams(params.toString());
      if (next.view !== undefined) updated.set("view", next.view);
      if (next.q === "") updated.delete("q");
      else if (next.q !== undefined) updated.set("q", next.q);
      if (next.group === null) updated.delete("group");
      else if (next.group !== undefined) updated.set("group", next.group);
      // One is the default, so it stays out of the URL rather than pinning `cols=1` to
      // every link the reader copies.
      if (next.columns === 1) updated.delete("cols");
      else if (next.columns !== undefined) updated.set("cols", String(next.columns));
      router.replace(`?${updated.toString()}`, { scroll: false });
  };

  // The two tree/grid views never show a track list, and a grouping view shows one only
  // once a group is picked -- offering a column choice that changes nothing on screen
  // would be a dead control, so the switcher appears exactly when it bites.
  const showsTrackList =
    COLUMN_AWARE_VIEWS.includes(view) &&
    (groupKey !== null || view === "all-songs" || view === "most-played" || view === "playlists");

  return (
    <div>
      {/* The nine tabs. Horizontally scrollable when narrow rather than collapsing into a
          select: nine is few enough to keep them all reachable with one tap. */}
      <nav
        aria-label="Library views"
        className="mb-4 flex gap-1 overflow-x-auto border-b border-line pb-2"
      >
        {LIBRARY_VIEWS.map((candidate) => {
          const isActive = candidate === view;
          return (
            <button
              key={candidate}
              type="button"
              onClick={() => setParams({ view: candidate, group: null })}
              title={LIBRARY_VIEW_INFO[candidate].description}
              aria-current={isActive ? "page" : undefined}
              className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm ${
                isActive ? "bg-brass-soft text-brass-dark" : "text-muted hover:bg-brass-soft"
              }`}
            >
              <LibraryTabIcon view={candidate} className="h-4 w-4" />
              <span className="max-lg:hidden">{LIBRARY_VIEW_INFO[candidate].label}</span>
              {/* Narrow keeps the label on the active tab only, so the strip stays short
                  without becoming a row of unlabelled glyphs. */}
              {isActive && <span className="lg:hidden">{LIBRARY_VIEW_INFO[candidate].label}</span>}
            </button>
          );
        })}
      </nav>

      {/* The description and the switcher share a line on a wide screen and stack when
          narrow, so the control never squeezes the sentence into a column of words. */}
      <div className="mb-3 flex items-center justify-between gap-3 max-lg:flex-col max-lg:items-start">
        <p className="text-xs text-muted">{LIBRARY_VIEW_INFO[view].description}</p>
        {showsTrackList && (
          <ViewModeSwitch
            options={COLUMN_OPTIONS}
            value={String(columns)}
            onChange={(key) => setParams({ columns: parseLibraryColumns(key) })}
            label="Columns"
            compact="segments"
            className="shrink-0"
          />
        )}
      </div>

      {view === "all-songs" && (
        <AllSongs columns={columns} urlSearch={params.get("q") ?? ""} onSearch={(q) => setParams({ q })} />
      )}
      {view === "albums" && (
        <Albums
          groupKey={groupKey}
          onPick={(key) => setParams({ group: key })}
          columns={columns}
        />
      )}
      {view === "most-played" && <MostPlayed columns={columns} />}
      {view === "playlists" && <Playlists columns={columns} />}
      {(view === "artists" || view === "genres" || view === "years") && (
        <GroupedView
          view={view}
          groupKey={groupKey}
          onPick={(key) => setParams({ group: key })}
          columns={columns}
        />
      )}
      {view === "folders" && (
        <FoldersFlat
          groupKey={groupKey}
          onPick={(key) => setParams({ group: key })}
          columns={columns}
        />
      )}
      {view === "folder-tree" && <FolderTree />}
    </div>
  );
}

// --- All Songs -----------------------------------------------------------------

/**
 * The term lives in `?q=` (2026-12-26): the hero's search lands here with it, and this
 * box writes it back (a `replace`, so no history entry per search). The URL is the one
 * truth, or the tab, which remembers its full URL, would bring back an old hero search
 * over a newer one typed here.
 */
function AllSongs({
  columns,
  urlSearch,
  onSearch,
}: {
  columns: LibraryColumnCount;
  /** `?q=`, "" when absent. */
  urlSearch: string;
  /** Writes `?q=` ("" drops it). */
  onSearch: (term: string) => void;
}) {
  const [search, setSearch] = useState(urlSearch);
  const [submitted, setSubmitted] = useState(urlSearch);
  const [offset, setOffset] = useState(0);
  // Follow the URL when its term changes under a mounted view (a hero search made
  // while All Songs is showing, or Back).
  const [syncedSearch, setSyncedSearch] = useState(urlSearch);
  if (urlSearch !== syncedSearch) {
    setSyncedSearch(urlSearch);
    setSearch(urlSearch);
    setSubmitted(urlSearch);
    setOffset(0);
  }
  const [page, setPage] = useState<{ rows: TrackListRow[]; totalCount: number }>({
    rows: [],
    totalCount: 0,
  });
  // The search runs in an effect keyed on the submitted term, so there is no pending
  // action to wrap in a transition -- the pager just never shows a loading state here.
  const isLoading = false;
  const selection = useTrackSelection();

  useEffect(() => {
    let cancelled = false;
    void searchTracksAction({
      search: submitted === "" ? undefined : submitted,
      limit: PAGE_SIZE,
      offset,
    }).then((result) => {
      if (!cancelled) {
        setPage({ rows: result.tracks as TrackListRow[], totalCount: result.totalCount });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [submitted, offset]);

  return (
    <div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          setOffset(0);
          setSubmitted(search.trim());
          onSearch(search.trim());
        }}
        className="mb-3 flex flex-wrap items-center gap-2"
      >
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search title, artist, album or filename"
          aria-label="Search the library"
          className="min-w-0 flex-1 rounded-lg border border-line bg-paper px-3 py-2 text-sm text-ink"
        />
        <Button type="submit" disabled={isLoading}>
          Search
        </Button>
        {submitted !== "" && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setSearch("");
              setSubmitted("");
              setOffset(0);
              onSearch("");
            }}
          >
            Clear
          </Button>
        )}
      </form>

      <PlaylistSelectionBar selection={selection} pageTrackIds={page.rows.map((row) => row.id)} />

      <TrackList
        columns={columns}
        rows={page.rows}
        selectable
        selected={selection.selected}
        onToggleSelected={selection.toggle}
        emptyMessage={
          submitted === ""
            ? "The library is empty. Use Scan Music to catalog a folder from the NAS."
            : `Nothing matches "${submitted}".`
        }
      />
      <Pager
        offset={offset}
        shown={page.rows.length}
        totalCount={page.totalCount}
        pageSize={PAGE_SIZE}
        isLoading={isLoading}
        onOffsetChange={setOffset}
      />
    </div>
  );
}

// --- Albums --------------------------------------------------------------------

/**
 * The album wall: a cover grid, then one album's tracks.
 *
 * The only view that leads with an image rather than a text row, because a cover is how
 * anyone actually recognises an album. Covers come from `/api/music/albums/[id]/cover`
 * one request per tile -- `listAlbums` reports `hasCoverImage` WITHOUT reading the BLOB,
 * so a page of 50 albums costs 50 small cached image requests instead of megabytes of
 * base64 in the action's payload (coding-guide.md, per-row images).
 *
 * Narrow screens restyle the same grid with `max-lg:` column counts -- 2 up on a phone,
 * 6 on a desktop. No separate component, so the desktop classes provably cannot regress.
 */
function Albums({
  groupKey,
  onPick,
  columns,
}: {
  groupKey: string | null;
  onPick: (key: string) => void;
  columns: LibraryColumnCount;
}) {
  const [albums, setAlbums] = useState<Album[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [offset, setOffset] = useState(0);
  const [search, setSearch] = useState("");

  useEffect(() => {
    let cancelled = false;
    void listAlbumsAction({
      search: search.trim() === "" ? undefined : search.trim(),
      limit: PAGE_SIZE,
      offset,
    }).then((result) => {
      if (!cancelled) {
        setAlbums(result.albums);
        setTotalCount(result.totalCount);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [search, offset]);

  // An album key is its id, so the label for the heading is looked up in the loaded page
  // and falls back to the id -- the same shape as GroupedView, which cannot be reused
  // here because its rows are text and these are covers.
  if (groupKey !== null) {
    const picked = albums.find((album) => String(album.id) === groupKey);
    const label = picked === undefined ? "Album" : picked.name;
    return <GroupTracks view="albums" groupKey={groupKey} label={label} columns={columns} />;
  }

  return (
    <div>
      <input
        type="search"
        value={search}
        onChange={(event) => {
          setSearch(event.target.value);
          setOffset(0);
        }}
        placeholder="Search albums or album artists"
        aria-label="Search albums"
        className="mb-3 w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm text-ink"
      />

      {albums.length === 0 ? (
        <div className="rounded-xl border border-line p-6">
          <p className="text-sm text-muted">
            {search.trim() === ""
              ? "No albums catalogued yet. Use Scan Music to catalog a folder from the NAS."
              : `No album matches "${search.trim()}".`}
          </p>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {albums.map((album) => (
            <li key={album.id}>
              <button
                type="button"
                onClick={() => onPick(String(album.id))}
                className="group w-full text-left"
              >
                {/* Sleeve with a vinyl record peeking out behind it; the record slides
                    out a little on hover. */}
                <span className="relative block aspect-[1.2/1] w-full">
                  <span
                    aria-hidden="true"
                    className="absolute right-0 top-[4%] flex aspect-square h-[92%] items-center justify-center rounded-full shadow-md transition-transform duration-300 group-hover:translate-x-[6%]"
                    /* Black vinyl is a physical colour like cover art, not a theme colour,
                       so it is literal. Three layers: a conic sheen (two opposite light
                       wedges, as light catches a real record), fine light/dark groove
                       lines, and a near-black base. */
                    style={{
                      backgroundColor: "#0b0b0c",
                      backgroundImage:
                        "conic-gradient(from 35deg, rgba(255,255,255,0) 0deg, rgba(255,255,255,0.22) 28deg, rgba(255,255,255,0) 62deg, rgba(255,255,255,0) 180deg, rgba(255,255,255,0.18) 208deg, rgba(255,255,255,0) 242deg, rgba(255,255,255,0) 360deg), repeating-radial-gradient(circle at center, rgba(255,255,255,0.09) 0 0.5px, rgba(0,0,0,0.35) 0.5px 1.1px, rgba(255,255,255,0.03) 1.1px 1.8px)",
                    }}
                  >
                    {/* Smooth lead-in at the rim, the gaps between tracks, and the
                        run-out ring beside the label. */}
                    <span className="absolute inset-[3%] rounded-full border-[3px] border-black/60" />
                    <span className="absolute inset-[18%] rounded-full border-2 border-black/55" />
                    <span className="absolute inset-[27%] rounded-full border-2 border-black/55" />
                    <span className="absolute inset-[33%] rounded-full border-[3px] border-black/70" />
                    {/* Centre label: solid red with a darker rim and the spindle hole. */}
                    <span className="flex h-[32%] w-[32%] items-center justify-center rounded-full border-2 border-[#7a0910] bg-[#d1202a]">
                      <span className="h-[14%] w-[14%] min-h-[3px] min-w-[3px] rounded-full bg-ink" />
                    </span>
                  </span>
                  <span className="absolute left-0 top-0 block aspect-square h-full overflow-hidden rounded-lg border border-line bg-ink shadow-md">
                    {album.hasCoverImage ? (
                      /* A plain <img>, not next/image: the bytes come from our own
                         authenticated route, so there is nothing for the optimizer to
                         fetch or cache at build time. */
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={`/api/music/albums/${album.id}/cover`}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover transition group-hover:opacity-90"
                      />
                    ) : (
                      /* No cover: the album's name, large, is the face of the sleeve. */
                      <span className="flex h-full w-full items-center justify-center p-3 pb-9 pt-9">
                        <span className="line-clamp-4 break-words text-center text-lg font-bold leading-tight text-paper">
                          {album.name}
                        </span>
                      </span>
                    )}
                    {/* Track count, upper right. */}
                    <span className="absolute right-1.5 top-1.5 rounded-full bg-ink/80 px-2 py-0.5 text-[11px] font-medium text-paper">
                      {album.trackCount} {album.trackCount === 1 ? "track" : "tracks"}
                    </span>
                    {/* Artist, lower right. */}
                    <span className="absolute bottom-1.5 right-1.5 max-w-[calc(100%-0.75rem)] truncate rounded-full bg-ink/80 px-2 py-0.5 text-[11px] font-medium text-paper">
                      {album.albumArtist === "" ? "Unknown artist" : album.albumArtist}
                    </span>
                  </span>
                </span>
                <span className="mt-1.5 block truncate text-sm text-ink">{album.name}</span>
                {album.releaseYear !== undefined && (
                  <span className="block text-xs text-muted">{album.releaseYear}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}

      <Pager
        offset={offset}
        shown={albums.length}
        totalCount={totalCount}
        pageSize={PAGE_SIZE}
        isLoading={false}
        onOffsetChange={setOffset}
      />
    </div>
  );
}

// --- Most Played ---------------------------------------------------------------

function MostPlayed({ columns }: { columns: LibraryColumnCount }) {
  const [offset, setOffset] = useState(0);
  const [page, setPage] = useState<{ rows: TrackListRow[]; totalCount: number }>({
    rows: [],
    totalCount: 0,
  });
  const selection = useTrackSelection();

  useEffect(() => {
    let cancelled = false;
    void listMostPlayedAction({ limit: PAGE_SIZE, offset }).then((result) => {
      if (!cancelled) {
        setPage({ rows: result.tracks as TrackListRow[], totalCount: result.totalCount });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [offset]);

  return (
    <div>
      <PlaylistSelectionBar selection={selection} pageTrackIds={page.rows.map((row) => row.id)} />
      <TrackList
        columns={columns}
        rows={page.rows}
        showPlayCount
        selectable
        selected={selection.selected}
        onToggleSelected={selection.toggle}
        emptyMessage="Nothing has been played yet. Play something and it will show up here."
      />
      {/* Says what the number means, because "started" is not the same as "listened to"
          and the difference is invisible otherwise. */}
      {page.rows.length > 0 && (
        <p className="mt-2 text-xs text-muted">
          Counted when a track starts playing, so browsing through a folder adds to these.
        </p>
      )}
      <Pager
        offset={offset}
        shown={page.rows.length}
        totalCount={page.totalCount}
        pageSize={PAGE_SIZE}
        isLoading={false}
        onOffsetChange={setOffset}
      />
    </div>
  );
}

// --- Artists / Genres / Years --------------------------------------------------

function GroupedView({
  view,
  groupKey,
  onPick,
  columns,
}: {
  view: "artists" | "genres" | "years";
  groupKey: string | null;
  onPick: (key: string) => void;
  columns: LibraryColumnCount;
}) {
  const [groups, setGroups] = useState<LibraryGroup[]>([]);
  const [totalGroups, setTotalGroups] = useState(0);
  const [groupOffset, setGroupOffset] = useState(0);
  const [search, setSearch] = useState("");

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (view === "artists") {
        const result = await listArtistsAction({
          search: search.trim() === "" ? undefined : search.trim(),
          limit: PAGE_SIZE,
          offset: groupOffset,
        });
        if (!cancelled) {
          setGroups(result.groups);
          setTotalGroups(result.totalCount);
        }
        return;
      }
      // Genres and years are tens of rows, not thousands, so they load whole.
      const result = view === "genres" ? await listGenresAction() : await listYearsAction();
      if (!cancelled) {
        setGroups(result);
        setTotalGroups(result.length);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [view, search, groupOffset]);

  if (groupKey !== null) {
    const label = groups.find((group) => group.key === groupKey)?.label ?? groupKey;
    return <GroupTracks view={view} groupKey={groupKey} label={label} columns={columns} />;
  }

  return (
    <div>
      {view === "artists" && (
        <input
          type="search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setGroupOffset(0);
          }}
          placeholder="Search artists"
          aria-label="Search artists"
          className="mb-3 w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm text-ink"
        />
      )}

      {groups.length === 0 ? (
        <div className="rounded-xl border border-line p-6">
          <p className="text-sm text-muted">Nothing catalogued yet.</p>
        </div>
      ) : (
        <ul className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
          {groups.map((group) => (
            <li key={group.key || "(none)"}>
              <button
                type="button"
                onClick={() => onPick(group.key)}
                className="flex w-full items-center justify-between gap-2 rounded-lg border border-line px-3 py-2 text-left hover:bg-brass-soft"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm text-ink">{group.label}</span>
                  {group.detail !== undefined && (
                    <span className="block truncate text-xs text-muted">{group.detail}</span>
                  )}
                </span>
                <span className="shrink-0 font-mono text-xs text-muted">{group.trackCount}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {view === "artists" && (
        <Pager
          offset={groupOffset}
          shown={groups.length}
          totalCount={totalGroups}
          pageSize={PAGE_SIZE}
          isLoading={false}
          onOffsetChange={setGroupOffset}
        />
      )}
    </div>
  );
}

function GroupTracks({
  view,
  groupKey,
  label,
  columns,
}: {
  view: LibraryView;
  groupKey: string;
  label: string;
  columns: LibraryColumnCount;
}) {
  const [offset, setOffset] = useState(0);
  const [page, setPage] = useState<{ rows: TrackListRow[]; totalCount: number }>({
    rows: [],
    totalCount: 0,
  });
  // Same selection affordance as All Songs: picking an artist and pushing the lot into a
  // playlist is the obvious thing to want once you are looking at one.
  const selection = useTrackSelection();

  useEffect(() => {
    let cancelled = false;
    void listGroupTracksAction({ view, key: groupKey, limit: PAGE_SIZE, offset }).then(
      (result) => {
        if (!cancelled) {
          setPage({ rows: result.tracks as TrackListRow[], totalCount: result.totalCount });
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [view, groupKey, offset]);

  return (
    <div>
      <h3 className="mb-2 font-display text-lg text-ink">{label}</h3>
      <PlaylistSelectionBar selection={selection} pageTrackIds={page.rows.map((row) => row.id)} />
      <TrackList
        columns={columns}
        rows={page.rows}
        selectable
        selected={selection.selected}
        onToggleSelected={selection.toggle}
        emptyMessage="No tracks here."
      />
      <Pager
        offset={offset}
        shown={page.rows.length}
        totalCount={page.totalCount}
        pageSize={PAGE_SIZE}
        isLoading={false}
        onOffsetChange={setOffset}
      />
    </div>
  );
}

// --- Folders (flat) ------------------------------------------------------------

function FoldersFlat({
  groupKey,
  onPick,
  columns,
}: {
  groupKey: string | null;
  onPick: (key: string) => void;
  columns: LibraryColumnCount;
}) {
  const [folders, setFolders] = useState<LibraryFolder[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [offset, setOffset] = useState(0);
  const [search, setSearch] = useState("");

  useEffect(() => {
    let cancelled = false;
    void listFoldersFlatAction({
      search: search.trim() === "" ? undefined : search.trim(),
      limit: PAGE_SIZE,
      offset,
    }).then((result) => {
      if (!cancelled) {
        setFolders(result.folders);
        setTotalCount(result.totalCount);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [search, offset]);

  if (groupKey !== null) {
    return (
      <GroupTracks
        view="folders"
        groupKey={groupKey}
        label={groupKey || "(library root)"}
        columns={columns}
      />
    );
  }

  return (
    <div>
      <input
        type="search"
        value={search}
        onChange={(event) => {
          setSearch(event.target.value);
          setOffset(0);
        }}
        placeholder="Search folder paths"
        aria-label="Search folders"
        className="mb-3 w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm text-ink"
      />

      {folders.length === 0 ? (
        <div className="rounded-xl border border-line p-6">
          <p className="text-sm text-muted">No folders catalogued yet.</p>
        </div>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {folders.map((folder) => (
            <li key={folder.relativePath || "(root)"}>
              <button
                type="button"
                onClick={() => onPick(folder.relativePath)}
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-brass-soft"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm text-ink">{folder.name}</span>
                  <span className="block truncate text-xs text-muted">
                    {folder.relativePath || "(library root)"}
                  </span>
                </span>
                <span className="shrink-0 font-mono text-xs text-muted">
                  {folder.trackCount}
                  {folder.totalTrackCount !== folder.trackCount && ` (${folder.totalTrackCount})`}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <Pager
        offset={offset}
        shown={folders.length}
        totalCount={totalCount}
        pageSize={PAGE_SIZE}
        isLoading={false}
        onOffsetChange={setOffset}
      />
    </div>
  );
}

// --- Folder Hierarchy ----------------------------------------------------------

function FolderTree() {
  const [breadcrumb, setBreadcrumb] = useState<string[]>([]);
  const [children, setChildren] = useState<LibraryFolderNode[]>([]);
  const current = breadcrumb.join("/");

  useEffect(() => {
    let cancelled = false;
    void listFolderTreeAction(current).then((nodes) => {
      if (!cancelled) setChildren(nodes);
    });
    return () => {
      cancelled = true;
    };
  }, [current]);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-1 text-xs">
        <button
          type="button"
          onClick={() => setBreadcrumb([])}
          className="rounded px-2 py-1 text-brass-dark hover:bg-brass-soft"
        >
          All music
        </button>
        {breadcrumb.map((segment, index) => (
          <span key={`${segment}-${index}`} className="flex items-center gap-1">
            <span className="text-muted">/</span>
            <button
              type="button"
              onClick={() => setBreadcrumb(breadcrumb.slice(0, index + 1))}
              className="rounded px-2 py-1 text-brass-dark hover:bg-brass-soft"
            >
              {segment}
            </button>
          </span>
        ))}
      </div>

      {children.length > 0 && (
        <ul className="mb-4 divide-y divide-line rounded-xl border border-line">
          {children.map((node) => (
            <li key={node.relativePath} className="flex items-center gap-2 px-3 py-2">
              <TreeIcon name="database" className="h-4 w-4 shrink-0 text-muted" />
              <span className="min-w-0 flex-1 truncate text-sm text-ink">{node.name}</span>
              <span className="shrink-0 font-mono text-xs text-muted">
                {node.totalTrackCount}
              </span>
              {node.hasChildren && (
                <button
                  type="button"
                  onClick={() => setBreadcrumb([...breadcrumb, node.name])}
                  className="rounded px-2 py-1 text-xs text-brass-dark hover:bg-brass-soft"
                >
                  Open
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* Tracks sitting directly in the folder we are standing in. */}
      {/* The tree view keeps one column: its body is a folder tree beside the tracks,
          so there is no switcher here to honour. */}
      {current !== "" && (
        <GroupTracks view="folder-tree" groupKey={current} label={current} columns={1} />
      )}
      {current === "" && children.length === 0 && (
        <div className="rounded-xl border border-line p-6">
          <p className="text-sm text-muted">Nothing catalogued yet.</p>
        </div>
      )}
    </div>
  );
}

// --- Playlists -----------------------------------------------------------------

function Playlists({ columns }: { columns: LibraryColumnCount }) {
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [openId, setOpenId] = useState<number | undefined>(undefined);
  const [name, setName] = useState("");
  const [message, setMessage] = useState<string | undefined>(undefined);
  const [isBusy, startBusy] = useTransition();
  // The playlist being renamed, held as a draft so Cancel can leave the row untouched.
  // Name and description together, because `renamePlaylistAction` writes both and the
  // Gallery's album rename -- the same two fields -- edits both.
  const [editing, setEditing] = useState<
    { id: number; name: string; description: string } | undefined
  >(undefined);

  const refresh = useCallback(async () => {
    const rows = await listPlaylistsAction();
    setPlaylists(rows);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void listPlaylistsAction().then((rows) => {
      if (!cancelled) setPlaylists(rows);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (openId !== undefined) {
    return (
      <PlaylistDetail
        columns={columns}
        playlistId={openId}
        onBack={() => {
          setOpenId(undefined);
          void refresh();
        }}
      />
    );
  }

  return (
    <div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          setMessage(undefined);
          startBusy(async () => {
            const result = await createPlaylistAction({ name });
            if ("error" in result) setMessage(result.error);
            else {
              setName("");
              await refresh();
            }
          });
        }}
        className="mb-3 flex flex-wrap items-center gap-2"
      >
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="New playlist name"
          aria-label="New playlist name"
          className="min-w-0 flex-1 rounded-lg border border-line bg-paper px-3 py-2 text-sm text-ink"
        />
        <Button type="submit" disabled={isBusy || name.trim() === ""}>
          Create
        </Button>
      </form>

      {message !== undefined && <p className="mb-2 text-xs text-muted">{message}</p>}

      {playlists.length === 0 ? (
        <div className="rounded-xl border border-line p-6">
          <p className="text-sm text-muted">
            No playlists yet. Create one above, then add tracks to it from any view.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {playlists.map((playlist) =>
            editing?.id === playlist.id ? (
              <li key={playlist.id} className="px-3 py-2">
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    setMessage(undefined);
                    startBusy(async () => {
                      const result = await renamePlaylistAction({
                        playlistId: playlist.id,
                        name: editing.name,
                        description: editing.description,
                      });
                      if ("error" in result) setMessage(result.error);
                      else {
                        setEditing(undefined);
                        await refresh();
                      }
                    });
                  }}
                  className="flex flex-col gap-2"
                >
                  <input
                    value={editing.name}
                    onChange={(event) =>
                      setEditing({ ...editing, name: event.target.value })
                    }
                    aria-label={`Rename ${playlist.name}`}
                    autoFocus
                    className="min-w-0 rounded-lg border border-line bg-paper px-3 py-2 text-sm text-ink"
                  />
                  <input
                    value={editing.description}
                    onChange={(event) =>
                      setEditing({ ...editing, description: event.target.value })
                    }
                    placeholder="Description (optional)"
                    aria-label={`Description for ${playlist.name}`}
                    className="min-w-0 rounded-lg border border-line bg-paper px-3 py-2 text-sm text-ink"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <Button type="submit" disabled={isBusy || editing.name.trim() === ""}>
                      Save
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => {
                        setEditing(undefined);
                        setMessage(undefined);
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                </form>
              </li>
            ) : (
              <li key={playlist.id} className="flex items-center gap-2 px-3 py-2">
                <button
                  type="button"
                  onClick={() => setOpenId(playlist.id)}
                  className="min-w-0 flex-1 text-left"
                >
                  <span className="block truncate text-sm text-ink">{playlist.name}</span>
                  <span className="block truncate text-xs text-muted">
                    {playlist.trackCount} {playlist.trackCount === 1 ? "track" : "tracks"}
                    {playlist.description !== "" && ` - ${playlist.description}`}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMessage(undefined);
                    setEditing({
                      id: playlist.id,
                      name: playlist.name,
                      description: playlist.description,
                    });
                  }}
                  className="rounded px-2 py-1 text-xs text-muted hover:text-ink"
                >
                  Rename
                </button>
                <button
                  type="button"
                  onClick={() =>
                    startBusy(async () => {
                      await deletePlaylistAction(playlist.id);
                      await refresh();
                    })
                  }
                  className="rounded px-2 py-1 text-xs text-muted hover:text-ink"
                >
                  Delete
                </button>
              </li>
            ),
          )}
        </ul>
      )}
    </div>
  );
}

function PlaylistDetail({
  playlistId,
  onBack,
  columns,
}: {
  playlistId: number;
  onBack: () => void;
  columns: LibraryColumnCount;
}) {
  const [state, setState] = useState<{
    playlist?: Playlist;
    rows: (TrackListRow & { playlistTrackId: number })[];
  }>({ rows: [] });
  const [isBusy, startBusy] = useTransition();

  const load = useCallback(async () => {
    const result = await getPlaylistTracksAction(playlistId);
    setState({
      playlist: result.playlist,
      rows: result.entries.map((entry) => ({
        ...(entry.track as TrackListRow),
        playlistTrackId: entry.entry.playlistTrackId,
      })),
    });
  }, [playlistId]);

  useEffect(() => {
    let cancelled = false;
    void getPlaylistTracksAction(playlistId).then((result) => {
      if (cancelled) return;
      setState({
        playlist: result.playlist,
        rows: result.entries.map((entry) => ({
          ...(entry.track as TrackListRow),
          playlistTrackId: entry.entry.playlistTrackId,
        })),
      });
    });
    return () => {
      cancelled = true;
    };
  }, [playlistId]);

  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <Button variant="secondary" onClick={onBack}>
          Back
        </Button>
        <h3 className="font-display text-lg text-ink">{state.playlist?.name ?? "Playlist"}</h3>
      </div>

      <TrackList
        columns={columns}
        rows={state.rows}
        emptyMessage="This playlist is empty. Add tracks to it from All Songs or any other view."
        onRemove={(row) => {
          const entryId = (row as TrackListRow & { playlistTrackId: number }).playlistTrackId;
          startBusy(async () => {
            await removeFromPlaylistAction(entryId);
            await load();
          });
        }}
        onMove={(row, direction) => {
          const entryId = (row as TrackListRow & { playlistTrackId: number }).playlistTrackId;
          const nextOrder = movePlaylistEntry(
            state.rows.map((entry) => entry.playlistTrackId),
            entryId,
            direction,
          );
          // The move is applied locally first so the row travels under the pointer
          // instead of after a round trip -- the reorder is a position rewrite that
          // cannot partially apply, so there is nothing to roll back on failure.
          // `load()` afterwards is what reconciles with the server.
          setState((previous) => ({
            ...previous,
            rows: nextOrder
              .map((id) => previous.rows.find((entry) => entry.playlistTrackId === id))
              .filter(
                (entry): entry is TrackListRow & { playlistTrackId: number } =>
                  entry !== undefined,
              ),
          }));
          startBusy(async () => {
            await reorderPlaylistAction({
              playlistId,
              orderedPlaylistTrackIds: nextOrder,
            });
            await load();
          });
        }}
      />
      {isBusy && <p className="mt-2 text-xs text-muted">Working...</p>}
    </div>
  );
}
