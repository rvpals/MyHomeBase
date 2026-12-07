/**
 * One fact the application has recorded about itself (`sys_app_state`, 0200).
 *
 * Not a setting: nobody chooses it, nothing resets it. See coding-guide.md →
 * *Settings vs state*.
 */
export interface AppStateEntry {
  /** Namespaced `<area>.<thing>.<fact>`, e.g. `journal.ics.last_event_date`. */
  key: string;
  /** Always non-empty; an absent row is what "never recorded" means. */
  value: string;
  /** SQLite `datetime('now')`, UTC, `YYYY-MM-DD HH:MM:SS`. */
  updatedAt: string;
}
