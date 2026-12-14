"use client";

import { useMemo, useState, useTransition } from "react";
import { useStoredValue, writeStoredValue } from "@/components/use-stored-value";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { CollapsibleCard } from "@/components/collapsible-card";
import { DataGrid, type DataGridColumn } from "@/components/data-grid";
import { SlotIcon } from "@/components/slot-icon";
import { StarRating } from "@/components/star-rating";
import { ViewModeSwitch, type ViewModeOption } from "@/components/view-mode-switch";
import { PenGlyph, XGlyph } from "@/components/document-action-icons";
import { Modal } from "@/components/modal";
import { RowActionBar, type RowAction } from "@/components/row-action-bar";
import { TaxonomyChipRow } from "@/components/taxonomy-icon";
import { TreeIcon } from "@/components/tree-icons";
import { notifyResult } from "@/components/toast-notify";
import { useIsCompact } from "@/components/viewport-context";
import { getIconSlot } from "@/lib/icons";
import { formatBytes } from "@/lib/system-info/format-bytes";
// Pure leaves, not the barrels: `@/lib/video` and `@/lib/video-library` re-export
// server-only code (the repository, the roots' settings readers).
import { describeVideoFilter, emptyVideoFilter, type VideoEntryFilter } from "@/lib/video-library/entry-filter";
import { formatVideoFilterQuery } from "@/lib/video-library/entry-filter-query";
import type { SavedVideoFilter } from "@/lib/video-library/saved-filters";
import { VIDEO_LANGUAGE_LABELS, formatDuration } from "@/lib/video-library/schema";
import type { ResumePoint, Video, VideoAlbumSummary, VideoTaxonomyItem } from "@/lib/video-library/types";
import { PAGE_CONTAINER } from "../../page-container";
import { deleteVideoAction, deleteVideoFilterAction, setFavoriteAction } from "./video-library-actions";
import { VideoLibraryAlbumDialog } from "./video-library-album-dialog";
import { VideoLibraryCard, VideoThumbnail } from "./video-library-card";
import { VideoLibraryCoverFlow } from "./video-library-cover-flow";
import { VideoLibraryFilterBuilder } from "./video-library-filter-builder";
import { VideoLibraryPlayButtons } from "./video-library-play-buttons";
import { VideoResumeLabel } from "./video-library-resume";
import {
  videoLibraryEditHref,
  videoLibraryEntriesHref,
  videoLibraryEntriesSavedHref,
  videoLibrarySectionHref,
} from "./video-library-sections";

// Video Library → Library Entries (2026-12-10): every video through a filter. Modelled
// on Journal → Entries: a Filtering card with saved filters (migration 0207), a builder,
// and a plain-English readout. Another screen hands a filter over as `?filter=<query>`
// (see `videoLibraryEntriesHref`); a saved one opens as `?saved=<id>`.
//
// The filter is applied on the SERVER (video-library-section.tsx, through
// `resolveVideoEntriesFilter` + `findVideosByFilter`), never by a `.filter()` here. Every
// change is a navigation, so a filtered list survives a refresh and can be bookmarked,
// like Home's.
//
// The list below the card is a LITERAL COPY of the Home screen's (video-library-main-view
// .tsx), by Min's decision on 2026-12-10, so the two can grow apart. It has its own
// storage keys (`video-library-entries` for the grid's columns,
// `video-library:entries-view-mode` for List / Cards / CoverFlow), so a choice on one
// screen doesn't move the other. A fix to a row action, a column or the delete dialog
// on Home will NOT reach this screen by itself: copy it across.
//
// Narrow: the Filtering card stacks its controls full width (`max-lg:`), the builder's
// rows stack (FilterCriteriaRow), and the list is the grid's compact list layout. A
// phone's view switch offers List | CoverFlow, as on Home.

// Resolved once at module scope; the registry is static, so this is not I/O.
const FILTERS_SLOT = getIconSlot("video_library_card_entry_filters")!;

const INPUT_CLASS =
  "rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";

/** Sentinel for the dropdown's unfiltered option. */
const ALL_VIDEOS = "";
/** Sentinel for "the `?filter=` text in the URL", which is no saved filter. */
const APPLIED_QUERY = "applied";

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
// List, Cards or CoverFlow, remembered per device (its own key, not Home's)
// ---------------------------------------------------------------------------

type VideoLibraryViewMode = "list" | "cards" | "coverflow";

const VIEW_MODE_KEY = "video-library:entries-view-mode";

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

export function VideoLibraryEntriesView({
  videos,
  playPaths,
  categories,
  tags,
  isLibraryConfigured,
  albums,
  resume,
  savedFilters,
  filter,
  selectedFilterId,
  appliedQuery,
  filterError,
}: {
  /** The videos passing the filter, already narrowed on the server. */
  videos: Video[];
  /** Each video's full server path, for the player. Built on the server from the setting. */
  playPaths: Record<number, string[]>;
  /** This reader's saved spots, by video id (migration 0201). */
  resume: Record<number, ResumePoint>;
  categories: VideoTaxonomyItem[];
  tags: VideoTaxonomyItem[];
  isLibraryConfigured: boolean;
  /** Every album, for the Add to album dialog. */
  albums: VideoAlbumSummary[];
  /** Every saved filter (migration 0207). */
  savedFilters: SavedVideoFilter[];
  /** The filter the list went through: the saved one, the `?filter=` one, or empty. */
  filter: VideoEntryFilter;
  /** The saved filter in use, from `?saved=`. */
  selectedFilterId?: number;
  /** The `?filter=` text in use, when no saved filter is. */
  appliedQuery?: string;
  /** Why the requested filter couldn't be used. The list is then every video. */
  filterError?: string;
}) {
  const router = useRouter();
  const isCompact = useIsCompact();
  const storedViewMode = readViewMode(useStoredValue(VIEW_MODE_KEY));
  const viewMode: VideoLibraryViewMode = isCompact && storedViewMode === "cards" ? "list" : storedViewMode;
  const [isPending, startTransition] = useTransition();
  const [pendingDelete, setPendingDelete] = useState<Video>();
  const [alsoDeleteFile, setAlsoDeleteFile] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  /** The Add to album dialog: for one row, or a ticked selection. */
  const [albumDialog, setAlbumDialog] = useState<{ videoIds: number[]; subject: string }>();
  /** The builder: closed, new, or editing the selected saved filter. */
  const [builder, setBuilder] = useState<{ editing?: SavedVideoFilter; initial: VideoEntryFilter }>();

  const categoryIcons = iconUrls(categories, "categories");
  const tagIcons = iconUrls(tags, "tags");

  const selected = savedFilters.find((candidate) => candidate.id === selectedFilterId);

  /**
   * The saved filters by category for the dropdown's `<optgroup>`s, uncategorised last.
   * One select with groups, not Journal's two-box "category first" mode: the same
   * grouping with half the controls.
   */
  const filterGroups = useMemo(() => {
    const byCategory = new Map<string, { label: string; filters: SavedVideoFilter[] }>();
    for (const saved of savedFilters) {
      const key = saved.category.toLowerCase();
      const group = byCategory.get(key) ?? { label: saved.category, filters: [] };
      group.filters.push(saved);
      byCategory.set(key, group);
    }
    return [...byCategory.entries()]
      .sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b)))
      .map(([, group]) => group);
  }, [savedFilters]);
  const categoriesInUse = filterGroups.map((group) => group.label).filter((label) => label !== "");

  function pickSaved(value: string) {
    if (value === APPLIED_QUERY) return;
    router.push(value === ALL_VIDEOS ? videoLibraryEntriesHref() : videoLibraryEntriesSavedHref(Number(value)));
  }

  function deleteSelected() {
    if (!selected) return;
    if (!window.confirm(`Delete the filter "${selected.name}"? No videos are changed.`)) return;
    startTransition(async () => {
      const result = await deleteVideoFilterAction(selected.id);
      notifyResult(result, "Filter deleted", "delete the filter");
      if (!result.ok) {
        setError(result.error ?? "Could not delete that filter.");
        return;
      }
      router.push(videoLibraryEntriesHref());
    });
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

  /** A `?filter=` that parsed and is in use (no saved filter took precedence). */
  const hasAppliedQuery = !selected && appliedQuery !== undefined && filterError === undefined;
  const isFiltered = Boolean(selected) || hasAppliedQuery;
  const emptyText = isFiltered ? "No videos match this filter." : "No videos yet. Use “File from intake” to add the first one.";

  return (
    <div className={PAGE_CONTAINER}>
      <div className="flex flex-col gap-4">
        {/* Every filter control lives in here: the saved-filter dropdown, New / Edit /
            Delete, and what the current filter means. Uncontrolled, so the card
            remembers per route whether it was left open; a filter arriving from another
            screen opens it, because the rows are narrowed and the reason should show. */}
        <CollapsibleCard
          title="Filtering"
          titleIcon={<SlotIcon slot={FILTERS_SLOT} className="h-4 w-4" />}
          defaultOpen={isFiltered || filterError !== undefined}
        >
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-end gap-3">
              <label className="min-w-0 text-sm max-lg:w-full">
                <span className="mb-1 block font-medium text-ink">Saved filter</span>
                <select
                  value={selected ? String(selected.id) : hasAppliedQuery ? APPLIED_QUERY : ALL_VIDEOS}
                  onChange={(event) => pickSaved(event.target.value)}
                  className={`${INPUT_CLASS} w-64 max-lg:w-full`}
                >
                  {hasAppliedQuery && <option value={APPLIED_QUERY}>(applied, not saved)</option>}
                  <option value={ALL_VIDEOS}>All videos</option>
                  {filterGroups.map((group) =>
                    group.label === "" && filterGroups.length === 1 ? (
                      group.filters.map((saved) => (
                        <option key={saved.id} value={String(saved.id)}>
                          {saved.name}
                        </option>
                      ))
                    ) : (
                      <optgroup key={group.label || "uncategorised"} label={group.label || "Uncategorised"}>
                        {group.filters.map((saved) => (
                          <option key={saved.id} value={String(saved.id)}>
                            {saved.name}
                          </option>
                        ))}
                      </optgroup>
                    ),
                  )}
                </select>
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" onClick={() => setBuilder({ initial: emptyVideoFilter() })}>
                  New filter
                </Button>
                {selected && (
                  <>
                    <Button size="sm" variant="secondary" onClick={() => setBuilder({ editing: selected, initial: selected.filter })}>
                      Edit
                    </Button>
                    <Button size="sm" variant="danger" disabled={isPending} onClick={deleteSelected}>
                      Delete
                    </Button>
                  </>
                )}
                {!selected && appliedQuery && filterError === undefined && (
                  // The filter a link handed over, opened in the builder to adjust or save.
                  <Button size="sm" variant="secondary" onClick={() => setBuilder({ initial: filter })}>
                    Edit or save this filter
                  </Button>
                )}
              </div>
            </div>

            <div className="border-t border-line pt-4">
              {selected ? (
                <div className="flex flex-col gap-2">
                  <p className="text-sm text-ink">{describeVideoFilter(selected.filter)}</p>
                  {selected.description !== "" && <p className="text-sm text-muted">{selected.description}</p>}
                  <p className="text-xs text-muted">
                    Saved as “{selected.name}”{selected.category !== "" && ` · ${selected.category}`} · last updated {selected.updatedAt}
                  </p>
                </div>
              ) : appliedQuery && filterError === undefined ? (
                <div className="flex flex-col gap-2">
                  <p className="text-sm text-ink">{describeVideoFilter(filter)}</p>
                  <p className="break-all font-mono text-xs text-muted">{appliedQuery}</p>
                  <p className="text-xs text-muted">Applied by a link or Apply, not saved. Pick a saved filter above to replace it.</p>
                </div>
              ) : (
                <p className="text-sm text-muted">No filter selected: every video is listed. Pick a saved filter above, or create one.</p>
              )}
            </div>
          </div>
        </CollapsibleCard>

        {/* Outside the card, so it stays visible when the card is folded. */}
        {filterError && (
          <p role="alert" className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
            {filterError}
          </p>
        )}

        <div className="flex flex-wrap items-end justify-between gap-3">
          <p className="text-sm text-muted">
            {videos.length} {videos.length === 1 ? "video" : "videos"}
          </p>
          <div className="flex flex-wrap items-end gap-3 max-lg:w-full max-lg:justify-between">
            <ViewModeSwitch
              options={isCompact ? COMPACT_VIEW_MODE_OPTIONS : VIEW_MODE_OPTIONS}
              value={viewMode}
              onChange={chooseViewMode}
              label="View"
            />
            <Button variant="primary" href={videoLibrarySectionHref("intake")}>
              File from intake
            </Button>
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

        {viewMode === "coverflow" ? (
          videos.length === 0 ? (
            <p className="rounded-md border border-line bg-paper px-3 py-6 text-center text-sm text-muted">{emptyText}</p>
          ) : (
            <VideoLibraryCoverFlow
              videos={videos}
              playPaths={playPaths}
              resume={resume}
              isLibraryConfigured={isLibraryConfigured}
            />
          )
        ) : viewMode === "cards" ? (
          // No tick-boxes here, as on Home (Min, 2026-12-06): bulk Favorite / Add to
          // album stay on the List view.
          videos.length === 0 ? (
            <p className="rounded-md border border-line bg-paper px-3 py-6 text-center text-sm text-muted">{emptyText}</p>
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
            storageKey="video-library-entries"
            emptyMessage={emptyText}
            exportFileName="video-entries"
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

      {builder && (
        <VideoLibraryFilterBuilder
          initialFilter={builder.initial}
          editing={builder.editing}
          categories={categoriesInUse}
          onClose={() => setBuilder(undefined)}
          onApply={(next) => {
            setBuilder(undefined);
            router.push(videoLibraryEntriesHref(formatVideoFilterQuery(next)));
          }}
          onSaved={(id) => {
            setBuilder(undefined);
            // `push` even when it is the filter already open: refresh reads the edit back.
            router.push(videoLibraryEntriesSavedHref(id));
            router.refresh();
          }}
        />
      )}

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
