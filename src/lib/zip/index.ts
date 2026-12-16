// The public surface of the zip module. Import from here, never from a file inside it.
//
// Bundles several in-memory files into one ZIP archive, so a screen offering a
// multi-file download can hand the browser a single response instead of firing one
// download per file. Store-only and dependency-free — see `zip.ts` for what that buys
// and what it deliberately doesn't support.
export { buildZip, crc32, MAX_ARCHIVE_BYTES, type ZipEntry } from "./zip";

// The compressing, single-entry writer, for archives written to disk rather than
// handed to a browser. Unlike `buildZip` this one imports `node:zlib`, so it is a
// separate entry point and must not be pulled into a client component.
export { buildGzippedZip } from "./gzip";

// The streaming writer, for archives too big to hold in memory (Tools → File Center).
// Server-only for the same reason as `gzip.ts`: it imports `node:zlib`.
export { ZipStreamWriter, toDosDateTime, writableSink, type ZipFileOptions, type ZipSink } from "./stream";
