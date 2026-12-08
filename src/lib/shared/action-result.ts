// What a server action returns, and how a thrown error becomes something a reader
// can understand.
//
// Pure: no I/O, no logger. Recording the failure is `reportClassifiedError` in
// `lib/system-log`; binding the two together for an action file is
// `src/app/(protected)/action-errors.ts`. Kept here, in `shared`, so the CLI and any
// library code can classify an error exactly as the web app does.
//
// ## Three kinds of failure
//
//   user    The message was written FOR the reader — a plain `Error` thrown by a
//           use-case ("Name is required."), a domain error class, or a zod failure.
//           Shown as-is (a zod failure as its first issue rather than its JSON). Not
//           recorded: it is the app working, not the app failing.
//
//   system  The database, the disk, the NAS share or a remote server failed. The raw
//           text ("SQLITE_BUSY: database is locked") means nothing to a reader, so
//           they get the action's own fallback plus one plain sentence; the raw
//           text goes to the system log.
//
//   bug     A TypeError and friends — the code is wrong. The reader gets the fallback
//           and a short reference code; the system log gets the stack under the same
//           code, so a report of "it said ref 7KQ2XA" finds its line.
//
// The default for an `Error` this file does not recognise is `user`, on purpose. The
// library throws several hundred plain `new Error("…")` messages that are meant to be
// read, and showing them unchanged is exactly what every action did before this file
// existed. Misfiling a real failure as `user` loses a log line; misfiling a
// validation message as `bug` would hide it from the person who needed it.

/** The usual return shape of a server action. Extend it for actions that return data. */
export interface ActionResult {
  ok: boolean;
  error?: string;
}

export type ErrorKind = "user" | "system" | "bug";

export interface ClassifiedError {
  kind: ErrorKind;
  /** What the reader sees. */
  userMessage: string;
  /** Only for `bug`: the code shown to the reader and written into the log line. */
  ref: string | null;
  /** One line for the system log. Empty for `user`, which is never logged. */
  logMessage: string;
  /** The stack and any error fields, for the log line's detail. Empty for `user`. */
  logDetail: string;
}

export interface ClassifyOptions {
  /** Makes the reference code. A parameter so a test can pin it. */
  makeRef?: () => string;
}

/** No 0/O, 1/I/L or U: a code read aloud or retyped from a screenshot survives. */
const REF_ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
export const ERROR_REF_LENGTH = 6;

/** A short random code such as `7KQ2XA`. Not unique across all time — it doesn't need to be. */
export function makeErrorRef(): string {
  const bytes = new Uint8Array(ERROR_REF_LENGTH);
  globalThis.crypto.getRandomValues(bytes);
  let ref = "";
  for (const byte of bytes) ref += REF_ALPHABET[byte % REF_ALPHABET.length];
  return ref;
}

/** `fallback` and `extra` as two sentences, whether or not `fallback` ended in a full stop. */
function joinSentences(fallback: string, extra: string): string {
  const head = fallback.trim();
  if (head === "") return extra;
  return /[.!?]$/.test(head) ? `${head} ${extra}` : `${head}. ${extra}`;
}

/** Reads a string property off an unknown value without trusting its shape. */
function stringField(value: unknown, key: string): string | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const field = (value as Record<string, unknown>)[key];
  return typeof field === "string" ? field : undefined;
}

/** A zod failure, recognised by shape so this file need not import zod. */
function zodFirstIssue(error: Error): string | null {
  if (error.name !== "ZodError") return null;
  const issues = (error as Error & { issues?: unknown }).issues;
  if (!Array.isArray(issues)) return null;
  const message = stringField(issues[0], "message");
  return message !== undefined && message.trim() !== "" ? message : null;
}

/** SQLite result codes (better-sqlite3's `SqliteError.code`) to a plain sentence. */
function explainSqlite(code: string): string {
  if (code === "SQLITE_CONSTRAINT_UNIQUE" || code === "SQLITE_CONSTRAINT_PRIMARYKEY") {
    return "Something with that name already exists.";
  }
  if (code === "SQLITE_CONSTRAINT_FOREIGNKEY") {
    return "It is still in use elsewhere, so it can't be changed or removed.";
  }
  if (code.startsWith("SQLITE_CONSTRAINT")) return "A required value was missing or not allowed.";
  if (code.startsWith("SQLITE_BUSY") || code.startsWith("SQLITE_LOCKED")) {
    return "The database is busy. Try again in a moment.";
  }
  if (code.startsWith("SQLITE_READONLY")) return "The database is read-only right now.";
  if (code === "SQLITE_FULL") return "The disk holding the database is full.";
  return "The database couldn't complete the request.";
}

const NETWORK_CODES = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "ETIMEDOUT",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "ENOTFOUND",
  "EAI_AGAIN",
  "EPIPE",
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_SOCKET",
]);

/** Node file-system and network codes to a plain sentence, or null for one we don't know. */
function explainNodeCode(code: string): string | null {
  switch (code) {
    case "ENOENT":
      return "A file or folder it needs couldn't be found.";
    case "EACCES":
    case "EPERM":
      return "Permission was denied on a file or folder.";
    case "ENOSPC":
      return "The disk is full.";
    case "EBUSY":
      return "A file is in use by something else.";
    case "EEXIST":
      return "A file or folder with that name already exists.";
    case "ENOTDIR":
    case "EISDIR":
      return "A path pointed at a file where a folder was expected, or the reverse.";
    case "EROFS":
      return "The disk is read-only.";
    case "UNKNOWN":
    case "EIO":
      return "A file operation failed — the NAS share may be unavailable.";
    default:
      return NETWORK_CODES.has(code) ? "A server it depends on couldn't be reached." : null;
  }
}

/** Programmer errors: the code is wrong, not the input or the infrastructure. */
const BUG_NAMES = new Set([
  "TypeError",
  "ReferenceError",
  "RangeError",
  "SyntaxError",
  "EvalError",
  "URIError",
]);

/** Everything worth keeping about an error for whoever reads the log. */
function describeForLog(error: unknown): string {
  if (!(error instanceof Error)) {
    let shown: string;
    try {
      shown = typeof error === "string" ? error : JSON.stringify(error);
    } catch {
      shown = String(error);
    }
    return `Thrown value (${typeof error}): ${shown}`;
  }

  const lines = [error.stack ?? `${error.name}: ${error.message}`];
  for (const key of ["code", "syscall", "path"]) {
    const value = stringField(error, key);
    if (value !== undefined) lines.push(`${key}: ${value}`);
  }
  const cause = (error as Error & { cause?: unknown }).cause;
  if (cause !== undefined) lines.push(`Caused by: ${describeForLog(cause)}`);
  return lines.join("\n");
}

/** `Name: message` on one line, for the log line itself. */
function headline(error: unknown): string {
  if (!(error instanceof Error)) return `thrown ${typeof error}`;
  const code = stringField(error, "code");
  const firstLine = error.message.split("\n")[0];
  return code !== undefined ? `${code}: ${firstLine}` : `${error.name}: ${firstLine}`;
}

/** The infrastructure explanation for an error, or null when it isn't one. */
function systemExplanation(error: Error): string | null {
  const code = stringField(error, "code");

  if (error.name === "SqliteError" && code?.startsWith("SQLITE_")) return explainSqlite(code);
  if (error.name === "AbortError" || error.name === "TimeoutError") {
    return "A server it depends on didn't answer in time.";
  }
  // Node's fetch reports every network failure as `TypeError: fetch failed`, with the
  // real reason on `cause`. Checked before the bug rule, or it would read as a bug.
  if (error.name === "TypeError" && error.message === "fetch failed") {
    const causeCode = stringField((error as Error & { cause?: unknown }).cause, "code");
    return (causeCode && explainNodeCode(causeCode)) || "A server it depends on couldn't be reached.";
  }
  if (code !== undefined) return explainNodeCode(code);
  return null;
}

/**
 * Sorts a thrown value into user / system / bug and words it for the reader.
 *
 * `fallback` is the action's own sentence ("Could not save the entry."), shown in
 * front of any explanation and in place of a message that isn't fit to show.
 */
export function classifyError(
  error: unknown,
  fallback: string,
  options: ClassifyOptions = {},
): ClassifiedError {
  const makeRef = options.makeRef ?? makeErrorRef;

  if (error instanceof Error) {
    const issue = zodFirstIssue(error);
    if (issue !== null) {
      return { kind: "user", userMessage: issue, ref: null, logMessage: "", logDetail: "" };
    }

    const explanation = systemExplanation(error);
    if (explanation !== null) {
      return {
        kind: "system",
        userMessage: joinSentences(fallback, explanation),
        ref: null,
        logMessage: `${fallback} · ${headline(error)}`,
        logDetail: describeForLog(error),
      };
    }

    if (!BUG_NAMES.has(error.name)) {
      // Unchanged from every action's original `toErrorResult`: the message as thrown.
      return { kind: "user", userMessage: error.message, ref: null, logMessage: "", logDetail: "" };
    }
  }

  const ref = makeRef();
  return {
    kind: "bug",
    userMessage: joinSentences(fallback, `Something went wrong on the server (ref ${ref}).`),
    ref,
    logMessage: `Ref ${ref} · ${fallback} · ${headline(error)}`,
    logDetail: describeForLog(error),
  };
}

/**
 * The failed `ActionResult` for a classified error.
 *
 * Deliberately no shortcut from a raw error straight to a message: a `bug` carries a
 * ref the reader is told to quote, and that ref only means something once
 * `reportClassifiedError` has written it to the log. Go through the reporter.
 */
export function failureResult(classified: ClassifiedError): ActionResult {
  return { ok: false, error: classified.userMessage };
}
