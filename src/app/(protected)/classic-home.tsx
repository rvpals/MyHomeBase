import type { CSSProperties } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ModuleCarousel } from "@/components/module-carousel";
import { SESSION_COOKIE_NAME, getCurrentUser } from "@/lib/auth";
import { getAuthEventSummary } from "@/lib/auth-events";
import { homeTexture } from "@/lib/app-texture";
import { getDashboardTexture } from "@/lib/dashboard-texture";
import { getHomeAlbumSlideshow } from "@/lib/albums";
import { getRandomQuote } from "@/lib/daily-quote";
import {
  CONTROL_CENTER_SETTING_KEY,
  HOME_WIDGETS_SETTING_KEY,
  isHomeWidgetVisible,
  resolveControlCenterConfig,
  resolveHomeWidgets,
  visibleHomeWidgets,
  type HomeWidgetId,
} from "@/lib/home-dashboard";
import { listClasses, pickTopClasses } from "@/lib/attendance";
import { DEFAULT_HOME_COLUMNS } from "@/lib/home-layout";
import { groupModulesBySystem, type HomeSystemId } from "@/lib/home-systems";
import { pickRandomRecipes } from "@/lib/household";
import { listRecentEntries, listTodayInHistory, pickRandomSubstantialEntry } from "@/lib/journal";
import { getMonthSpend, resolveExpenseSettings } from "@/lib/expense";
import { listPlayableGames } from "@/lib/games";
import { listModuleSettingsFor } from "@/lib/module-settings";
import { listTopPlayedTracks } from "@/lib/music";
import { listRecentPurchases } from "@/lib/treasury-bills";
import { listPendingPopupMessages } from "@/lib/messages";
import { listModules } from "@/lib/modules";
import { getSetting, getStartupMessage } from "@/lib/settings";
import { resolveShowSecurityAlerts } from "@/lib/settings/security-alerts";
import { todayIsoLocal } from "@/lib/shared/date";
import { buildTodoBoard, summariseBoard } from "@/lib/todo";
import { getSiteVisitSummary } from "@/lib/site-visits";
import {
  computeDayMovesByType,
  computeTickerDayMoves,
  formatLastRefreshed,
  lastRefreshedAt,
  listPositions,
  topGainers,
  topLosers,
} from "@/lib/stock-positions";
import { getAccessibleModules, isAdmin } from "@/lib/user";
import { getUserPreferences, resolveStartupDestination } from "@/lib/user-preferences";
import { resolveShortcuts } from "@/lib/user-shortcuts";
import { deps } from "@/lib/wiring";
import { BadLoginAlert } from "./bad-login-alert";
import { DailyQuoteWidget } from "./daily-quote-widget";
import { HomeShell } from "./home-shell";
import {
  HomeSystemsWidget,
  type HomeSystemAction,
  type HomeSystemActivity,
  type HomeSystemPanel,
} from "./home-systems-widget";
import { HomeWidgetGrid, type HomeWidgetItem } from "./home-widget-grid";
import { MyShortcutsWidget } from "./my-shortcuts-widget";
import { PhotoAlbumsWidget } from "./photo-albums-widget";
import { getNavTreeData } from "./nav-tree-data";
import { buildFolders, MODULE_FOLDERS } from "@/lib/navigation";
import { classroomSectionHref } from "./modules/[slug]/classroom-sections";
import { expenseSectionHref } from "./modules/[slug]/expense-sections";
import { gamesSectionHref } from "./modules/[slug]/games-sections";
import { TOOLS_SECTIONS, TOOLS_SECTION_INFO, toolsSectionHref } from "./modules/[slug]/tools-sections";
import {
  HOUSEHOLD_GROUPS,
  HOUSEHOLD_SECTION_INFO,
  householdSectionHref,
} from "./modules/[slug]/household-sections";
import { StockDailyGlance } from "./modules/[slug]/stock-daily-glance";
import { STOCK_SECTION_INFO, stockSectionHref } from "./modules/[slug]/stock-sections";
import { PAGE_CONTAINER } from "./page-container";
import { MonitorPopup } from "./monitor-popup";
import { StartupMessage } from "./startup-message";
import { SuspiciousVisitAlert } from "./suspicious-visit-alert";
import { RandomJournalWidget } from "./random-journal-widget";
import { toRandomJournalCard } from "./random-journal-card";
import { configuredSubstantialMinWords } from "./modules/[slug]/journal-substantial";
import { TodayInHistoryWidget } from "./today-in-history-widget";
import { TodoWidget } from "./todo-widget";

const INVESTMENTS_MODULE_SLUG = "investments";
const JOURNAL_MODULE_SLUG = "journal";
const GALLERY_MODULE_SLUG = "picture-gallery";
const TOOLS_MODULE_SLUG = "tools";
const EXPENSE_MODULE_SLUG = "expense";
const GAMES_MODULE_SLUG = "games";
/** How many T-Bill purchases the Money card lists. Fixed; not a Control Center setting. */
const HOME_TBILL_COUNT = 3;

export async function ClassicHome({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  // `?home=1` means "I clicked Home" — show the home screen even for someone
  // whose preference is to open a favorite module. Without it the app-bar logo
  // pointed at a page that immediately redirected away, so the home screen was
  // unreachable once the preference was on.
  const askedForHome = (await searchParams).home !== undefined;

  const sessionId = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const currentUser = getCurrentUser(sessionId, deps.sessionRepo, deps.userRepo);
  // The (protected) layout already guarantees currentUser is defined here.
  const allModules = listModules(deps.moduleRepo);
  const modules = currentUser ? getAccessibleModules(currentUser, allModules, deps.userRepo) : [];

  // This reader's stored preferences — read for the startup redirect below. They used
  // to feed the Clock card's forecast as well, which is why this sits above the
  // redirect; it is now the only consumer on this page.
  const preferences = currentUser
    ? getUserPreferences(deps.userPreferencesRepo, currentUser.id)
    : undefined;

  // Somebody who has chosen a favorite module and asked to open it on startup
  // goes straight there — but only on a startup entry (bare `/`), not when they
  // asked for the home screen by name. Done before any of the home screen's own
  // data is read, so a redirected visit doesn't pay for a quote, the journal and
  // the positions it will never render. The destination is a module route, never
  // this page, so there is nothing to loop. A favorite that has since been hidden
  // or revoked resolves to undefined and lands here as normal — see
  // resolveStartupDestination.
  if (preferences && !askedForHome) {
    const startupSlug = resolveStartupDestination(
      preferences,
      modules.map((appModule) => appModule.slug),
    );
    if (startupSlug) redirect(`/modules/${startupSlug}`);
  }

  // Which cards to draw and in what order -- Administration -> Display Settings ->
  // Dashboard Widgets, stored as one app setting (migrations/0067). Read before any of
  // the card data below so a hidden card can skip its own fetch entirely: an untied
  // Random Photo costs three directory listings over the NAS, and there is no point
  // paying that to render nothing. Visibility is an AND with each card's own condition,
  // never an override.
  const widgets = resolveHomeWidgets(getSetting(deps.settingsRepo, HOME_WIDGETS_SETTING_KEY)?.value);
  const shows = (id: HomeWidgetId) => isHomeWidgetVisible(widgets, id);
  // The Control Center's per-system counts (Admin → Dashboard Widgets → Dashboard Widget
  // Configuration). One settings row; the resolver never throws and falls back per field.
  const controlCenter = resolveControlCenterConfig(
    getSetting(deps.settingsRepo, CONTROL_CENTER_SETTING_KEY)?.value,
  );

  // The Clock card was retired from the home screen; the weather it used to carry now
  // belongs to the Floating Clock, which fetches its own forecast in the protected
  // layout. So this page makes **no outbound call at all** any more -- it used to be
  // the home screen's only one.

  // A fresh random quote is picked on every landing on the home screen.
  const quote = shows("dailyQuote") ? getRandomQuote(deps.dailyQuoteRepo) : undefined;
  const todayInHistory = shows("todayInHistory")
    ? listTodayInHistory(deps.journalRepo, todayIsoLocal())
    : [];

  // My Shortcuts (migrations/0114). Per-person, unlike every other card's data:
  // the widget switch above is the household's, the tiles inside it are this
  // reader's own.
  //
  // Each one is resolved against the reader's own navigation tree rather than
  // being drawn from the stored row, which is what re-checks access on every
  // render: the tree is already filtered by `getAccessibleModules`, so a
  // shortcut into a module they have lost is reported as unavailable instead of
  // linked. A stored href could not have been checked this way — see the
  // migration log.
  const shortcutTree =
    currentUser && shows("myShortcuts") ? getNavTreeData(currentUser).tree : undefined;
  const shortcuts =
    shortcutTree && currentUser
      ? resolveShortcuts(deps.userShortcutsRepo.list(currentUser.id), shortcutTree)
      : [];

  // Set by a deployment; blank once someone has clicked OK. Read here rather than
  // in the layout so it appears on the home screen specifically.
  const startupMessage = getStartupMessage(deps.settingsRepo);

  // Ticker monitors that fired with "Popup" ticked and have not been read yet
  // (migrations/0149). Read here for the same reason as the line above: this is
  // the screen the reader lands on, and interrupting them anywhere else would
  // mean a dialog over whatever they had deliberately navigated to.
  //
  // Cheap: `read_at IS NULL` rides the partial index from 0109, so this reads
  // the small half of the queue even after a year of messages.
  //
  // Investments readers only (security audit 2026-12-01): these are stock alerts, and
  // `monitor-popup-actions.ts` refuses everyone else, so showing the dialog to a reader
  // without the grant would leak the alerts and hand them an OK button that errors.
  // `modules` is this reader's accessible list, so admins pass.
  const popupNotices = modules.some((appModule) => appModule.slug === INVESTMENTS_MODULE_SLUG)
    ? listPendingPopupMessages(deps.messageRepo)
    : [];

  // Admins only: a non-admin can't reach the sign-in log, so warning them would be a
  // message they can't act on. Counted rather than read as a stored message, so it
  // clears only when the failures are actually reviewed — see migrations/0045.
  //
  // Both banners below also answer to one switch, Application Configuration →
  // Security warnings (migrations/0217). Off skips both counts, not just the drawing.
  const showSecurityAlerts =
    Boolean(currentUser && isAdmin(currentUser)) &&
    resolveShowSecurityAlerts(deps.settingsRepo.listSettings());
  const unreviewedFailures = showSecurityAlerts
    ? getAuthEventSummary(deps.authEventRepo).unreviewedFailures
    : 0;

  // Same rule for the arrival log (migrations/0102): admins only, counted rather than
  // stored as a dismissible message, and `suspicious` only — a `watch` arrival is too
  // common on a public hostname to be worth a banner.
  const unreviewedSuspiciousVisits = showSecurityAlerts
    ? getSiteVisitSummary(deps.siteVisitRepo).unreviewedSuspicious
    : 0;

  // Daily Glance is shown only to someone who can open the module it belongs to
  // — `modules` is already access-filtered, so testing it costs nothing extra.
  // Positions are read only once that's true, and an empty portfolio renders
  // nothing rather than a card of zeroes.
  const stockModule = modules.find((appModule) => appModule.slug === INVESTMENTS_MODULE_SLUG);
  // Read when either card that needs them is shown, and read **once** for both: the
  // Systems card wants the same day move Daily Glance does, and a second
  // `listPositions` for it would double the cost of a screen that already reads it.
  const positions =
    stockModule && (shows("stockGlance") || shows("systems"))
      ? listPositions(deps.stockPositionRepo)
      : [];
  // Each dashboard card is badged with its own module's icon, so it's obvious at
  // a glance which module the numbers belong to. Undefined when the module is
  // hidden or not granted, in which case the card simply shows no glyph.
  const journalModule = modules.find((appModule) => appModule.slug === JOURNAL_MODULE_SLUG);

  // The Random Journal card, on the TODO card's rule: only for someone who can open the
  // Journal (it shows whole entry text), and read only once that's true. A fresh pick on
  // every landing, like Daily Quote. The threshold is Journal → Preferences, the same
  // number the Entries browser's Substantial Entries tab uses.
  const randomJournalMinWords =
    journalModule && shows("randomJournal") ? configuredSubstantialMinWords() : undefined;
  const randomJournalEntry =
    randomJournalMinWords !== undefined
      ? pickRandomSubstantialEntry(deps.journalRepo, randomJournalMinWords)
      : undefined;

  // The TODO card, on the same rule as Daily Glance: shown only to someone who can open
  // the module that owns these rows. `modules` is already access-filtered, so testing it
  // costs nothing extra, and the board is read only once that's true — a reader without
  // Tools pays for no query. The card's action enforces the same thing server-side, since
  // hiding a card gates nothing on its own.
  const toolsModule = modules.find((appModule) => appModule.slug === TOOLS_MODULE_SLUG);
  // Shared with the Systems card on the positions rule above: the Household panel
  // reports this same board, so it is built once and summed twice rather than read
  // again. Still gated on the module, so a reader without Tools pays for no query.
  const todoBoard =
    toolsModule && (shows("todo") || shows("systems"))
      ? buildTodoBoard({ categoryRepo: deps.todoCategoryRepo, itemRepo: deps.todoItemRepo })
      : undefined;

  // The Photo Albums card, on the TODO card's rule: shown only to someone who can open
  // the module that owns albums, and read only once that's true. Cheap — one summary
  // query and the chosen album's membership rows; no file is touched until the browser
  // asks for a thumbnail. The album is this reader's own choice (a user preference);
  // whether the card exists is still the household's.
  const galleryModule = modules.find((appModule) => appModule.slug === GALLERY_MODULE_SLUG);
  const albumSlideshow =
    galleryModule && shows("photoAlbums")
      ? getHomeAlbumSlideshow(deps.albumRepo, preferences?.homeAlbumId)
      : undefined;

  // The dashboard's optional background picture (migrations/0063, 0116).
  //
  // Drawn here ONLY when the texture is not app-wide. With the scope ticked on,
  // the protected layout has already emitted this exact layer around
  // `.app-main`, and drawing a second identical `fixed` layer inside it would
  // composite the picture twice — doubling the opacity the admin tuned. With
  // scope off the layout draws nothing, and the home screen is the one place the
  // picture still belongs, which is 0063's original behaviour.
  //
  // Cheap to read: the settings row carries `hasImage`, never the bytes.
  const textureVars = homeTexture(getDashboardTexture(deps.dashboardTextureRepo)).vars;

  // The Systems card: the reader's modules clustered by what they are for.
  //
  // `modules` is already access-filtered, so the grouping never names a module this
  // reader cannot open, and a system whose every module is hidden or ungranted drops
  // out rather than drawing an empty heading. A module no system claims lands under
  // "Everything else" instead of vanishing — see `groupModulesBySystem`.
  const systemCards = shows("systems") ? groupModulesBySystem(modules) : [];

  // The journal's most recent entries (how many is `controlCenter.journalEntries`), for
  // the Journal & Notes panel. The only read this card adds that no other card was
  // already making — the other two strips sum data the TODO and Daily Glance cards read
  // anyway. LIMITed in SQL, so it is a few indexed rows rather than the whole journal.
  const recentEntries =
    journalModule && shows("systems")
      ? listRecentEntries(deps.journalRepo, controlCenter.journalEntries)
      : [];

  // Today's move, summed over the positions already read above. Only when there is
  // something to report: an empty portfolio would otherwise chip "+$0.00 today",
  // which is the same call `hasContent.stockGlance` makes for the Daily Glance card.
  const systemDayMove = positions.length > 0 ? computeDayMovesByType(positions).total : undefined;

  // Which panels say something about this reader's own state. Three of the seven do;
  // the rest list their modules and stop, because no cheap summary read exists for
  // those domains yet. A panel with no entry here simply draws no strip.
  const systemActivity: Partial<Record<HomeSystemId, HomeSystemActivity>> = {};
  if (systemDayMove) {
    // Ranked in lib (`topGainers`/`topLosers`) on the same per-ticker rollup the Daily
    // Glance card uses, so the two cards can never disagree about who moved. Flat and
    // opposite-signed tickers are excluded by those functions, so a red day has a short
    // gainers list rather than a padded one.
    const tickerMoves = computeTickerDayMoves(positions);
    const toMover = (move: (typeof tickerMoves)[number]) => ({
      ticker: move.ticker,
      name: move.name,
      gainLossCents: move.gainLossCents,
      changePct: move.changePct,
    });
    systemActivity.money = {
      kind: "money",
      gainLossCents: systemDayMove.gainLossCents,
      changePct: systemDayMove.changePct,
      gainers: topGainers(tickerMoves, controlCenter.moneyMovers).map(toMover),
      losers: topLosers(tickerMoves, controlCenter.moneyMovers).map(toMover),
    };
  }
  if (todoBoard) {
    // Summed in `lib`, not here: how much of a board is done is a fact about a TODO
    // board, and a `reduce` in a .tsx is exactly the leak ARCHITECTURE.md forbids.
    systemActivity.household = { kind: "todo", ...summariseBoard(todoBoard) };
  }
  // Classroom: three classes to open straight into, today's first. Only for a reader who
  // can open the module (`modules` is access-filtered), and only when the Systems card
  // is shown, so it costs nothing otherwise. One indexed read of the class list.
  const classroomModule = modules.find((appModule) => appModule.slug === "classroom");
  if (classroomModule && shows("systems")) {
    const topClasses = pickTopClasses(
      listClasses(deps.attendanceRepo),
      todayIsoLocal(),
      controlCenter.classroomClasses,
    );
    if (topClasses.length > 0) {
      systemActivity.classroom = {
        kind: "classroom",
        classes: topClasses.map((item) => ({
          ...item,
          // `?classId=` is what the home and report screens already open on.
          href: `${classroomSectionHref("main")}?classId=${item.id}`,
        })),
      };
    }
  }
  if (recentEntries.length > 0) {
    systemActivity.journal = {
      kind: "journal",
      entries: recentEntries.map((entry) => ({
        id: entry.id,
        date: entry.date,
        title: entry.title,
      })),
    };
  }

  // The Household and Media panels' extra blocks. Each is read only when the Systems
  // card is shown AND the reader can open the module the data belongs to — the same
  // gate as every strip above. Recipes are summaries (no picture bytes); most-played
  // is one LIMITed query. The photo is NOT read here: the panel draws it after mount,
  // so the NAS walk never holds up this page.
  const householdModule = modules.find((appModule) => appModule.slug === "household");
  const musicModule = modules.find((appModule) => appModule.slug === "music-library");
  const homeRecipes =
    householdModule && shows("systems")
      ? pickRandomRecipes(deps.householdRepo, controlCenter.householdRecipes).map((recipe) => ({
          id: recipe.id,
          name: recipe.name,
          category: recipe.category,
          hasPicture: recipe.hasPicture,
          updatedAt: recipe.updatedAt,
        }))
      : undefined;
  const homeTopTracks =
    musicModule && shows("systems")
      ? listTopPlayedTracks(deps.musicRepo, controlCenter.mediaTopTracks).map((track) => ({
          id: track.id,
          title: track.displayTitle,
          artist: track.artist,
          album: track.album,
          albumId: track.albumId,
          durationSeconds: track.durationSeconds,
          playCount: track.playCount,
        }))
      : undefined;

  // The Money panel's two extra strips, each on the same gate as every strip above: the
  // Systems card is shown AND the reader can open the module the figures belong to.
  // Month spend is one date-bounded read summed in lib by the Expense dashboard's own rule
  // (excluded categories left out); the T-Bills are one small table read.
  const expenseModule = modules.find((appModule) => appModule.slug === EXPENSE_MODULE_SLUG);
  const monthSpend =
    expenseModule && shows("systems")
      ? getMonthSpend(
          deps.expenseRepo,
          resolveExpenseSettings(listModuleSettingsFor(deps.moduleSettingsRepo, expenseModule.id))
            .statsExcludedCategories,
          todayIsoLocal(),
        )
      : undefined;
  const recentTBills =
    stockModule && shows("systems")
      ? listRecentPurchases(deps.tbillRepo, HOME_TBILL_COUNT, todayIsoLocal())
      : undefined;

  // The buttons across the top of a panel, each set only for a reader who can open the
  // module they land in. Routes come from each module's own section helper so they can't
  // drift from its navigation.
  const gamesModule = modules.find((appModule) => appModule.slug === GAMES_MODULE_SLUG);
  function actionsFor(id: HomeSystemId): HomeSystemAction[] | undefined {
    if (id === "classroom") {
      // The two things a teacher opens Classroom to do.
      return [
        { label: "Take attendance", href: classroomSectionHref("main"), primary: true },
        { label: "Report", href: classroomSectionHref("report") },
      ];
    }
    if (id === "household" && householdModule) {
      // `?add=1` lands on the list with its Add dialog already open.
      return [
        { label: "Add recipe", href: `${householdSectionHref("recipes")}?add=1` },
        { label: "Add HSA receipt", href: `${householdSectionHref("hsa")}?add=1` },
        { label: "Add product", href: `${householdSectionHref("products")}?add=1` },
      ];
    }
    if (id === "tools" && toolsModule) {
      // Every tool, in the module's own order. Not the Dashboard: the module row opens it.
      return TOOLS_SECTIONS.filter((section) => section !== "main").map((section) => ({
        label: TOOLS_SECTION_INFO[section].label,
        href: toolsSectionHref(section),
      }));
    }
    if (id === "games" && gamesModule) {
      // Every playable game, opened straight into its board by the Arcade's `?game=`.
      return listPlayableGames().map((game) => ({
        label: game.name,
        href: `${gamesSectionHref("main")}?game=${encodeURIComponent(game.key)}`,
      }));
    }
    return undefined;
  }

  // Plain data across the boundary — the card is a client island and cannot be handed
  // the module records themselves. Names and descriptions come from the rows rather
  // than from the system registry, because both are admin-editable at runtime.
  const systemPanels: HomeSystemPanel[] = systemCards.map((card) => ({
    id: card.system.id,
    name: card.system.name,
    tagline: card.system.tagline,
    tint: card.system.tint,
    modules: card.modules.map((appModule) => ({
      slug: appModule.slug,
      name: appModule.shortName,
      description: appModule.description,
      icon: appModule.icon,
      href: `/modules/${appModule.slug}`,
    })),
    activity: systemActivity[card.system.id],
    actions: actionsFor(card.system.id),
    monthSpend:
      card.system.id === "money" && monthSpend
        ? { ...monthSpend, href: expenseSectionHref("transactions") }
        : undefined,
    tbills:
      card.system.id === "money" && recentTBills
        ? {
            href: stockSectionHref("t-bill"),
            purchases: recentTBills.map((bill) => ({
              id: bill.id,
              symbol: bill.symbol,
              description: bill.description,
              datePurchased: bill.datePurchased,
              datePayout: bill.datePayout,
              amountSpentCents: bill.amountSpentCents,
              payoutAmountCents: bill.payoutAmountCents,
              yieldPct: bill.yieldPct,
              daysUntilPayout: bill.daysUntilPayout,
            })),
          }
        : undefined,
    // Money lists T-Bill as a row beside Investments and Expenses, only for a reader who
    // can open Investments. Label, description and icon slot are the section's own, so
    // the row reads exactly like the T-Bill entry in Investments' section panel.
    //
    // Household lists its two parts that live inside the module rather than as modules of
    // their own — Home Products and the HSA Tracker — beside the Household row.
    // Recipes needs no row: the panel's "Recipes to try" block already opens them. Each
    // row lands on the part's list section, under the group heading's own name and icon
    // slot, so an uploaded tree icon shows here too. Gated on `householdModule` for the
    // same reason T-Bill is gated on Investments.
    links:
      card.system.id === "money" && stockModule
        ? [
            {
              label: STOCK_SECTION_INFO["t-bill"].label,
              description: STOCK_SECTION_INFO["t-bill"].description,
              href: stockSectionHref("t-bill"),
              slotId: "stock_section_t_bill",
            },
          ]
        : card.system.id === "household" && householdModule
          ? [
              {
                label: HOUSEHOLD_GROUPS.products.label,
                description: HOUSEHOLD_SECTION_INFO.products.description,
                href: householdSectionHref("products"),
                slotId: "household_section_products_group",
              },
              {
                label: HOUSEHOLD_GROUPS.hsa.label,
                description: HOUSEHOLD_SECTION_INFO.hsa.description,
                href: householdSectionHref("hsa"),
                slotId: "household_section_hsa_group",
              },
            ]
          : undefined,
    recipes: card.system.id === "household" ? homeRecipes : undefined,
    topTracks: card.system.id === "media" ? homeTopTracks : undefined,
    randomPhoto:
      card.system.id === "media" && galleryModule !== undefined && controlCenter.mediaRandomPhoto,
  }));

  // The cards that will actually appear, in order. Visibility alone isn't enough:
  // Daily Quote draws nothing until a quote exists and Daily Glance nothing without
  // positions, so a ticked-but-empty card would otherwise take the "first card" slot
  // and leave the real first card with a stray gap above it.
  const hasContent: Record<HomeWidgetId, boolean> = {
    carousel: true,
    // False only when the reader can open nothing at all, which the (protected)
    // layout already makes unlikely — but an empty card would be a heading over
    // nothing, so it is tested like every other card rather than assumed.
    systems: systemPanels.length > 0,
    // Always true, unlike Daily Quote: an empty shortcut list draws the card's
    // empty state with its Add button, and hiding the card until a shortcut
    // exists would leave nowhere to make the first one.
    myShortcuts: Boolean(currentUser),
    dailyQuote: Boolean(quote),
    todayInHistory: true,
    // True once the Journal is granted, even with nothing substantial yet: the card's
    // empty state names the threshold, which is the one thing to change.
    randomJournal: randomJournalMinWords !== undefined,
    stockGlance: positions.length > 0,
    // Always true once the module is granted, like My Shortcuts and unlike Daily
    // Quote: a household with no lists yet gets the card's empty state pointing at
    // Tools, and hiding it until a list exists would leave nothing to click.
    todo: todoBoard !== undefined,
    // Like TODO: once the module is granted the card draws even with no albums, so its
    // empty state can point at where to make one.
    photoAlbums: albumSlideshow !== undefined,
  };
  const drawnWidgets = visibleHomeWidgets(widgets).filter((id) => hasContent[id]);

  return (
    // The home screen belongs to no module, so it gets the rail and the header
    // but no section panel — see `home-shell.tsx`.
    <HomeShell label="Home" icon="home" href="/?home=1" hideHeader>
      {/* The texture layer attaches to this wrapper, not to a nested element:
          its `::before` is `fixed` and must cover the viewport and sit behind
          the cards. The attribute is absent when nothing was uploaded — and also
          when the texture is app-wide, because the layout drew it already. */}
      <div
        className={PAGE_CONTAINER}
        data-app-texture={textureVars ? "" : undefined}
        style={textureVars as CSSProperties | undefined}
      >
        {/* Neither of these two is an arrangeable card, so neither appears in
            Dashboard Widgets: the deployment message is a one-shot notice that
            clears itself once acknowledged, and the failed sign-in alert is a
            security signal an admin shouldn't be able to tick away for good. */}
        {startupMessage && <StartupMessage message={startupMessage} />}
        {/* Not an arrangeable card either, and for the deployment notice's
            reason: a monitor the reader asked to be interrupted by is a
            one-shot notice that clears itself once acknowledged. Plain data
            across the boundary — the dialog is a client island and can't be
            handed the message records themselves. */}
        {popupNotices.length > 0 && (
          <MonitorPopup
            notices={popupNotices.map((notice) => ({
              id: notice.id,
              title: notice.title,
              body: notice.body,
            }))}
          />
        )}
        {unreviewedFailures > 0 && <BadLoginAlert count={unreviewedFailures} />}
        {unreviewedSuspiciousVisits > 0 && (
          <SuspiciousVisitAlert count={unreviewedSuspiciousVisits} />
        )}

        {/* Drawn in the admin's chosen order rather than a fixed one, so the list
            below is a lookup and `widgets` is what decides the sequence. Each entry
            keeps its own render condition -- visibility only ever takes a card away,
            it can't conjure a quote or a position that isn't there. The shipped
            default order is the one this screen has always used: quote, history,
            photo, glance -- quietest first, and the longest (Daily Glance, five
            gainers and five losers) last so it isn't pushing the others off screen.

            That household order is then rearranged by whatever *this reader* has
            dragged into place -- see `HomeWidgetGrid` and `applyPersonalOrder`. The
            two are separate on purpose: an admin owns which cards exist and their
            default sequence, a reader owns how they sit on their own monitor.

            Spacing is no longer positional. It used to be (`mt-4` for the first card,
            `mt-8` for the rest) because the cards were a bare stack that nothing laid
            out; the grid owns the gap now, which it has to -- once two cards sit side
            by side, "the gap above card N" is not a property of card N any more. */}
        <HomeWidgetGrid
          initialColumns={preferences?.homeLayout.columns ?? DEFAULT_HOME_COLUMNS}
          initialOrder={preferences?.homeLayout.order ?? []}
          // Passed through rather than filtered here: the grid applies it, so a card
          // closed with the ✕ disappears without a round trip to the server.
          initialHidden={preferences?.homeLayout.hidden ?? []}
          // `flatMap`, not `map`: a case that finds its data missing returns `[]` and
          // drops out of the list rather than reaching the grid as a hole.
          items={drawnWidgets.flatMap((id): HomeWidgetItem[] => {
            switch (id) {
              case "carousel":
                return [
                  {
                    id,
                    label: "Modules",
                    // The one card that spans both columns: a horizontally-scrolling
                    // full-bleed strip has nothing to gain from half the width.
                    spansBothColumns: true,
                    node: (
                      // Plain data across the boundary -- the carousel is a client
                      // island and can't be handed the module records themselves.
                      <ModuleCarousel
                        modules={modules.map((appModule) => ({
                          slug: appModule.slug,
                          name: appModule.longName,
                          description: appModule.description,
                          icon: appModule.icon,
                          href: `/modules/${appModule.slug}`,
                          // A flag and a timestamp, never the bytes -- the browser
                          // fetches the artwork from the image route.
                          hasImage: appModule.hasCarouselImage,
                          imageVersion: appModule.updatedAt,
                        }))}
                        // Media Center: one card for its modules, cut to what this
                        // reader can reach — the same folders the navigation draws.
                        folders={buildFolders(
                          MODULE_FOLDERS,
                          modules.map((appModule) => appModule.slug),
                        )}
                      />
                    ),
                  },
                ];
              case "systems":
                return [
                  {
                    id,
                    label: "MyHomeBase Control Center",
                    // Spans both columns, like the carousel and for a related reason:
                    // its body is itself a grid that sizes its own columns, so handing
                    // it half the page would make the browser draw one narrow panel per
                    // row. A spanning card is also not draggable — see HomeWidgetItem.
                    spansBothColumns: true,
                    node: <HomeSystemsWidget panels={systemPanels} />,
                  },
                ];
              case "myShortcuts":
                return [
                  {
                    id,
                    label: "My Shortcuts",
                    node: (
                      <MyShortcutsWidget
                        shortcuts={shortcuts}
                        // Plain data across the boundary -- the card is a client
                        // island. Only what the picker draws, and only the modules
                        // this reader can reach.
                        modules={(shortcutTree?.modules ?? []).map((treeModule) => ({
                          slug: treeModule.slug,
                          name: treeModule.name,
                          sections: treeModule.sections.map((section) => ({
                            id: section.id,
                            label: section.label,
                          })),
                        }))}
                      />
                    ),
                  },
                ];
              case "dailyQuote":
                // `drawnWidgets` already filtered on `hasContent.dailyQuote`, which
                // is `Boolean(quote)` -- but that ran in a different expression, so
                // the compiler can't carry the narrowing here. Re-tested rather than
                // asserted with `!`: the guard is free, and an assertion would be a
                // promise about a filter several lines away that nothing would check
                // again if `hasContent` ever changed.
                if (!quote) return [];
                return [
                  {
                    id,
                    label: "Daily Quote",
                    // `ownsClose`: the scroll's bottom dowel is already this widget's
                    // control bar, so the ✕ joins Edit and Refresh there instead of
                    // floating over the paper in the wrapper's corner. The widget picks
                    // the callback up from the grid's context -- this is a server
                    // component, so a function prop can't cross the boundary. The grid
                    // still owns the confirmation and the hidden state; only the
                    // button's position moves.
                    ownsClose: true,
                    node: (
                      <DailyQuoteWidget
                        initialQuote={quote}
                        isAdmin={currentUser ? isAdmin(currentUser) : false}
                      />
                    ),
                  },
                ];
              case "todo":
                // Re-tested rather than asserted with `!`, for the same reason the
                // quote above is: `hasContent.todo` ran in a different expression, so
                // the narrowing doesn't carry here.
                if (!todoBoard) return [];
                return [
                  {
                    id,
                    label: "TODO",
                    node: <TodoWidget board={todoBoard} />,
                  },
                ];
              case "photoAlbums":
                // Re-tested for the same reason as TODO above.
                if (!albumSlideshow) return [];
                return [
                  {
                    id,
                    label: "Photo Albums",
                    // `ownsClose`: this card is capped at 18rem so its photo is never
                    // enlarged, while the wrapper stays a full column wide -- the grid's
                    // corner ✕ would float in the gap beside it. The card puts it in its
                    // own header instead. Same callback, same confirmation, same hidden
                    // state; only the button's position moves.
                    ownsClose: true,
                    node: (
                      <PhotoAlbumsWidget
                        albums={albumSlideshow.albums}
                        initialAlbum={albumSlideshow.current}
                      />
                    ),
                  },
                ];
              case "todayInHistory":
                return [
                  {
                    id,
                    label: "Today In History",
                    node: (
                      <TodayInHistoryWidget
                        todayInHistory={todayInHistory}
                        icon={journalModule?.icon}
                      />
                    ),
                  },
                ];
              case "randomJournal":
                // Re-tested for the same reason as TODO above.
                if (randomJournalMinWords === undefined) return [];
                return [
                  {
                    id,
                    label: "Random Journal",
                    node: (
                      <RandomJournalWidget
                        initialCard={
                          randomJournalEntry ? toRandomJournalCard(randomJournalEntry) : null
                        }
                        minWords={randomJournalMinWords}
                        icon={journalModule?.icon}
                      />
                    ),
                  },
                ];
              case "stockGlance":
                return [
                  {
                    id,
                    label: "Stock Daily Glance",
                    node: (
                      <StockDailyGlance
                        moves={computeDayMovesByType(positions)}
                        // Summed per ticker here, not in the view: a holding split
                        // across two accounts is still one security, and that rollup
                        // is domain logic.
                        tickerMoves={computeTickerDayMoves(positions)}
                        // Derived from the positions already in hand, so the card can
                        // say how old its figures are without a second read.
                        lastRefreshed={formatLastRefreshed(lastRefreshedAt(positions))}
                        icon={stockModule?.icon}
                      />
                    ),
                  },
                ];
            }
          })}
        />
      </div>
    </HomeShell>
  );
}
