// Public surface. Deliberately free of `node:fs` — the About view is a
// `"use client"` module and imports these types, so anything Node-only here
// would follow the barrel into the browser bundle. The concrete
// FileChangeHistoryRepository is wired in wiring.ts instead.

export type {
  ChangeCounts,
  ChangeHistory,
  ChangeHistorySummary,
  ChangeKind,
  InlineSpan,
  InlineStyle,
  ReleaseSummary,
  TaggedLine,
} from "./types";
export { CHANGE_KINDS } from "./types";
export type {
  ChangeChecklist,
  CheckableItem,
  CheckableRelease,
  ReleaseCheckProgress,
} from "./types";
export type { ChangeCheckRepository, ChangeHistoryRepository } from "./ports";
// The checklist is pure and node-free, so it is safe on this barrel. Its SQLite
// repository (check-repository.ts) is not: wired in wiring.ts, like the file reader.
export {
  CHANGE_ITEM_KEY_PATTERN,
  buildChangeChecklist,
  changeCheckUpdateSchema,
  changeItemKey,
  checklistProgress,
  getCheckedKeys,
  setChangeChecks,
  uncheckedItems,
} from "./checklist";
export type { ChangeCheckUpdate } from "./checklist";
export {
  getChangeHistory,
  parseInlineMarkdown,
  readChangeTag,
  summarizeChangeHistory,
} from "./change-history";
