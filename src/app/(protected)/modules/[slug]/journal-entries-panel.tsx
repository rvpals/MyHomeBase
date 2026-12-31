// Server-side wrapper around JournalEntriesView. **This is the thing to reuse**
// when you want a list of journal entries somewhere: it takes a filter by name or
// as a query string, does the reads, and hands the client view plain data.
//
// It exists because resolving `filterName` means hitting the database, and
// JournalEntriesView is a client component that can't. Splitting them keeps the
// view pure presentation (props in, events out) and puts the one impure step in a
// server component — the same division journal-section.tsx already uses.
//
//   <JournalEntriesPanel filterName="Trips" />
//   <JournalEntriesPanel filterQuery="category = TRIP and title ~ beach" />
//   <JournalEntriesPanel />                       // everything, unfiltered
//
// A supplied filter is **pre-selected, not locked**: the dropdown stays live so
// the reader can switch away from it.
//
// Four tabs, all read here: **All Entries** (every entry, which the filter above
// narrows), **Unlocked Entries** (the same, minus the locked ones),
// **Substantial Entries** (the same, minus the short and the encrypted) and
// **Log** (the same, minus everything without the Log category). A supplied
// `filterName`/`filterQuery` applies to **all four** — All Entries is the one a
// deep link from the Top Tags/Categories cards lands on.
//
// Four reads rather than one list narrowed four ways: every list is capped at
// ENTRIES_LIMIT, so narrowing the All Entries page here would give the subset
// of the first 500 rather than the first 500 of the subset.

import {
  describeFilter,
  emptyFilter,
  entriesSql,
  findEntries,
  listCategories,
  listEnabledPrefillTemplates,
  listFilters,
  listPersons,
  listTags,
  listTaxonomyCombos,
  resolveJournalPreferences,
  searchEntries,
  tryParseFilterQuery,
  withLockedCondition,
  withLogCondition,
  type JournalFilter,
} from "@/lib/journal";
// Clips is read here, in the presentation layer, so `src/lib/journal` never has to
// import `src/lib/clips`. See the note at the `clipCounts` read below.
import { countClipsForTargets } from "@/lib/clips";
import { listDashboardTextures } from "@/lib/dashboard-texture";
import { listModuleSettingsFor } from "@/lib/module-settings";
import { getModuleBySlug } from "@/lib/modules";
import { deps } from "@/lib/wiring";
// The bulk-edit dialog's "From your saved places" tab filters by these. They are
// the *place* taxonomy from the application-wide library, unrelated to the entry
// categories/tags above.
import { listLocationCategories, listLocationTags } from "@/lib/sys-locations";
import { JournalEntriesView } from "./journal-entries-view";
import { configuredSubstantialMinWords } from "./journal-substantial";

/** Matches ENTRIES_RESULT_LIMIT in journal-actions.ts, so the first render and a
 *  later filtered re-query are capped the same way. */
const ENTRIES_LIMIT = 500;

export interface JournalEntriesPanelProps {
  /**
   * Name of a saved filter to start on. Matched case-insensitively, since the
   * caller is typing it by hand and the stored casing is the user's.
   */
  filterName?: string;
  /**
   * An ad-hoc filter query, e.g. `category = TRIP and title ~ beach`. See
   * src/lib/journal/filter-query.ts for the grammar. Ignored when `filterName`
   * is also given — a named filter is the more specific instruction.
   */
  filterQuery?: string;
  /**
   * A text search across titles, content, categories, tags and places. When
   * present, the view adds a "Search Results" tab with the matching entries.
   * Independent of `filterQuery` — the two use different query paths.
   */
  searchQuery?: string;
  /**
   * Which tab to open on — "search" for the Search Results tab, "log" for the
   * Log tab, "main" for All Entries, "substantial" for Substantial Entries,
   * anything else (or nothing) for Unlocked Entries, which is the first tab and
   * the default. Not validated here: the view matches the key against the ones
   * it knows and falls back to "unlocked", so a stale `?tab=` opens the default
   * rather than 404ing.
   */
  initialTab?: string;
  /** Optional heading, for embedding outside the Entries section. */
  title?: string;
  description?: string;
  /**
   * Whether the viewer may see and re-run the query behind each grid. Admins
   * only, decided by the caller, which is the component that knows the session.
   * Presentation only — `runJournalSqlAction` re-checks the role on the server.
   */
  canRunSql?: boolean;
}

export function JournalEntriesPanel({
  filterName,
  filterQuery,
  searchQuery,
  initialTab,
  title,
  description,
  canRunSql = false,
}: JournalEntriesPanelProps) {
  const savedFilters = listFilters(deps.journalRepo);
  // The filter builder's Person picker, and id -> name for the descriptions: a
  // person condition stores ids (`person = 17`), which mean nothing on screen.
  const personOptions = listPersons(deps.journalPersonRepo).map((person) => ({
    id: person.id,
    name: person.displayName,
  }));
  const personNames = Object.fromEntries(personOptions.map((person) => [String(person.id), person.name]));

  let filter: JournalFilter = emptyFilter();
  let initialFilterId: number | undefined;
  let appliedQuery: { text: string; description: string } | undefined;
  let queryError: string | undefined;

  if (filterName !== undefined && filterName.trim() !== "") {
    const wanted = filterName.trim().toLowerCase();
    const match = savedFilters.find((candidate) => candidate.name.toLowerCase() === wanted);
    if (match) {
      filter = match.filter;
      initialFilterId = match.id;
    } else {
      // Named-but-missing is reported, never silently unfiltered: a caller asking
      // for "Trips" and getting the whole journal would look like it worked.
      const available = savedFilters.map((candidate) => candidate.name).join(", ");
      queryError =
        savedFilters.length === 0
          ? `No saved filter named "${filterName.trim()}" — no filters have been saved yet.`
          : `No saved filter named "${filterName.trim()}". Available: ${available}.`;
    }
  } else if (filterQuery !== undefined && filterQuery.trim() !== "") {
    const parsed = tryParseFilterQuery(filterQuery);
    if (parsed.ok) {
      filter = parsed.filter;
      appliedQuery = { text: filterQuery.trim(), description: describeFilter(parsed.filter, { personNames }) };
    } else {
      queryError = parsed.error;
    }
  }

  // A filter that was asked for but couldn't be resolved lists **nothing**. The
  // alternative — falling back to every entry — is indistinguishable from a
  // filter that matched everything, which is the failure most likely to mislead.
  //
  // The All Entries tab's rows: the reader's filter with **no Log condition** —
  // it is every entry, logged activities included. It used to exclude them,
  // which made a deep link from the Statistics card dead for any tag carried
  // only by Log entries: the card counted them and this list was defined not to
  // show them. The Log tab is now the one that narrows, rather than partitioning.
  const scopedFilter = withLogCondition(filter, "all");
  const entries = queryError ? [] : findEntries(deps.journalRepo, scopedFilter, ENTRIES_LIMIT);

  // The Unlocked tab's first page: a read of its own, **not** `entries` filtered
  // down. Both lists are capped at ENTRIES_LIMIT, so narrowing the All Entries
  // page here would drop any unlocked entry that fell past the cap — the list
  // would silently be the unlocked subset of the first 500, not the first 500
  // unlocked. The condition is the same one findJournalEntriesAction and the
  // bulk refresh re-apply, so all three agree.
  const unlockedFilter = withLockedCondition(scopedFilter, "unlocked");
  const unlockedEntries = queryError
    ? []
    : findEntries(deps.journalRepo, unlockedFilter, ENTRIES_LIMIT);

  // The Substantial tab's first page — a read of its own, for the same reason
  // the unlocked list is: narrowing `entries` here would give the substantial
  // subset of the first 500 rather than the first 500 substantial. The
  // body-length condition rides beside the filter rather than inside it,
  // because the filter schema would drop it; see src/lib/journal/body-length.ts.
  // The threshold is Journal → Preferences → Substantial entry, read here on the
  // server like the scopes, so the tab and the home screen's Random Journal card
  // agree on what counts.
  const substantialMinWords = configuredSubstantialMinWords();
  const substantialEntries = queryError
    ? []
    : findEntries(deps.journalRepo, scopedFilter, ENTRIES_LIMIT, "substantial", substantialMinWords);

  // The Log tab's first page. It used to be `listLogEntries` — the whole
  // unfiltered Log list — because that tab was the old /modules/journal/log
  // section and had no filter controls of its own. It has the same Filtering
  // card as every other tab now, so it reads the way they do: the reader's
  // filter with the Log condition added, and a read of its own for the same
  // capping reason as the two above.
  const logFilter = withLogCondition(filter, "only");
  const logEntries = queryError ? [] : findEntries(deps.journalRepo, logFilter, ENTRIES_LIMIT);

  // Each tab's statement, built from the same scoped filter its rows came from.
  //
  // Still built when `queryError` is set — that is the state someone is most
  // likely to be opening this dialog to understand. There is no "wrong SQL" to
  // show in that case: tryParseFilterQuery throws before producing a filter, so
  // nothing was ever compiled and `filter` is still the empty one. Showing that
  // empty query bare would be a lie, because it returns every entry while the
  // grid shows none — so what actually happened is appended as SQL comments.
  //
  // They go *after* the statement, never before it: the re-run guard is
  // `/^\s*SELECT\b/` (sql-explorer/schema.ts), so a leading comment would make
  // the dialog's own text fail to run with "Only SELECT queries are allowed
  // here." Trailing comments keep it runnable.
  const sqlFor = (filterForTab: JournalFilter, bodyScope: "all" | "substantial" = "all") => {
    if (!canRunSql) return undefined;
    const statement = entriesSql(
      deps.journalRepo,
      filterForTab,
      ENTRIES_LIMIT,
      bodyScope,
      substantialMinWords,
    );
    if (!queryError) return statement;
    return [
      statement,
      "",
      "-- NOTE: the filter query above could not be read, so this screen ran",
      "-- nothing and the grid lists no rows. The statement above is the",
      "-- UNFILTERED fallback -- running it returns every entry, which is NOT",
      "-- what the grid is showing.",
      `-- Filter query: ${filterQuery ?? ""}`,
      `-- Parser said: ${queryError}`,
    ].join("\n");
  };

  // The managed lists — the filter builder's pickers, the bulk-edit dialog's,
  // and the Merge action's entry form.
  const categories = listCategories(deps.journalRepo);
  const tags = listTags(deps.journalRepo);

  // Text search — independent of the filter above. When present, the view
  // adds a "Search Results" tab with these rows. Skipped when absent so the
  // query is never run for a reader who didn't ask for it.
  const trimmedSearch = (searchQuery ?? "").trim();
  const searchEntryResults = trimmedSearch !== ""
    ? searchEntries(deps.journalRepo, trimmedSearch, ENTRIES_LIMIT)
    : [];

  // How many clips are attached to each entry on screen, for the paperclip badge.
  //
  // Composed HERE, in the presentation layer, and deliberately not in
  // `src/lib/journal`: Clips knows about the Journal, and the Journal must not know
  // about Clips, or the two library modules would import each other — the cycle
  // ARCHITECTURE.md forbids. A server component may read both, which is what makes
  // this the right seam.
  //
  // One query for the whole page, not one per row: `countClipsForTargets` groups in
  // SQL, and ids with no clips are simply absent from the map.
  const allEntryIds = [
    ...entries,
    ...unlockedEntries,
    ...substantialEntries,
    ...logEntries,
    ...searchEntryResults,
  ].map((entry) => entry.id);
  const clipCounts = countClipsForTargets(
    deps.clipsRepo,
    "journal",
    [...new Set(allEntryIds)],
  );

  // The Merge bulk action mounts the ordinary entry form, so it needs what that
  // form needs — the same reads the New Journal Entry section makes.
  const journalModule = getModuleBySlug(deps.moduleRepo, "journal");
  const preferences = resolveJournalPreferences(
    journalModule ? listModuleSettingsFor(deps.moduleSettingsRepo, journalModule.id) : [],
  );

  return (
    <JournalEntriesView
      initialEntries={entries}
      initialUnlockedEntries={unlockedEntries}
      initialSubstantialEntries={substantialEntries}
      initialSearchEntries={searchEntryResults}
      initialSearchQuery={trimmedSearch || undefined}
      initialSql={sqlFor(scopedFilter)}
      initialUnlockedSql={sqlFor(unlockedFilter)}
      initialSubstantialSql={sqlFor(scopedFilter, "substantial")}
      initialLogSql={sqlFor(logFilter)}
      canRunSql={canRunSql}
      initialFilters={savedFilters}
      categoryOptions={categories.map((category) => category.name)}
      tagOptions={tags.map((tag) => tag.name)}
      personOptions={personOptions}
      locationCategoryOptions={listLocationCategories(deps.sysLocationRepo).map(
        (row) => row.name,
      )}
      locationTagOptions={listLocationTags(deps.sysLocationRepo).map((row) => row.name)}
      preferences={preferences}
      contentTextures={listDashboardTextures(deps.dashboardTextureRepo)}
      prefillTemplates={listEnabledPrefillTemplates(deps.journalRepo)}
      taxonomyCombos={listTaxonomyCombos(deps.journalRepo)}
      initialFilterId={initialFilterId}
      appliedQuery={appliedQuery}
      queryError={queryError}
      initialTab={initialTab}
      title={title}
      description={description}
      logEntries={logEntries}
      // A plain object rather than the Map: a client component's props have to be
      // serialisable across the server/client boundary, and a Map is not.
      clipCounts={Object.fromEntries(clipCounts)}
    />
  );
}
