import { describe, expect, it } from "vitest";
import {
  CalendarFeedError,
  CalendarFeedTooLargeError,
  fetchCalendarFeed,
  parseCalendarFeedUrl,
} from "./ics-feed";
import type { CalendarFeedClient, CalendarFeedResponse } from "./ports";

// A made-up key: the shape of a real secret address, none of its value.
const KEY = "private-0123456789abcdef0123456789abcdef";
const SECRET_URL =
  `https://calendar.google.com/calendar/ical/family123%40group.calendar.google.com/${KEY}/basic.ics`;

const CALENDAR = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n";

/** A client that answers with `answer` and records what it was asked for. */
function fakeClient(answer: CalendarFeedResponse | Error): CalendarFeedClient & { urls: string[] } {
  const urls: string[] = [];
  return {
    urls,
    async get(url) {
      urls.push(url);
      if (answer instanceof Error) throw answer;
      return answer;
    },
  };
}

/** Runs the fetch and returns the CalendarFeedError it threw. */
async function feedError(client: CalendarFeedClient, url: unknown): Promise<CalendarFeedError> {
  try {
    await fetchCalendarFeed(client, url);
  } catch (error) {
    expect(error).toBeInstanceOf(CalendarFeedError);
    return error as CalendarFeedError;
  }
  throw new Error("expected fetchCalendarFeed to throw");
}

describe("parseCalendarFeedUrl", () => {
  it("accepts a secret address, trimming whitespace and dropping query and fragment", () => {
    expect(parseCalendarFeedUrl(`  ${SECRET_URL}?ctz=UTC#x  `)).toEqual({ ok: true, url: SECRET_URL });
  });

  it.each([
    ["", "Paste the secret address first."],
    ["not a url", "isn't a web address"],
    [SECRET_URL.replace("https:", "http:"), "Only a Google Calendar address"],
    [SECRET_URL.replace("calendar.google.com", "evil.example.com"), "Only a Google Calendar address"],
    [SECRET_URL.replace(KEY, "public"), "public address"],
    ["https://calendar.google.com/calendar/embed?src=family123", "isn't a secret iCal address"],
  ])("refuses %j", (raw, reason) => {
    const result = parseCalendarFeedUrl(raw);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain(reason);
  });

  it("refuses a non-string without throwing", () => {
    expect(parseCalendarFeedUrl(undefined).ok).toBe(false);
  });
});

describe("fetchCalendarFeed", () => {
  it("returns the calendar text from the cleaned address", async () => {
    const client = fakeClient({ status: 200, text: CALENDAR });
    await expect(fetchCalendarFeed(client, `${SECRET_URL}?x=1`)).resolves.toBe(CALENDAR);
    expect(client.urls).toEqual([SECRET_URL]);
  });

  it("never calls the client for a refused address", async () => {
    const client = fakeClient({ status: 200, text: CALENDAR });
    await feedError(client, "https://example.com/basic.ics");
    expect(client.urls).toEqual([]);
  });

  it("explains a rejected address as a possible reset", async () => {
    const error = await feedError(fakeClient({ status: 404, text: "" }), SECRET_URL);
    expect(error.message).toContain("reset");
  });

  it("reports another HTTP failure with its status", async () => {
    const error = await feedError(fakeClient({ status: 503, text: "" }), SECRET_URL);
    expect(error.message).toContain("HTTP 503");
  });

  it("refuses a body that isn't a calendar", async () => {
    const error = await feedError(fakeClient({ status: 200, text: "<html>Sign in</html>" }), SECRET_URL);
    expect(error.message).toContain("isn't a calendar");
  });

  it("turns an oversized feed into a readable error", async () => {
    const error = await feedError(fakeClient(new CalendarFeedTooLargeError()), SECRET_URL);
    expect(error.message).toContain("MB");
  });

  it("never repeats the address or its key in an error", async () => {
    const leaky = new Error(`fetch failed for ${SECRET_URL}`);
    const errors = [
      await feedError(fakeClient(leaky), SECRET_URL),
      await feedError(fakeClient({ status: 404, text: "" }), SECRET_URL),
      await feedError(fakeClient({ status: 200, text: "nope" }), SECRET_URL),
    ];
    for (const error of errors) {
      expect(error.message).not.toContain(KEY);
      expect(error.cause).toBeUndefined();
    }
  });
});
