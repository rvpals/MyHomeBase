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
  Exhibition,
  ExhibitionLayout,
  ExhibitionRoom,
  ExhibitionSummary,
  ExhibitionWithRooms,
  FloorPoint,
  PicturePlacement,
  PlacedRoom,
  RoomLayout,
  RoomPicture,
  RoomWithPictures,
  Wall,
  WallSlot,
} from "./types";
export { WALLS } from "./types";
export type { ExhibitionRepository } from "./ports";
export {
  exhibitionCreateSchema,
  exhibitionIdSchema,
  exhibitionUpdateSchema,
  MAX_EXHIBITION_ROOMS,
  MAX_ROOM_PICTURES,
  picturePinSchema,
  wallSchema,
} from "./schema";
export { SqliteExhibitionRepository } from "./repository";
export {
  constrainMove,
  isWalkable,
  layoutExhibition,
  layoutRoom,
  planWalk,
  roomIndexAt,
  startPoint,
} from "./layout";
export {
  addAlbumToRoom,
  addFolderToRoom,
  addPicturesToRoom,
  addRoom,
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
  setPictureNote,
  unpinPicture,
  updateExhibition,
  type AddPicturesOutcome,
  type ExhibitionResult,
} from "./exhibitions";
