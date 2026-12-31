"use client";

import { useState, useTransition } from "react";
import { useStoredValue, writeStoredValue } from "@/components/use-stored-value";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { DataGrid, type DataGridColumn } from "@/components/data-grid";
import { StarRating } from "@/components/star-rating";
import { ViewModeSwitch, type ViewModeOption } from "@/components/view-mode-switch";
import { PenGlyph, XGlyph } from "@/components/document-action-icons";
import { Modal } from "@/components/modal";
import { RowActionBar, type RowAction } from "@/components/row-action-bar";
import { TaxonomyChipRow } from "@/components/taxonomy-icon";
import { TreeIcon } from "@/components/tree-icons";
import { notifyResult } from "@/components/toast-notify";
import { useIsCompact } from "@/components/viewport-context";
import { formatBytes } from "@/lib/system-info/format-bytes";
// Pure leaves, not the barrels: `@/lib/video` and `@/lib/video-library` re-export
// server-only code (the repository, the roots' settings readers).
import { VIDEO_LANGUAGE_LABELS, formatDuration, type VideoKindFilter } from "@/lib/video-library/schema";
import type { ResumePoint, Video, VideoAlbumSummary, VideoScreenshot, VideoTaxonomyItem } from "@/lib/video-library/types";
import type { VideoPrefillTemplate } from "@/lib/video-library/prefill";
import { PAGE_CONTAINER } from "../../page-container";
import { deleteVideoAction, setFavoriteAction } from "./video-library-actions";
import { VideoLibraryAlbumDialog } from "./video-library-album-dialog";
import { VideoLibraryCard, VideoThumbnail } from "./video-library-card";
import { VideoLibraryCoverFlow } from "./video-library-cover-flow";
import { VideoLibraryPlayButtons } from "./video-library-play-buttons";
import { VideoLibraryRandomPanel } from "./video-library-random-panel";
import { VideoResumeLabel } from "./video-library-resume";
import { videoLibraryEditHref } from "./video-library-sections";

// Video Library → Home screen: every video, filtered by the URL (so a filtered list
// survives a refresh and can be bookmarked), each playable in place. Mirrors the
// Document Library's home screen; the row actions dock into the title cell the same way.
//
// Narrow: the grid's compact list layout — thumbnail leading, title and length on line
// one, code / VR / taxonomy on line two — with the action bar static under the title.
//
// A View switch (per device) redraws the same filtered videos:
//   - List: the grid above.
//   - Cards: `VideoLibraryCard`s in a filling grid, with the row actions but no
//     tick-boxes — bulk actions stay on the List. Desktop only, so a stored "cards"
//     choice never turns a phone into a stack of full-width cards; a phone shows List.
//   - CoverFlow: the shared `CoverFlow` — a 3D row on a desktop, a swipeable card stack
//     on a phone. Clicking the centre cover opens the editor (2026-12-09).
// A phone's switch offers List | CoverFlow.

const INPUT_CLASS =
  "rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";

const BASE_PATH = "/modules/video-library";

/** name -> icon url, from the taxonomy lists the page already has. `?v=` busts the 5-minute cache. */
function iconUrls(items: VideoTaxonomyItem[], segment: "categories" | "tags"): Map<string, string> {
  const urls = new Map<string, string>();
  for (const item of items) {
    if (!item.hasIcon) continue;
    urls.set(
      item.name.toLowerCase(),
      `/api/video-library/${segment}/${encodeURIComponent(item.name)}/icon?v=${encodeURIComponent(item.updatedAt)}`,
    );
  }
  return urls;
}

// ---------------------------------------------------------------------------
// List, Cards or CoverFlow, remembered per device
// ---------------------------------------------------------------------------
//
// `localStorage`, not the URL: how this screen looks is a per-device preference, and a
// shared link to a filtered list should open in whichever shape the reader prefers. Read
// through the shared `useStoredValue` (no render with the wrong value, and safe during SSR).

type VideoLibraryViewMode = "list" | "cards" | "coverflow";

const VIEW_MODE_KEY = "video-library:view-mode";

const LIST_OPTION: ViewModeOption<VideoLibraryViewMode> = {
  key: "list",
  label: "List",
  hint: "One video per row, with sortable columns",
};
const COVERFLOW_OPTION: ViewModeOption<VideoLibraryViewMode> = {
  key: "coverflow",
  label: "CoverFlow",
  hint: "Flip through the covers in 3D",
};

const VIEW_MODE_OPTIONS: readonly ViewModeOption<VideoLibraryViewMode>[] = [
  LIST_OPTION,
  { key: "cards", label: "Cards", hint: "A thumbnail card per video" },
  COVERFLOW_OPTION,
];

/** A phone has no Cards: a full-width card per video is just a worse list. */
const COMPACT_VIEW_MODE_OPTIONS: readonly ViewModeOption<VideoLibraryViewMode>[] = [LIST_OPTION, COVERFLOW_OPTION];

function readViewMode(stored: string | null): VideoLibraryViewMode {
  return stored === "cards" || stored === "coverflow" ? stored : "list";
}

function chooseViewMode(next: VideoLibraryViewMode) {
  writeStoredValue(VIEW_MODE_KEY, next);
}

export function VideoLibraryMainView({
  videos,
  playPaths,
  screenshots,
  categories,
  tags,
  search,
  category,
  tag,
  actors,
  actor,
  kind,
  showShortVideos,
  customViews,
  customViewId,
  isLibraryConfigured,
  albums,
  resume,
}: {
  videos: Video[];
  /** Each video's full server path, for the player. Built on the server from the setting. */
  playPaths: Record<number, string[]>;
  /** Each video's screenshots in slot order, for the CoverFlow view's screenshot flow. */
  screenshots: Record<number, VideoScreenshot[]>;
  /** This reader's saved spots, by video id (migration 0201). */
  resume: Record<number, ResumePoint>;
  categories: VideoTaxonomyItem[];
  tags: VideoTaxonomyItem[];
  search: string;
  category: string;
  tag: string;
  /** Every actor name on a video (migration 0205), for the Actor filter. */
  actors: string[];
  /** The `?actor=` filter; `""` is everyone. */
  actor: string;
  kind: VideoKindFilter;
  /** `?shorts=1` (2026-12-11): short videos are left off Home unless this is on. */
  showShortVideos: boolean;
  /** Every custom view (2026-12-17), for the Custom View filter. */
  customViews: VideoPrefillTemplate[];
  /** The `?customView=` filter, when it names a view that exists. */
  customViewId: number | undefined;
  isLibraryConfigured: boolean;
  /** Every album, for the Add to album dialog. */
  albums: VideoAlbumSummary[];
}) {
  const router = useRouter();
  const isCompact = useIsCompact();
  const storedViewMode = readViewMode(useStoredValue(VIEW_MODE_KEY));
  const viewMode: VideoLibraryViewMode = isCompact && storedViewMode === "cards" ? "list" : storedViewMode;
  const [isPending, startTransition] = useTransition();
  const [searchText, setSearchText] = useState(search);
  // The hero's search (2026-12-26) changes `?search=` while this view stays mounted,
  // so the box follows the URL whenever the URL's term changes under it.
  const [syncedSearch, setSyncedSearch] = useState(search);
  if (search !== syncedSearch) {
    setSyncedSearch(search);
    setSearchText(search);
  }
  const [pendingDelete, setPendingDelete] = useState<Video>();
  const [alsoDeleteFile, setAlsoDeleteFile] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  /** The Add to album dialog: for one row, or a ticked selection. */
  const [albumDialog, setAlbumDialog] = useState<{ videoIds: number[]; subject: string }>();
  /** The "🎲 Random video" panel above the list (2026-12-23). */
  const [isRandomOpen, setIsRandomOpen] = useState(false);

  const categoryIcons = iconUrls(categories, "categories");
  const tagIcons = iconUrls(tags, "tags");

  function applyFilters(next: {
    search?: string;
    category?: string;
    tag?: string;
    actor?: string;
    kind?: VideoKindFilter;
    showShortVideos?: boolean;
    customViewId?: number | undefined;
  }) {
    const value = { search: searchText, category, tag, actor, kind, showShortVideos, customViewId, ...next };
    const params = new URLSearchParams();
    if (value.search.trim() !== "") params.set("search", value.search.trim());
    if (value.category !== "") params.set("category", value.category);
    if (value.tag !== "") params.set("tag", value.tag);
    if (value.actor !== "") params.set("actor", value.actor);
    if (value.kind !== "all") params.set("kind", value.kind);
    if (value.showShortVideos) params.set("shorts", "1");
    if (value.customViewId !== undefined) params.set("customView", String(value.customViewId));
    const query = params.toString();
    router.push(query === "" ? BASE_PATH : `${BASE_PATH}?${query}`);
  }

  function confirmDelete() {
    if (!pendingDelete) return;
    const { id } = pendingDelete;
    setError(undefined);
    startTransition(async () => {
      const result = await deleteVideoAction(id, alsoDeleteFile);
      notifyResult(result, alsoDeleteFile ? "Video deleted" : "Video moved to the bin", "delete the video");
      if (!result.ok) {
        setError(result.error ?? "Could not delete that video.");
        return;
      }
      setPendingDelete(undefined);
      setNotice(result.message);
      router.refresh();
    });
  }

  function setFavorite(videoIds: number[], isFavorite: boolean, after?: () => void) {
    setError(undefined);
    startTransition(async () => {
      const result = await setFavoriteAction(videoIds, isFavorite);
      notifyResult(result, isFavorite ? "Added to Favorites" : "Removed from Favorites", "change the favourites");
      if (!result.ok) {
        setError(result.error ?? "Could not change the favourites.");
        return;
      }
      after?.();
      router.refresh();
    });
  }

  function videoActions(row: Video): RowAction[] {
    return [
      {
        key: "favorite",
        // A STATE glyph, so a bare TreeIcon, never a slot — outline vs solid is the state
        // (the gallery's heart does the same; see ALWAYS_CLASSIC in tree-icons.tsx).
        icon: <TreeIcon name={row.isFavorite ? "heart-filled" : "heart"} className={`h-4 w-4 ${row.isFavorite ? "text-brass-dark" : ""}`} />,
        hint: row.isFavorite ? `Remove “${row.title}” from Favorites` : `Add “${row.title}” to Favorites`,
        onClick: () => setFavorite([row.id], !row.isFavorite),
        isDisabled: isPending,
      },
      {
        key: "album",
        icon: <TreeIcon name="album" className="h-4 w-4" />,
        hint: `Add “${row.title}” to an album`,
        onClick: () => setAlbumDialog({ videoIds: [row.id], subject: row.title }),
      },
      { key: "edit", icon: <PenGlyph className="h-4 w-4" />, hint: `Edit “${row.title}”`, href: videoLibraryEditHref(row.id) },
      {
        key: "delete",
        icon: <XGlyph className="h-4 w-4" />,
        hint: `Delete “${row.title}”`,
        onClick: () => {
          setPendingDelete(row);
          setAlsoDeleteFile(false);
          setError(undefined);
        },
        isDanger: true,
        isDisabled: isPending,
      },
    ];
  }

  /**
   * The title cell's content without the action bar — shared by the cell and the record
   * view. The video ID pill leads. `isFullDescription` lifts the 3-line clamp (the
   * record view shows everything).
   */
  function renderTitleBody(row: Video, { isFullDescription = false }: { isFullDescription?: boolean } = {}) {
    return (
      <>
        <span className="flex flex-wrap items-center gap-2">
          {row.videoCode !== "" && (
            <span className="rounded bg-brass-soft px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-brass-dark">
              {row.videoCode}
            </span>
          )}
          <span className="text-ink">{row.title}</span>
          {row.isVr && (
            <span className="rounded bg-emerald-400/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-300">
              VR
            </span>
          )}
          {/* Display-only badge: shown when the entry carries the "Uncensor" tag (case-insensitive). */}
          {row.tags.some((tag) => tag.trim().toLowerCase() === "uncensor") && (
            <span className="rounded bg-rose-400/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-rose-300">
              Uncensor
            </span>
          )}
          {row.personalRating > 0 && <StarRating value={row.personalRating} size="sm" label="Personal rating" />}
        </span>
        {/* Wrapped at a reading width and clamped to 3 lines, so a long description no
            longer stretches the column to its full length on one line. */}
        {row.description !== "" && (
          <span
            className={`max-w-md text-xs text-muted ${isFullDescription ? "whitespace-pre-line" : "line-clamp-3"}`}
            title={isFullDescription ? undefined : row.description}
          >
            {row.description}
          </span>
        )}
        {resume[row.id] && <VideoResumeLabel resume={resume[row.id]} className="mt-1" />}
        {isLibraryConfigured && (
          <VideoLibraryPlayButtons
            video={row}
            playPaths={playPaths[row.id] ?? []}
            resume={resume[row.id]}
            className="mt-1 self-start"
          />
        )}
      </>
    );
  }

  const columns: DataGridColumn<Video>[] = [
    {
      key: "thumbnail",
      compact: "leading",
      // Named, not "": the column picker labels each entry with its header, and a blank
      // one left an unlabelled checkbox that hid the thumbnails with no way to tell.
      header: "Thumbnail",
      value: (row) => (row.hasThumbnail ? 1 : 0),
      render: (row) => <VideoThumbnail video={row} className="h-12 w-20" />,
      renderCompact: (row) => <VideoThumbnail video={row} className="h-10 w-16" />,
      excludeFromRecordView: true,
    },
    {
      key: "title",
      compact: "title",
      renderCompact: (row) => row.title,
      header: "Title",
      value: (row) => row.title,
      searchValue: (row) => `${row.videoCode} ${row.description}`,
      // Desktop: the action bar floats on hover at the cell's upper right, over the
      // reserved pr-32. Narrow: static under the title, always shown.
      render: (row) => (
        <div className="group relative flex flex-col pr-32 max-lg:pr-0">
          {renderTitleBody(row)}
          <RowActionBar
            label={`Actions for “${row.title}”`}
            className="max-lg:pointer-events-auto max-lg:relative max-lg:mt-2 max-lg:self-start max-lg:opacity-100"
            actions={videoActions(row)}
          />
        </div>
      ),
      renderRecord: (row) => <div className="flex flex-col">{renderTitleBody(row, { isFullDescription: true })}</div>,
    },
    {
      key: "length",
      compact: "trailing",
      header: "Length",
      value: (row) => row.durationSeconds,
      render: (row) => <span className="tabular-nums text-muted">{formatDuration(row.durationSeconds)}</span>,
    },
    {
      key: "language",
      compact: "meta",
      header: "Language",
      value: (row) => VIDEO_LANGUAGE_LABELS[row.language],
      render: (row) => (
        <span className="text-muted">
          {VIDEO_LANGUAGE_LABELS[row.language]}
          {row.hasCaptions && (
            <span className="ml-1.5 rounded border border-line px-1 text-[10px] uppercase" title="Captions available">
              CC
            </span>
          )}
        </span>
      ),
    },
    {
      key: "categories",
      compact: "meta",
      header: "Categories",
      value: (row) => row.categories.join(", "),
      render: (row) => (
        <TaxonomyChipRow kind="category" size="md" items={row.categories.map((name) => ({ name, url: categoryIcons.get(name.toLowerCase()) }))} />
      ),
    },
    {
      key: "tags",
      compact: "meta",
      header: "Tags",
      value: (row) => row.tags.join(", "),
      render: (row) => <TaxonomyChipRow kind="tag" size="md" items={row.tags.map((name) => ({ name, url: tagIcons.get(name.toLowerCase()) }))} />,
    },
    {
      key: "actors",
      compact: "meta",
      header: "Actors",
      value: (row) => row.actors.join(", "),
      render: (row) => <span className="text-muted">{row.actors.join(", ")}</span>,
    },
    {
      key: "size",
      compact: "detail",
      header: "Size",
      value: (row) => row.fileSizeBytes,
      render: (row) => <span className="tabular-nums text-muted">{formatBytes(row.fileSizeBytes)}</span>,
    },
    {
      key: "updated",
      compact: "detail",
      header: "Updated",
      value: (row) => row.updatedAt,
      render: (row) => <span className="text-muted">{row.updatedAt.slice(0, 10)}</span>,
    },
  ];

  const isFiltered = search !== "" || category !== "" || tag !== "" || actor !== "" || kind !== "all" || customViewId !== undefined;

  return (
    <div className={PAGE_CONTAINER}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-2 max-lg:w-full">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium uppercase tracking-wide text-muted">Search</span>
              <input
                className={INPUT_CLASS}
                value={searchText}
                placeholder="Video ID, title, description or actor"
                onChange={(event) => setSearchText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") applyFilters({ search: event.currentTarget.value });
                }}
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium uppercase tracking-wide text-muted">Kind</span>
              <select
                className={INPUT_CLASS}
                value={kind}
                onChange={(event) => applyFilters({ kind: event.target.value as VideoKindFilter })}
              >
                <option value="all">All videos</option>
                <option value="vr">VR only</option>
                <option value="flat">Flat only</option>
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium uppercase tracking-wide text-muted">Category</span>
              <select className={INPUT_CLASS} value={category} onChange={(event) => applyFilters({ category: event.target.value })}>
                {/* The blank option first: a value matching no option would show the first category as if chosen. */}
                <option value="">All categories</option>
                {categories.map((item) => (
                  <option key={item.name} value={item.name}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium uppercase tracking-wide text-muted">Tag</span>
              <select className={INPUT_CLASS} value={tag} onChange={(event) => applyFilters({ tag: event.target.value })}>
                <option value="">All tags</option>
                {tags.map((item) => (
                  <option key={item.name} value={item.name}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium uppercase tracking-wide text-muted">Actor</span>
              <select className={INPUT_CLASS} value={actor} onChange={(event) => applyFilters({ actor: event.target.value })}>
                <option value="">All actors</option>
                {/* A ?actor= naming no current actor still filters; show it so the box tells the truth. */}
                {actor !== "" && !actors.some((name) => name.toLowerCase() === actor.toLowerCase()) && (
                  <option value={actor}>{actor}</option>
                )}
                {actors.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>

            {/* Custom View (2026-12-17): narrows to the videos holding a view's values — the
                rule is in the lib (custom-view-filter.ts). Only shown once a view exists. */}
            {customViews.length > 0 && (
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium uppercase tracking-wide text-muted">Custom View</span>
                <select
                  className={INPUT_CLASS}
                  value={customViewId === undefined ? "" : String(customViewId)}
                  onChange={(event) =>
                    applyFilters({ customViewId: event.target.value === "" ? undefined : Number(event.target.value) })
                  }
                >
                  <option value="">All videos</option>
                  {customViews.map((entry) => (
                    <option key={entry.id} value={String(entry.id)}>
                      {entry.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {/* Short videos stay off Home unless asked for (2026-12-11); they have their own screen. */}
            <label className="flex items-center gap-2 self-center text-sm text-ink max-lg:w-full">
              <input
                type="checkbox"
                className="h-4 w-4 accent-brass max-lg:h-5 max-lg:w-5"
                checked={showShortVideos}
                onChange={(event) => applyFilters({ showShortVideos: event.target.checked })}
              />
              Show short videos
            </label>

            <Button variant="secondary" onClick={() => applyFilters({})}>
              Apply
            </Button>
            {isFiltered && (
              <Button
                variant="secondary"
                onClick={() => {
                  setSearchText("");
                  router.push(BASE_PATH);
                }}
              >
                Clear
              </Button>
            )}
          </div>

          <div className="flex flex-wrap items-end gap-3 max-lg:w-full max-lg:justify-between">
            <ViewModeSwitch
              options={isCompact ? COMPACT_VIEW_MODE_OPTIONS : VIEW_MODE_OPTIONS}
              value={viewMode}
              onChange={chooseViewMode}
              label="View"
            />
            <Button variant="secondary" onClick={() => setIsRandomOpen((open) => !open)} ariaExpanded={isRandomOpen}>
              🎲 Random video
            </Button>
            {/* "File from intake" moved up to the hero's "+ File videos" (2026-12-26). */}
          </div>
        </div>

        {!isLibraryConfigured && (
          <p className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
            No library folder is set, so videos cannot be played. An administrator can set one in Video Library →
            Configuration.
          </p>
        )}
        {error && !pendingDelete && (
          <p role="alert" className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
            {error}
          </p>
        )}
        {notice && <p className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-muted">{notice}</p>}

        {isRandomOpen && (
          <VideoLibraryRandomPanel
            videos={videos}
            playPaths={playPaths}
            resume={resume}
            isLibraryConfigured={isLibraryConfigured}
            categoryIcons={categoryIcons}
            tagIcons={tagIcons}
            actionsFor={videoActions}
            onClose={() => setIsRandomOpen(false)}
          />
        )}

        {viewMode === "coverflow" ? (
          videos.length === 0 ? (
            <p className="rounded-md border border-line bg-paper px-3 py-6 text-center text-sm text-muted">
              {isFiltered ? "No videos match these filters." : "No videos yet. Use “+ Intake with metadata” at the top to add the first one."}
            </p>
          ) : (
            <VideoLibraryCoverFlow
              videos={videos}
              playPaths={playPaths}
              screenshots={screenshots}
              resume={resume}
              isLibraryConfigured={isLibraryConfigured}
            />
          )
        ) : viewMode === "cards" ? (
          // No tick-boxes here by decision (Min, 2026-12-06): bulk Favorite / Add to
          // album stay on the List view. Order is the server's, as the list's default.
          videos.length === 0 ? (
            <p className="rounded-md border border-line bg-paper px-3 py-6 text-center text-sm text-muted">
              {isFiltered ? "No videos match these filters." : "No videos yet. Use “+ Intake with metadata” at the top to add the first one."}
            </p>
          ) : (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-4">
              {videos.map((video) => (
                <li key={video.id} className="flex">
                  <VideoLibraryCard
                    video={video}
                    playPaths={playPaths[video.id] ?? []}
                    isLibraryConfigured={isLibraryConfigured}
                    categoryIcons={categoryIcons}
                    tagIcons={tagIcons}
                    actions={videoActions(video)}
                    resume={resume[video.id]}
                  />
                </li>
              ))}
            </ul>
          )
        ) : (
          <DataGrid
            compactLayout="list"
            columns={columns}
            rows={videos}
            getRowKey={(row) => row.id}
            storageKey="video-library-list"
            emptyMessage={
              isFiltered ? "No videos match these filters." : "No videos yet. Use “+ Intake with metadata” at the top to add the first one."
            }
            exportFileName="videos"
            enableSelection
            renderSelectionActions={(selectedRows, clearSelection) => (
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  disabled={isPending}
                  onClick={() =>
                    setFavorite(
                      selectedRows.map((row) => row.id),
                      true,
                      clearSelection,
                    )
                  }
                >
                  ♥ Favorite
                </Button>
                <Button
                  variant="secondary"
                  disabled={isPending}
                  onClick={() =>
                    setAlbumDialog({
                      videoIds: selectedRows.map((row) => row.id),
                      subject: selectedRows.length === 1 ? selectedRows[0].title : `${selectedRows.length} videos`,
                    })
                  }
                >
                  Add to album…
                </Button>
              </div>
            )}
          />
        )}
      </div>

      {albumDialog && (
        <VideoLibraryAlbumDialog
          videoIds={albumDialog.videoIds}
          subject={albumDialog.subject}
          albums={albums}
          onClose={() => setAlbumDialog(undefined)}
        />
      )}

      {pendingDelete && (
        <Modal
          title="Delete this video?"
          onClose={() => {
            if (!isPending) setPendingDelete(undefined);
          }}
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="secondary" disabled={isPending} onClick={() => setPendingDelete(undefined)}>
                Cancel
              </Button>
              <Button variant="danger" disabled={isPending} onClick={confirmDelete}>
                {isPending ? "Deleting…" : alsoDeleteFile ? "Delete for good" : "Move to bin"}
              </Button>
            </div>
          }
        >
          <div className="flex flex-col gap-3 text-sm">
            <p className="text-ink">
              <strong>{pendingDelete.title}</strong>
              {pendingDelete.videoCode !== "" && ` (${pendingDelete.videoCode})`}
            </p>

            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={alsoDeleteFile}
                disabled={isPending}
                onChange={(event) => setAlsoDeleteFile(event.target.checked)}
                className="mt-0.5 size-4 accent-[var(--brass)]"
              />
              <span className="text-ink">
                {pendingDelete.files.length === 1 ? (
                  <>
                    Also delete the file <code className="break-all">{pendingDelete.files[0].relativePath}</code>
                  </>
                ) : (
                  <>Also delete the {pendingDelete.files.length} files</>
                )}
              </span>
            </label>
            {pendingDelete.files.length > 1 && (
              <ul className="ml-6 list-disc text-xs text-muted">
                {pendingDelete.files.map((file) => (
                  <li key={file.id}>
                    <code className="break-all">{file.relativePath}</code>
                  </li>
                ))}
              </ul>
            )}

            <p className="text-xs text-muted">
              {alsoDeleteFile
                ? `The entry, ${pendingDelete.files.length === 1 ? "the video file" : `all ${pendingDelete.files.length} video files`} (${formatBytes(pendingDelete.fileSizeBytes)}) and its screenshots are removed permanently. This cannot be undone.`
                : "The entry moves to Recycled Videos and the files stay where they are, so it can be restored."}
            </p>

            {error && (
              <p role="alert" className="rounded-md border border-line bg-paper px-3 py-2 text-ink">
                {error}
              </p>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
