// The front door. Everything outside src/lib/music imports from here and nowhere
// else, so the internals stay rearrangeable.

export {
  LIBRARY_COLUMNS,
  LIBRARY_VIEWS,
  LIBRARY_VIEW_ICONS,
  LIBRARY_VIEW_INFO,
  isLibraryView,
  labelForEmptyGroup,
  parseLibraryColumns,
  type LibraryColumnCount,
  type LibraryFolder,
  type LibraryFolderNode,
  type LibraryGroup,
  type LibraryView,
  type Playlist,
  type PlaylistEntry,
} from "./browse";

export {
  DEFAULT_SCAN_EXTENSIONS,
  MUSIC_EXTENSIONS,
  MUSIC_FORMATS,
  STREAMABLE_EXTENSIONS,
  extensionOf,
  formatOf,
  isMusicExtension,
  type MusicExtension,
  type MusicFormat,
} from "./formats";

export {
  isScanRunStale,
  scanProgressPercent,
  type Album,
  type AlbumCover,
  type FolderNode,
  type ScanRun,
  type ScanRunProgress,
  type ScanStatus,
  type Track,
  type TrackFileFacts,
  type TrackSearchQuery,
  type TrackUpsert,
} from "./types";

export {
  cleanSearchTerm,
  deriveLyricsQuery,
  googleLyricsSearchUrl,
  isDurationMatch,
  shouldRefetchLyrics,
  shouldSendDuration,
  type LyricsQuery,
  type LyricsStatus,
  type TrackLyrics,
} from "./lyrics";

export {
  deriveStoryQuery,
  slugifySongfacts,
  songfactsCandidates,
  songfactsSearchUrl,
  songfactsUrl,
  type SongStory,
  type StoryQuery,
  type StoryStatus,
} from "./story";

export { parseSongfacts, parseSongfactsSubject } from "./songfacts-parse";

export {
  MUSIC_SETTING_KEYS,
  musicSettingsToEntries,
  resolveMusicSettings,
  type MusicSettings,
} from "./settings";

export {
  DEFAULT_VISUALIZER_MODE,
  isVisualizerMode,
  VISUALIZER_MODES,
  FULLSCREEN_ONLY_MODES,
  INLINE_FALLBACK_MODE,
  isInlineMode,
  inlineModeFor,
  spectrumKindFor,
  BAR_STYLES,
  type BarStyle,
  energyBand,
  galaxyParticles,
  galaxyPosition,
  type GalaxyParticle,
  spectrumBars,
  waveformPoints,
  type VisualizerMode,
} from "./spectrum";

export {
  clampTimerSeconds,
  describeCountdown,
  formatCountdown,
  hasExpired,
  hoursMinutesToSeconds,
  MAX_SLEEP_TIMER_SECONDS,
  MIN_SLEEP_TIMER_SECONDS,
  remainingSeconds,
  SLEEP_TIMER_PRESETS,
  type SleepTimerPreset,
} from "./sleep-timer";

export {
  isSafeRelativePath,
  normaliseRelativePath,
  parentFolderOf,
  resolveTrackPath,
  toRelativePath,
} from "./paths";

export {
  contentRangeHeader,
  parseRangeHeader,
  unsatisfiableContentRangeHeader,
  type ByteRange,
  type RangeParseResult,
} from "./range";

export {
  addToPlaylistSchema,
  browsePageSchema,
  enqueueSchema,
  libraryViewSchema,
  playlistIdSchema,
  playlistWriteSchema,
  queueEntryIdSchema,
  reorderPlaylistSchema,
  reorderQueueSchema,
  repeatModeSchema,
  setQueueSchema,
  type AddToPlaylistInput,
  type BrowsePageInput,
  type EnqueueInput,
  type PlaylistWriteInput,
  type ReorderPlaylistInput,
  type ReorderQueueInput,
  type SetQueueInput,
} from "./schema";

export {
  fetchLyricsSchema,
  fetchStorySchema,
  fetchVideoSchema,
  musicExtensionSchema,
  musicFolderSchema,
  musicSettingsSchema,
  startScanSchema,
  trackIdSchema,
  trackSearchSchema,
  type FetchLyricsInput,
  type FetchStoryInput,
  type FetchVideoInput,
  type MusicSettingsInput,
  type StartScanInput,
  type TrackSearchInput,
} from "./schema";

export type {
  AudioMetadataReader,
  LyricsClient,
  LyricsLookupResult,
  MusicFileStore,
  MusicRepository,
  StoryClient,
  TrackTags,
} from "./ports";

export {
  normaliseEmbeddedLyrics,
  pickEmbeddedLyrics,
  type EmbeddedLyricsTag,
} from "./embedded-lyrics";

export { isRetryable, type TrackVideo } from "./video";

export {
  fetchTrackLyrics,
  getCachedLyrics,
  type FetchLyricsDependencies,
  type FetchLyricsOutcome,
} from "./lyrics-use-cases";

export {
  fetchTrackStory,
  type FetchStoryDependencies,
  type FetchStoryOutcome,
} from "./story-use-cases";

export {
  fetchTrackVideo,
  readCachedVideo,
  type FetchVideoDependencies,
  type FetchVideoOutcome,
} from "./video-use-cases";

export {
  REPEAT_MODES,
  REPEAT_MODE_INFO,
  afterRemoving,
  currentIndex,
  currentItem,
  isRepeatMode,
  nextEntryId,
  previousEntryId,
  queueDurationSeconds,
  remainingDurationSeconds,
  shuffledEntryIds,
  type PlayQueue,
  type QueueEntry,
  type QueueItem,
  type QueueState,
  type RepeatMode,
} from "./queue";

export {
  advanceQueue,
  clearQueue,
  closeQueue,
  enqueueTracks,
  getPlayQueue,
  playQueueEntry,
  removeQueueEntry,
  reorderQueue,
  rewindQueue,
  setQueue,
  setRepeatMode,
  shuffleQueue,
  type QueueDependencies,
} from "./queue-use-cases";

export {
  getTrackForStreaming,
  listMusicFolders,
  listTopPlayedTracks,
  openTrackRange,
  searchLibraryTracks,
  type StreamableTrack,
} from "./music";

export { movePlaylistEntry } from "./move-playlist-entry";

export {
  refreshAlbumCounts,
  scanLibrary,
  type ScanDependencies,
  type ScanOptions,
  type ScanSummary,
} from "./scan";

// Server-only adapters are NOT re-exported here.
//
// This barrel is imported by client components for types and constants (the format
// table, the section metadata), and `file-store.ts` / `metadata-reader.ts` /
// `repository.ts` pull in `node:fs`, `better-sqlite3` and `music-metadata`. Re-exporting
// them puts those in the browser bundle's module graph, and Turbopack fails the build on
// a `node:` builtin it cannot polyfill -- which is exactly how this was found.
//
// Import them from their own paths instead. `wiring.ts` is the only place that should:
//
//   import { NodeMusicFileStore } from "@/lib/music/file-store";
//   import { MusicMetadataReader } from "@/lib/music/metadata-reader";
//   import { SqliteMusicRepository } from "@/lib/music/repository";
//   import { LrclibLyricsClient } from "@/lib/music/lrclib-client";
//   import { SongfactsStoryClient } from "@/lib/music/songfacts-client";
export { describeMusicGlance, getMusicGlance, type MusicGlance } from "./glance";
