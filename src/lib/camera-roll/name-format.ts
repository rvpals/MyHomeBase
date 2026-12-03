import type { WallClock } from "./types";

// The processed-file-name format, e.g. `YYYYMMDD_HHMMSS` → `20261006_135030`.
//
// Tokens: YYYY, MM, DD, HH, mm, SS. Anything else is copied literally, so
// `IMG_YYYYMMDD` and `YYYY-MM-DD HH.mm.SS` both work.
//
// `MM` MEANS TWO THINGS. The default format the screen ships with is `YYYYMMDD_HHMMSS`,
// where the first `MM` is the month and the second the minutes. The rule: an `MM` that
// comes AFTER an `HH` is minutes; any other `MM` is the month. `mm` is always minutes,
// for anyone who wants to say so outright.
//
// Pure and free of `node:*`, so the screen imports it for the live example.

export type NameToken =
  | { kind: "year" }
  | { kind: "month" }
  | { kind: "day" }
  | { kind: "hour" }
  | { kind: "minute" }
  | { kind: "second" }
  | { kind: "literal"; text: string };

export type NameFormatResult =
  | { ok: true; tokens: NameToken[] }
  | { ok: false; error: string };

/** Characters no file name may hold on Windows, SMB or Linux. */
const FORBIDDEN = /[<>:"/\\|?*\u0000-\u001f]/;

export const DEFAULT_NAME_FORMAT = "YYYYMMDD_HHMMSS";
export const MAX_NAME_FORMAT_LENGTH = 80;

export function parseNameFormat(format: string): NameFormatResult {
  if (format.trim() === "") return { ok: false, error: "Give a file name format." };
  if (format.length > MAX_NAME_FORMAT_LENGTH) {
    return { ok: false, error: `Keep the format under ${MAX_NAME_FORMAT_LENGTH} characters.` };
  }
  if (FORBIDDEN.test(format)) {
    return {
      ok: false,
      error: 'A file name cannot contain any of < > : " / \\ | ? * — pick another separator.',
    };
  }
  if (format !== format.trim() || format.endsWith(".")) {
    return { ok: false, error: "The format cannot start or end with a space, or end with a dot." };
  }

  const tokens: NameToken[] = [];
  let seenHour = false;
  let index = 0;
  while (index < format.length) {
    const rest = format.slice(index);
    if (rest.startsWith("YYYY")) {
      tokens.push({ kind: "year" });
      index += 4;
    } else if (rest.startsWith("MM")) {
      tokens.push({ kind: seenHour ? "minute" : "month" });
      index += 2;
    } else if (rest.startsWith("DD")) {
      tokens.push({ kind: "day" });
      index += 2;
    } else if (rest.startsWith("HH")) {
      tokens.push({ kind: "hour" });
      seenHour = true;
      index += 2;
    } else if (rest.startsWith("mm")) {
      tokens.push({ kind: "minute" });
      index += 2;
    } else if (rest.startsWith("SS")) {
      tokens.push({ kind: "second" });
      index += 2;
    } else {
      const last = tokens[tokens.length - 1];
      if (last?.kind === "literal") last.text += format[index];
      else tokens.push({ kind: "literal", text: format[index] });
      index += 1;
    }
  }

  const kinds = new Set(tokens.map((token) => token.kind));
  if (!kinds.has("year") || !kinds.has("month") || !kinds.has("day")) {
    return {
      ok: false,
      error: "The format needs at least YYYY, MM and DD, or every file would get the same name.",
    };
  }
  return { ok: true, tokens };
}

const pad = (value: number, width = 2) => String(value).padStart(width, "0");

/** The stem (no extension) a moment produces under a parsed format. */
export function formatStem(tokens: readonly NameToken[], at: WallClock): string {
  return tokens
    .map((token) => {
      switch (token.kind) {
        case "year":
          return pad(at.year, 4);
        case "month":
          return pad(at.month);
        case "day":
          return pad(at.day);
        case "hour":
          return pad(at.hour);
        case "minute":
          return pad(at.minute);
        case "second":
          return pad(at.second);
        case "literal":
          return token.text;
      }
    })
    .join("");
}

/**
 * A `Date` as the SERVER's wall clock. Used for last-modified and MP4 times, which are
 * absolute instants; EXIF times are already wall-clock and never pass through here.
 * On the NAS this is the container's `TZ`.
 */
export function wallClockOf(date: Date): WallClock {
  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
    hour: date.getHours(),
    minute: date.getMinutes(),
    second: date.getSeconds(),
  };
}

/** The screen's example line: what `format` would name a photo taken at `at`. */
export function exampleName(format: string, at: WallClock, extension = "jpg"): string | undefined {
  const parsed = parseNameFormat(format);
  return parsed.ok ? `${formatStem(parsed.tokens, at)}.${extension}` : undefined;
}
