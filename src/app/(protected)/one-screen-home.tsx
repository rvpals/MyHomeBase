// The one-screen home's Today tab: what `/` renders when `home_screen_layout` is
// `one-screen` (migration 0220). The classic screen is `classic-home.tsx`, unchanged.
// Mockup: docs/mockups/home-one-screen.html.
//
// Top to bottom:
//   1. The one-shot notices (startup message, ticker-monitor popup), as on classic.
//   2. The attention strip: chips instead of the security banners; nothing when quiet.
//   3. My Shortcuts and TODO side by side. Shortcuts stands in for "Jump back in"
//      until recently-visited sections ship (phase 2).
//   4. The systems grid: one tile per system, one live figure each. Replaces the
//      Module carousel and the Control Center on this layout.
//   5. Moments: photo, Today in History, Random Journal, Daily Quote.
//
// Cards reuse the classic screen's widgets and obey the same household switch
// (Admin → Dashboard Widgets): a card hidden there is hidden here too. The classic
// screen's per-reader drag order and column count do not apply; that is phase 3's
// Arrange tab.
//
// Phone and desktop: every grid is two or three columns at lg and one below it
// (`max-lg:grid-cols-1`). No bottom bar and no tree; the menu and the tabs are the
// navigation, as in every module.

import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AttentionStrip } from "@/components/attention-strip";
import { SlotIcon } from "@/components/slot-icon";
import { SystemTile } from "@/components/system-tile";
import { getHomeAlbumSlideshow } from "@/lib/albums";
import { listClasses, pickTopClasses } from "@/lib/attendance";
import { SESSION_COOKIE_NAME, getCurrentUser } from "@/lib/auth";
import { getAuthEventSummary } from "@/lib/auth-events";
import { getRandomQuote } from "@/lib/daily-quote";
import {
  HOME_WIDGETS_SETTING_KEY,
  buildAttentionItems,
  describeSystemGlance,
  isHomeWidgetVisible,
  resolveHomeWidgets,
  type HomeWidgetId,
  type SystemGlanceInput,
} from "@/lib/home-dashboard";
import { groupModulesBySystem, type HomeSystemId } from "@/lib/home-systems";
import { getIconSlot } from "@/lib/icons";
import { getJournalGlance, listTodayInHistory, pickRandomSubstantialEntry } from "@/lib/journal";
import { listPendingPopupMessages } from "@/lib/messages";
import { listModules } from "@/lib/modules";
import { getSetting, getStartupMessage } from "@/lib/settings";
import { resolveShowSecurityAlerts } from "@/lib/settings/security-alerts";
import { todayIsoLocal } from "@/lib/shared/date";
import { getSiteVisitSummary } from "@/lib/site-visits";
import { computeDayMovesByType, listPositions } from "@/lib/stock-positions";
import { buildTodoBoard, summariseBoard } from "@/lib/todo";
import { getAccessibleModules, isAdmin } from "@/lib/user";
import { getUserPreferences, resolveStartupDestination } from "@/lib/user-preferences";
import { resolveShortcuts } from "@/lib/user-shortcuts";
import { deps } from "@/lib/wiring";
import { DailyQuoteWidget } from "./daily-quote-widget";
import { HomeOneScreenShell } from "./home-one-screen-shell";
import { homeSystemHref, homeSystemSlotId } from "./home-routes";
import { MonitorPopup } from "./monitor-popup";
import { MyShortcutsWidget } from "./my-shortcuts-widget";
import { getNavTreeData } from "./nav-tree-data";
import { PhotoAlbumsWidget } from "./photo-albums-widget";
import { toRandomJournalCard } from "./random-journal-card";
import { RandomJournalWidget } from "./random-journal-widget";
import { configuredSubstantialMinWords } from "./modules/[slug]/journal-substantial";
import { StartupMessage } from "./startup-message";
import { TodayInHistoryWidget } from "./today-in-history-widget";
import { TodoWidget } from "./todo-widget";

const SYSTEMS_SLOT = getIconSlot("homescreen_card_systems");

/** One heading over a group of cards. Not a card itself, so no slot of its own. */
function GroupHeading({ title, detail, icon }: { title: string; detail: string; icon?: ReactNode }) {
  return (
    <div className="mt-8 mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <h2 className="flex items-center gap-2 text-base font-semibold text-ink">
        {icon}
        {title}
      </h2>
      <p className="text-sm text-muted">{detail}</p>
    </div>
  );
}

export async function OneScreenHome({ askedForHome }: { askedForHome: boolean }) {
  const sessionId = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const currentUser = getCurrentUser(sessionId, deps.sessionRepo, deps.userRepo);
  const modules = currentUser
    ? getAccessibleModules(currentUser, listModules(deps.moduleRepo), deps.userRepo)
    : [];
  const has = (slug: string) => modules.some((appModule) => appModule.slug === slug);
  const preferences = currentUser ? getUserPreferences(deps.userPreferencesRepo, currentUser.id) : undefined;

  // The startup redirect, exactly as on the classic screen: a reader whose preference
  // is to open a favourite module goes there on a bare `/`, never on `/?home=1`.
  if (preferences && !askedForHome) {
    const startupSlug = resolveStartupDestination(
      preferences,
      modules.map((appModule) => appModule.slug),
    );
    if (startupSlug) redirect(`/modules/${startupSlug}`);
  }

  // The household's card switches (Admin → Dashboard Widgets), shared with classic.
  const widgets = resolveHomeWidgets(getSetting(deps.settingsRepo, HOME_WIDGETS_SETTING_KEY)?.value);
  const shows = (id: HomeWidgetId) => isHomeWidgetVisible(widgets, id);
  const today = todayIsoLocal();

  // ---- notices and the attention strip (same gates as classic) ----
  const startupMessage = getStartupMessage(deps.settingsRepo);
  const popupNotices = has("investments") ? listPendingPopupMessages(deps.messageRepo) : [];
  const showSecurityAlerts =
    Boolean(currentUser && isAdmin(currentUser)) && resolveShowSecurityAlerts(deps.settingsRepo.listSettings());
  const attention = buildAttentionItems({
    failedSignIns: showSecurityAlerts ? getAuthEventSummary(deps.authEventRepo).unreviewedFailures : 0,
    suspiciousVisits: showSecurityAlerts ? getSiteVisitSummary(deps.siteVisitRepo).unreviewedSuspicious : 0,
  });

  // ---- top row ----
  const shortcutTree = currentUser && shows("myShortcuts") ? getNavTreeData(currentUser).tree : undefined;
  const shortcuts =
    shortcutTree && currentUser ? resolveShortcuts(deps.userShortcutsRepo.list(currentUser.id), shortcutTree) : [];
  // Read once: the TODO card and the Household tile both use it.
  const todoBoard = has("tools")
    ? buildTodoBoard({ categoryRepo: deps.todoCategoryRepo, itemRepo: deps.todoItemRepo })
    : undefined;

  // ---- systems: one live figure each, worded in lib ----
  const positions = has("investments") ? listPositions(deps.stockPositionRepo) : [];
  const dayMove = positions.length > 0 ? computeDayMovesByType(positions).total : undefined;
  const journalGlance = has("journal") ? getJournalGlance(deps.journalRepo, today) : undefined;
  const topClasses = has("classroom") ? pickTopClasses(listClasses(deps.attendanceRepo), today, 3) : [];

  function glanceInput(id: HomeSystemId, moduleCount: number): SystemGlanceInput {
    if (id === "money" && dayMove) {
      return { kind: "money", gainLossCents: dayMove.gainLossCents, changePct: dayMove.changePct };
    }
    if (id === "household" && todoBoard) {
      const summary = summariseBoard(todoBoard);
      return { kind: "todo", open: summary.open, lists: summary.lists };
    }
    if (id === "journal" && journalGlance) {
      return {
        kind: "journal",
        totalCount: journalGlance.totalCount,
        daysSinceLastEntry: journalGlance.daysSinceLastEntry,
      };
    }
    if (id === "classroom" && topClasses.length > 0) {
      return { kind: "classroom", classes: topClasses };
    }
    return { kind: "modules", count: moduleCount };
  }

  const systems = groupModulesBySystem(modules).map((card) => {
    const slot = getIconSlot(homeSystemSlotId(card.system.id));
    return {
      id: card.system.id,
      name: card.system.name,
      tagline: card.system.tagline,
      tint: card.system.tint,
      icon: slot ? <SlotIcon slot={slot} className="h-5 w-5" /> : null,
      glance: describeSystemGlance(glanceInput(card.system.id, card.modules.length)),
      modules: card.modules.map((appModule) => ({
        slug: appModule.slug,
        name: appModule.shortName,
        href: `/modules/${appModule.slug}`,
      })),
    };
  });

  // ---- moments (same gates as classic) ----
  const journalModule = modules.find((appModule) => appModule.slug === "journal");
  const quote = shows("dailyQuote") ? getRandomQuote(deps.dailyQuoteRepo) : undefined;
  const todayInHistory = shows("todayInHistory") ? listTodayInHistory(deps.journalRepo, today) : [];
  const randomJournalMinWords =
    journalModule && shows("randomJournal") ? configuredSubstantialMinWords() : undefined;
  const randomJournalEntry =
    randomJournalMinWords !== undefined ? pickRandomSubstantialEntry(deps.journalRepo, randomJournalMinWords) : undefined;
  const albumSlideshow =
    has("picture-gallery") && shows("photoAlbums")
      ? getHomeAlbumSlideshow(deps.albumRepo, preferences?.homeAlbumId)
      : undefined;

  const showShortcuts = Boolean(currentUser) && shows("myShortcuts");
  const showTodo = todoBoard !== undefined && shows("todo");
  const hasMoments =
    albumSlideshow !== undefined || shows("todayInHistory") || randomJournalMinWords !== undefined || Boolean(quote);

  return (
    <HomeOneScreenShell>
      {startupMessage && <StartupMessage message={startupMessage} />}
      {popupNotices.length > 0 && (
        <MonitorPopup
          notices={popupNotices.map((notice) => ({ id: notice.id, title: notice.title, body: notice.body }))}
        />
      )}

      <AttentionStrip items={attention} className="mb-4" />

      {(showShortcuts || showTodo) && (
        <div
          className={`grid gap-4 max-lg:grid-cols-1 ${showShortcuts && showTodo ? "grid-cols-[1.65fr_1fr]" : "grid-cols-1"}`}
        >
          {showShortcuts && (
            <MyShortcutsWidget
              shortcuts={shortcuts}
              modules={(shortcutTree?.modules ?? []).map((treeModule) => ({
                slug: treeModule.slug,
                name: treeModule.name,
                sections: treeModule.sections.map((section) => ({ id: section.id, label: section.label })),
              }))}
            />
          )}
          {showTodo && todoBoard && <TodoWidget board={todoBoard} />}
        </div>
      )}

      {systems.length > 0 && (
        <>
          <GroupHeading
            title="Your home, by system"
            detail="What moved today. Open a system for its modules, or a module straight away."
            icon={SYSTEMS_SLOT ? <SlotIcon slot={SYSTEMS_SLOT} className="h-4 w-4" /> : undefined}
          />
          <div className="grid grid-cols-3 gap-4 max-lg:grid-cols-1">
            {systems.map((system) => (
              <SystemTile
                key={system.id}
                name={system.name}
                tagline={system.tagline}
                tint={system.tint}
                icon={system.icon}
                href={homeSystemHref(system.id)}
                headline={system.glance.headline}
                detail={system.glance.detail}
                tone={system.glance.tone}
                modules={system.modules}
              />
            ))}
          </div>
        </>
      )}

      {hasMoments && (
        <>
          <GroupHeading title="Moments" detail="The quiet cards, kept below the work." />
          <div className="grid grid-cols-2 items-start gap-4 max-lg:grid-cols-1">
            {albumSlideshow && (
              <PhotoAlbumsWidget albums={albumSlideshow.albums} initialAlbum={albumSlideshow.current} />
            )}
            {shows("todayInHistory") && (
              <TodayInHistoryWidget todayInHistory={todayInHistory} icon={journalModule?.icon} />
            )}
            {randomJournalMinWords !== undefined && (
              <RandomJournalWidget
                initialCard={randomJournalEntry ? toRandomJournalCard(randomJournalEntry) : null}
                minWords={randomJournalMinWords}
                icon={journalModule?.icon}
              />
            )}
            {quote && (
              <DailyQuoteWidget initialQuote={quote} isAdmin={currentUser ? isAdmin(currentUser) : false} />
            )}
          </div>
        </>
      )}
    </HomeOneScreenShell>
  );
}
