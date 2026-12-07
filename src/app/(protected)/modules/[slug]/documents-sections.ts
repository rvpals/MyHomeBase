// The Document Library's section list and metadata.
//
// Deliberately NOT a "use client" module: server components (the section pages and the
// shell) read these values directly. Exporting them from a client module instead would
// hand the server client-reference proxies rather than the real objects, so a lookup
// like DOCUMENTS_SECTION_INFO[section] would come back undefined. Same reasoning as
// clips-sections.ts, household-sections.ts and journal-sections.ts.

import type { TreeIconConcept } from "@/lib/icons/tree-icon-names";
import type { TaxonomyComboGroupRef } from "@/lib/shared/taxonomy-combos";

/**
 * `configuration` is last on purpose — the usual "settings at the bottom" place,
 * matching every other module's shell.
 *
 * **Eight sections (seven when this was written), and still flat** — which is past the point `modules.md` said was
 * worth revisiting, so here is the revisit. Grouping these seven would mean headings
 * like "Browse" (main, tree, keywords) over "Curate" (metadata, templates) over
 * "Manage" (recycled, configuration): three headings and a level of nesting to
 * organise seven rows that already fit on screen without scrolling. The nesting would
 * cost a click to reach anything and buy nothing a reader cannot already see. Revisit
 * again if this reaches nine, or if a group ever gains a row that genuinely belongs
 * nowhere else.
 *
 * `templates` sits next to `metadata` because the two curate the same thing from
 * opposite ends — Categories & Tags is the vocabulary, Prefill Templates is the
 * shortcut that stops a filer inventing a new word for one that already exists. It is
 * above `recycled` and `configuration` for the reason those two are last at all: a
 * bin and a settings screen are where you go to undo or to configure, not where you
 * go to file.
 *
 * `tree` sits next to `main` because they are the same documents seen two ways — the
 * flat grid with its bulk edits, and the category/tag tree with a reading pane. Not a
 * replacement for either: a reader who knows the title searches the grid, a reader
 * who is browsing opens the tree.
 *
 * `keywords` completes that run as the third way in, and sits after `tree` because it
 * is the one that needs no prior knowledge at all. The grid wants a title, the tree
 * wants a category — this one starts from nothing and hands back the library's own
 * vocabulary, ranked. It is a *reading* screen like the two above it, not a curating
 * one, which is why it is here rather than beside `metadata`: the words on it are
 * computed from what the documents say, not a list anybody maintains.
 *
 * There is no separate "All Documents" row. The home screen *is* the list, filter box
 * and all — the shape Clips settled on when it absorbed its own `all` section. A second
 * route showing the same documents would have been the same screen twice.
 *
 * `review` is the curating screen that checks the library itself rather than one
 * document — duplicate attachments first. It sits just above `recycled` because what
 * it finds is cleaned up into the bin. Eight sections: still flat, per the note above.
 *
 * `recycled` sits immediately before `configuration` (migration 0163), the same place
 * Clips puts its bin: it is a destination you visit to undo something, not a setting.
 */
export const DOCUMENTS_SECTIONS = [
  "main",
  "tree",
  "keywords",
  "metadata",
  "templates",
  "review",
  "recycled",
  "configuration",
] as const;

export type DocumentsSection = (typeof DOCUMENTS_SECTIONS)[number];

export function isDocumentsSection(value: string): value is DocumentsSection {
  return (DOCUMENTS_SECTIONS as readonly string[]).includes(value);
}

/**
 * The editor's routes, which are **not** sections.
 *
 * They are reachable at `/modules/documents/new` and `/modules/documents/edit`, so the
 * `[section]` route has to recognise them — but they are not nav destinations and
 * carry no icon slot, because a slot marks a place and "the form I am filling in" is
 * not one. Kept beside the section list so the route guard and the nav can't drift.
 */
export const DOCUMENTS_EDITOR_ROUTES = ["new", "edit"] as const;

export type DocumentsEditorRoute = (typeof DOCUMENTS_EDITOR_ROUTES)[number];

export function isDocumentsEditorRoute(value: string): value is DocumentsEditorRoute {
  return (DOCUMENTS_EDITOR_ROUTES as readonly string[]).includes(value);
}

/** Title and one-line description, used in the nav and as the page heading. */
export const DOCUMENTS_SECTION_INFO: Record<
  DocumentsSection,
  { label: string; description: string }
> = {
  main: {
    label: "Home screen",
    description: "Every document — file one, filter them, open what you need.",
  },
  tree: {
    label: "Document Tree",
    description: "Browse by category, narrow by tag, and read a document beside the list.",
  },
  keywords: {
    label: "Keywords",
    description: "The words your documents actually contain, ranked — pick one to see them.",
  },
  metadata: {
    label: "Categories & Tags",
    description: "The two lists a document is filed under, and their icons.",
  },
  templates: {
    label: "Prefill Templates",
    description: "Named sets of field values a new document can start from.",
  },
  review: {
    label: "Document Review",
    description: "Checks across the whole library — find what needs cleaning up.",
  },
  recycled: {
    label: "Recycled Documents",
    description: "Deleted documents — restore one, or remove it for good.",
  },
  configuration: {
    label: "Configuration",
    description: "Where the files are kept, and what the Document Library allows.",
  },
};

/**
 * The glyph each section wears when no icon has been uploaded for its slot.
 *
 * These must match the `defaultConcept` of the matching `ICON_SLOTS` entry
 * (`documents_section_*` in src/lib/icons/slots.ts). A slot's default has to render
 * what the position rendered before it was slotted, or registering the slot is a
 * visible change rather than an invisible one — the lesson
 * `household_section_recipes_import` records.
 */
export const DOCUMENTS_SECTION_ICONS: Record<DocumentsSection, TreeIconConcept> = {
  main: "grid",
  // `network` rather than a new glyph: it is the registry's branching-structure mark,
  // so registering the slot draws what the position would have drawn anyway. There is
  // no "tree" concept in TREE_ICON_NAMES, and adding one for a single section would
  // mean a glyph nothing else asks for.
  tree: "network",
  // `search` — the screen is the search box turned inside out: instead of taking a
  // word and finding documents, it offers the words back. The position drew nothing
  // before this slot existed, so any registry glyph is a free choice; this is the one
  // whose meaning matches.
  keywords: "search",
  metadata: "list",
  // `copy` — a template is the thing you take a copy of to start from, and the
  // registry's `copy` mark says exactly that. The position drew nothing before this
  // slot existed, so any registry glyph is a free choice here; this is the one whose
  // meaning matches.
  templates: "copy",
  // `clipboard` — a checklist being worked through, which is what a review is. The
  // position drew nothing before this slot existed, so any registry glyph is a free
  // choice; this is the one whose meaning matches.
  review: "clipboard",
  recycled: "trash",
  configuration: "gear",
};

/**
 * The module's route prefix.
 *
 * A constant rather than a parameter, matching `clips-sections.ts` and
 * `household-sections.ts`: the slug is fixed in `sys_modules` and `module-sections.ts`
 * calls the href builder with the section alone.
 */
const BASE_PATH = "/modules/documents";

/** The module root for `main`, a child route for everything else. */
export function documentsSectionHref(section: DocumentsSection): string {
  return section === "main" ? BASE_PATH : `${BASE_PATH}/${section}`;
}

/**
 * Where the editor opens: `new`, or `edit?edit=<id>` for an existing document.
 *
 * `?edit=` rather than a fresh `?id=`: the Journal's report editor and the Classroom's
 * exam editor both already use that param to mean "open this record for editing", and
 * the `[section]` route parses it once for all of them. A second name for the same idea
 * would only make the URL harder to read.
 */
export function documentsEditorHref(documentId?: number): string {
  return documentId === undefined ? `${BASE_PATH}/new` : `${BASE_PATH}/edit?edit=${documentId}`;
}

/** Where a combo group's icon is served from (migration 0199), or undefined when it has none. */
export function documentComboGroupIconUrl(group: TaxonomyComboGroupRef): string | undefined {
  if (!group.iconMimeType) return undefined;
  return `/api/documents/combo-groups/${group.id}/icon?v=${encodeURIComponent(group.updatedAt)}`;
}
