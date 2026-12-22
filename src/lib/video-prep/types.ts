// Domain types for Tools → Video Library Preparation (Min, 2026-12-22).
//
// The tool takes a folder of `.mp4` files named `<VIDEO ID> (<note>).mp4`, looks each
// video up on r18.dev, and builds one folder per video in an output folder — shaped
// exactly like the metadata folders the Video Library's "Intake from a folder that
// contains meta data" reads:
//
//   <output>/NSIS-0449/
//     NSIS-0449.mp4      the video, copied and renamed
//     NSIS-0449.nfo      what r18.dev knows, plus <personal_note> = the note
//     fanart.jpg         the cover
//
// Pure: no React, no Next, no Node.

/** What a run is asked to do. Parsed by `videoPrepRunSchema`. */
export interface VideoPrepRunInput {
  /** Absolute folder holding the `.mp4` files. Only its top level is read. */
  inputPath: string;
  /** Absolute folder the per-video folders are created in. */
  outputPath: string;
  /** Delete each input file once its folder has been built completely. */
  cleanUpInput: boolean;
}

/** One input file, as the run plans it. */
export interface VideoPrepItem {
  fileName: string;
  /** Upper-case video ID from the name, or `""` when the name carries none. */
  videoCode: string;
  /** The text in the name's first `( … )`, trimmed; `""` when there is none. */
  personalNote: string;
  /** Why this file is skipped before any work, or `undefined` when it is processed. */
  skipReason?: string;
}

/** The tally a finished run reports. */
export interface VideoPrepSummary {
  /** `.mp4` files found in the input folder. */
  total: number;
  /** Folders built completely. */
  prepared: number;
  /** Files passed over on purpose (no ID, a repeated ID, not on r18.dev, folder already there). */
  skipped: number;
  /** Files whose folder could not be built. Their error is in the log. */
  failed: number;
  /** Input files deleted after their folder was built. */
  cleanedUp: number;
  /** Files never reached because Stop was pressed or the run gave up. */
  notReached: number;
  /** Stop was pressed. */
  stopped: boolean;
  /** Why the run gave up early on its own (r18.dev refusing every request), if it did. */
  gaveUp?: string;
}

export type LogLevel = "info" | "success" | "warn" | "error";

export interface LogLine {
  /** When it was written, ISO 8601. */
  at: string;
  level: LogLevel;
  text: string;
}

/** What the run tells whoever is watching, as it goes. */
export interface VideoPrepReporter {
  log(level: LogLevel, text: string): void;
  /** `done` of `total` input files. */
  progress(done: number, total: number): void;
  /** Asked before each file: whether Stop has been pressed. */
  shouldStop(): boolean;
}

export type RunStatus = "running" | "completed" | "failed";

/** One run as the screen polls it. */
export interface VideoPrepRunSnapshot {
  id: number;
  status: RunStatus;
  done: number;
  total: number;
  /** Stop was pressed and the run is finishing its current file. */
  stopRequested: boolean;
  /** Log lines from `logOffset` on — the poll asks only for what it has not seen. */
  logs: LogLine[];
  /** The index of `logs[0]` in the run's whole log. */
  logOffset: number;
  summary?: VideoPrepSummary;
  error?: string;
}
