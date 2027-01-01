// Administration's words at a glance (new_module_ui.md §1c, the hero summary; and the
// overview page's per-screen status hints).
//
// Pure: the caller reads the figures (cheap counts from existing library reads) and
// hands them over, so the web page and the CLI word them identically and the tests
// need no repositories. Nothing here knows about routes or components; a status is
// keyed by the `adminNav` node id of the screen it describes.

import { daysBetweenIsoDates, describeDaysAgo, formatCount, localDateOfUtcStamp } from "../shared/glance";

/** The three figures on the hero's summary line. */
export interface AdminGlance {
  users: number;
  modules: number;
  unreadMessages: number;
}

/** "6 users · 14 modules · 3 unread messages". The unread part only when there are any. */
export function describeAdminGlance({ users, modules, unreadMessages }: AdminGlance): string {
  const parts = [formatCount(users, "user", "users"), formatCount(modules, "module", "modules")];
  if (unreadMessages > 0) {
    parts.push(formatCount(unreadMessages, "unread message", "unread messages"));
  }
  return parts.join(" · ");
}

/** One scheduled job's last run, as the overview needs it. */
export interface AdminJobFact {
  key: string;
  label: string;
  /** SQLite-style UTC stamp of the last start; absent when it has never run. */
  lastRunAt?: string;
  /** Absent with a `lastRunAt`: the process died mid-run ("interrupted"). */
  status?: "ok" | "partial" | "failed";
  detail?: string;
}

/** Everything the overview's status hints are worded from. Each part is optional. */
export interface AdminStatusFacts {
  users?: { total: number; admins: number };
  modules?: { total: number; hidden: number };
  messages?: { unread: number; read: number };
  jobs?: AdminJobFact[];
  /** Which of `jobs` is the data backup. */
  backupJobKey?: string;
  quotes?: number;
  todo?: { lists: number; open: number };
  locations?: number;
  colorThemeName?: string;
  floating?: { enabled: number; total: number };
  toolbars?: number;
}

export interface AdminStatus {
  text: string;
  /** Something the admin should look at: a failure, an unread queue, no backup. */
  attention: boolean;
}

function jobFailed(job: AdminJobFact): boolean {
  return job.lastRunAt !== undefined && (job.status === undefined || job.status === "failed");
}

function whenRan(stamp: string, today: string): string {
  const date = localDateOfUtcStamp(stamp);
  if (!date) return stamp;
  return describeDaysAgo(daysBetweenIsoDates(date, today)) ?? date;
}

function describeJobs(jobs: AdminJobFact[]): AdminStatus {
  const failed = jobs.filter(jobFailed);
  const never = jobs.filter((job) => job.lastRunAt === undefined).length;
  if (failed.length > 0) {
    const names = failed.map((job) => job.label).join(", ");
    return {
      text: `${formatCount(failed.length, "job", "jobs")} failed or stopped on the last run: ${names}.`,
      attention: true,
    };
  }
  const ran = jobs.length - never;
  const lead = ran === jobs.length ? `All ${jobs.length} jobs` : `${ran} of ${jobs.length} jobs`;
  const tail = never > 0 ? `; ${never} ${never === 1 ? "has" : "have"} never run` : "";
  return { text: `${lead} finished their last run${tail}.`, attention: false };
}

function describeBackup(job: AdminJobFact | undefined, today: string): AdminStatus {
  if (!job?.lastRunAt) return { text: "No backup has run yet.", attention: true };
  const when = whenRan(job.lastRunAt, today);
  if (jobFailed(job)) {
    const outcome = job.status ?? "was interrupted";
    return { text: `The last backup, ${when}, ${outcome === "failed" ? "failed" : outcome}.`, attention: true };
  }
  const detail = job.detail ? ` (${job.detail})` : "";
  const partial = job.status === "partial";
  return {
    text: `Last backed up ${when}${partial ? ", partly" : ""}${detail}.`,
    attention: partial,
  };
}

/**
 * The status line for each overview entry that has one, keyed by `adminNav` node id.
 * A screen with nothing to report (SQL Explorer, Code Tester) is simply absent, and
 * its hint shows only its description.
 *
 * `today` is the local ISO date (`todayIsoLocal()` at the call site), injected so the
 * "2 days ago" wording is testable.
 */
export function describeAdminStatuses(facts: AdminStatusFacts, today: string): Record<string, AdminStatus> {
  const out: Record<string, AdminStatus> = {};

  if (facts.users) {
    const { total, admins } = facts.users;
    out["user-management"] = {
      text: `${formatCount(total, "user", "users")}, ${formatCount(admins, "admin", "admins")}.`,
      attention: false,
    };
  }
  if (facts.messages) {
    const { unread, read } = facts.messages;
    const all = unread + read;
    out["system-messages"] =
      unread > 0
        ? { text: `${formatCount(unread, "unread message", "unread messages")}, ${all} in the queue.`, attention: true }
        : { text: all === 0 ? "The message queue is empty." : `Nothing unread; ${all} in the queue.`, attention: false };
  }
  if (facts.jobs && facts.jobs.length > 0) {
    out["background-tasks"] = describeJobs(facts.jobs);
    if (facts.backupJobKey) {
      out["configuration-backup"] = describeBackup(
        facts.jobs.find((job) => job.key === facts.backupJobKey),
        today,
      );
    }
  }
  if (facts.modules) {
    const { total, hidden } = facts.modules;
    out["configuration-modules"] = {
      text: `${formatCount(total, "module", "modules")}${hidden > 0 ? `, ${hidden} hidden` : ""}.`,
      attention: false,
    };
  }
  if (facts.quotes !== undefined) {
    out["daily-quote-list"] = { text: `${formatCount(facts.quotes, "quote", "quotes")}.`, attention: false };
  }
  if (facts.todo) {
    const { lists, open } = facts.todo;
    out["todo-lists"] = {
      text: `${formatCount(lists, "list", "lists")}, ${formatCount(open, "open item", "open items")}.`,
      attention: false,
    };
  }
  if (facts.locations !== undefined) {
    out["locations-manager"] = {
      text: `${formatCount(facts.locations, "saved place", "saved places")}.`,
      attention: false,
    };
  }
  if (facts.colorThemeName) {
    out["configuration-themes"] = { text: `Current theme: ${facts.colorThemeName}.`, attention: false };
  }
  if (facts.floating) {
    const { enabled, total } = facts.floating;
    out["display-settings-floating"] = {
      text: `${enabled} of ${total} components may float.`,
      attention: false,
    };
  }
  if (facts.toolbars !== undefined) {
    out["display-settings-toolbars"] = {
      text: facts.toolbars === 0 ? "No toolbars yet." : `${formatCount(facts.toolbars, "toolbar", "toolbars")}.`,
      attention: false,
    };
  }
  return out;
}
