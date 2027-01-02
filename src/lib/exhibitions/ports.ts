import type {
  Exhibition,
  ExhibitionRoom,
  ExhibitionSharing,
  ExhibitionSummary,
  FrameStyleName,
  RoomPicture,
  RoomSettings,
  Wall,
} from "./types";

/**
 * Storage for exhibitions, their rooms and the pictures hung in them.
 *
 * Every row is keyed by a surrogate id: names are the reader's to change, and the same
 * photo may hang in many rooms, so a picture is addressed by its own id, not its path.
 */
export interface ExhibitionRepository {
  /** Every exhibition with counts and a cover, newest first. */
  listSummaries(): ExhibitionSummary[];
  get(id: number): Exhibition | undefined;
  /** The exhibition whose link carries this token, whatever its mode. */
  getByShareToken(token: string): Exhibition | undefined;
  /** Writes the mode, token and password together. */
  setSharing(id: number, sharing: ExhibitionSharing): void;
  /** Case-insensitive; `exceptId` lets a rename keep its own name. */
  nameExists(name: string, exceptId?: number): boolean;
  create(name: string, description: string): Exhibition;
  update(id: number, name: string, description: string): void;
  /** Deletes the exhibition with all its rooms and pictures. Never touches a file. */
  remove(id: number): void;

  /** The exhibition's rooms in order. */
  listRooms(exhibitionId: number): ExhibitionRoom[];
  getRoom(roomId: number): ExhibitionRoom | undefined;
  /** Case-insensitive, within one exhibition. */
  roomNameExists(exhibitionId: number, name: string, exceptRoomId?: number): boolean;
  /** Appends a room after the exhibition's last one, dressed with `settings`. */
  createRoom(exhibitionId: number, name: string, settings: RoomSettings): ExhibitionRoom;
  setRoomSettings(roomId: number, settings: RoomSettings): void;
  /** The settings new rooms copy. Existing rooms are not touched. */
  setDefaults(exhibitionId: number, settings: RoomSettings): void;
  /** Copies the exhibition's defaults onto every one of its rooms; returns how many. */
  applyDefaultsToRooms(exhibitionId: number): number;
  /** `""` returns the picture to the automatic mix. */
  setFrameStyle(pictureId: number, frameStyle: FrameStyleName | ""): void;
  renameRoom(roomId: number, name: string): void;
  /** Deletes the room and its pictures. */
  removeRoom(roomId: number): void;
  /** Renumbers the rooms from 0 in exactly this order. */
  setRoomOrder(exhibitionId: number, roomIds: number[]): void;

  /** The room's pictures in order. */
  listPictures(roomId: number): RoomPicture[];
  getPicture(pictureId: number): RoomPicture | undefined;
  /** Appends paths after the room's last picture, skipping any already there; returns how many went in. */
  addPictures(roomId: number, relativePaths: string[]): number;
  /** Removes these pictures from the room; returns how many went. */
  removePictures(roomId: number, pictureIds: number[]): number;
  /** Renumbers the room's pictures from 0 in exactly this order. */
  setPictureOrder(roomId: number, pictureIds: number[]): void;
  setNote(pictureId: number, note: string): void;
  /**
   * Writes several pins in one transaction: `wall` `""` unpins. One call because a swap
   * moves two pictures, and half a swap would leave both on one position.
   */
  setPins(pins: { pictureId: number; wall: Wall | ""; slot: number }[]): void;
}
