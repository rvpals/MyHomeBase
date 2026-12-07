import { CalendarFeedTooLargeError } from "./ics-feed";
import type { CalendarFeedClient, CalendarFeedResponse } from "./ports";

/**
 * Fetches a calendar feed with Node's built-in `fetch` — free, no key, no quota.
 *
 * Redirects are refused (`redirect: "error"`) because the address was checked
 * against Google's host before it got here; following one would send the request
 * somewhere that check never saw. The body is read in chunks and abandoned past
 * `maxBytes`, so a runaway response can't fill the server's memory.
 */
export class HttpCalendarFeedClient implements CalendarFeedClient {
  async get(
    url: string,
    limits: { timeoutMs: number; maxBytes: number },
  ): Promise<CalendarFeedResponse> {
    const response = await fetch(url, {
      redirect: "error",
      signal: AbortSignal.timeout(limits.timeoutMs),
      headers: { Accept: "text/calendar" },
    });

    if (!response.ok || !response.body) {
      // The body of an error page is of no use to the caller; drop it unread.
      await response.body?.cancel();
      return { status: response.status, text: "" };
    }

    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;

    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > limits.maxBytes) {
        await reader.cancel();
        throw new CalendarFeedTooLargeError();
      }
      chunks.push(value);
    }

    return { status: response.status, text: Buffer.concat(chunks).toString("utf8") };
  }
}
