"use client";

import { useState } from "react";
import { Button } from "@/components/button";
import { Tabs } from "@/components/tabs";
import type { VideoBookmarkEntry } from "@/lib/video-library/types";
import { PAGE_CONTAINER } from "../../page-container";
import { VideoBookmarkList } from "./video-library-bookmark-list";

// Video Library → Bookmarks (migration 0203): every bookmark, three ways.
//
//   All          — one grid, newest first.
//   By category  — the categories (with counts); pick one to drill into its bookmarks.
//   By tag       — the same, by tag.
//
// The grouping is worked out on the server (`groupBookmarks` / `bookmarksInGroup`);
// this view only presents it and remembers which group is open, per tab.
//
// Narrow: the group list wraps into as many columns as fit (one on a phone), and the
// grid is the shared list's two-line compact rows.

export interface BookmarkGroupWithEntries {
  name: string;
  count: number;
  entries: VideoBookmarkEntry[];
}

export function VideoLibraryBookmarksView({
  entries,
  byCategory,
  byTag,
  playPaths,
  showNote,
}: {
  entries: VideoBookmarkEntry[];
  byCategory: BookmarkGroupWithEntries[];
  byTag: BookmarkGroupWithEntries[];
  playPaths: Record<number, string[]>;
  showNote: boolean;
}) {
  if (entries.length === 0) {
    return (
      <div className={PAGE_CONTAINER}>
        <p className="rounded-md border border-dashed border-line px-3 py-6 text-center text-sm text-muted">
          No bookmarks yet. While a video plays, press 🔖 on the player&apos;s toolbar (or A / X in a headset).
        </p>
      </div>
    );
  }

  return (
    <div className={PAGE_CONTAINER}>
      <Tabs
        items={[
          {
            key: "all",
            label: `All (${entries.length})`,
            content: <VideoBookmarkList entries={entries} playPaths={playPaths} showNote={showNote} showVideo />,
          },
          {
            key: "category",
            label: "By category",
            content: <GroupDrillDown groups={byCategory} noun="category" playPaths={playPaths} showNote={showNote} />,
          },
          {
            key: "tag",
            label: "By tag",
            content: <GroupDrillDown groups={byTag} noun="tag" playPaths={playPaths} showNote={showNote} />,
          },
        ]}
      />
    </div>
  );
}

/** The groups as tiles; pick one to list its bookmarks, with a way back. */
function GroupDrillDown({
  groups,
  noun,
  playPaths,
  showNote,
}: {
  groups: BookmarkGroupWithEntries[];
  noun: "category" | "tag";
  playPaths: Record<number, string[]>;
  showNote: boolean;
}) {
  const [openName, setOpenName] = useState<string>();
  // Looked up by name each render, so a refresh after an edit shows the fresh group.
  const open = groups.find((group) => group.name === openName);

  if (open !== undefined) {
    return (
      <div className="flex flex-col gap-3 pt-2">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" size="sm" onClick={() => setOpenName(undefined)}>
            ← All {noun === "category" ? "categories" : "tags"}
          </Button>
          <h2 className="font-display text-lg text-ink">
            {open.name} <span className="text-sm text-muted">({open.count})</span>
          </h2>
        </div>
        <VideoBookmarkList entries={open.entries} playPaths={playPaths} showNote={showNote} showVideo />
      </div>
    );
  }

  if (groups.length === 0) {
    return (
      <p className="pt-2 text-sm text-muted">
        {noun === "tag" ? "None of the bookmarked videos has a tag." : "None of the bookmarked videos has a category."}
      </p>
    );
  }

  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-2 pt-2">
      {groups.map((group) => (
        <li key={group.name}>
          <button
            type="button"
            onClick={() => setOpenName(group.name)}
            className="flex w-full items-center justify-between gap-2 rounded-md border border-line bg-paper px-3 py-2 text-left text-sm text-ink transition-colors hover:border-brass hover:bg-brass-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass"
          >
            <span className="truncate">{group.name}</span>
            <span className="shrink-0 rounded-full bg-brass-soft px-2 text-xs text-brass-dark tabular-nums">{group.count}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
