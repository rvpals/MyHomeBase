import { NextResponse } from "next/server";

/**
 * The response for an image a route serves from stored bytes: an icon, a logo, a
 * cover, a texture, a thumbnail. One place for the headers, so the routes can't
 * drift apart (before this, 17 of them omitted `nosniff`).
 *
 * Always `X-Content-Type-Options: nosniff`: the browser must take the stored MIME
 * type at its word rather than sniffing a mislabelled upload into something it can
 * run. Always `private`: every one of these is behind a session.
 *
 * Downloads and attachments are not this — they set `Content-Disposition` and
 * stream, and keep their own responses.
 */

/** How long the browser may keep the image. Each route keeps the policy it had. */
export type ImageCachePolicy =
  /** 5 minutes: replaceable images; callers add a `?v=` cache-buster. */
  | "short"
  /** An hour: photos and covers that rarely change. */
  | "hour"
  /** A day: third-party logos, fetched once per symbol. */
  | "day"
  /** A year, immutable: content-addressed bytes that never change under one URL. */
  | "immutable"
  /** Never cached. */
  | "none";

const CACHE_CONTROL: Record<ImageCachePolicy, string> = {
  short: "private, max-age=300",
  hour: "private, max-age=3600",
  day: "private, max-age=86400",
  immutable: "private, max-age=31536000, immutable",
  none: "no-store",
};

export interface ImageResponseOptions {
  cache: ImageCachePolicy;
  /**
   * `"sandbox"` for an SVG the app generated (the Journal's icons): a CSP sandbox so
   * a script inside can never run on this origin, served inline so `<img>` still
   * renders it. Only applied when the type really is SVG.
   */
  svg?: "sandbox";
  /** Extra headers a route needs on top, e.g. an `ETag`. */
  headers?: Record<string, string>;
}

export function imageResponse(
  bytes: Uint8Array | Buffer,
  mimeType: string,
  options: ImageResponseOptions,
): NextResponse {
  const isSandboxedSvg = options.svg === "sandbox" && mimeType === "image/svg+xml";
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": mimeType,
      "Cache-Control": CACHE_CONTROL[options.cache],
      "X-Content-Type-Options": "nosniff",
      ...(isSandboxedSvg
        ? {
            "Content-Security-Policy": "sandbox; default-src 'none'; style-src 'unsafe-inline'",
            "Content-Disposition": "inline",
          }
        : {}),
      ...options.headers,
    },
  });
}
