// The real `MetadataHttp`: Node's built-in fetch, with the manners a scraper owes the
// sites it reads (the same courtesy the Songfacts and LRCLIB clients extend):
//
// - an honest User-Agent naming this app, never a browser's;
// - one request at a time per host family, at least `gapMs` apart (default 1 s);
// - a 30 s timeout per request (r18.dev answers in well under a second);
// - 429 and 503 retried up to 3 times, waiting 2^n s (capped at 60 s) or the server's
//   own `Retry-After` when it is longer — Javinizer-Go's r18dev rule (MIT,
//   Copyright (c) 2026 Javinizer contributors).
//
// Every other status is handed back to the caller as an answer.

import { createMinimumGapLimiter, type MinimumGapLimiter } from "./rate-limiter";
import type { HttpReply, MetadataHttp } from "./ports";
import { ScrapeError } from "./types";

export const METADATA_USER_AGENT = "MyHomeBase/0.1.0 (self-hosted personal video library)";
const TIMEOUT_MS = 30_000;
const MAX_RETRIES = 3;
const MAX_BACKOFF_MS = 60_000;

/** `Retry-After` in ms: whole seconds or an HTTP date. `undefined` when absent or unreadable. */
export function retryAfterMs(header: string | null, now = Date.now()): number | undefined {
  if (header === null || header.trim() === "") return undefined;
  const seconds = Number(header.trim());
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const at = Date.parse(header);
  return Number.isNaN(at) ? undefined : Math.max(0, at - now);
}

export class FetchMetadataHttp implements MetadataHttp {
  private readonly limiter: MinimumGapLimiter;

  constructor(gapMs = 1000) {
    this.limiter = createMinimumGapLimiter(gapMs);
  }

  async getText(url: string, headers: Record<string, string> = {}): Promise<HttpReply> {
    return textReplyOf(url, await this.send(url, headers));
  }

  async getBytes(url: string, headers: Record<string, string> = {}) {
    const response = await this.send(url, headers);
    return { status: response.status, contentType: contentTypeOf(response), bytes: new Uint8Array(await response.arrayBuffer()) };
  }

  async postForm(url: string, fields: Record<string, string>, headers: Record<string, string> = {}): Promise<HttpReply> {
    const body = new URLSearchParams(fields).toString();
    const response = await this.send(url, { "Content-Type": "application/x-www-form-urlencoded", ...headers }, { method: "POST", body });
    return textReplyOf(url, response);
  }

  private async send(url: string, headers: Record<string, string>, init: { method?: string; body?: string } = {}): Promise<Response> {
    for (let attempt = 0; ; attempt += 1) {
      await this.limiter.wait();
      let response: Response;
      try {
        response = await fetch(url, {
          ...init,
          headers: { "User-Agent": METADATA_USER_AGENT, "Accept-Encoding": "gzip", ...headers },
          signal: AbortSignal.timeout(TIMEOUT_MS),
          redirect: "follow",
        });
      } catch (error) {
        const reason = error instanceof Error && error.name === "TimeoutError" ? "timed out" : "could not be reached";
        throw new ScrapeError("unavailable", `${new URL(url).host} ${reason}.`);
      }
      if ((response.status !== 429 && response.status !== 503) || attempt >= MAX_RETRIES) return response;
      // Drain the body so the connection can be reused, then wait and try again.
      await response.arrayBuffer().catch(() => undefined);
      const backoff = Math.min(2 ** attempt * 1000, MAX_BACKOFF_MS);
      const wait = Math.min(Math.max(backoff, retryAfterMs(response.headers.get("retry-after")) ?? 0), MAX_BACKOFF_MS);
      this.limiter.cooldown(wait);
    }
  }
}

async function textReplyOf(url: string, response: Response): Promise<HttpReply> {
  const retryAfter = response.headers.get("retry-after");
  return {
    status: response.status,
    contentType: contentTypeOf(response),
    body: await response.text(),
    finalUrl: response.url || url,
    ...(retryAfter ? { retryAfter } : {}),
  };
}

function contentTypeOf(response: Response): string {
  return (response.headers.get("content-type") ?? "").toLowerCase();
}
