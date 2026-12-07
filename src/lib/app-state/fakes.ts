import type { AppStateRepository } from "./ports";
import type { AppStateEntry } from "./types";

/** In-memory `AppStateRepository` for tests. Mirrors the upsert semantics. */
export function createFakeAppStateRepository(
  seed: Record<string, string> = {},
): AppStateRepository {
  const rows = new Map<string, AppStateEntry>(
    Object.entries(seed).map(([key, value]) => [key, { key, value, updatedAt: "" }]),
  );
  return {
    get: (key) => rows.get(key),
    list: () => [...rows.values()].sort((a, b) => a.key.localeCompare(b.key)),
    set: (key, value) => {
      rows.set(key, { key, value, updatedAt: "" });
    },
    remove: (key) => {
      rows.delete(key);
    },
  };
}
