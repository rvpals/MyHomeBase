// Use-cases over `sys_app_state` (migration 0200): facts the application records
// about itself. Every write validates its key and value and touches one row.

import type { AppStateRepository } from "./ports";
import { appStateKeySchema, appStateValueSchema, isoDateSchema } from "./schema";
import type { AppStateEntry } from "./types";

/** The recorded value for `key`, or `undefined` if nothing was ever recorded. */
export function getState(repo: AppStateRepository, key: string): string | undefined {
  return repo.get(appStateKeySchema.parse(key))?.value;
}

/** Every recorded fact, by key. For SQL Explorer-style inspection and the CLI. */
export function listState(repo: AppStateRepository): AppStateEntry[] {
  return repo.list();
}

/** Records `value` under `key`, replacing whatever was there. */
export function setState(repo: AppStateRepository, key: string, value: string): void {
  repo.set(appStateKeySchema.parse(key), appStateValueSchema.parse(value));
}

/** Forgets `key`. Not an error if it was never recorded. */
export function clearState(repo: AppStateRepository, key: string): void {
  repo.remove(appStateKeySchema.parse(key));
}

/**
 * Records `date` under `key` only if it is later than what is stored — a
 * high-water mark that never moves backward.
 *
 * Returns the value now stored (the new date, or the old one if it was later).
 * YYYY-MM-DD compares chronologically as a string, so no parsing is needed. A
 * stored value that isn't a valid date (a hand-edited row) is treated as
 * absent and overwritten, rather than blocking the mark forever.
 */
export function advanceDateState(
  repo: AppStateRepository,
  key: string,
  date: string,
): string {
  const validKey = appStateKeySchema.parse(key);
  const validDate = isoDateSchema.parse(date);

  const stored = repo.get(validKey)?.value;
  if (stored !== undefined && isoDateSchema.safeParse(stored).success && stored >= validDate) {
    return stored;
  }

  repo.set(validKey, validDate);
  return validDate;
}
