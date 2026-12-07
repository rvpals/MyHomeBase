import type { AppStateEntry } from "./types";

/**
 * Storage for `sys_app_state`.
 *
 * Deliberately has no wholesale write and no reset: every write names one key,
 * so no caller can drop a fact another feature recorded. That is the whole
 * difference from the two settings tables.
 */
export interface AppStateRepository {
  get(key: string): AppStateEntry | undefined;
  list(): AppStateEntry[];
  /** Upsert: inserts the key if it has no row yet. */
  set(key: string, value: string): void;
  /** Deleting a key that doesn't exist is not an error. */
  remove(key: string): void;
}
