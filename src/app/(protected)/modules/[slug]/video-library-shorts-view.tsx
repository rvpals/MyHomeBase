"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/button";
import { DataGrid, type DataGridColumn } from "@/components/data-grid";
import { TaxonomyComboPicker } from "@/components/taxonomy-combo-picker";
import { TokenPicker } from "@/components/token-picker";
import { VideoPlayer, useVideoPlayback } from "@/components/video-player";
import { useIsCompact } from "@/components/viewport-context";
// Pure leaves, not the barrel — see the note in video-library-main-view.tsx.
import type { VideoTaxonomyCombo } from "@/lib/video-library/combos";
import { formatDuration } from "@/lib/video-library/schema";
import { filterShortVideos, shortVideoPlayQueue } from "@/lib/video-library/short-videos";
import type { Video } from "@/lib/video-library/types";
import { PAGE_CONTAINER } from "../../page-container";
import { videoComboGroupIconUrl, videoLibraryEditHref, videoLibrarySectionHref } from "./video-library-sections";

// Video Library → Short Videos (Min, 2026-12-11).
//
// Every video in the Short Video category, as a plain list — no thumbnails. Narrow it by
// text, by tags (each one narrows) or by a saved combo's tags; tick some or all ("Select"
// in the grid's toolbar, then its select-all covers everything shown); then
// "▶ Play selected" plays them one after another, in list order or shuffled, until the
// last one ends. ✕ or Escape stops — the player's own controls.
//
// The grid's column sorting is off on purpose: the grid hands over the ticked rows in
// the list's own order, so "list order" is always the order on screen.
//
// Narrow: the grid's list layout (title, length on the right, tags under it); the filter
// fields stack; the play controls sit in the grid's Actions sheet, and the run plays in
// a player owned by this view, because that sheet closes (and unmounts) on the tap.

const INPUT_CLASS =
  "w-full rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";

export function VideoLibraryShortsView({
  videos,
  playPaths,
  combos,
  isLibraryConfigured,
}: {
  /** Every short video, in the library's order. Narrowed here, by the lib's rule. */
  videos: Video[];
  /** Each video's parts as full server paths, for the player. */
  playPaths: Record<number, string[]>;
  combos: VideoTaxonomyCombo[];
  isLibraryConfigured: boolean;
}) {
  const [search, setSearch] = useState("");
  const [chosenTags, setChosenTags] = useState<string[]>([]);
  const [isComboPickerOpen, setIsComboPickerOpen] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  // The phone's run lives here, not in the play controls: on a phone the grid shows
  // those controls in an Actions sheet that closes on the tap, and a player inside it
  // would be unmounted with it. Flat only: a VR run is refused on a phone below.
  const [phoneRun, setPhoneRun] = useState<string[]>([]);
  const phonePlayback = useVideoPlayback({ parts: phoneRun, mode: "flat" });
  /** Synchronous on purpose: play() needs the tap. */
  function playOnPhone(paths: string[]) {
    setPhoneRun(paths);
    phonePlayback.play(paths[0]);
  }

  const shown = useMemo(() => filterShortVideos(videos, { search, tags: chosenTags }), [videos, search, chosenTags]);
  // The tags the short videos actually carry: the only ones worth filtering by.
  const tagOptions = useMemo(
    () =>
      [...new Map(videos.flatMap((video) => video.tags).map((tag) => [tag.toLowerCase(), tag])).values()].sort((a, b) =>
        a.localeCompare(b, undefined, { sensitivity: "base" }),
      ),
    [videos],
  );
  const isFiltered = search.trim() !== "" || chosenTags.length > 0;

  if (videos.length === 0) {
    return (
      <div className={PAGE_CONTAINER}>
        <div className="flex flex-col items-start gap-2 rounded-md border border-line bg-paper px-3 py-3 text-sm text-ink">
          <p>No short videos yet. File some from Intake → Short videos (several at once).</p>
          <Button variant="primary" href={videoLibrarySectionHref("intake")}>
            Go to Intake
          </Button>
        </div>
      </div>
    );
  }

  const columns: DataGridColumn<Video>[] = [
    {
      key: "title",
      header: "Title",
      value: (row) => row.title,
      searchValue: (row) => row.tags.join(" "),
      sortable: false,
      compact: "title",
      render: (row) => (
        <a href={videoLibraryEditHref(row.id)} className="break-all text-ink hover:text-brass hover:underline">
          {row.title}
        </a>
      ),
    },
    {
      key: "tags",
      header: "Tags",
      value: (row) => row.tags.join(", "),
      sortable: false,
      compact: "meta",
      render: (row) =>
        row.tags.length === 0 ? (
          <span className="text-muted">—</span>
        ) : (
          <span className="flex flex-wrap gap-1">
            {row.tags.map((tag) => (
              <span key={tag} className="rounded-full bg-paper-raised px-2 py-0.5 text-xs text-ink">
                {tag}
              </span>
            ))}
          </span>
        ),
    },
    {
      key: "length",
      header: "Length",
      value: (row) => row.durationSeconds,
      sortable: false,
      compact: "trailing",
      className: "whitespace-nowrap",
      render: (row) => <span className="tabular-nums text-muted">{row.durationSeconds > 0 ? formatDuration(row.durationSeconds) : "—"}</span>,
    },
  ];

  return (
    <div className={PAGE_CONTAINER}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end gap-3 rounded-md border border-line bg-paper px-3 py-3 max-lg:flex-col max-lg:items-stretch">
          <label className="flex min-w-48 flex-col gap-1">
            <span className="text-xs font-medium uppercase tracking-wide text-muted">Search</span>
            <input
              type="search"
              className={INPUT_CLASS}
              value={search}
              placeholder="Title, description or tag"
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <div className="min-w-64 flex-1">
            <TokenPicker
              label="Tags"
              kind="tag"
              hint="Each tag picked narrows the list: two tags mean both."
              value={chosenTags}
              onChange={setChosenTags}
              options={tagOptions}
              createPlaceholder="Filter tags…"
            />
          </div>
          <div className="flex flex-wrap gap-2 max-lg:[&>*]:flex-1">
            {combos.length > 0 && (
              <Button variant="secondary" onClick={() => setIsComboPickerOpen(true)}>
                Filter by combo
              </Button>
            )}
            {isFiltered && (
              <Button
                variant="secondary"
                onClick={() => {
                  setSearch("");
                  setChosenTags([]);
                }}
              >
                Clear
              </Button>
            )}
          </div>
        </div>

        {!isLibraryConfigured && (
          <p className="rounded-md border border-line bg-paper px-3 py-2 text-sm text-ink">
            No library folder is set, so nothing can play. An administrator can set one in Configuration.
          </p>
        )}

        <DataGrid
          columns={columns}
          rows={shown}
          getRowKey={(row) => row.id}
          emptyMessage="No short video matches the filter."
          compactLayout="list"
          enableSelection
          enableRecordView={false}
          enableSearch={false}
          enableColumnFilters={false}
          enableExport={false}
          defaultPageSize="ALL"
          storageKey="video-library-shorts-grid"
          renderSelectionActions={(selectedRows) => (
            <ShortVideoPlayControls
              videos={selectedRows}
              playPaths={playPaths}
              shuffle={shuffle}
              onShuffleChange={setShuffle}
              onPlayOnPhone={playOnPhone}
            />
          )}
        />
      </div>

      {phonePlayback.player}

      {isComboPickerOpen && (
        <TaxonomyComboPicker
          combos={combos}
          // A combo's tags become the tag filter; its categories mean nothing here.
          onPick={(combo) => {
            setChosenTags([...combo.tags]);
            setIsComboPickerOpen(false);
          }}
          onClose={() => setIsComboPickerOpen(false)}
          groupIconUrl={videoComboGroupIconUrl}
          recordNoun="video"
        />
      )}
    </div>
  );
}

/**
 * Shuffle and "▶ Play selected" for the ticked rows. Its own component so it can hold
 * hooks inside the grid's selection bar. A shuffled run is drawn afresh after each one
 * ends, so playing again gives a new order.
 */
function ShortVideoPlayControls({
  videos,
  playPaths,
  shuffle,
  onShuffleChange,
  onPlayOnPhone,
}: {
  videos: Video[];
  playPaths: Record<number, string[]>;
  shuffle: boolean;
  onShuffleChange: (next: boolean) => void;
  /** Starts a flat run in the view's own player, outside the closing Actions sheet. */
  onPlayOnPhone: (paths: string[]) => void;
}) {
  const isCompact = useIsCompact();
  const [round, setRound] = useState(0);
  const queue = useMemo(() => {
    // `round` re-draws the shuffle after each run.
    void round;
    return shortVideoPlayQueue(videos, playPaths, { shuffle });
  }, [videos, playPaths, shuffle, round]);
  const { mode, paths } = queue;
  // As Play album: one run only when they all play one way, and a VR run not on a phone.
  const blockedReason =
    paths.length === 0
      ? "Nothing to play — no library folder is set."
      : mode === undefined
        ? "These don't all play the same way (flat and VR, or an AVI), so they can't play as one run."
        : mode !== "flat" && isCompact
          ? "VR videos play as a run on the Full layout, not on a phone."
          : undefined;

  return (
    <span className="flex flex-wrap items-center gap-2">
      {/* Kept from bubbling: on a phone a tap on it would otherwise close the Actions sheet. */}
      <label className="flex items-center gap-1.5 text-sm text-ink" onClick={(event) => event.stopPropagation()}>
        <input
          type="checkbox"
          className="h-4 w-4 accent-brass max-lg:h-5 max-lg:w-5"
          checked={shuffle}
          onChange={(event) => onShuffleChange(event.target.checked)}
        />
        Shuffle
      </label>
      {blockedReason === undefined && mode !== undefined && isCompact ? (
        <Button onClick={() => onPlayOnPhone(paths)}>{`▶ Play selected (${videos.length})`}</Button>
      ) : blockedReason === undefined && mode !== undefined ? (
        <VideoPlayer
          file={paths[0]}
          parts={paths}
          mode={mode}
          label={`▶ Play selected (${videos.length})`}
          onFinished={() => setRound((value) => value + 1)}
        />
      ) : (
        <span className="text-xs text-muted">{blockedReason}</span>
      )}
    </span>
  );
}
