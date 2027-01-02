import { notFound, redirect } from "next/navigation";
import { isAdmin } from "@/lib/user";
import { PAGE_CONTAINER } from "../../../page-container";
import { firstParam, requireModulePage } from "../../../require-access";
import { ClassroomSection } from "../classroom-section";
import { isClassroomSection } from "../classroom-sections";
import { CsvSection } from "../csv-section";
import { isCsvSection } from "../csv-sections";
import { ExpenseSection } from "../expense-section";
import { isExpenseSection } from "../expense-sections";
import { GallerySection } from "../gallery-section";
import { isGallerySection } from "../gallery-sections";
import { GamesSection } from "../games-section";
import { isGamesSection } from "../games-sections";
import { isJournalSection } from "../journal-sections";
import { MusicSection } from "../music-section";
import { isMusicSection } from "../music-sections";
import { JournalSection } from "../journal-section";
import { StockSection } from "../stock-section";
import { isStockSection } from "../stock-sections";
import { ToolsSection } from "../tools-section";
import { isToolsSection } from "../tools-sections";
import { ClipsSection } from "../clips-section";
import { isClipsSection } from "../clips-sections";
import { CodeLibrarySection } from "../code-library-section";
import { isCodeLibrarySection } from "../code-library-sections";
import { DocumentsSection } from "../documents-section";
import { VideoLibrarySection } from "../video-library-section";
import { isVideoLibraryEditorRoute, isVideoLibrarySection } from "../video-library-sections";
import { isDocumentsEditorRoute, isDocumentsSection } from "../documents-sections";
import { HouseholdSection } from "../household-section";
import { isHouseholdSection } from "../household-sections";

const CLASSROOM_MODULE_SLUG = "classroom";
/**
 * The slug Classroom carried until migration 0143. Kept only to redirect: every
 * attendance section kept its own slug, so `/modules/attendance/report` maps
 * one-for-one onto `/modules/classroom/report` and a bookmark survives.
 */
const RETIRED_ATTENDANCE_SLUG = "attendance";
const CSV_ANALYSIS_MODULE_SLUG = "csv-analysis";
const EXPENSE_MODULE_SLUG = "expense";
const GAMES_MODULE_SLUG = "games";
const JOURNAL_MODULE_SLUG = "journal";
const MUSIC_LIBRARY_MODULE_SLUG = "music-library";
const PICTURE_GALLERY_MODULE_SLUG = "picture-gallery";
const INVESTMENTS_MODULE_SLUG = "investments";
const TOOLS_MODULE_SLUG = "tools";
const HOUSEHOLD_MODULE_SLUG = "household";
const CLIPS_MODULE_SLUG = "clips";
const DOCUMENTS_MODULE_SLUG = "documents";
const VIDEO_LIBRARY_MODULE_SLUG = "video-library";
const CODE_LIBRARY_MODULE_SLUG = "code-library";

/**
 * A module's sub-section, e.g. /modules/expense/transactions or
 * /modules/investments/positions.
 *
 * Nested under the dynamic [slug] segment on purpose: a static `expense` folder
 * would shadow /modules/[slug] and break the module page itself. Only the modules
 * listed here have sections; anything else 404s.
 *
 * Each module validates its own section names, so an Expense section name can't be
 * reached under the Stocks slug (or vice versa) — that would render a nav pointing
 * at routes the other module doesn't have.
 */
function renderSection(
  slug: string,
  section: string,
  isAdmin: boolean,
  filterQuery: string | undefined,
  requestedClassId: number | undefined,
  requestedDate: string | undefined,
  requestedDateWindowDays: number | undefined,
  requestedFormat: string | undefined,
  calendarScope: string | undefined,
  calendarAnchor: string | undefined,
  prefillRuleName: string | undefined,
  prefillRuleDescription: string | undefined,
  prefillRulePattern: string | undefined,
  requestedGroupBy: string | undefined,
  requestedGroupKey: string | undefined,
  requestedTicker: string | undefined,
  requestedLots: string | undefined,
  requestedTickerLots: string | undefined,
  requestedSeedTickers: string | undefined,
  recipeSearch: string | undefined,
  recipeCategory: string | undefined,
  recipeTag: string | undefined,
  requestedTab: string | undefined,
  requestedReportEdit: string | undefined,
  requestedReportRun: string | undefined,
  requestedTopic: string | undefined,
  requestedCloneId: number | undefined,
  requestedTreeDocumentId: number | undefined,
  documentsContents: boolean,
  documentsKeyword: string | undefined,
  codeLanguage: string | undefined,
  requestedRecipeId: number | undefined,
  /** `?add=1`: a Household list screen opens its Add dialog on load (home screen buttons). */
  openAddForm: boolean,
  videoKind: string | undefined,
  videoIntakeFiles: string[],
  videoIntakeFolder: string | undefined,
  videoPickFolder: string | undefined,
  videoTreeId: number | undefined,
  videoAlbumId: number | undefined,
  videoSavedFilterId: number | undefined,
  videoPerformer: string | undefined,
) {
  if (slug === CLASSROOM_MODULE_SLUG && isClassroomSection(section)) {
    return (
      <ClassroomSection
        section={section}
        requestedClassId={requestedClassId}
        requestedDate={requestedDate}
        requestedFormat={requestedFormat}
        // The same ?edit= the Journal report editor uses — one param meaning "open
        // this record for editing", not a second one spelled differently.
        requestedExamEdit={requestedReportEdit}
      />
    );
  }
  if (slug === CSV_ANALYSIS_MODULE_SLUG && isCsvSection(section)) {
    return <CsvSection section={section} />;
  }
  if (slug === EXPENSE_MODULE_SLUG && isExpenseSection(section)) {
    return (
      <ExpenseSection
        section={section}
        prefillRuleName={prefillRuleName}
        prefillRuleDescription={prefillRuleDescription}
        prefillRulePattern={prefillRulePattern}
        requestedGroupBy={requestedGroupBy}
        requestedGroupKey={requestedGroupKey}
        // The same ?date= the Journal calendar and the Classroom report read —
        // "the day this screen is showing". Here it opens the day dialog over
        // the Transactions list, which is how the Journal's $ buttons link in.
        requestedDate={requestedDate}
        requestedDateWindowDays={requestedDateWindowDays}
        // Analysis: ?tab= is the timeframe, ?anchor= the month it ends on.
        requestedTab={requestedTab}
        requestedAnchor={calendarAnchor}
      />
    );
  }
  // Double-gated on the slug AND this module's own section names, so a Games
  // section name cannot resolve under another module's slug.
  if (slug === GAMES_MODULE_SLUG && isGamesSection(section)) {
    return <GamesSection section={section} />;
  }
  if (slug === JOURNAL_MODULE_SLUG && isJournalSection(section)) {
    return (
      <JournalSection
        section={section}
        isAdmin={isAdmin}
        filterQuery={filterQuery}
        searchQuery={recipeSearch}
        requestedTab={requestedTab}
        calendarScope={calendarScope}
        calendarAnchor={calendarAnchor}
        // ?date= is shared with the Classroom attendance report rather than given a second
        // name: both mean "the day this screen is showing".
        selectedDate={requestedDate}
        requestedReportEdit={requestedReportEdit}
        requestedReportRun={requestedReportRun}
        requestedTopic={requestedTopic}
        requestedCloneId={requestedCloneId}
      />
    );
  }
  if (slug === MUSIC_LIBRARY_MODULE_SLUG && isMusicSection(section)) {
    return <MusicSection section={section} />;
  }
  if (slug === PICTURE_GALLERY_MODULE_SLUG && isGallerySection(section)) {
    return <GallerySection section={section} isAdmin={isAdmin} />;
  }
  if (slug === TOOLS_MODULE_SLUG && isToolsSection(section)) {
    return <ToolsSection section={section} />;
  }
  if (slug === HOUSEHOLD_MODULE_SLUG && isHouseholdSection(section)) {
    return (
      <HouseholdSection
        section={section}
        isAdmin={isAdmin}
        search={recipeSearch}
        category={recipeCategory}
        tag={recipeTag}
        openRecipeId={requestedRecipeId}
        openAddForm={openAddForm}
      />
    );
  }
  // Reuses the `search`/`category`/`tag` params the Household branch above reads:
  // both modules filter a list by the same three things, and a second set of names
  // for the same idea would only make a URL harder to read. Clips parses them with
  // its own `clipFilterSchema`, so a stale value narrows the list to nothing rather
  // than 404ing.
  if (slug === CLIPS_MODULE_SLUG && isClipsSection(section)) {
    return (
      <ClipsSection
        section={section}
        search={recipeSearch}
        category={recipeCategory}
        tag={recipeTag}
        // The same ?tab= Journal's Entries screen reads — "which tab of this screen
        // is open", not a second name for the same idea.
        requestedTab={requestedTab}
        isAdmin={isAdmin}
      />
    );
  }
  // Gated on the slug AND on this module's own guard, like every branch here.
  //
  // Today `main` is the only section and it maps to the module root, so this branch
  // is reached only by someone typing `/modules/code-library/main` — which renders
  // the home screen, exactly as `/modules/clips/main` does. It is registered now so
  // that adding Categories & Tags later is a string in `code-library-sections.ts`
  // and nothing here.
  if (slug === CODE_LIBRARY_MODULE_SLUG && isCodeLibrarySection(section)) {
    // Reuses the shared `search` param, like Household, Clips and Documents: all
    // four filter a list by its text, and a fourth spelling of the same idea would
    // only make a URL harder to read. `language` is this module's own.
    return (
      <CodeLibrarySection
        section={section}
        search={recipeSearch}
        language={codeLanguage}
        category={recipeCategory}
        tag={recipeTag}
      />
    );
  }
  // Both the five nav sections and the two editor routes (`new`, `edit`), which are
  // not sections: they are where the form opens, so they carry no nav row and no icon
  // slot. Gated on the slug AND on this module's own guards, so one module's section
  // name can never resolve under another module's slug.
  if (
    slug === DOCUMENTS_MODULE_SLUG &&
    (isDocumentsSection(section) || isDocumentsEditorRoute(section))
  ) {
    return (
      <DocumentsSection
        view={section}
        // The same three filter params Household and Clips read.
        search={recipeSearch}
        searchContents={documentsContents}
        category={recipeCategory}
        tag={recipeTag}
        keyword={documentsKeyword}
        // The same ?edit= the Journal report and Classroom exam editors use — one
        // param meaning "open this record for editing".
        documentId={Number(requestedReportEdit) || undefined}
        // Which document the tree screen is showing below its list. A separate param
        // from ?edit=: that one means "open this record for editing", this one means
        // "read this one beside the tree", and collapsing them would make the tree's
        // detail pane and the editor the same link.
        treeDocumentId={requestedTreeDocumentId}
        isAdmin={isAdmin}
      />
    );
  }
  // The Video Library: its sections plus the two editor routes. Gated on the slug AND
  // the module's own guards, so its section names never resolve under another slug.
  if (
    slug === VIDEO_LIBRARY_MODULE_SLUG &&
    (isVideoLibrarySection(section) || isVideoLibraryEditorRoute(section))
  ) {
    return (
      <VideoLibrarySection
        view={section}
        search={recipeSearch}
        category={recipeCategory}
        tag={recipeTag}
        kind={videoKind}
        // The same ?edit= every editor route here uses.
        videoId={Number(requestedReportEdit) || undefined}
        intakeFileNames={videoIntakeFiles}
        intakeFolder={videoIntakeFolder}
        pickFolder={videoPickFolder}
        treeVideoId={videoTreeId}
        albumId={videoAlbumId}
        // Library Entries: the same ?filter= Journal's Entries reads (in this module's
        // own grammar), and ?saved= for a saved filter's id.
        filterQuery={filterQuery}
        savedFilterId={videoSavedFilterId}
        performer={videoPerformer}
        // The same raw `?keyword=` Documents' Keywords screen reads.
        keyword={documentsKeyword}
        isAdmin={isAdmin}
      />
    );
  }
  if (slug === INVESTMENTS_MODULE_SLUG && isStockSection(section)) {
    return (
      <StockSection
        section={section}
        requestedTicker={requestedTicker}
        requestedLots={requestedLots}
        requestedTickerLots={requestedTickerLots}
        requestedSeedTickers={requestedSeedTickers}
      />
    );
  }
  return undefined;
}

export default async function ModuleSectionPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; section: string }>;
  // `filter` carries a journal filter query, so a filtered entry list is a real
  // URL — linkable, shareable, and surviving a refresh or a back button. That's
  // why the Top Tags/Categories cards link here rather than pushing client state.
  // `classId`/`date` do the same job for the Classroom attendance report, and `date` is
  // reused by the Journal calendar for the day whose entries are listed.
  // `scope`/`anchor` carry which calendar period is on screen, so a month (or a
  // year, or one week) is a bookmarkable URL.
  searchParams: Promise<{
    filter?: string | string[];
    classId?: string | string[];
    date?: string | string[];
    // How many days either side of `?date=` the Expense day dialog covers. Its
    // own default applies when absent, so the common link carries only `?date=`.
    days?: string | string[];
    format?: string | string[];
    scope?: string | string[];
    anchor?: string | string[];
    // `name`/`description` seed a new Expense transaction rule, so "add a rule
    // for this" can be a plain link that arrives with the form already filled.
    name?: string | string[];
    description?: string | string[];
    // The raw statement line to match on, seeding the rule's pattern field.
    vendorDescription?: string | string[];
    // Which grouping the Expense Transactions screen opens on, and which group
    // starts expanded. Set by the Meta Data cards, so clicking a category or a
    // vendor lands on just its rows.
    groupBy?: string | string[];
    group?: string | string[];
    // Which ticker the Tax Lots analyzer is showing, so one position's lot
    // breakdown is a bookmarkable URL rather than client state.
    ticker?: string | string[];
    // An encoded set of transactions for the Tax Lots analyzer to score without
    // storing them — set by the ticker viewer's Calculate Tax Lots button. In the
    // URL rather than client state because the ad-hoc analysis persists nowhere
    // else: the link IS the saved analysis.
    lots?: string | string[];
    // Several tickers, each with its own encoded lots — an edited multi-ticker
    // selection, so a refresh reproduces exactly what was on screen.
    tickers?: string | string[];
    // A comma-separated symbol list whose lots are built from the recorded buys.
    // What the "Add by tickers" picker emits: short, and always current with the
    // ledger rather than a snapshot of it.
    seedTickers?: string | string[];
    // The recipe list's filters, so a filtered box is a real URL — bookmarkable and
    // sendable, rather than client state that a refresh throws away.
    search?: string | string[];
    category?: string | string[];
    tag?: string | string[];
    // Which tab a tabbed section opens on — Journal's Entries (Main / Log) is
    // the only reader so far. Left raw: the view falls back to its first tab on
    // a key it doesn't know, so a stale link lands somewhere sensible.
    tab?: string | string[];
    // Which Journal report the Report section is editing (`new` for a fresh
    // one) or running. In the URL rather than client state so an editor and a
    // run are both linkable and survive a refresh -- the same reasoning
    // ?filter= uses.
    edit?: string | string[];
    run?: string | string[];
    // The subject the Journal's Topics section is showing. In the URL rather
    // than client state because that is the entire state of a topic: a topic is
    // not a stored row, so `?topic=HSA` IS the saved lookup — bookmarkable,
    // sendable, and linkable from any tag chip elsewhere in the app. Left raw:
    // the section renders its picker for a blank or unmatched term rather than
    // 404ing, the same forgiving rule `?tab=` follows.
    topic?: string | string[];
    // The entry Journal's New Entry section is cloning — set by the Clone button
    // in the entry viewer's toolbar. Only the id travels: the section re-reads
    // the entry server-side, so none of its text is in the URL and the seed is
    // whatever the entry says *now* rather than a snapshot from when the link
    // was made. That also makes the clone form reloadable and bookmarkable, the
    // same reasoning ?filter= and ?topic= follow.
    clone?: string | string[];
    // Which document the Document Library's tree screen is showing in its detail
    // pane. In the URL rather than client state for the reason ?category= and ?tag=
    // are: `NavTree` remounts on every navigation, so a tree position held in client
    // state is lost the moment the reader goes anywhere and comes back. Only the id
    // travels; the section re-reads the record, so the pane always shows what the
    // document says now.
    doc?: string | string[];
    contents?: string | string[];
    // The Document Library's Keywords screen: which ranked word's documents to list.
    // Separate from ?search=, which is the reader's own typed text — see the prop's
    // note in `documents-section.tsx`.
    keyword?: string | string[];
    // The Code Library's language filter. Its own param rather than reusing
    // `category`: a language is a column on the snippet, not a taxonomy row.
    language?: string | string[];
    // Which recipe the Household Recipes screen opens its viewer on — set by the
    // home screen's Household panel. Only the id travels; the viewer re-reads it.
    recipe?: string | string[];
    // `add=1` opens a Household list screen's Add dialog on load -- the home screen's
    // Add recipe / Add HSA receipt / Add product buttons. Anything else is absent.
    add?: string | string[];
    // The Video Library: `kind` is its VR/flat list filter, `file` the intake file the
    // New Video form opens on. Both raw — the module validates them itself.
    kind?: string | string[];
    file?: string | string[];
    // The Video Library: a metadata folder to file from (`new?folder=<full path>`).
    folder?: string | string[];
    // The Video Library: picked files' folder, relative to the intake folder
    // (`new?pick=<folder>&file=…`). `""` is the intake folder itself, so presence matters.
    pick?: string | string[];
    // The Video Library's tree screen: the video shown below its list. Its own name
    // rather than Documents' `doc`, so neither module's URL reads as the other's.
    video?: string | string[];
    // The Video Library Albums screen: which album is open.
    album?: string | string[];
    // The Video Library's Library Entries: a saved filter's id.
    saved?: string | string[];
    // The Video Library Performers screen: the performer picked (the Home list's name).
    actor?: string | string[];
  }>;
}) {
  const { slug, section } = await params;
  const {
    filter,
    classId,
    date,
    days,
    format,
    scope,
    anchor,
    name,
    description,
    vendorDescription,
    groupBy,
    group,
    ticker,
    lots,
    tickers,
    seedTickers,
    search,
    category,
    tag,
    tab,
    edit,
    run,
    topic,
    clone,
    doc,
    contents,
    keyword,
    language,
    recipe,
    add,
    kind,
    file,
    folder,
    pick,
    video,
    album,
    saved,
    actor,
  } = await searchParams;
  // Same first-element rule for the Video Library's params. `video` is a row id, so
  // anything but a positive integer is simply absent.
  const videoKind = firstParam(kind);
  // `file` is the one param here that is MEANT to repeat: one `?file=` per part of a split
  // video, in play order. So every value is kept, unlike the first-element rule above.
  const videoIntakeFiles = Array.isArray(file) ? file : file ? [file] : [];
  const videoIntakeFolder = (firstParam(folder)) || undefined;
  // Kept even when `""` (the intake folder itself): only its absence means "not picking".
  const videoPickFolder = Array.isArray(pick) ? pick[0] : pick;
  const parsedTreeVideoId = Number(firstParam(video));
  const videoTreeId = Number.isInteger(parsedTreeVideoId) && parsedTreeVideoId > 0 ? parsedTreeVideoId : undefined;
  // The Video Library Albums screen's open album: a row id, same rule.
  const parsedAlbumId = Number(firstParam(album));
  const videoAlbumId = Number.isInteger(parsedAlbumId) && parsedAlbumId > 0 ? parsedAlbumId : undefined;
  // Library Entries' saved filter: a row id, same rule.
  const parsedSavedFilterId = Number(firstParam(saved));
  const videoSavedFilterId =
    Number.isInteger(parsedSavedFilterId) && parsedSavedFilterId > 0 ? parsedSavedFilterId : undefined;
  // The Performers screen's pick: raw, first element; the lib parses the name.
  const videoPerformer = firstParam(actor) || undefined;
  // A repeated ?filter= yields an array; take the first rather than joining, so a
  // crafted URL can't smuggle a second expression in.
  const filterQuery = firstParam(filter);
  const rawClassId = firstParam(classId);
  const requestedClassId = Number(rawClassId) || undefined;
  const requestedDate = firstParam(date);
  // Same first-element rule. Parsed to a number here rather than left raw, since
  // "not a number" is not a width any screen could interpret — it is simply
  // absent, and the Expense module's own default then applies. A width that *is*
  // a number but an absurd one stays: the library clamps it, so `?days=9999`
  // shows a month rather than 404ing a link someone typed by hand.
  const rawDateWindowDays = firstParam(days);
  const parsedDateWindowDays = Number(rawDateWindowDays);
  const requestedDateWindowDays =
    rawDateWindowDays !== undefined && Number.isFinite(parsedDateWindowDays)
      ? parsedDateWindowDays
      : undefined;
  // Which report shape to render. Left as a raw string here -- the section
  // validates it against ATTENDANCE_REPORT_FORMATS, so an unknown value falls
  // back to "brief" rather than 404ing a legitimate URL.
  const requestedFormat = firstParam(format);
  // Same first-element rule as ?filter=: a repeated param must not concatenate
  // into a value neither branch would accept.
  const calendarScope = firstParam(scope);
  const calendarAnchor = firstParam(anchor);
  // Same first-element rule again: a repeated ?name= must not concatenate.
  const prefillRuleName = firstParam(name);
  const prefillRuleDescription = firstParam(description);
  const prefillRulePattern = firstParam(vendorDescription);
  // Same first-element rule once more. Both stay raw strings: the Transactions
  // view validates the grouping against TRANSACTION_GROUP_BYS and matches the
  // key against the groups it actually built, so a stale or crafted URL falls
  // back to the ungrouped list rather than 404ing.
  // Same first-element rule, and both stay raw strings: the Report section
  // resolves each against the reports that actually exist, so a stale link lands
  // on the list rather than 404ing.
  const requestedReportEdit = firstParam(edit);
  const requestedReportRun = firstParam(run);
  const requestedGroupBy = firstParam(groupBy);
  const requestedGroupKey = firstParam(group);
  // Same first-element rule. Left raw: the section resolves it against the
  // tickers that actually have lots, so a stale URL falls back to the first
  // stored ticker rather than 404ing.
  const requestedTicker = firstParam(ticker);
  // Same first-element rule. Also left raw: the section decodes it with the Tax
  // Lots module's own function, and an unusable payload falls back to the stored
  // lots rather than 404ing.
  const requestedLots = firstParam(lots);
  // Same first-element rule, same fallback: the section decodes both and drops to
  // the stored view on anything it can't use.
  const requestedTickerLots = firstParam(tickers);
  const requestedSeedTickers = firstParam(seedTickers);
  // Same first-element rule. Both stay raw: the Household module parses them with
  // its own `recipeQuerySchema`, which trims and lower-cases, so a stale or crafted
  // value narrows the list to nothing rather than 404ing.
  const recipeSearch = firstParam(search);
  const recipeCategory = firstParam(category);
  const recipeTag = firstParam(tag);
  // The Document Library's "search inside files" toggle (migration 0165). Present in
  // the URL only when on, so every other module's links are unchanged.
  const documentsContents = (firstParam(contents)) === "1";
  // Same first-element rule, so a repeated ?keyword= can't concatenate two words into
  // one that could never have been ranked. Left raw: the section normalizes it with
  // the module's own rule, and an unrankable value lists no documents rather than
  // 404ing a link that was valid before the library changed.
  const documentsKeyword = firstParam(keyword);
  // The Code Library's language filter. Same first-element rule, and raw: a value
  // naming a language that no longer exists must narrow the list to nothing rather
  // than 404 a link that was valid when it was made.
  const codeLanguage = firstParam(language);
  // Same first-element rule. Raw again: an unknown tab key is ignored by the
  // strip rather than 404ing a link that was valid before a tab was renamed.
  const requestedTab = firstParam(tab);
  // Same first-element rule, so a repeated ?topic= can't concatenate two
  // subjects into one nonsense term. Raw: the Topics section shows its picker
  // for anything that matches nothing.
  const requestedTopic = firstParam(topic);
  // Same first-element rule. Parsed to a number here rather than left raw,
  // unlike the params above: this one is a row id, so "not a positive integer"
  // is not a value any section could interpret — it is simply absent, and the
  // New Entry section then renders the blank form it would have shown without
  // the param at all. `Number("12abc")` is NaN and `Number("")` is 0, so both
  // fall through to undefined.
  const rawCloneId = firstParam(clone);
  const parsedCloneId = Number(rawCloneId);
  const requestedCloneId =
    Number.isInteger(parsedCloneId) && parsedCloneId > 0 ? parsedCloneId : undefined;
  // The same rule again for the tree's open document: a row id, so anything that is
  // not a positive integer is absent rather than wrong, and the tree renders its
  // "pick a document" placeholder exactly as it would with no param.
  const rawTreeDocumentId = firstParam(doc);
  const parsedTreeDocumentId = Number(rawTreeDocumentId);
  const requestedTreeDocumentId =
    Number.isInteger(parsedTreeDocumentId) && parsedTreeDocumentId > 0
      ? parsedTreeDocumentId
      : undefined;
  // And once more for the recipe to open: a row id, so anything else is simply absent
  // and the Recipes screen opens on its list as it would with no param.
  const rawRecipeId = firstParam(recipe);
  const parsedRecipeId = Number(rawRecipeId);
  const requestedRecipeId =
    Number.isInteger(parsedRecipeId) && parsedRecipeId > 0 ? parsedRecipeId : undefined;

  // Before the lookup, because this slug no longer resolves to a module row. The
  // section slugs are unchanged, so the path maps one-for-one; only the three
  // params the attendance screens read are carried over, which is all any old
  // link can have held.
  if (slug === RETIRED_ATTENDANCE_SLUG) {
    const carried = new URLSearchParams();
    if (rawClassId) carried.set("classId", rawClassId);
    if (requestedDate) carried.set("date", requestedDate);
    if (requestedFormat) carried.set("format", requestedFormat);
    const query = carried.toString();
    redirect(`/modules/classroom/${section}${query ? `?${query}` : ""}`);
  }

  // Same guard as the module page — a section must not be reachable by someone
  // who hasn't been granted the module.
  const { currentUser } = await requireModulePage(slug);

  const body = renderSection(
    slug,
    section,
    isAdmin(currentUser),
    filterQuery,
    requestedClassId,
    requestedDate,
    requestedDateWindowDays,
    requestedFormat,
    calendarScope,
    calendarAnchor,
    prefillRuleName,
    prefillRuleDescription,
    prefillRulePattern,
    requestedGroupBy,
    requestedGroupKey,
    requestedTicker,
    requestedLots,
    requestedTickerLots,
    requestedSeedTickers,
    recipeSearch,
    recipeCategory,
    recipeTag,
    requestedTab,
    requestedReportEdit,
    requestedReportRun,
    requestedTopic,
    requestedCloneId,
    requestedTreeDocumentId,
    documentsContents,
    documentsKeyword,
    codeLanguage,
    requestedRecipeId,
    firstParam(add) === "1",
    videoKind,
    videoIntakeFiles,
    videoIntakeFolder,
    videoPickFolder,
    videoTreeId,
    videoAlbumId,
    videoSavedFilterId,
    videoPerformer,
  );
  if (!body) notFound();

  return <div className={PAGE_CONTAINER}>{body}</div>;
}
