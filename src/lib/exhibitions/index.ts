// The public surface of the exhibitions module. Import from here, never from a file
// inside it, with one exception: the walk-through (a client component) imports
// `@/lib/exhibitions/layout` directly, because this file also exports the use-cases,
// which reach `journal-photos` and through it `node:fs`. `layout.ts` imports nothing
// but this module's types, so it is safe in the browser. Same arrangement as
// `@/lib/code-test/vr-video` for the VR player.
//
// Exhibitions are walk-through 3D galleries: named sets of rooms joined by doorways,
// each room hanging photographs from anywhere in the archive. Paths only, like Albums.
// See migrations/0223_create_exhibitions.md.
export type {
  CarpetColor,
  CarpetPattern,
  Exhibition,
  ExhibitionLayout,
  ExhibitionRoom,
  ExhibitionSummary,
  ExhibitionWithRooms,
  FloorKind,
  FloorPoint,
  FrameStyleName,
  Furnishing,
  FurnishingKind,
  LibraryPictureKind,
  PicturePlacement,
  PlacedRoom,
  RoomLayout,
  RoomPicture,
  RoomSettings,
  RoomSize,
  RoomWithPictures,
  Wall,
  WallMode,
  WallSlot,
  WallTexture,
} from "./types";
export {
  CARPET_COLORS,
  CARPET_PATTERNS,
  DEFAULT_ROOM_SETTINGS,
  FLOOR_KINDS,
  FRAME_STYLE_NAMES,
  ROOM_SIZES,
  WALL_MODES,
  WALL_TEXTURES,
  WALLS,
} from "./types";
export type { ExhibitionRepository } from "./ports";
export {
  exhibitionCreateSchema,
  exhibitionIdSchema,
  exhibitionUpdateSchema,
  MAX_EXHIBITION_ROOMS,
  MAX_ROOM_PICTURES,
  picturePinSchema,
  roomSettingsPatchSchema,
  wallSchema,
  type RoomSettingsPatch,
} from "./schema";
export { SqliteExhibitionRepository } from "./repository";
export {
  constrainMove,
  furnishRoom,
  isWalkable,
  layoutExhibition,
  layoutRoom,
  minSlotsFor,
  mixedFrameFor,
  planWalk,
  roomIndexAt,
  startPoint,
} from "./layout";
export {
  addAlbumToRoom,
  addFolderToRoom,
  addPicturesToRoom,
  addRoom,
  applyDefaultsToAllRooms,
  createExhibition,
  deleteExhibition,
  deleteRoom,
  FIRST_ROOM_NAME,
  getExhibition,
  getExhibitionPlan,
  listExhibitions,
  pinPicture,
  removePicturesFromRoom,
  renameRoom,
  reorderRoomPictures,
  reorderRooms,
  setPictureFrame,
  setPictureNote,
  unpinPicture,
  updateExhibition,
  updateExhibitionDefaults,
  updateRoomSettings,
  type AddPicturesOutcome,
  type ExhibitionResult,
  type TextureLookup,
} from "./exhibitions";
