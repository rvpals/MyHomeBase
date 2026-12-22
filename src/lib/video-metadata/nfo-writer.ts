// A video's Kodi-style `.nfo`, as XML text.
//
// The element set and order follow Javinizer-Go's NFO (MIT, Copyright (c) 2026
// Javinizer contributors), `internal/nfo/types.go` + `transform.go`, minus its
// `<javinizer-credit>` bookkeeping and stream details. One addition of this app's own
// (Min, 2026-12-22): `<personal_note>`, right after `<plot>`, holding the note the reader
// wrote in the file name's brackets. Kodi and Jellyfin ignore elements they don't know.
//
// Hand-written rather than a dependency: the shape is fixed and write-only, and this
// app's reader (`parseVideoNfo` in the Video Library) is a forgiving tag reader, not a
// full XML parser. Pure.

import type { ScrapedMovie } from "./types";

/** Escapes text for an element or a double-quoted attribute, dropping characters XML 1.0 forbids. */
export function escapeXml(text: string): string {
  return text
    // Exactly the control characters XML 1.0 refuses.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export interface NfoExtras {
  /** The reader's own note, written as `<personal_note>`. Blank = no element. */
  personalNote?: string;
}

/** The `.nfo` text for a movie: UTF-8 declaration, `<movie>`, two-space indent, trailing newline. */
export function writeMovieNfo(movie: ScrapedMovie, extras: NfoExtras = {}): string {
  const lines: string[] = ['<?xml version="1.0" encoding="UTF-8"?>', "<movie>"];
  const element = (tag: string, value: string | number, indent = 1, attributes = "") => {
    const text = String(value).trim();
    if (text === "" || text === "0") return;
    lines.push(`${"  ".repeat(indent)}<${tag}${attributes}>${escapeXml(text)}</${tag}>`);
  };

  element("title", movie.title);
  element("originaltitle", movie.originalTitle);
  element("sorttitle", movie.id);
  element("id", movie.id);
  element("uniqueid", movie.contentId, 1, ' type="contentid" default="true"');
  element("plot", movie.description);
  element("personal_note", extras.personalNote ?? "");
  element("runtime", movie.runtimeMinutes);
  element("year", movie.releaseDate.slice(0, 4));
  element("releasedate", movie.releaseDate);
  element("premiered", movie.releaseDate);
  element("director", movie.director);
  movie.actresses.forEach((actress, order) => {
    lines.push("  <actor>");
    element("name", actress.name, 2);
    if (actress.japaneseName !== actress.name) element("altname", actress.japaneseName, 2);
    element("role", "Actress", 2);
    lines.push(`    <order>${order}</order>`);
    element("thumb", actress.thumbUrl, 2);
    lines.push("  </actor>");
  });
  element("studio", movie.maker);
  element("maker", movie.maker);
  element("label", movie.label);
  if (movie.series.trim() !== "") {
    lines.push("  <set>");
    element("name", movie.series, 2);
    lines.push("  </set>");
  }
  for (const genre of movie.genres) element("genre", genre);
  element("thumb", movie.coverUrl, 1, ' aspect="poster"');
  if (movie.screenshotUrls.length > 0) {
    lines.push("  <fanart>");
    for (const url of movie.screenshotUrls) element("thumb", url, 2);
    lines.push("  </fanart>");
  }
  element("trailer", movie.trailerUrl);
  lines.push("</movie>", "");
  return lines.join("\n");
}
