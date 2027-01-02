// Video Library → Library View (2026-12-30): the library as three rooms of bookcases.
//
//   1. Performers: one card per performer a live video names (favourites first, then A–Z)
//   2. Category:   one card per category a live video is filed under (A–Z)
//   3. Video ID:   one card per code prefix (`NISS-012` -> `NISS`), A–Z, `MISC` last for
//                  videos with no code or no clear prefix (the folder rule's word)
//
// Each card opens a "book" of its videos. This file decides what is on the shelves, in
// what order, which videos each book holds, and what each bookcase's range label says.
// Where the stacks and furniture stand, and how a visitor walks among them, is
// `./library-floor-plan` (stacks in aisles, Min 2026-12-30).
//
// Pure functions over plain data, and only pure leaves imported, so the client walk-
// through may import this file directly (not through the barrel — see `index.ts`).

import { planLibraryRooms, type LibraryFloorPlan, type LibraryRoomSize } from "./library-floor-plan";
import { MISC_FOLDER, videoCodePrefix } from "./library-layout";
import type { Video, VideoActor, VideoTaxonomyItem } from "./types";

export type LibraryRoomKind = "performers" | "categories" | "codes";

/** The rooms in walking order, with the name lettered over each doorway. */
export const LIBRARY_ROOMS: readonly { kind: LibraryRoomKind; name: string }[] = [
  { kind: "performers", name: "Performers" },
  { kind: "categories", name: "Category" },
  { kind: "codes", name: "Video ID" },
];

/** Shelves per bookcase, and cards standing on each shelf. */
export const BOOKCASE_SHELVES = 4;
export const BOOKCASE_COLUMNS = 4;
export const CARDS_PER_BOOKCASE = BOOKCASE_SHELVES * BOOKCASE_COLUMNS;

/**
 * The names on a range label, as a library labels its shelves: the first and last card
 * it holds, in full (Min, 2026-12-30). `first === last` when it holds one card.
 */
export interface ShelfRange {
  first: string;
  last: string;
}

/** What a card shows, besides its name. The view turns each into a URL. */
export type LibraryCardPicture =
  | { kind: "headshot"; performer: VideoActor }
  | { kind: "icon"; category: VideoTaxonomyItem }
  | { kind: "cover"; videoId: number; updatedAt: string }
  | { kind: "none" };

/** One card on a shelf. */
export interface LibraryShelfItem {
  /** The performer's name, the category's name or the prefix: unique in its room. */
  key: string;
  label: string;
  /** The book's videos, in reading order (see `compareForBook`). Never empty. */
  videoIds: number[];
  picture: LibraryCardPicture;
  /** A favourite performer (migration 0209). Always false in the other rooms. */
  isFavorite: boolean;
}

export interface LibraryRoom {
  kind: LibraryRoomKind;
  name: string;
  items: LibraryShelfItem[];
  /** Each bookcase face's label, by `faceIndex`; `undefined` for a face standing empty. */
  faceRanges: (ShelfRange | undefined)[];
  /** Each stack's end-panel label (its first face to its last), by stack; `undefined` when empty. */
  stackRanges: (ShelfRange | undefined)[];
}

export interface LibraryView {
  rooms: LibraryRoom[];
  /** Where every stack and piece of furniture stands, rooms in `LIBRARY_ROOMS` order. */
  plan: LibraryFloorPlan;
}

/** The range label over a run of cards; `undefined` for none. */
export function shelfRange(items: readonly LibraryShelfItem[]): ShelfRange | undefined {
  if (items.length === 0) return undefined;
  return { first: items[0].label, last: items[items.length - 1].label };
}

/** A range label as one line: "Wakaba Onoue – Wakui Yuki", or the one name. */
export function shelfRangeText(range: ShelfRange): string {
  return range.first === range.last ? range.first : `${range.first} – ${range.last}`;
}

const byName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true });

/**
 * A book's order: by code with its numbers read as numbers (`NISS-2` before `NISS-10`),
 * then videos without a code by title.
 */
export function compareForBook(a: Video, b: Video): number {
  if (a.videoCode !== "" && b.videoCode === "") return -1;
  if (a.videoCode === "" && b.videoCode !== "") return 1;
  return byName(a.videoCode, b.videoCode) || byName(a.title, b.title) || a.id - b.id;
}

/** The code-room shelf a video belongs on: its prefix, or `MISC`. */
export function libraryCodeShelf(videoCode: string): string {
  return videoCodePrefix(videoCode) ?? MISC_FOLDER;
}

/** Groups videos under every key `keysOf` gives, each group in book order. */
function groupVideos(videos: readonly Video[], keysOf: (video: Video) => readonly string[]): Map<string, Video[]> {
  const groups = new Map<string, Video[]>();
  for (const video of videos) {
    // A key named twice on one video (a typo'd duplicate actor) still files it once.
    for (const key of new Set(keysOf(video).map((raw) => raw.trim()).filter((key) => key !== ""))) {
      const group = groups.get(key);
      if (group) group.push(video);
      else groups.set(key, [video]);
    }
  }
  for (const group of groups.values()) group.sort(compareForBook);
  return groups;
}

/** The first video in the book with a thumbnail, as a cover picture; `none` without one. */
function coverOf(videos: readonly Video[]): LibraryCardPicture {
  const video = videos.find((entry) => entry.hasThumbnail);
  return video ? { kind: "cover", videoId: video.id, updatedAt: video.updatedAt } : { kind: "none" };
}

function performerItems(videos: readonly Video[], performers: readonly VideoActor[]): LibraryShelfItem[] {
  const profiles = new Map(performers.map((performer) => [performer.name.toLowerCase(), performer]));
  const items = [...groupVideos(videos, (video) => video.actors)].map(([name, group]): LibraryShelfItem => {
    const profile = profiles.get(name.toLowerCase());
    return {
      key: name,
      label: name,
      videoIds: group.map((video) => video.id),
      picture: profile?.hasHeadshot ? { kind: "headshot", performer: profile } : coverOf(group),
      isFavorite: profile?.isFavorite ?? false,
    };
  });
  // Favourites first (Min, 2026-12-30), so they fill the first bookcase by the door.
  return items.sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite) || byName(a.label, b.label));
}

function categoryItems(videos: readonly Video[], categories: readonly VideoTaxonomyItem[]): LibraryShelfItem[] {
  const known = new Map(categories.map((category) => [category.name.toLowerCase(), category]));
  return [...groupVideos(videos, (video) => video.categories)]
    .map(([name, group]): LibraryShelfItem => {
      const category = known.get(name.toLowerCase());
      return {
        key: name,
        label: name,
        videoIds: group.map((video) => video.id),
        picture: category?.hasIcon ? { kind: "icon", category } : coverOf(group),
        isFavorite: false,
      };
    })
    .sort((a, b) => byName(a.label, b.label));
}

function codeItems(videos: readonly Video[]): LibraryShelfItem[] {
  return [...groupVideos(videos, (video) => [libraryCodeShelf(video.videoCode)])]
    .map(([prefix, group]): LibraryShelfItem => ({
      key: prefix,
      label: prefix,
      videoIds: group.map((video) => video.id),
      picture: coverOf(group),
      isFavorite: false,
    }))
    .sort((a, b) => Number(a.key === MISC_FOLDER) - Number(b.key === MISC_FOLDER) || byName(a.label, b.label));
}

/** How many bookcases a room of `itemCount` cards needs. */
export function bookcaseCount(itemCount: number): number {
  return Math.ceil(itemCount / CARDS_PER_BOOKCASE);
}

/** The cards on one bookcase face (`faceIndex` in reading order), shelf by shelf from the top. */
export function bookcaseItems(room: Pick<LibraryRoom, "items">, faceIndex: number): LibraryShelfItem[] {
  const start = faceIndex * CARDS_PER_BOOKCASE;
  return room.items.slice(start, start + CARDS_PER_BOOKCASE);
}

/**
 * The three rooms and their floor plan.
 *
 * Every live video given is shelved: once per performer and per category it names (so
 * a video can be in several books of one room), and once in the Video ID room. A
 * performer no video names gets no card. A room with nothing to shelve is still built,
 * empty, so the walk always runs Performers → Category → Video ID.
 */
export function buildLibraryView(
  videos: readonly Video[],
  performers: readonly VideoActor[],
  categories: readonly VideoTaxonomyItem[],
  /** Each room's Library settings that change its layout (0225); a room left out is medium, fully furnished. */
  roomShapes: Partial<Record<LibraryRoomKind, { size: LibraryRoomSize; showFurniture: boolean; showPlants: boolean; showProjector?: boolean }>> = {},
): LibraryView {
  const itemsFor: Record<LibraryRoomKind, LibraryShelfItem[]> = {
    performers: performerItems(videos, performers),
    categories: categoryItems(videos, categories),
    codes: codeItems(videos),
  };
  const plan = planLibraryRooms(
    LIBRARY_ROOMS.map(({ kind, name }) => ({
      name,
      faceCount: bookcaseCount(itemsFor[kind].length),
      size: roomShapes[kind]?.size,
      showFurniture: roomShapes[kind]?.showFurniture,
      showPlants: roomShapes[kind]?.showPlants,
      showProjector: roomShapes[kind]?.showProjector,
    })),
  );

  const rooms = LIBRARY_ROOMS.map(({ kind, name }, roomIndex): LibraryRoom => {
    const items = itemsFor[kind];
    const placed = plan.rooms[roomIndex];
    const faceRanges = placed.faces.map((face) => shelfRange(bookcaseItems({ items }, face.faceIndex)));
    const stackRanges = placed.stacks.map((stack) =>
      shelfRange(stack.faceIndices.flatMap((faceIndex) => bookcaseItems({ items }, faceIndex))),
    );
    return { kind, name, items, faceRanges, stackRanges };
  });

  return { rooms, plan };
}
