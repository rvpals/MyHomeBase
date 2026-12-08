// The public surface of the video module: playing video files (flat or VR) from the server,
// for any screen. The `VideoPlayer` component is its presentation; the stream route
// (`/api/video/stream`) its one endpoint. Import from here, except from client code,
// which imports the pure leaf it needs (`./formats`, `./stream`) directly.
export {
  DEFAULT_VR_VIDEO_FORMAT,
  FLAT_VIDEO_MODE,
  VIDEO_MODES,
  VR_VIDEO_FORMATS,
  guessVrFormatFromName,
  isMp4FileName,
  isVideoFileName,
  isPlayableVideoFileName,
  UNPLAYABLE_VIDEO_NOTE,
  videoContainerOf,
  videoExtensionOf,
  VIDEO_CONTAINERS,
  VIDEO_EXTENSIONS_TEXT,
  VIDEO_FILE_ACCEPT,
  type VideoContainer,
  isVrMode,
  videoModeLabel,
  vrVideoFormatOf,
  type VrStereoLayout,
  type VrVideoFormat,
  type VrVideoFormatId,
  type VideoModeId,
} from "./formats";
export {
  joinVideoPath,
  locateVideo,
  resolveVideoRoots,
  VIDEO_LIBRARY_ACCESS_SLUG,
  type VideoLibraryFolders,
  type VideoRoot,
  type VideoRootAccess,
} from "./roots";
export {
  resolveVideoStream,
  videoStreamUrl,
  type VideoFileStore,
  type VideoStream,
} from "./stream";
export { videoFileSchema } from "./schema";
export {
  inspectMp4,
  type ByteReader,
  type Mp4Facts,
  type Mp4Truncation,
  type Mp4VideoTrack,
  type StereoLayout,
} from "./mp4-inspect";
export { inspectMatroska, type MatroskaFacts } from "./mkv-inspect";
export { inspectAvi, type AviFacts } from "./avi-inspect";
