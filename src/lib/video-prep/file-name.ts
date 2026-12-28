// Reading an input file's name: `NSIS-0449 (some note).mp4` -> ID `NSIS-0449`, note
// `some note`. And planning a folder of them: which are processed, which skipped.
//
// VR mode (Min, 2026-12-27): each SUB-FOLDER of the input is one video. Its name gives
// the ID and the note the same way (`DEVR-066 (some note)`), and every `.mp4` in it is a
// part, in natural name order (part2 before part10).
//
// The ID is the Video Library's own guess (`guessVideoCodeFromFileName`), so a folder
// built here files under the same ID the Video Library would have given the file. The
// full Javinizer filename matcher isn't needed for names that start with a clean ID
// (Min, 2026-12-22); FC2, the uncensored date formats and T28 are not recognised.

import {
  VIDEO_MAX_PARTS,
  VIDEO_PERSONAL_NOTE_MAX,
  guessDescriptionFromFileName,
  guessVideoCodeFromFileName,
} from "@/lib/video-library";
import type { VideoPrepItem } from "./types";

/** Only these are input files. Case-insensitive. */
export const INPUT_EXTENSION = /\.mp4$/i;

/** Whether a name is an input file: an `.mp4` that is not hidden (`._x.mp4` from a Mac). */
export function isInputFileName(name: string): boolean {
  return INPUT_EXTENSION.test(name) && !name.startsWith(".");
}

/** The video ID and the note a file name carries. Either may be `""`. */
export function parsePrepFileName(fileName: string): { videoCode: string; personalNote: string } {
  return {
    videoCode: guessVideoCodeFromFileName(fileName),
    personalNote: guessDescriptionFromFileName(fileName).slice(0, VIDEO_PERSONAL_NOTE_MAX),
  };
}

/**
 * The video ID and the note a FOLDER name carries (VR mode). A folder has no extension,
 * so a dot in its name (`DEVR-066 (v1.5)`) must not be read as one: the name is parsed
 * as if it were `<name>.folder`.
 */
export function parsePrepFolderName(folderName: string): { videoCode: string; personalNote: string } {
  return parsePrepFileName(`${folderName}.folder`);
}

/** Natural name order: `part2` before `part10`, case ignored. */
export function naturalCompare(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

/**
 * Every input file, A–Z, with the ones that can't be processed marked: no video ID in
 * the name, or the same ID as an earlier file (Min, 2026-12-22: the second is skipped,
 * never treated as a part).
 */
export function planPrepItems(fileNames: readonly string[]): VideoPrepItem[] {
  const firstByCode = new Map<string, string>();
  return [...fileNames]
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }))
    .map((fileName) => {
      const { videoCode, personalNote } = parsePrepFileName(fileName);
      const item = { fileName, files: [fileName], videoCode, personalNote };
      if (videoCode === "") return { ...item, skipReason: "no video ID in the file name" };
      const first = firstByCode.get(videoCode);
      if (first !== undefined) return { ...item, skipReason: `same video ID (${videoCode}) as ${first}` };
      firstByCode.set(videoCode, fileName);
      return item;
    });
}

/** One sub-folder of the input, with the names of the files directly in it. */
export interface InputFolder {
  name: string;
  fileNames: readonly string[];
}

/**
 * VR mode (Min, 2026-12-27): every input sub-folder as one video, A–Z by folder name.
 * Its parts are every `.mp4` in it, in natural order, keeping their own names. Marked
 * skipped: no video ID in the folder name, no `.mp4` in it, more parts than the Video
 * Library takes, or the same ID as an earlier folder.
 */
export function planVrItems(folders: readonly InputFolder[]): VideoPrepItem[] {
  const firstByCode = new Map<string, string>();
  return [...folders]
    .sort((a, b) => naturalCompare(a.name, b.name))
    .map((folder) => {
      const { videoCode, personalNote } = parsePrepFolderName(folder.name);
      const files = folder.fileNames.filter(isInputFileName).sort(naturalCompare);
      const item = { fileName: folder.name, folderName: folder.name, files, videoCode, personalNote };
      if (videoCode === "") return { ...item, skipReason: "no video ID in the folder name" };
      if (files.length === 0) return { ...item, skipReason: "there is no .mp4 in the folder" };
      if (files.length > VIDEO_MAX_PARTS) {
        return { ...item, skipReason: `it holds ${files.length} .mp4 files; the Video Library takes at most ${VIDEO_MAX_PARTS} parts` };
      }
      const first = firstByCode.get(videoCode);
      if (first !== undefined) return { ...item, skipReason: `same video ID (${videoCode}) as the folder ${first}` };
      firstByCode.set(videoCode, folder.name);
      return item;
    });
}
