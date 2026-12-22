// Reading an input file's name: `NSIS-0449 (some note).mp4` -> ID `NSIS-0449`, note
// `some note`. And planning a folder of them: which are processed, which skipped.
//
// The ID is the Video Library's own guess (`guessVideoCodeFromFileName`), so a folder
// built here files under the same ID the Video Library would have given the file. The
// full Javinizer filename matcher isn't needed for names that start with a clean ID
// (Min, 2026-12-22); FC2, the uncensored date formats and T28 are not recognised.

import { VIDEO_PERSONAL_NOTE_MAX, guessDescriptionFromFileName, guessVideoCodeFromFileName } from "@/lib/video-library";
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
      if (videoCode === "") return { fileName, videoCode, personalNote, skipReason: "no video ID in the file name" };
      const first = firstByCode.get(videoCode);
      if (first !== undefined) {
        return { fileName, videoCode, personalNote, skipReason: `same video ID (${videoCode}) as ${first}` };
      }
      firstByCode.set(videoCode, fileName);
      return { fileName, videoCode, personalNote };
    });
}
