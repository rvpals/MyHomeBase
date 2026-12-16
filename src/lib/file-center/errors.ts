/**
 * A refusal the reader can act on: a missing root, a path outside it, a bad name.
 *
 * Adapters show its message as it is. Anything else that escapes a use-case is a fault
 * and is reported with its own message plus context.
 */
export class FileCenterError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FileCenterError";
  }
}

/** A Node error's `code` (`ENOENT`, `EXDEV`…), or `undefined`. */
export function codeOf(error: unknown): string | undefined {
  return typeof error === "object" && error !== null && "code" in error
    ? String((error as { code: unknown }).code)
    : undefined;
}

/** A filesystem error, worded for a reader. */
export function describeFileError(error: unknown): string {
  switch (codeOf(error)) {
    case "ENOENT":
      return "it no longer exists";
    case "EACCES":
    case "EPERM":
      return "the server isn't allowed to change it";
    case "EBUSY":
      return "it is in use";
    case "ENOSPC":
      return "the disk is full";
    case "ENAMETOOLONG":
      return "the path is too long";
    default:
      if (error instanceof FileCenterError) return error.message;
      return error instanceof Error ? error.message : String(error);
  }
}

/** Whether `error` is the abort a cancelled job throws. */
export function isAbortError(error: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true;
  return error instanceof Error && error.name === "AbortError";
}
