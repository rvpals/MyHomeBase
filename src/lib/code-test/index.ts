// The public surface of the code-test module: experiments run from Administration ->
// Code Tester. Import from here, never from a file inside it.
//
// Each experiment is one use-case that returns a plain-text report, and never throws --
// "it failed, here is why" is a result. `runServerResizeSuite` runs all of them over one
// folder and is what the screen calls; the individual ones are exported for tests and for
// a future card that wants just one.
export type {
  CodeTestDeps,
  ImageLibInfo,
  ImageLibProbe,
  ImageMetadata,
  TimedPhotoReader,
} from "./ports";
export {
  dependencyCheckSchema,
  r18CheckSchema,
  serverResizeTestSchema,
  type DependencyCheckInput,
  type R18CheckInput,
  type ServerResizeTestInput,
} from "./schema";
export {
  R18_DNS_TIMEOUT_MS,
  R18_HTTP_TIMEOUT_MS,
  R18_TCP_TIMEOUT_MS,
  createR18Probe,
  defaultCheckSources,
  runR18Check,
  type CheckSource,
  type R18CheckDeps,
  type R18HttpReply,
  type R18Network,
} from "./r18-check";
export {
  CHECK_SOURCE_IDS,
  CHECK_SOURCE_INFO,
  type CheckSourceId,
  DEFAULT_R18_CHECK_VIDEO_ID,
  REPLY_KIND_LABELS,
  bodySnippet,
  classifyReplyBody,
  diagnoseR18,
  isTimeoutError,
  tellingHeaders,
  type R18Observations,
  type R18Verdict,
  type ReplyKind,
} from "./r18-diagnosis";
export { NodeR18Network } from "./r18-network";
export {
  DEPENDENCY_IDS,
  R18_CHECK_ID,
  DEPENDENCY_LOG_SOURCE,
  DEPENDENCY_STATUS_ORDER,
  describeError,
  describeErrorFully,
  formatDependencyReport,
  formatMs,
  listDependencyChecks,
  runDependencyChecks,
  runDependencyProbe,
  worstStatus,
  type DependencyCheckDeps,
  type DependencyCheckLog,
  type DependencyCheckResult,
  type DependencyCheckSummary,
  type DependencyFact,
  type DependencyId,
  type DiagnosticCheckId,
  type DependencyProbe,
  type DependencyRecorder,
  type DependencyReport,
  type DependencyStatus,
  type DependencyStep,
  type RuntimeInfo,
} from "./dependency-checks";
export { createDependencyProbes, describeRuntime } from "./dependency-probes";
export {
  MAX_SCAN,
  pickTestPhotos,
  samplePhotos,
  type PickedPhotos,
  type ScannedPhoto,
} from "./pick-test-photos";
export {
  RESIZE_LONG_EDGES,
  testServerResizeImage,
  type ServerResizeTestDeps,
} from "./test-server-resize-image";
export {
  CONCURRENCY_LONG_EDGE,
  CONCURRENCY_WIDTHS,
  testResizeConcurrency,
} from "./test-resize-concurrency";
export { testThumbnailPaths } from "./test-thumbnail-paths";
export { CONCURRENCY_BATCH, runServerResizeSuite } from "./run-server-resize-suite";
export { SharpImageLibProbe, createTimedPhotoReader } from "./image-lib-probe";
export { vrVideoPathSchema } from "./schema";
export {
  MAX_MOOV_BYTES,
  inspectMp4,
  type ByteReader,
  type Mp4Facts,
  type Mp4Truncation,
  type Mp4VideoTrack,
  type StereoLayout,
} from "@/lib/video/mp4-inspect";
export {
  VR_VIDEO_NOT_CONFIGURED,
  browseVrVideoFolder,
  describeMp4Facts,
  describeTruncation,
  formatFromMetadata,
  formatVrVideoReport,
  inspectVrVideo,
  judgeVrPlayback,
  toVrRelativePath,
  toVrScreenPath,
  type VrBrowserCapabilities,
  type VrCheck,
  type VrCheckStatus,
  type VrVideoFile,
  type VrVideoFileStore,
  type VrVideoFolderListing,
  type VrVideoReportInput,
  type VrVideoResult,
} from "./vr-video";
export { NodeVrVideoFileStore } from "./vr-video-store";
export {
  VR_VIDEO_ROOT_DESCRIPTION,
  VR_VIDEO_ROOT_SETTING_KEY,
  resolveVrVideoRoot,
  saveVrVideoRoot,
  vrVideoRootSchema,
  vrVideoStoreFrom,
  type SaveVrVideoRootResult,
  type VrVideoRootDeps,
} from "./vr-video-settings";
