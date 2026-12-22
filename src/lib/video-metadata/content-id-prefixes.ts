// The DMM series -> content-ID prefix table, parsed once on first use.
//
// From Javinizer-Go (MIT, Copyright (c) 2026 Javinizer contributors):
// `r18devdump.ContentIDPrefixLookup`. The data is generated into
// `content-id-prefixes.data.ts` by `scripts/gen-content-id-prefixes.mjs`.

import { CONTENT_ID_PREFIXES_TSV } from "./content-id-prefixes.data";

/** Series (lower-case) -> its prefixes, in the table's order. `""` is a real prefix. */
export type ContentIdPrefixLookup = ReadonlyMap<string, readonly string[]>;

/** Parses `series<TAB>p1,p2` rows. Blank lines and lines with no tab are skipped. */
export function parseContentIdPrefixes(tsv: string): ContentIdPrefixLookup {
  const lookup = new Map<string, string[]>();
  for (const line of tsv.split("\n")) {
    const tab = line.indexOf("\t");
    if (tab <= 0) continue;
    lookup.set(line.slice(0, tab).toLowerCase(), line.slice(tab + 1).split(","));
  }
  return lookup;
}

let cached: ContentIdPrefixLookup | undefined;

/** The bundled table (24k rows), parsed the first time it is asked for. */
export function contentIdPrefixes(): ContentIdPrefixLookup {
  cached ??= parseContentIdPrefixes(CONTENT_ID_PREFIXES_TSV);
  return cached;
}
