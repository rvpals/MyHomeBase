// The interfaces the metadata use-cases depend on. The real implementations are wired
// in `src/lib/wiring.ts`; the tests hand in fakes.

import type { ScrapedMovie } from "./types";

/** One HTTP reply, as the sources read it. */
export interface HttpReply {
  status: number;
  /** The `Content-Type` header, lower-cased, or `""`. */
  contentType: string;
  body: string;
}

/**
 * GETs a URL as text. A non-2xx status is RETURNED, not thrown: a 404 is an ordinary
 * answer to a lookup. Throws a `ScrapeError` ("unavailable") only when no reply came
 * at all — a timeout, a refused connection. Retrying 429/503 and spacing the requests
 * out are the adapter's job (`http.ts`), not the caller's.
 */
export interface MetadataHttp {
  getText(url: string, headers?: Record<string, string>): Promise<HttpReply>;
  getBytes(url: string, headers?: Record<string, string>): Promise<{ status: number; contentType: string; bytes: Uint8Array }>;
}

/** Looks a video up by its video ID. Throws a `ScrapeError` when it can't. */
export interface MovieMetadataSource {
  readonly name: string;
  lookup(videoId: string): Promise<ScrapedMovie>;
}
