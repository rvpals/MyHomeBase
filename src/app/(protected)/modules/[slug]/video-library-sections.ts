// The Video Library's section list and metadata.
//
// Deliberately NOT a "use client" module: server components (the section pages and the
// shell) read these values directly, and a client module would hand them
// client-reference proxies instead — the trap `classroom-sections.ts` records.

import { slotNamespaceFor } from "@/components/nav-slot-namespaces";
import type { TreeIconConcept } from "@/lib/icons/tree-icon-names";
import type { TaxonomyComboGroupRef } from "@/lib/shared/taxonomy-combos";
// A pure leaf, not the barrel: this file is read by client components too.
import { videoFilterQueryForName } from "@/lib/video-library/entry-filter-query";

/**
 * The icon-slot namespace (`video_library`), derived once here and passed to
 * `OneScreenShell`, so the ids in src/lib/icons/slots.ts and the ones the menu derives
 * can never drift apart. Same arrangement as `CODE_LIBRARY_ICON_NAMESPACE`.
 */
export const VIDEO_LIBRARY_ICON_NAMESPACE = slotNamespaceFor("video-library");

/**
 * Seventeen sections in two groups (Min, 2026-12-05 — past the ~6 rows where
 * `modules.md` says nesting earns its keep, once Favorites and Albums arrived; Library
 * Entries joined Watch on 2026-12-10, Short Videos on 2026-12-11, Performers on 2026-12-14):
 *
 *   Watch  — main, shorts, entries, favorites, albums, performers, library-view, bookmarks, tree, keywords   (the ways of finding a video)
 *   Manage — intake, intake-with-metadata, metadata, templates, review, recycled, configuration  (getting videos in, looking after the library)
 *
 * `library-view` (Min, 2026-12-30): the library as a 3D building — Performers, Category and
 * Video ID rooms of bookcases, each card opening a book of its videos.
 *
 * `intake-with-metadata` (Min, 2026-12-28): Intake plus Video Library Preparation in one
 * background run — look each video up, build its folder, file it.
 *
 * The File group, which held only Intake, was removed (Min, 2026-12-17); Intake moved to
 * the top of Manage. Its slot `video_library_section_file_group` is kept as retired.
 *
 * `templates` is labelled "Custom View" and sits under Manage (Min, 2026-12-17); the
 * slug stays `templates` so its route and icon slot id don't change.
 *
 * Group headings are labels, not destinations — on the desktop tree they are labels
 * between rows, on the phone's bar kept headings. The slugs are permanent: each
 * derives an icon slot id (`video_library_section_<slug>`).
 */
export const VIDEO_LIBRARY_SECTIONS = [
  "main",
  "shorts",
  "entries",
  "favorites",
  "albums",
  "performers",
  "library-view",
  "bookmarks",
  "tree",
  "keywords",
  "intake",
  "intake-with-metadata",
  "metadata",
  "templates",
  "review",
  "recycled",
  "configuration",
] as const;

export type VideoLibrarySection = (typeof VIDEO_LIBRARY_SECTIONS)[number];

export function isVideoLibrarySection(value: string): value is VideoLibrarySection {
  return (VIDEO_LIBRARY_SECTIONS as readonly string[]).includes(value);
}

/**
 * The groups, in nav order, each over its own sections. `id` is `<name>-group`
 * — the shape Household and Journal use — so a group's derived icon slot
 * (`video_library_section_watch_group`) can never collide with a section's.
 */
export const VIDEO_LIBRARY_GROUPS = [
  {
    id: "watch-group",
    label: "Watch",
    hint: "Find a video and play it.",
    icon: "player",
    sections: ["main", "shorts", "entries", "favorites", "albums", "performers", "library-view", "bookmarks", "tree", "keywords"],
  },
  {
    id: "manage-group",
    label: "Manage",
    hint: "Bring videos in and look after the library.",
    icon: "sliders",
    sections: ["intake", "intake-with-metadata", "metadata", "templates", "review", "recycled", "configuration"],
  },
] as const satisfies readonly {
  id: string;
  label: string;
  hint: string;
  icon: TreeIconConcept;
  sections: readonly VideoLibrarySection[];
}[];

/** Each section's group label, for the desktop tree (which draws groups as labels). */
export const VIDEO_LIBRARY_GROUP_LABELS: Partial<Record<VideoLibrarySection, string>> = Object.fromEntries(
  VIDEO_LIBRARY_GROUPS.flatMap((group) => group.sections.map((section) => [section, group.label])),
);

/**
 * The editor's routes, which are not sections: `new?file=<a>&file=<b>` files one or
 * more intake files as one video, `edit?edit=<id>` edits a filed one. No nav row and no icon slot — a
 * slot marks a place, and "the form I am filling in" is not one.
 */
export const VIDEO_LIBRARY_EDITOR_ROUTES = ["new", "edit"] as const;

export type VideoLibraryEditorRoute = (typeof VIDEO_LIBRARY_EDITOR_ROUTES)[number];

export function isVideoLibraryEditorRoute(value: string): value is VideoLibraryEditorRoute {
  return (VIDEO_LIBRARY_EDITOR_ROUTES as readonly string[]).includes(value);
}

/** The editor routes' heading and description; `label` is also the editor's tab. */
export const VIDEO_LIBRARY_EDITOR_INFO: Record<VideoLibraryEditorRoute, { label: string; description: string }> = {
  new: { label: "File a video", description: "Catalogue intake files as one video and move them into the library." },
  edit: { label: "Edit video", description: "Change the details, the parts, the thumbnail or the screenshots." },
};

/** Title and one-line description, used in the nav and as the page heading. */
export const VIDEO_LIBRARY_SECTION_INFO: Record<VideoLibrarySection, { label: string; description: string }> = {
  main: {
    label: "Home screen",
    description: "Every video — filter, play, and open one to edit it.",
  },
  shorts: {
    label: "Short Videos",
    description: "The short videos — filter by tags or a combo, tick some or all, and play them back to back.",
  },
  entries: {
    label: "Library Entries",
    description: "Every video through a filter you build and save — or one another screen hands over.",
  },
  favorites: {
    label: "Favorites",
    description: "The household's favourite videos, newest first, each with a note.",
  },
  albums: {
    label: "Albums",
    description: "Named, ordered sets of videos — open one to watch or rearrange it.",
  },
  performers: {
    label: "Performers",
    description: "Every performer by headshot — pick one to flip through their videos, hover for screenshots, click to play.",
  },
  "library-view": {
    label: "Library View",
    description: "Walk through the library in 3D — Performers, Category and Video ID rooms. Pick a card off a shelf to open its book of videos.",
  },
  bookmarks: {
    label: "Bookmarks",
    description: "Every bookmarked moment — all of them, or grouped by category or tag. Open one to play from there.",
  },
  intake: {
    label: "Intake",
    description: "New video files waiting in the intake folder — file one into the library.",
  },
  "intake-with-metadata": {
    label: "Intake with metadata",
    description: "Queue .mp4 files or folders by video ID: each is looked up, given its .nfo, cover and screenshots, and filed on the server.",
  },
  tree: {
    label: "Video Tree",
    description: "Browse by category, narrow by tag, and watch a video beside the list.",
  },
  keywords: {
    label: "Keywords",
    description: "The words your titles and descriptions use, ranked — pick one to see its videos.",
  },
  metadata: {
    label: "Meta Data",
    description: "Categories, tags and actors a video is filed under, their icons, and the prefill combos.",
  },
  templates: {
    label: "Custom View",
    description: "Named sets of field values a new video can start from.",
  },
  review: {
    label: "Video Review",
    description: "Checks across the whole library — possible duplicates and missing files.",
  },
  recycled: {
    label: "Recycled Videos",
    description: "Deleted videos — restore one, or remove it for good.",
  },
  configuration: {
    label: "Configuration",
    description: "The intake folder and the library folder on the NAS.",
  },
};

/**
 * The glyph each section wears when no icon has been uploaded for its slot. Must match
 * the `defaultConcept` of the matching `video_library_section_*` slot in
 * src/lib/icons/slots.ts.
 */
export const VIDEO_LIBRARY_SECTION_ICONS: Record<VideoLibrarySection, TreeIconConcept> = {
  main: "grid",
  // A flash reads as "quick" — the clips are short.
  shorts: "flash",
  // Not `list` (Meta Data's) or `grid` (Home's): a newspaper reads as "the entries".
  entries: "newspaper",
  // The same two marks Picture Gallery's Favorites and Albums rows draw.
  favorites: "heart-filled",
  albums: "album",
  // A star: the people the videos are about.
  performers: "star",
  // A window, as Picture Gallery's Exhibitions row: a building to look into and walk through.
  "library-view": "window",
  // No bookmark glyph exists; a pin marks a place, which is what a bookmark is.
  bookmarks: "pin",
  // `upload` — files arriving to be taken in, which is what the intake folder holds.
  intake: "upload",
  // `magic` — the metadata fills itself in.
  "intake-with-metadata": "magic",
  // The same three marks the Document Library's matching rows draw.
  tree: "network",
  keywords: "search",
  metadata: "list",
  templates: "copy",
  review: "clipboard",
  recycled: "trash",
  configuration: "gear",
};

const BASE_PATH = "/modules/video-library";

/** The module root for `main`, a child route for everything else. */
export function videoLibrarySectionHref(section: VideoLibrarySection): string {
  return section === "main" ? BASE_PATH : `${BASE_PATH}/${section}`;
}

/** The New Video form for one or more intake files — one `?file=` per part, in play order. */
export function videoLibraryNewHref(intakeFileNames: string | readonly string[]): string {
  const names = typeof intakeFileNames === "string" ? [intakeFileNames] : intakeFileNames;
  const query = names.map((name) => `file=${encodeURIComponent(name)}`).join("&");
  return `${BASE_PATH}/new?${query}`;
}

/** File a video from a metadata folder, by its full server path (2026-12-07). */
export function videoLibraryNewFolderHref(folder: string): string {
  return `${BASE_PATH}/new?folder=${encodeURIComponent(folder)}`;
}

/**
 * File picked files (Pick files on the NAS, 2026-12-10): `pick` is the folder RELATIVE to
 * the intake folder (`""` = the intake folder itself), then one `?file=` per part, in order.
 */
export function videoLibraryNewPickHref(pickFolder: string, fileNames: readonly string[]): string {
  const files = fileNames.map((name) => `&file=${encodeURIComponent(name)}`).join("");
  return `${BASE_PATH}/new?pick=${encodeURIComponent(pickFolder)}${files}`;
}

/**
 * Library Entries, opened on a filter (2026-12-10). How every other screen hands one
 * over: pass `?filter=` text in the grammar `entry-filter-query.ts` reads, e.g.
 * `videoLibraryEntriesHref("category = Drama")`. With no query, the screen opens unfiltered.
 */
export function videoLibraryEntriesHref(filterQuery?: string): string {
  const query = (filterQuery ?? "").trim();
  return query === "" ? `${BASE_PATH}/entries` : `${BASE_PATH}/entries?filter=${encodeURIComponent(query)}`;
}

/** Library Entries on a saved filter. */
export function videoLibraryEntriesSavedHref(savedFilterId: number): string {
  return `${BASE_PATH}/entries?saved=${savedFilterId}`;
}

/** Library Entries filtered to one category, tag or actor: the Meta Data rows' links. */
export function videoLibraryEntriesForName(field: "category" | "tag" | "actor", name: string): string {
  return videoLibraryEntriesHref(videoFilterQueryForName(field, name));
}

/** One album, opened on the Albums screen. */
export function videoLibraryAlbumHref(albumId: number): string {
  return `${BASE_PATH}/albums?album=${albumId}`;
}

/** The Performers screen, opened on one performer (`?actor=`, the param the Home list uses). */
export function videoLibraryPerformerHref(name: string): string {
  return `${BASE_PATH}/performers?actor=${encodeURIComponent(name)}`;
}

/** The editor for a filed video. `?edit=` is the param every editor route here shares. */
export function videoLibraryEditHref(videoId: number): string {
  return `${BASE_PATH}/edit?edit=${videoId}`;
}

/** Where a combo group's icon is served from (migration 0198), or undefined when it has none. */
export function videoComboGroupIconUrl(group: TaxonomyComboGroupRef): string | undefined {
  if (!group.iconMimeType) return undefined;
  return `/api/video-library/combo-groups/${group.id}/icon?v=${encodeURIComponent(group.updatedAt)}`;
}
