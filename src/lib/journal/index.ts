export type {
  JournalEntry,
  EntryLocation,
  Weather,
  JournalCategory,
  JournalTag,
  JournalTaxonomyCount,
  JournalMonthCount,
  JournalYearCount,
  JournalTaxonomyIcon,
  JournalFilter,
  JournalFilterCondition,
  JournalFilterGroup,
  JournalFilterField,
  JournalFilterOperator,
  JournalFilterJoin,
  JournalSortField,
  JournalSortDirection,
  JournalSortTerm,
  SavedJournalFilter,
  TodayInHistoryEntry,
  JournalEntryRef,
  JournalEntryNeighbors,
  JournalEntryCloneSeed,
  JournalEntryCloneLocation,
  JournalPreferences,
  JournalDefaultLocation,
  JournalTemperatureUnit,
  JournalContentSize,
  JournalHandwritingSize,
  JournalPrefillField,
  JournalPrefillMode,
  JournalPrefillFieldValue,
  JournalPrefillFormValues,
  JournalPrefillTemplate,
  JournalTaxonomyCombo,
  JournalTaxonomyComboGroup,
  JournalTaxonomyComboGroupRef,
  JournalTaxonomyComboSection,
  JournalTaxonomySelection,
  RecycledJournalEntry,
  IcsEvent,
  IcsImportFilter,
  IcsImportPresets,
  IcsImportAction,
  IcsDuplicateAction,
  IcsImportPlan,
  IcsImportPlanRow,
  IcsImportReview,
  IcsImportReviewGroup,
  IcsImportReviewEntry,
  IcsImportReviewEvent,
} from "./types";
export { JOURNAL_SORT_FIELDS } from "./types";
export {
  countEntriesPerSavedLocation,
  hasLinkedEntries,
  listEntriesAtSavedLocation,
  type SavedLocationUsage,
} from "./entry-locations";
export {
  resolveJournalPreferences,
  resolveJournalContentTexture,
  resolveJournalContentTextureOpacity,
  journalPreferencesToEntries,
  handwritingSizeClass,
  contentFontFamily,
  contentSizeClass,
  nextContentSizeUp,
  clampTopWordLimit,
  CONTENT_SIZE_OPTIONS,
  DEFAULT_JOURNAL_CONTENT_TEXTURE_OPACITY,
  DEFAULT_TOP_WORD_LIMIT,
  MIN_TOP_WORD_LIMIT,
  MAX_TOP_WORD_LIMIT,
  HANDWRITING_SIZE_OPTIONS,
  JOURNAL_SETTING_KEYS,
  NO_JOURNAL_CONTENT_TEXTURE,
} from "./preferences";
export {
  journalEntrySchema,
  entryLocationSchema,
  entryLocationInputSchema,
  weatherSchema,
  createEntrySchema,
  updateEntrySchema,
  journalCategorySchema,
  journalTagSchema,
  upsertCategorySchema,
  setCategoryColorSchema,
  upsertTagSchema,
  mergeTaxonomySchema,
  type MergeTaxonomyInput,
  MAX_JOURNAL_ICON_BYTES,
  JOURNAL_IMAGE_MIME_TYPES,
  journalFilterSchema,
  saveJournalFilterSchema,
  parseStoredJournalFilter,
  journalCalendarScopeSchema,
  journalDateFormatSchema,
  journalCalendarViewSchema,
  journalPrefillFieldSchema,
  journalPrefillModeSchema,
  journalPrefillFieldValueSchema,
  savePrefillTemplateSchema,
  parseStoredPrefillFields,
  saveTaxonomyComboSchema,
  saveTaxonomyComboGroupSchema,
  parseStoredComboNames,
  JOURNAL_PREFILL_DYNAMIC_FIELDS,
  type JournalCalendarViewInput,
  type JournalCalendarView,
  type CreateEntryInput,
  type UpdateEntryInput,
  type EntryLocationData,
  type EntryLocationInput,
  type UpsertCategoryInput,
  type SetCategoryColorInput,
  type UpsertTagInput,
  type SaveJournalFilterInput,
  type SavePrefillTemplateInput,
  type PrefillTemplateWriteData,
  type SaveTaxonomyComboInput,
  type TaxonomyComboWriteData,
  type SaveTaxonomyComboGroupInput,
  type TaxonomyComboGroupWriteData,
  icsImportFilterSchema,
  icsImportPresetsSchema,
  icsSelectionSchema,
  icsExcludedDatesSchema,
  type IcsImportFilterInput,
  type IcsImportPresetsInput,
} from "./schema";
export {
  JOURNAL_CALENDAR_SCOPES,
  JOURNAL_DATE_FORMATS,
  DEFAULT_JOURNAL_DATE_FORMAT,
  CALENDAR_TITLE_MAX_LENGTH,
  CALENDAR_CELL_TITLE_LIMIT,
  CALENDAR_CELL_TITLE_LIMIT_COMPACT,
  CALENDAR_CELL_TITLE_LIMIT_DISPLAY,
  WEEKDAY_LABELS,
  isJournalCalendarScope,
  isJournalDateFormat,
  journalCalendarRange,
  buildMonthGrid,
  buildWeekGrid,
  buildRollingGrid,
  ROLLING_WEEK_COUNT,
  buildYearGrid,
  calendarEntryIconCategory,
  calendarEntryLabel,
  calendarHeatLevel,
  CALENDAR_HEAT_LEVELS,
  groupEntriesByDate,
  shiftCalendarAnchor,
  parseJumpDate,
  formatJumpDate,
  maskJumpDate,
  formatCalendarDayHeading,
  formatMonthDayHeading,
  startOfWeek,
  startOfMonth,
  endOfMonth,
  type JournalCalendarScope,
  type JournalDateFormat,
  type CalendarEntryLabel,
  type CalendarEntryLike,
  type CalendarCategoryColors,
  type CalendarDay,
  type CalendarWeek,
  type CalendarMonth,
  type CalendarGrid,
  type CalendarYearGrid,
  type CalendarRange,
  type ParseJumpDateResult,
} from "./calendar";
// The phone Calendar's decisions (journal-calendar-view-compact.tsx).
export {
  CALENDAR_COMPACT_DOT_LIMIT,
  CALENDAR_SWIPE_MIN_PX,
  COMPACT_CALENDAR_SCOPES,
  calendarCellDots,
  calendarSwipeStep,
  compactCalendarScope,
  summarizeCalendarRow,
  type CalendarCellDots,
  type CalendarRowSource,
  type CompactCalendarScope,
} from "./calendar-compact";
export {
  findAdjacentEntryDate,
  isAdjacentEntryDirection,
  type AdjacentEntryDirection,
  type FindAdjacentEntryDateOptions,
} from "./neighbors";
export {
  parseFilterQuery,
  tryParseFilterQuery,
  FilterQueryError,
} from "./filter-query";
export {
  buildFilterSql,
  buildOrderBy,
  describeFilter,
  describeCondition,
  describeSortTerm,
  sortDirectionLabel,
  SORT_FIELD_LABELS,
  emptyFilter,
  isFilterEmpty,
  isRangeOperator,
  isValuelessOperator,
  isListOperator,
  isBooleanField,
  isPersonIdValue,
  OPERATORS_BY_FIELD,
  FIELD_LABELS,
} from "./filters";
export type { DescribeFilterContext } from "./filters";
export type { JournalEntryMatchKey, JournalRepository } from "./ports";
export { SqliteJournalRepository } from "./repository";
export {
  topWords,
  tokenizeWords,
  normalizeExcludedWord,
  parseExcludedWords,
  serializeExcludedWords,
  type JournalWordCount,
} from "./word-stats";
export {
  listEntries,
  listRecentEntries,
  RECENT_JOURNAL_ENTRY_LIMIT,
  listEntriesInDateRange,
  searchEntries,
  findEntries,
  entriesSql,
  listFilters,
  listFilterCategories,
  getFilter,
  saveFilter,
  deleteFilter,
  listTodayInHistory,
  getEntry,
  getEntryNeighbors,
  createEntry,
  updateEntry,
  deleteEntry,
  countAllEntries,
  clearAllEntries,
  type JournalEntryTally,
  setPinned,
  setLocked,
  // Per-entry encryption (migration 0131). One password per entry; `isLocked`
  // above is a separate, unrelated edit guard.
  createEncryptedEntry,
  encryptEntry,
  decryptEntry,
  editEncryptedEntry,
  removeEntryEncryption,
  type DecryptedEntryText,
  listCategories,
  upsertCategory,
  deleteCategory,
  setCategoryIcon,
  setCategoryColor,
  categoryColorMap,
  clearCategoryIcon,
  getCategoryIcon,
  generateCategoryIcon,
  listTags,
  upsertTag,
  deleteTag,
  setTagIcon,
  clearTagIcon,
  getTagIcon,
  generateTagIcon,
  generateMissingTaxonomyIcons,
  type GenerateIconsSummary,
  type TaxonomyKind,
  listTopTags,
  listTopCategories,
  countEntriesByYearAndMonth,
  LOG_CATEGORY_NAME,
  isLogEntry,
  listLogEntries,
  listNonLogEntries,
  withLogCondition,
  type JournalLogScope,
  withLockedCondition,
  type JournalLockScope,
} from "./journal";
// The Entries browser's "Substantial Entries" tab — entries whose body runs to
// more than the Preferences threshold (default ten words). Not a filter-language
// field; see body-length.ts on why.
export {
  DEFAULT_SUBSTANTIAL_MIN_WORDS,
  MAX_SUBSTANTIAL_MIN_WORDS,
  MIN_SUBSTANTIAL_MIN_WORDS,
  buildBodyLengthSql,
  clampSubstantialMinWords,
  countBodyWords,
  isSubstantialBody,
  type JournalBodyScope,
} from "./body-length";
// The home screen's Random Journal card — one substantial entry at random.
export { pickRandomSubstantialEntry, type RandomJournalEntryReader } from "./random-entry";
// The Entries grid's "Show SQL": the statement findEntries runs, rendered for a
// reader. Display only — see entries-sql.ts.
export { buildEntriesSql, describeEntriesSql, inlineSqlParams } from "./entries-sql";
// Which managed categories/tags no entry uses — the Meta Data section's
// "Clean up" button and the breakdown its bulk Delete confirms with.
export {
  findUnusedTaxonomy,
  normalizeTaxonomyName,
  taxonomyInUseAmong,
  taxonomyUsageCounts,
} from "./taxonomy-usage";
export type { TaxonomyUsage, TaxonomyUsageKind } from "./taxonomy-usage";
// Folding several categories/tags into one name — the same card's bulk Merge.
// Follows the rename into saved filters and prefill templates, which store
// taxonomy names as JSON rather than as foreign keys.
export { mergeTaxonomy, planTaxonomyMerge } from "./taxonomy-merge";
export type { TaxonomyMergePlan, TaxonomyMergeResult } from "./taxonomy-merge";
export {
  GENERATED_ICON_MIME_TYPE,
  buildGeneratedIconSvg,
  isSafeGeneratedIconSvg,
  matchIconGlyph,
  iconTileColors,
  wrapIconBody,
} from "./generated-icons";
export { ICON_SET_PREFIX, iconifyIconId, matchIconName, looksLikePersonName } from "./icon-search";
export { fetchIconSvg, buildFetchedIconSvg, extractIconBody } from "./icon-fetch";
export type { FetchedIcon } from "./icon-fetch";
export {
  JOURNAL_PREFILL_FIELDS,
  PREFILL_SUGGESTION_LIMIT,
  prefillFieldLabel,
  prefillFieldAllowsNow,
  emptyPrefillValues,
  resolvePrefillValue,
  applyPrefillTemplate,
  listPrefillTemplates,
  listEnabledPrefillTemplates,
  getPrefillTemplate,
  getPrefillTemplateByName,
  savePrefillTemplate,
  deletePrefillTemplate,
  setPrefillTemplateEnabled,
  listPrefillSuggestions,
  setPrefillTemplateIcon,
  clearPrefillTemplateIcon,
  getPrefillTemplateIcon,
} from "./prefill";
// Taxonomy combos: the Meta Data screen's third tab, and the "Prefill
// Category/Tags Combo" button in both entry editors. Next to the prefill
// templates because the two are the module's two "start from something saved"
// paths -- see migration 0177 on why they are deliberately not one feature.
export {
  applyTaxonomyCombo,
  describeTaxonomyCombo,
  searchTaxonomyCombos,
  listTaxonomyCombos,
  getTaxonomyCombo,
  getTaxonomyComboByName,
  saveTaxonomyCombo,
  deleteTaxonomyCombo,
} from "./taxonomy-combos";
// Combo groups (migration 0197): the picker's first step.
export {
  UNGROUPED_COMBO_LABEL,
  groupTaxonomyCombos,
  comboPickerNeedsGroupStep,
  listTaxonomyComboGroups,
  getTaxonomyComboGroupByName,
  saveTaxonomyComboGroup,
  deleteTaxonomyComboGroup,
  setTaxonomyComboGroupIcon,
  clearTaxonomyComboGroupIcon,
  getTaxonomyComboGroupIcon,
} from "./taxonomy-combo-groups";
// Cloning: a clone is taken from one entry you are looking at, a prefill
// template from a saved list. Neighbours here because they are the two ways a
// new entry starts out non-blank — see clone.ts on why they stay separate.
export { cloneSeedFromEntry } from "./clone";
export {
  importJournalCsv,
  planJournalImport,
  autoMapJournalHeaders,
  defaultJournalFieldOptions,
  JOURNAL_IMPORT_FIELDS,
  JOURNAL_LIST_FIELDS,
} from "./csv-import";
export type {
  JournalImportAction,
  JournalImportOptions,
  JournalImportPlan,
  JournalImportPlanRow,
} from "./csv-import";

// Calendar (.ics) import — the Calendar Import section. `ics-parse` is a pure
// format reader with no opinion about journals; `ics-import` is the use-case.
export { parseIcsEvents, parseIcsDateTime, type IcsDateTime } from "./ics-parse";
// Google's secret iCal address, pasted per fetch and never stored.
export {
  CALENDAR_FEED_MAX_BYTES,
  CalendarFeedError,
  CalendarFeedTooLargeError,
  calendarFeedUrlSchema,
  fetchCalendarFeed,
  parseCalendarFeedUrl,
} from "./ics-feed";
export type { CalendarFeedClient, CalendarFeedResponse } from "./ports";
export {
  ICS_SOURCE,
  emptyIcsFilter,
  emptyIcsPresets,
  filterIcsEvents,
  icsEventToEntryInput,
  importIcsEvents,
  mergeRefreshedEntry,
  splitExternalContent,
  planIcsImport,
  readIcsFile,
} from "./ics-import";

// The calendar import's high-water mark, kept in sys_app_state (migration 0200).
export {
  ICS_FROM_DATE_OVERLAP_DAYS,
  ICS_LAST_EVENT_DATE_KEY,
  getIcsImportMark,
  latestImportedEventDate,
  recordIcsImportMark,
  suggestIcsFromDate,
} from "./ics-import-mark";

// Reviewing the dates an import would land on, before it writes — the
// `reviewBeforeCalendarImport` preference. See ./import-review.ts for why this
// is a separate question from the importer's own UID matching.
export {
  REVIEW_CONTENT_LIMIT,
  buildIcsImportReview,
  excerptContent,
  reviewIcsFile,
  applyIcsReviewDecision,
  applyIcsReviewDecisionToFile,
  icsReviewIndexesForDates,
} from "./import-review";
export { normalizeEntryTime } from "./time";

// Persons (migration 0189) — the people an entry is about, the per-entry links,
// and the Meta Data card's "Map existing tag → person" tool.
export {
  MAX_PERSON_HEADSHOT_BYTES,
  listPersons,
  createPerson,
  updatePerson,
  deletePerson,
  setPersonHeadshot,
  clearPersonHeadshot,
  getPersonHeadshot,
  listPersonsForEntry,
  setEntryPersons,
  previewPersonTagMapping,
  linkPersonToEntries,
  searchPersons,
  personInitials,
} from "./persons";
export type { PersonTagMappingPreview } from "./persons";
export { personAgesOnDate, formatPersonAge } from "./person-ages";
export type { PersonAgeOnDate } from "./person-ages";
export { savePersonSchema, defaultPersonDisplayName } from "./schema";
export type { SavePersonInput } from "./schema";
export type { JournalPersonRepository } from "./ports";
export type { JournalDraftRepository, StoredJournalDraft } from "./ports";
export type { JournalPerson, JournalPersonTagMatch, JournalPersonEntryLink } from "./types";

// Metadata backup and restore — the categories, tags, icons, templates, filters
// and preferences behind the Meta Data section's "Back up all meta data" button.
// Entries are not part of this; they have the CSV path above.
export {
  JOURNAL_METADATA_FORMAT,
  JOURNAL_METADATA_FORMAT_VERSION,
  journalMetadataBundleSchema,
  parseMetadataBundle,
  metadataExportFileName,
  buildMetadataBundle,
  serializeMetadataBundle,
  planMetadataImport,
  applyMetadataImport,
  metadataPreferenceEntries,
} from "./metadata-export";
export type {
  JournalMetadataBundle,
  JournalMetadataIcon,
  JournalMetadataTaxonomy,
  JournalMetadataAction,
  JournalMetadataPlan,
  JournalMetadataPlanRow,
  JournalMetadataRestoreSummary,
} from "./metadata-export";

// Duplicate finding for the Duplicate entries section. Pure functions over a list
// of entries — no repository, so the view can re-group a snapshot without a round trip.
export {
  DUPLICATE_EXCERPT_WORDS,
  countDuplicateEntries,
  excerptWords,
  findDuplicateGroups,
  toDuplicateRows,
} from "./duplicates";
export type { DuplicateGroup, DuplicateRow } from "./duplicates";

// Same-date grouping for the Review Data section. A different question from the
// duplicates above — date only, title ignored, untitled entries kept — plus the
// non-destructive merge draft the "Merge" bulk action seeds the entry form with.
export {
  SAME_DATE_EXCERPT_WORDS,
  countSameDateEntries,
  findSameDateGroups,
  lockEntries,
  mergeEntryDraft,
  splitMergeSources,
  toSameDateRows,
} from "./same-date";
export type {
  FindSameDateGroupsOptions,
  LockEntriesResult,
  MergedEntryDraft,
  SameDateEntry,
  SameDateGroup,
  SameDateRow,
} from "./same-date";

// "What else did I write on this month and day, in any year?" — the Calendar's
// per-cell Today in history button. Deliberately NOT the same question as
// `listTodayInHistory` above, which the home screen's card asks: this one keeps
// log entries and keeps the reference year itself.
export {
  listEntriesOnMonthDay,
  listEntriesOnMonthDayKey,
  monthDayOf,
} from "./on-this-day";
export type { OnThisDayRow } from "./on-this-day";
export { ON_THIS_DAY_EXCERPT_WORDS } from "./on-this-day";

// The recycle bin behind the Duplicate entries screen's bulk delete (migration 0079).
export {
  countRecycledEntries,
  deleteRecycledEntriesForever,
  emptyRecycleBin,
  listRecycledEntries,
  recycleEntries,
  restoreRecycledEntries,
} from "./recycle";
export type { PurgeResult, RecycleResult, RestoreResult } from "./recycle";

// Bulk edit for a ticked selection on the Entries screen — the companion to the
// recycle bin above. That one is the selection delete, this one the selection
// change; they differ on locked entries and bulk-edit.ts explains why.
export {
  applyLocationChange,
  applyNameChange,
  bulkEditEntries,
  describeBulkEditResult,
} from "./bulk-edit";
export type { BulkEditResult } from "./bulk-edit";

// Bulk lock/unlock for that same selection. The third selection action, and the
// one that deliberately *does* write locked rows — see bulk-lock.ts.
export { bulkSetEntriesLocked, describeBulkLockResult } from "./bulk-lock";
export type { BulkLockResult } from "./bulk-lock";

// Bulk encrypt for that same selection — the fourth selection action, and the
// only one that cannot be undone. See bulk-encrypt.ts.
export { bulkEncryptEntries, describeBulkEncryptResult } from "./bulk-encrypt";
export type { BulkEncryptResult } from "./bulk-encrypt";
export type {
  BulkEntryEditData,
  BulkEntryEditInput,
  BulkEntryEditOptions,
  BulkEntryEditOptionsInput,
  BulkNameChangeData,
  BulkNameChangeInput,
  BulkNameMode,
} from "./schema";
export { bulkEntryEditOptionsSchema, bulkEntryEditSchema, entryIdsSchema } from "./schema";
export type {
  BulkEncryptOutcome,
  BulkEncryptRequest,
  BulkEntryEditOutcome,
  BulkEntryLockOutcome,
} from "./ports";

// The crypto behind per-entry encryption. `WrongPasswordError` is exported so an
// action can tell "that password is wrong" from a genuine failure and show the
// reader the right message; the encrypt/decrypt primitives are exported for the
// CLI, which drives the same use-cases as the web app.
//
// The implementation now lives in `@/lib/shared/encryption` — it was promoted out
// of this module when Clips needed the same sealing, and the move dropped the
// "entry" vocabulary from three of the names. They are re-exported here under
// their original names because ~8 journal screens import them from this barrel,
// and renaming across those files would be churn with no reader-visible payoff.
// New callers outside the Journal should import from `@/lib/shared/encryption`.
export {
  ENCRYPTED_TITLE_PLACEHOLDER,
  MalformedCipherTextError,
  WrongPasswordError,
  decryptText as decryptEntryText,
  displayTitle as displayEntryTitle,
  encryptText as encryptEntryText,
  isEncryptedBlob,
} from "@/lib/shared/encryption";

// The Journal home screen's per-reader card layout (Configuration -> Home screen layout).
export {
  JOURNAL_HOME_WIDGETS_KEY,
  JOURNAL_HOME_WIDGET_IDS,
  JOURNAL_HOME_WIDGET_INFO,
  journalHomeWidgetsSchema,
  defaultJournalHomeWidgets,
  resolveJournalHomeWidgets,
  journalHomeWidgetsToValue,
  moveJournalHomeWidget,
  reorderJournalHomeWidget,
  toggleJournalHomeWidget,
  visibleJournalHomeWidgets,
  getJournalHomeWidgets,
  saveJournalHomeWidgets,
} from "./home-widgets";
export type { JournalHomeWidgetId, JournalHomeWidgetPreference } from "./home-widgets";

// What the phone entry form's Details chips say about a filled field.
export {
  summarizeCount,
  summarizeLocations,
  summarizeNames,
  summarizeWeather,
  type EntryDetailSummary,
} from "./entry-summary";

// The Pinned Entries card's read.
// The New Entry form's unsaved draft, kept in the browser and on the server — see draft.ts.
export {
  JOURNAL_DRAFT_VERSION,
  MAX_JOURNAL_DRAFT_JSON_LENGTH,
  buildJournalDraft,
  discardJournalDraft,
  getJournalDraft,
  isJournalDraftEmpty,
  journalDraftPreview,
  journalDraftSchema,
  journalDraftStorageKey,
  parseJournalDraft,
  pickNewerJournalDraft,
  saveJournalDraft,
  type JournalDraft,
  type JournalDraftFields,
  type JournalDraftLocation,
} from "./draft";
export { describeJournalGlance, getJournalGlance, type JournalGlance } from "./glance";
export { PINNED_ENTRY_LIMIT, listPinnedEntries } from "./pinned-entries";
export {
  RECENTLY_EDITED_ENTRY_LIMIT,
  listRecentlyEditedEntries,
} from "./recently-edited";
export {
  JOURNAL_STATS_TABS,
  JOURNAL_STATS_TAXONOMY_LIMIT,
  JOURNAL_STATS_TOP_TAGS_LIMIT,
  journalStatsTabSchema,
  loadJournalStatsTab,
  type JournalStatsTab,
  type JournalStatsTabData,
  type JournalStatsOptions,
} from "./stats-tabs";
