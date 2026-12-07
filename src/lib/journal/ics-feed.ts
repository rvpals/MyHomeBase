// Reads a Google Calendar through its "Secret address in iCal format" instead of
// an exported file.
//
// The address is pasted for each fetch and never stored: it is a credential
// (anyone holding it can read the calendar, including future events), and
// keeping it would put it in every copy of the database. So this module takes it,
// uses it once, and never repeats it -- no error message, log line or thrown
// value here contains the address.
//
// What comes back is the same .ics text an export holds, so the caller hands it
// to `readIcsFile` and the rest of the import is the file path unchanged.

import { z } from "zod";
import type { CalendarFeedClient } from "./ports";

/** How long one fetch may take before it is abandoned. */
export const CALENDAR_FEED_TIMEOUT_MS = 30_000;

/** The most a feed may hold. A family calendar of ~1,500 events is ~0.6 MB. */
export const CALENDAR_FEED_MAX_BYTES = 20 * 1024 * 1024;

/** Thrown by a `CalendarFeedClient` that stopped reading at `maxBytes`. */
export class CalendarFeedTooLargeError extends Error {
  constructor() {
    super("The calendar feed is larger than the import accepts.");
    this.name = "CalendarFeedTooLargeError";
  }
}

/** A fetch that failed, with a message safe to show — it never holds the address. */
export class CalendarFeedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CalendarFeedError";
  }
}

const GOOGLE_HOST = "calendar.google.com";

// /calendar/ical/<calendar id, URL-encoded>/private-<hex key>/basic.ics
const SECRET_PATH = /^\/calendar\/ical\/[^/]+\/private-[0-9a-f]+\/basic\.ics$/i;

// The public address has the same shape with `public` in place of the key.
const PUBLIC_PATH = /^\/calendar\/ical\/[^/]+\/public\/basic\.ics$/i;

/**
 * The pasted address, accepted only if it is Google's secret iCal address.
 *
 * Restricting the host is what stops the server being used to fetch anything
 * else on the network. The result is rebuilt from origin + path, so a pasted
 * query string or fragment never reaches the request.
 *
 * The messages name what was wrong, never the address itself: a zod issue is
 * shown to the reader and may be logged.
 */
export const calendarFeedUrlSchema = z
  .string()
  .trim()
  .min(1, "Paste the secret address first.")
  .transform((raw, ctx) => {
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      ctx.addIssue({ code: "custom", message: "That isn't a web address." });
      return z.NEVER;
    }

    if (url.protocol !== "https:" || url.hostname.toLowerCase() !== GOOGLE_HOST) {
      ctx.addIssue({
        code: "custom",
        message: "Only a Google Calendar address (https://calendar.google.com/…) can be used.",
      });
      return z.NEVER;
    }

    if (PUBLIC_PATH.test(url.pathname)) {
      ctx.addIssue({
        code: "custom",
        message:
          "That is the public address, which only works if the calendar is public. " +
          "Use the Secret address in iCal format instead.",
      });
      return z.NEVER;
    }

    if (!SECRET_PATH.test(url.pathname)) {
      ctx.addIssue({
        code: "custom",
        message:
          "That isn't a secret iCal address. It should end in /private-…/basic.ics — " +
          "copy it from Settings → Integrate calendar → Secret address in iCal format.",
      });
      return z.NEVER;
    }

    return `${url.origin}${url.pathname}`;
  });

/**
 * Checks a pasted address, returning the cleaned URL or the reason it was refused.
 * Never throws, so a caller can't leak the input through an error.
 */
export function parseCalendarFeedUrl(
  raw: unknown,
): { ok: true; url: string } | { ok: false; error: string } {
  const result = calendarFeedUrlSchema.safeParse(raw);
  if (result.success) return { ok: true, url: result.data };
  return { ok: false, error: result.error.issues[0]?.message ?? "That address can't be used." };
}

/**
 * Fetches the calendar behind a pasted secret address and returns its .ics text.
 *
 * Throws `CalendarFeedError` with a reader-facing message on every failure:
 * a refused address, Google rejecting it (most often after Reset), a timeout,
 * a body that isn't a calendar, or one past `CALENDAR_FEED_MAX_BYTES`.
 */
export async function fetchCalendarFeed(
  client: CalendarFeedClient,
  rawUrl: unknown,
): Promise<string> {
  const parsed = parseCalendarFeedUrl(rawUrl);
  if (!parsed.ok) throw new CalendarFeedError(parsed.error);

  let response;
  try {
    response = await client.get(parsed.url, {
      timeoutMs: CALENDAR_FEED_TIMEOUT_MS,
      maxBytes: CALENDAR_FEED_MAX_BYTES,
    });
  } catch (error) {
    if (error instanceof CalendarFeedTooLargeError) {
      throw new CalendarFeedError(
        `The calendar is larger than ${CALENDAR_FEED_MAX_BYTES / (1024 * 1024)} MB, ` +
          "more than the import accepts. Export it as a file and narrow it instead.",
      );
    }
    // The cause is deliberately dropped: a fetch error can carry the URL.
    throw new CalendarFeedError(
      "Couldn't reach Google Calendar. Check the server's internet connection and try again.",
    );
  }

  // Google answers a reset or mistyped key with 404, and occasionally 403.
  if (response.status === 404 || response.status === 403 || response.status === 401) {
    throw new CalendarFeedError(
      "Google didn't accept that address. If the secret address was reset, copy the new one " +
        "from Settings → Integrate calendar.",
    );
  }
  if (response.status < 200 || response.status >= 300) {
    throw new CalendarFeedError(
      `Google Calendar answered with an error (HTTP ${response.status}). Try again later.`,
    );
  }

  // A sign-in page or an error page would otherwise parse as "no events".
  if (!response.text.trimStart().startsWith("BEGIN:VCALENDAR")) {
    throw new CalendarFeedError("Google sent back something that isn't a calendar.");
  }

  return response.text;
}
