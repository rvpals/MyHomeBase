// The composition root for navigation: every module's sections, in one place.
//
// This is the `src/app/` half of `SectionSource` (`src/lib/navigation/ports.ts`).
// The nine `*-sections.ts` files live next to the routes whose hrefs they build, and
// `src/lib/` may not import from `src/app/` — so the tree declares what it needs and
// this file supplies it, exactly as `deps` supplies repositories.
//
// **Not a "use client" module**, and that is load-bearing. Every `*-sections.ts` it
// imports is deliberately server-safe for the same reason (see the comment at the top
// of `journal-sections.ts`): the shells are server components and read these values
// directly, so a client directive anywhere in this chain would hand the server
// client-reference proxies instead of the real objects.
//
// Adding a module means one entry in `SECTION_BUILDERS`. A module with no entry gets
// an empty heading rather than an error — see `sectionsFor`.

import type { SectionSource, TreeSection } from "@/lib/navigation";
import {
  CLASSROOM_ATTENDANCE_SECTIONS,
  CLASSROOM_EXAM_SECTIONS,
  CLASSROOM_SECTIONS,
  CLASSROOM_SECTION_ICONS,
  CLASSROOM_SECTION_INFO,
  classroomSectionHref,
} from "./modules/[slug]/classroom-sections";
import {
  CSV_SECTIONS,
  CSV_SECTION_ICONS,
  CSV_SECTION_INFO,
  csvSectionHref,
} from "./modules/[slug]/csv-sections";
import {
  EXPENSE_SECTIONS,
  EXPENSE_SECTION_ICONS,
  EXPENSE_SECTION_INFO,
  expenseSectionHref,
} from "./modules/[slug]/expense-sections";
import {
  GALLERY_SECTIONS,
  GALLERY_SECTION_ICONS,
  GALLERY_SECTION_INFO,
  gallerySectionHref,
} from "./modules/[slug]/gallery-sections";
import {
  GAMES_SECTIONS,
  GAMES_SECTION_ICONS,
  GAMES_SECTION_INFO,
  gamesSectionHref,
} from "./modules/[slug]/games-sections";
import {
  HOUSEHOLD_HSA_SECTIONS,
  HOUSEHOLD_PRODUCT_SECTIONS,
  HOUSEHOLD_RECIPE_SECTIONS,
  HOUSEHOLD_SECTIONS,
  HOUSEHOLD_SECTION_ICONS,
  HOUSEHOLD_SECTION_INFO,
  householdSectionHref,
} from "./modules/[slug]/household-sections";
import {
  CLIPS_SECTIONS,
  CLIPS_SECTION_ICONS,
  CLIPS_SECTION_INFO,
  clipsSectionHref,
} from "./modules/[slug]/clips-sections";
import {
  CODE_LIBRARY_SECTIONS,
  CODE_LIBRARY_SECTION_ICONS,
  CODE_LIBRARY_SECTION_INFO,
  codeLibrarySectionHref,
} from "./modules/[slug]/code-library-sections";
import {
  VIDEO_LIBRARY_GROUP_LABELS,
  VIDEO_LIBRARY_SECTIONS,
  VIDEO_LIBRARY_SECTION_ICONS,
  VIDEO_LIBRARY_SECTION_INFO,
  videoLibrarySectionHref,
} from "./modules/[slug]/video-library-sections";
import {
  DOCUMENTS_SECTIONS,
  DOCUMENTS_SECTION_ICONS,
  DOCUMENTS_SECTION_INFO,
  documentsSectionHref,
} from "./modules/[slug]/documents-sections";
import {
  JOURNAL_CONFIGURATION_SECTIONS,
  JOURNAL_DATA_MANAGEMENT_SECTIONS,
  JOURNAL_SECTIONS,
  JOURNAL_SECTION_ICONS,
  JOURNAL_SECTION_INFO,
  journalSectionHref,
} from "./modules/[slug]/journal-sections";
import {
  MUSIC_SECTIONS,
  MUSIC_SECTION_ICONS,
  MUSIC_SECTION_INFO,
  musicSectionHref,
} from "./modules/[slug]/music-sections";
import {
  STOCK_GROUP_LABELS,
  STOCK_SECTIONS,
  STOCK_SECTION_ICONS,
  STOCK_SECTION_INFO,
  stockSectionHref,
} from "./modules/[slug]/stock-sections";
import {
  TOOLS_SECTIONS,
  TOOLS_SECTION_ICONS,
  TOOLS_SECTION_INFO,
  toolsSectionHref,
} from "./modules/[slug]/tools-sections";

/**
 * Builds the four parallel exports every `*-sections.ts` publishes into `TreeSection`s.
 *
 * Every one of the nine files has the identical shape — a slug tuple, an INFO record,
 * an ICONS record and an href function — so this generic does all nine rather than
 * nine near-identical map calls. `group` is applied from the lookup below.
 */
function toSections<Slug extends string>(
  slugs: readonly Slug[],
  info: Record<Slug, { label: string; description: string }>,
  icons: Record<Slug, string>,
  href: (slug: Slug) => string,
  groups: Partial<Record<Slug, string>> = {},
): TreeSection[] {
  return slugs.map((slug) => ({
    id: slug,
    label: info[slug].label,
    href: href(slug),
    hint: info[slug].description,
    icon: icons[slug],
    group: groups[slug],
  }));
}

/**
 * Journal's three groups, flattened to a `group` label per section.
 *
 * The tree spends its one level of nesting on the module, so a module's own groups
 * become labels between rows rather than a second accordion — the same trade
 * `CompactSectionList` already makes. Derived from the same three constants
 * `journal-shell.tsx` builds its accordion from, so the two can't drift.
 */
const JOURNAL_GROUPS: Partial<Record<(typeof JOURNAL_SECTIONS)[number], string>> = {
  ...Object.fromEntries(JOURNAL_DATA_MANAGEMENT_SECTIONS.map((slug) => [slug, "Data Management"])),
  ...Object.fromEntries(JOURNAL_CONFIGURATION_SECTIONS.map((slug) => [slug, "Configuration"])),
};

/**
 * Household's two halves, flattened the same way Journal's three are.
 *
 * Derived from the same constants `household-shell.tsx` builds its tree nodes from,
 * so the desktop labels and the compact groups cannot drift apart.
 */
const HOUSEHOLD_GROUP_LABELS: Partial<Record<(typeof HOUSEHOLD_SECTIONS)[number], string>> = {
  ...Object.fromEntries(HOUSEHOLD_RECIPE_SECTIONS.map((slug) => [slug, "Recipes"])),
  ...Object.fromEntries(HOUSEHOLD_HSA_SECTIONS.map((slug) => [slug, "HSA Tracker"])),
  ...Object.fromEntries(HOUSEHOLD_PRODUCT_SECTIONS.map((slug) => [slug, "Home Products"])),
};

/**
 * Classroom's two halves, flattened the same way Household's are.
 *
 * Derived from the same constants `classroom-shell.tsx` builds its tree nodes from,
 * so the desktop labels and the compact groups cannot drift apart. `main` carries no
 * group: it is the module root, which sits above both headings rather than in either.
 */
const CLASSROOM_GROUP_LABELS: Partial<Record<(typeof CLASSROOM_SECTIONS)[number], string>> = {
  ...Object.fromEntries(CLASSROOM_ATTENDANCE_SECTIONS.map((slug) => [slug, "Attendance"])),
  ...Object.fromEntries(CLASSROOM_EXAM_SECTIONS.map((slug) => [slug, "Exam"])),
};

/**
 * Module slug to its section list. Keyed by the slug in `sys_modules`, which is why
 * Investments appears as `investments` while its files are still named `stock-*` —
 * migration 0108 renamed the module, not the files.
 */
const SECTION_BUILDERS: Record<string, () => TreeSection[]> = {
  // Two groups (Portfolio / Research), flattened to a label per section the way the
  // Video Library's are. `main` carries none: it is the module root, above both.
  investments: () =>
    toSections(
      STOCK_SECTIONS,
      STOCK_SECTION_INFO,
      STOCK_SECTION_ICONS,
      stockSectionHref,
      STOCK_GROUP_LABELS,
    ),
  journal: () =>
    toSections(
      JOURNAL_SECTIONS,
      JOURNAL_SECTION_INFO,
      JOURNAL_SECTION_ICONS,
      journalSectionHref,
      JOURNAL_GROUPS,
    ),
  "csv-analysis": () =>
    toSections(CSV_SECTIONS, CSV_SECTION_INFO, CSV_SECTION_ICONS, csvSectionHref),
  expense: () =>
    toSections(EXPENSE_SECTIONS, EXPENSE_SECTION_INFO, EXPENSE_SECTION_ICONS, expenseSectionHref),
  // Was `attendance` until migration 0143, which folded Attendance into Classroom
  // as one of its two section groups.
  classroom: () =>
    toSections(
      CLASSROOM_SECTIONS,
      CLASSROOM_SECTION_INFO,
      CLASSROOM_SECTION_ICONS,
      classroomSectionHref,
      CLASSROOM_GROUP_LABELS,
    ),
  "music-library": () =>
    toSections(MUSIC_SECTIONS, MUSIC_SECTION_INFO, MUSIC_SECTION_ICONS, musicSectionHref),
  games: () =>
    toSections(GAMES_SECTIONS, GAMES_SECTION_INFO, GAMES_SECTION_ICONS, gamesSectionHref),
  "picture-gallery": () =>
    toSections(GALLERY_SECTIONS, GALLERY_SECTION_INFO, GALLERY_SECTION_ICONS, gallerySectionHref),
  tools: () =>
    toSections(TOOLS_SECTIONS, TOOLS_SECTION_INFO, TOOLS_SECTION_ICONS, toolsSectionHref),
  household: () =>
    toSections(
      HOUSEHOLD_SECTIONS,
      HOUSEHOLD_SECTION_INFO,
      HOUSEHOLD_SECTION_ICONS,
      householdSectionHref,
      HOUSEHOLD_GROUP_LABELS,
    ),
  // Flat: four sections, under the ~6 threshold where nesting starts to earn its
  // keep, so there are no group labels to flatten.
  clips: () =>
    toSections(CLIPS_SECTIONS, CLIPS_SECTION_INFO, CLIPS_SECTION_ICONS, clipsSectionHref),
  // Flat as well: four sections. `new` and `edit` are deliberately absent — they are
  // routes the editor opens at, not destinations, so the tree never offers them.
  documents: () =>
    toSections(
      DOCUMENTS_SECTIONS,
      DOCUMENTS_SECTION_INFO,
      DOCUMENTS_SECTION_ICONS,
      documentsSectionHref,
    ),
  // One row for now — the home screen is the module. Registered anyway rather than
  // left out: a module with no entry here still renders, but as a tree heading that
  // expands to nothing, and adding Categories & Tags later should be a string in
  // `code-library-sections.ts` and nothing more.
  "code-library": () =>
    toSections(
      CODE_LIBRARY_SECTIONS,
      CODE_LIBRARY_SECTION_INFO,
      CODE_LIBRARY_SECTION_ICONS,
      codeLibrarySectionHref,
    ),
  // Three groups (Watch / File / Manage), flattened to a label per section the way
  // Household's are. `new` and `edit` are editor routes, never offered by the tree.
  "video-library": () =>
    toSections(
      VIDEO_LIBRARY_SECTIONS,
      VIDEO_LIBRARY_SECTION_INFO,
      VIDEO_LIBRARY_SECTION_ICONS,
      videoLibrarySectionHref,
      VIDEO_LIBRARY_GROUP_LABELS,
    ),
};

/**
 * The app's section source, for `buildNavigationTree`.
 *
 * Returns `[]` for an unknown slug rather than throwing: a module row can exist in
 * `sys_modules` before its shell does, and navigation that threw on a half-built
 * module would take down every page behind the login rather than one heading.
 */
export const moduleSectionSource: SectionSource = {
  sectionsFor: (moduleSlug) => SECTION_BUILDERS[moduleSlug]?.() ?? [],
};
