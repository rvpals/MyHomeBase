import { describe, expect, it } from "vitest";
import { describeAdminGlance, describeAdminStatuses, type AdminJobFact } from "./glance";

// Midday UTC stamps, so the local date is the same calendar day in any time zone from
// UTC-11 to UTC+11 and "2 days ago" doesn't depend on where the test runs.
const TODAY = "2026-12-31";

describe("describeAdminGlance", () => {
  it("joins users, modules and unread messages", () => {
    expect(describeAdminGlance({ users: 6, modules: 14, unreadMessages: 3 })).toBe(
      "6 users · 14 modules · 3 unread messages",
    );
  });

  it("leaves out the unread part when there is nothing unread", () => {
    expect(describeAdminGlance({ users: 6, modules: 14, unreadMessages: 0 })).toBe("6 users · 14 modules");
  });

  it("uses the singular for one of each", () => {
    expect(describeAdminGlance({ users: 1, modules: 1, unreadMessages: 1 })).toBe(
      "1 user · 1 module · 1 unread message",
    );
  });

  it("groups large counts with commas", () => {
    expect(describeAdminGlance({ users: 1200, modules: 0, unreadMessages: 0 })).toBe("1,200 users · 0 modules");
  });
});

describe("describeAdminStatuses", () => {
  const backup: AdminJobFact = {
    key: "data_backup",
    label: "Data backup",
    lastRunAt: "2026-12-29 12:00:00",
    status: "ok",
    detail: "3 files",
  };
  const refresh: AdminJobFact = { key: "refresh", label: "Investments auto refresh", lastRunAt: "2026-12-31 12:00:00", status: "ok" };

  it("reports nothing for facts it was not given", () => {
    expect(describeAdminStatuses({}, TODAY)).toEqual({});
  });

  it("words the counting screens", () => {
    const statuses = describeAdminStatuses(
      {
        users: { total: 6, admins: 1 },
        modules: { total: 14, hidden: 2 },
        quotes: 312,
        todo: { lists: 4, open: 1 },
        locations: 85,
        colorThemeName: "Signal",
        floating: { enabled: 3, total: 6 },
        toolbars: 0,
      },
      TODAY,
    );
    expect(statuses["user-management"]).toEqual({ text: "6 users, 1 admin.", attention: false });
    expect(statuses["configuration-modules"].text).toBe("14 modules, 2 hidden.");
    expect(statuses["daily-quote-list"].text).toBe("312 quotes.");
    expect(statuses["todo-lists"].text).toBe("4 lists, 1 open item.");
    expect(statuses["locations-manager"].text).toBe("85 saved places.");
    expect(statuses["configuration-themes"].text).toBe("Current theme: Signal.");
    expect(statuses["display-settings-floating"].text).toBe("3 of 6 components may float.");
    expect(statuses["display-settings-toolbars"].text).toBe("No toolbars yet.");
  });

  it("flags unread messages, and not an empty or all-read queue", () => {
    expect(describeAdminStatuses({ messages: { unread: 3, read: 37 } }, TODAY)["system-messages"]).toEqual({
      text: "3 unread messages, 40 in the queue.",
      attention: true,
    });
    expect(describeAdminStatuses({ messages: { unread: 0, read: 0 } }, TODAY)["system-messages"]).toEqual({
      text: "The message queue is empty.",
      attention: false,
    });
    expect(describeAdminStatuses({ messages: { unread: 0, read: 5 } }, TODAY)["system-messages"].text).toBe(
      "Nothing unread; 5 in the queue.",
    );
  });

  it("says when every job finished, and counts the ones that never ran", () => {
    const clean = describeAdminStatuses({ jobs: [backup, refresh] }, TODAY)["background-tasks"];
    expect(clean).toEqual({ text: "All 2 jobs finished their last run.", attention: false });
    const never = describeAdminStatuses({ jobs: [backup, { key: "x", label: "X" }] }, TODAY)["background-tasks"];
    expect(never.text).toBe("1 of 2 jobs finished their last run; 1 has never run.");
  });

  it("flags failed and interrupted jobs by name", () => {
    const statuses = describeAdminStatuses(
      {
        jobs: [
          { ...refresh, status: "failed" },
          { key: "prune", label: "Sign-in history prune", lastRunAt: "2026-12-31 12:00:00" },
          backup,
        ],
      },
      TODAY,
    );
    expect(statuses["background-tasks"]).toEqual({
      text: "2 jobs failed or stopped on the last run: Investments auto refresh, Sign-in history prune.",
      attention: true,
    });
  });

  it("words the backup from its job's last run", () => {
    const ok = describeAdminStatuses({ jobs: [backup], backupJobKey: "data_backup" }, TODAY);
    expect(ok["configuration-backup"]).toEqual({ text: "Last backed up 2 days ago (3 files).", attention: false });

    const partial = describeAdminStatuses(
      { jobs: [{ ...backup, status: "partial", detail: undefined }], backupJobKey: "data_backup" },
      TODAY,
    );
    expect(partial["configuration-backup"]).toEqual({ text: "Last backed up 2 days ago, partly.", attention: true });

    const failed = describeAdminStatuses({ jobs: [{ ...backup, status: "failed" }], backupJobKey: "data_backup" }, TODAY);
    expect(failed["configuration-backup"]).toEqual({ text: "The last backup, 2 days ago, failed.", attention: true });
  });

  it("flags a backup that has never run", () => {
    const statuses = describeAdminStatuses({ jobs: [refresh], backupJobKey: "data_backup" }, TODAY);
    expect(statuses["configuration-backup"]).toEqual({ text: "No backup has run yet.", attention: true });
  });
});
