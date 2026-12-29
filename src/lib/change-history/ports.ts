export interface ChangeHistoryRepository {
  /**
   * The raw change log, or null when there isn't one — a checkout that has
   * never been through a release has no file, and that is not an error.
   */
  readChangeLog(): string | null;
}

/**
 * The ticks on the Change history checklist (migration 0221). One shared list, not per
 * user. A row means "ticked"; unticking deletes it.
 */
export interface ChangeCheckRepository {
  /** Every ticked key. */
  listCheckedKeys(): string[];
  /** Ticks each key. One already ticked is left as it was. Returns how many were added. */
  check(keys: string[], checkedBy: number | null): number;
  /** Unticks each key. Returns how many were removed. */
  uncheck(keys: string[]): number;
}
