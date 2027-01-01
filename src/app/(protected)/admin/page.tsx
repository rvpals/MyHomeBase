// Administration's home: the pinned "Administration" tab (new_module_ui.md §8, the
// module's home). An Instruction card, then one card per menu group listing its
// screens, each with a hint dot that carries the screen's description and, where
// there is one, its current status (Min, 2026-12-31).
//
// The reads are cheap counts through existing library functions; the wording is
// `describeAdminStatuses` in `src/lib/admin`, so nothing here composes a sentence.

import { describeAdminStatuses } from "@/lib/admin";
import { listColorThemes } from "@/lib/color-themes";
import { listQuotes } from "@/lib/daily-quote";
import { FLOATING_COMPONENTS, FLOATING_ENABLED_SETTING_KEY, resolveEnabledFloating } from "@/lib/floating";
import { countMessages } from "@/lib/messages";
import { listModules } from "@/lib/modules";
import { JOB_KEYS, listScheduledJobs } from "@/lib/scheduled-jobs";
import { DEFAULT_COLOR_THEME_ID, getSetting } from "@/lib/settings";
import { todayIsoLocal } from "@/lib/shared/date";
import { listSavedLocations } from "@/lib/sys-locations";
import { buildTodoBoard, summariseBoard } from "@/lib/todo";
import { listToolbars } from "@/lib/toolbars";
import { isAdmin, listUsers } from "@/lib/user";
import { deps } from "@/lib/wiring";
import { adminNav } from "./nav";
import { AdminOverviewView, type OverviewGroup } from "./overview-view";

/** The loose screens at the top of the menu, shown here under one heading. */
const SYSTEM_GROUP = { id: "system", label: "System" };

export default function AdminOverviewPage() {
  const users = listUsers(deps.userRepo);
  const modules = listModules(deps.moduleRepo, { includeHidden: true });
  const themeId = getSetting(deps.settingsRepo, "color_theme")?.value ?? DEFAULT_COLOR_THEME_ID;

  const statuses = describeAdminStatuses(
    {
      users: { total: users.length, admins: users.filter(isAdmin).length },
      modules: { total: modules.length, hidden: modules.filter((appModule) => !appModule.isVisible).length },
      messages: countMessages(deps.messageRepo),
      jobs: listScheduledJobs(deps.scheduledRunRepo.list()).map(({ descriptor, lastRun }) => ({
        key: descriptor.key,
        label: descriptor.label,
        lastRunAt: lastRun?.lastRunAt,
        status: lastRun?.status,
        detail: lastRun?.detail,
      })),
      backupJobKey: JOB_KEYS.dataBackup,
      quotes: listQuotes(deps.dailyQuoteRepo).length,
      todo: summariseBoard(
        buildTodoBoard({ categoryRepo: deps.todoCategoryRepo, itemRepo: deps.todoItemRepo }),
      ),
      locations: listSavedLocations(deps.sysLocationRepo).length,
      colorThemeName: listColorThemes(deps.colorThemeRepo).find((theme) => theme.id === themeId)?.name,
      floating: {
        enabled: resolveEnabledFloating(getSetting(deps.settingsRepo, FLOATING_ENABLED_SETTING_KEY)?.value).length,
        total: FLOATING_COMPONENTS.length,
      },
      toolbars: listToolbars(deps.toolbarRepo).length,
    },
    todayIsoLocal(),
  );

  // The menu's shape, as cards: the loose screens first under "System", then each
  // group. Read from `adminNav`, so a screen added there shows here too.
  const loose = adminNav.filter((node) => node.href && !node.children);
  const groups: OverviewGroup[] = [
    { ...SYSTEM_GROUP, entries: loose },
    ...adminNav
      .filter((node) => node.children && !node.href)
      .map((node) => ({ id: node.id, label: node.label, hint: node.hint, entries: node.children ?? [] })),
  ].map((group) => ({
    ...group,
    entries: group.entries
      .filter((entry) => entry.href)
      .map((entry) => ({
        id: entry.id,
        label: entry.label,
        href: entry.href!,
        hint: entry.hint,
        icon: entry.icon,
        status: statuses[entry.id],
      })),
  }));

  return <AdminOverviewView groups={groups} />;
}
