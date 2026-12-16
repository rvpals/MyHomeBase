// File and folder names: what a reader may type, and how a clash gets a new name.
// Pure — the screen uses `validateEntryName` to answer before a round trip.

/** Characters SMB and Windows refuse in a name, plus the path separators. */
const FORBIDDEN_CHARACTERS = /[\\/:*?"<>|]/;

/** Control characters (below space) — invisible, and refused by SMB. */
function hasControlCharacter(name: string): boolean {
  for (let index = 0; index < name.length; index += 1) {
    if (name.charCodeAt(index) < 0x20) return true;
  }
  return false;
}

/** The longest name the NAS's filesystems accept, in UTF-8 bytes. */
const MAX_NAME_BYTES = 255;

/**
 * Why `name` can't be a file or folder name, or `undefined` when it can.
 *
 * Strict on purpose: the share is reached from Windows and macOS as well as from this
 * app, and a name with a trailing dot or a colon is one Windows Explorer then can't
 * open, rename or delete.
 */
export function validateEntryName(name: string): string | undefined {
  if (name.trim() === "") return "Type a name.";
  if (name === "." || name === "..") return "That name is reserved.";
  if (FORBIDDEN_CHARACTERS.test(name) || hasControlCharacter(name)) return 'A name can\'t contain \\ / : * ? " < > |';
  if (name !== name.trim()) return "A name can't start or end with a space.";
  if (name.endsWith(".")) return "A name can't end with a dot.";
  if (new TextEncoder().encode(name).length > MAX_NAME_BYTES) return "That name is too long.";
  return undefined;
}

/** `"report.pdf"` → `["report", ".pdf"]`; a dot-file or a name with no dot has no extension. */
export function splitName(name: string): [stem: string, extension: string] {
  const dot = name.lastIndexOf(".");
  return dot <= 0 ? [name, ""] : [name.slice(0, dot), name.slice(dot)];
}

/** The `n`th variant of a name: `"a.txt", 2` → `"a (2).txt"`. */
export function numberedName(name: string, n: number): string {
  const [stem, extension] = splitName(name);
  return `${stem} (${n})${extension}`;
}

/** Past this many tries something is wrong (a folder full of copies); give up loudly. */
const MAX_NUMBERED_TRIES = 10_000;

/**
 * `name` if it is free, else the first free `name (n)` from 2 up.
 *
 * `isTaken` is asked rather than handed a list so the caller can check the disk; it
 * also lets a caller reserve names it is about to create in the same batch.
 */
export async function uniqueName(name: string, isTaken: (candidate: string) => Promise<boolean> | boolean): Promise<string> {
  if (!(await isTaken(name))) return name;
  for (let n = 2; n < MAX_NUMBERED_TRIES; n += 1) {
    const candidate = numberedName(name, n);
    if (!(await isTaken(candidate))) return candidate;
  }
  throw new Error(`Could not find a free name for ${name}.`);
}

/** Adds `.zip` unless the name already ends with it (any case). */
export function withZipExtension(name: string): string {
  return name.toLowerCase().endsWith(".zip") ? name : `${name}.zip`;
}
