import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/user";
import { PAGE_CONTAINER } from "../../page-container";
import { firstParam, requireModulePage } from "../../require-access";
import { ClassroomSection } from "./classroom-section";
import { CsvSection } from "./csv-section";
import { ExpenseSection } from "./expense-section";
import { GallerySection } from "./gallery-section";
import { GamesSection } from "./games-section";
import { JournalSection } from "./journal-section";
import { MusicSection } from "./music-section";
import { StockSection } from "./stock-section";
import { ClipsSection } from "./clips-section";
import { CodeLibrarySection } from "./code-library-section";
import { DocumentsSection } from "./documents-section";
import { VideoLibrarySection } from "./video-library-section";
import { HouseholdSection } from "./household-section";
import { ToolsSection } from "./tools-section";

const INVESTMENTS_MODULE_SLUG = "investments";
const CSV_ANALYSIS_MODULE_SLUG = "csv-analysis";
const JOURNAL_MODULE_SLUG = "journal";
const EXPENSE_MODULE_SLUG = "expense";
const CLASSROOM_MODULE_SLUG = "classroom";
/**
 * The slug Classroom carried until migration 0143. Kept only to redirect: a
 * bookmark of the old module root, and anyone whose startup module the migration
 * did not reach, would otherwise get a 404 from `getModuleBySlug`.
 */
const RETIRED_ATTENDANCE_SLUG = "attendance";
const MUSIC_LIBRARY_MODULE_SLUG = "music-library";
const GAMES_MODULE_SLUG = "games";
const PICTURE_GALLERY_MODULE_SLUG = "picture-gallery";
const TOOLS_MODULE_SLUG = "tools";
const HOUSEHOLD_MODULE_SLUG = "household";
const CLIPS_MODULE_SLUG = "clips";
const DOCUMENTS_MODULE_SLUG = "documents";
const CODE_LIBRARY_MODULE_SLUG = "code-library";
const VIDEO_LIBRARY_MODULE_SLUG = "video-library";

function ModuleBody({
  slug,
  isCurrentUserAdmin,
  requestedClassId,
  clipsSearch,
  clipsCategory,
  clipsTag,
  clipsTab,
  documentsContents,
  codeLanguage,
  videoKind,
  videoActor,
  videoShowShorts = false,
  videoCustomViewId,
  gameKey,
}: {
  slug: string;
  isCurrentUserAdmin: boolean;
  requestedClassId?: number;
  // Clips' home screen IS the module root, so its filter box and its tabs put
  // their state in this route's query string rather than a section route's.
  clipsSearch?: string;
  clipsCategory?: string;
  clipsTag?: string;
  clipsTab?: string;
  /** The Document Library's "search inside files" toggle (migration 0165). */
  documentsContents?: boolean;
  /**
   * The Code Library's language filter. Its own param rather than reusing
   * `category`: a language is a column on the snippet, not a taxonomy row, and
   * sharing a name with Clips' category chips would make a URL lie about what it
   * filters. The text search *is* shared — see the `clipsSearch` note above.
   */
  codeLanguage?: string;
  /** The Video Library's VR/flat filter (`?kind=`), raw — its schema reads junk as "all". */
  videoKind?: string;
  /** The Video Library's actor filter (`?actor=`, migration 0205), raw. */
  videoActor?: string;
  /** The Video Library's "Show short videos" (`?shorts=1`, 2026-12-11). */
  videoShowShorts?: boolean;
  /** The Video Library's Custom View filter (`?customView=<id>`, 2026-12-17). */
  videoCustomViewId?: number;
  /** The Arcade's game to open on load (`?game=<key>`), raw: an unknown key opens nothing. */
  gameKey?: string;
}) {
  // Investments, My Journal, and Expense all use a tree nav: the module root
  // is their home/dashboard, and every other section is its own route under
  // [slug]/[section].
  if (slug === INVESTMENTS_MODULE_SLUG) {
    return <StockSection section="main" />;
  }

  if (slug === CSV_ANALYSIS_MODULE_SLUG) {
    return <CsvSection section="main" />;
  }

  if (slug === JOURNAL_MODULE_SLUG) {
    return <JournalSection section="main" isAdmin={isCurrentUserAdmin} />;
  }

  if (slug === EXPENSE_MODULE_SLUG) {
    return <ExpenseSection section="main" />;
  }

  if (slug === CLASSROOM_MODULE_SLUG) {
    return <ClassroomSection section="main" requestedClassId={requestedClassId} />;
  }

  if (slug === MUSIC_LIBRARY_MODULE_SLUG) {
    return <MusicSection section="main" />;
  }

  if (slug === GAMES_MODULE_SLUG) {
    return <GamesSection section="main" openGameKey={gameKey} />;
  }

  if (slug === PICTURE_GALLERY_MODULE_SLUG) {
    return <GallerySection section="main" />;
  }

  if (slug === TOOLS_MODULE_SLUG) {
    return <ToolsSection section="main" />;
  }

  if (slug === HOUSEHOLD_MODULE_SLUG) {
    return <HouseholdSection section="main" isAdmin={isCurrentUserAdmin} />;
  }

  if (slug === CLIPS_MODULE_SLUG) {
    return (
      <ClipsSection
        section="main"
        search={clipsSearch}
        category={clipsCategory}
        tag={clipsTag}
        requestedTab={clipsTab}
        isAdmin={isCurrentUserAdmin}
      />
    );
  }

  if (slug === CODE_LIBRARY_MODULE_SLUG) {
    // The home screen *is* the module here too, so its filters live in this
    // route's query string rather than a section route's.
    // Reuses the shared `search`/`category`/`tag` params, as Clips and the
    // Document Library do — all three filter a list by the same three ideas, and
    // a third spelling would only make a URL harder to read. `language` is this
    // module's own.
    return (
      <CodeLibrarySection
        section="main"
        search={clipsSearch}
        language={codeLanguage}
        category={clipsCategory}
        tag={clipsTag}
      />
    );
  }

  if (slug === DOCUMENTS_MODULE_SLUG) {
    // The same three filter params Clips uses — the home screen *is* the list here
    // too, so a filtered library has to be a real URL.
    return (
      <DocumentsSection
        view="main"
        search={clipsSearch}
        searchContents={documentsContents ?? false}
        category={clipsCategory}
        tag={clipsTag}
        isAdmin={isCurrentUserAdmin}
      />
    );
  }

  if (slug === VIDEO_LIBRARY_MODULE_SLUG) {
    // The home screen is the list, so its filters are this route's query string — the
    // shared search/category/tag params plus the module's own `kind`.
    return (
      <VideoLibrarySection
        view="main"
        search={clipsSearch}
        category={clipsCategory}
        tag={clipsTag}
        kind={videoKind}
        actor={videoActor}
        showShortVideos={videoShowShorts}
        customViewId={videoCustomViewId}
        isAdmin={isCurrentUserAdmin}
      />
    );
  }

  return (
    <div className="rounded-xl border border-dashed border-line p-8 text-center">
      <p className="font-display text-lg text-ink">Coming soon</p>
      <p className="mt-1 text-sm text-muted">This module hasn&apos;t been built out yet.</p>
    </div>
  );
}

export default async function ModulePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  // `classId` picks the Classroom module's class, so a teacher can bookmark
  // their first-period register and land straight on it.
  //
  // The rest are Clips': its home screen is the module root, so a filtered board
  // and an open tab have to be real URLs here — the same four names the section
  // route already parses, not a second spelling of the same idea.
  searchParams: Promise<{
    classId?: string | string[];
    search?: string | string[];
    category?: string | string[];
    tag?: string | string[];
    tab?: string | string[];
    contents?: string | string[];
    language?: string | string[];
    kind?: string | string[];
    actor?: string | string[];
    shorts?: string | string[];
    customView?: string | string[];
    // The Arcade's game to open straight into -- the home screen's Games card links here.
    game?: string | string[];
  }>;
}) {
  const { slug } = await params;
  const { classId, search, category, tag, tab, contents, language, kind, actor, shorts, customView, game } = await searchParams;
  // The Video Library's VR/flat and actor filters. First element, raw, like the others.
  const videoKind = firstParam(kind);
  const videoActor = firstParam(actor);
  // Its "Show short videos" toggle (2026-12-11). Present only when on.
  const videoShowShorts = firstParam(shorts) === "1";
  // Its Custom View filter (2026-12-17). Junk reads as none.
  const videoCustomViewId = Number(firstParam(customView)) || undefined;
  // A repeated ?classId= yields an array; take the first rather than joining.
  const rawClassId = firstParam(classId);
  const requestedClassId = Number(rawClassId) || undefined;
  // Same first-element rule, and all four stay raw: Clips parses them with its own
  // `clipFilterSchema`, so a stale value narrows the board to nothing rather than
  // 404ing, and an unknown tab opens the first one.
  const clipsSearch = firstParam(search);
  const clipsCategory = firstParam(category);
  const clipsTag = firstParam(tag);
  const clipsTab = firstParam(tab);
  // The Document Library's "search inside files" toggle (migration 0165). Present
  // only when on, so the common URL is unchanged from before it existed.
  const documentsContents = (firstParam(contents)) === "1";
  // The Code Library's language filter. Raw, like the four above: `snippetFilterSchema`
  // takes it as a plain string on purpose, so a language that no longer exists
  // narrows the list to nothing rather than 404ing.
  const codeLanguage = firstParam(language);

  // Before the lookup, because this slug no longer resolves to a module row.
  if (slug === RETIRED_ATTENDANCE_SLUG) {
    redirect(rawClassId ? `/modules/classroom?classId=${rawClassId}` : "/modules/classroom");
  }

  // The (protected) layout already guarantees a logged-in user by this point;
  // this only guards against navigating straight to an unassigned module's URL.
  const { currentUser } = await requireModulePage(slug);

  return (
    <div className={PAGE_CONTAINER}>
      <ModuleBody
        slug={slug}
        isCurrentUserAdmin={isAdmin(currentUser)}
        requestedClassId={requestedClassId}
        clipsSearch={clipsSearch}
        clipsCategory={clipsCategory}
        clipsTag={clipsTag}
        clipsTab={clipsTab}
        documentsContents={documentsContents}
        codeLanguage={codeLanguage}
        videoKind={videoKind}
        videoActor={videoActor}
        videoShowShorts={videoShowShorts}
        videoCustomViewId={videoCustomViewId}
        gameKey={firstParam(game)}
      />
    </div>
  );
}
