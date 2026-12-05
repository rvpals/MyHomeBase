// The Video Library's section list and metadata.
//
// Deliberately NOT a "use client" module: server components (the section pages and the
// shell) read these values directly, and a client module would hand them
// client-reference proxies instead — the trap `classroom-sections.ts` records.

import { slotNamespaceFor } from "@/components/nav-slot-namespaces";
import type { TreeIconConcept } from "@/lib/icons/tree-icon-names";

/**
 * The icon-slot namespace (`video_library`), derived once here and passed to
 * `TwoTierShell`, so the ids in src/lib/icons/slots.ts and the ones the panel derives
 * can never drift apart. Same arrangement as `CODE_LIBRARY_ICON_NAMESPACE`.
 */
export const VIDEO_LIBRARY_ICON_NAMESPACE = slotNamespaceFor("video-library");

/**
 * Flat, in the order a video travels: `intake` second because every video starts
 * there; then the two other ways of reading the library (`tree`, `keywords`); then the
 * curating screens (`metadata`, `templates`, `review`); the bin and the settings last —
 * the Document Library's order with Intake added.
 *
 * Nine, and still flat. Documents' note set nine as the point to revisit grouping; the
 * revisit is the same answer it gave at eight — the rows fit without scrolling, and
 * group headings would cost a level to organise what a reader can already see.
 */
export const VIDEO_LIBRARY_SECTIONS = [
  "main",
  "intake",
  "tree",
  "keywords",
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
 * The editor's routes, which are not sections: `new?file=<intake name>` files one
 * intake video, `edit?edit=<id>` edits a filed one. No nav row and no icon slot — a
 * slot marks a place, and "the form I am filling in" is not one.
 */
export const VIDEO_LIBRARY_EDITOR_ROUTES = ["new", "edit"] as const;

export type VideoLibraryEditorRoute = (typeof VIDEO_LIBRARY_EDITOR_ROUTES)[number];

export function isVideoLibraryEditorRoute(value: string): value is VideoLibraryEditorRoute {
  return (VIDEO_LIBRARY_EDITOR_ROUTES as readonly string[]).includes(value);
}

/** Title and one-line description, used in the nav and as the page heading. */
export const VIDEO_LIBRARY_SECTION_INFO: Record<VideoLibrarySection, { label: string; description: string }> = {
  main: {
    label: "Home screen",
    description: "Every video — filter, play, and open one to edit it.",
  },
  intake: {
    label: "Intake",
    description: "New .mp4 files waiting in the intake folder — file one into the library.",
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
    label: "Categories & Tags",
    description: "The two lists a video is filed under, and their icons.",
  },
  templates: {
    label: "Prefill Templates",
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
  // `upload` — files arriving to be taken in, which is what the intake folder holds.
  intake: "upload",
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

/** The New Video form for one intake file. */
export function videoLibraryNewHref(intakeFileName: string): string {
  return `${BASE_PATH}/new?file=${encodeURIComponent(intakeFileName)}`;
}

/** The editor for a filed video. `?edit=` is the param every editor route here shares. */
export function videoLibraryEditHref(videoId: number): string {
  return `${BASE_PATH}/edit?edit=${videoId}`;
}
