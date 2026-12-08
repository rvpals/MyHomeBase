import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  ERROR_REF_LENGTH,
  classifyError,
  failureResult,
  makeErrorRef,
} from "./action-result";

const FALLBACK = "Could not save the entry.";
const fixedRef = { makeRef: () => "7KQ2XA" };

/** An error shaped like a Node or better-sqlite3 one: a name, a message and a `code`. */
function codedError(name: string, message: string, code: string, extra: object = {}): Error {
  const error = new Error(message);
  error.name = name;
  return Object.assign(error, { code }, extra);
}

describe("classifyError — user", () => {
  // The guarantee the whole change rests on: several hundred plain
  // `throw new Error("…")` messages in lib/ are written for the reader and must reach
  // them exactly as before.
  it("passes a plain Error's message through unchanged", () => {
    const result = classifyError(new Error("Name is required."), FALLBACK);

    expect(result.kind).toBe("user");
    expect(result.userMessage).toBe("Name is required.");
    expect(result.ref).toBeNull();
    expect(result.logMessage).toBe("");
  });

  it("passes a domain error subclass through unchanged", () => {
    class ClipNotFoundError extends Error {}
    const result = classifyError(new ClipNotFoundError("That clip no longer exists."), FALLBACK);

    expect(result).toMatchObject({ kind: "user", userMessage: "That clip no longer exists." });
  });

  it("shows a zod failure as its first issue, not its JSON", () => {
    const schema = z.object({ title: z.string().min(1, "A title is required.") });
    let thrown: unknown;
    try {
      schema.parse({ title: "" });
    } catch (error) {
      thrown = error;
    }

    const result = classifyError(thrown, FALLBACK);

    expect(result.kind).toBe("user");
    expect(result.userMessage).toBe("A title is required.");
  });

  it("keeps an Error whose code it does not recognise as user", () => {
    const result = classifyError(codedError("Error", "Custom thing.", "E_CUSTOM"), FALLBACK);

    expect(result).toMatchObject({ kind: "user", userMessage: "Custom thing." });
  });
});

describe("classifyError — system", () => {
  it("explains a unique-constraint failure in plain words", () => {
    const error = codedError(
      "SqliteError",
      "UNIQUE constraint failed: doc_tag.name",
      "SQLITE_CONSTRAINT_UNIQUE",
    );

    const result = classifyError(error, "Could not save the tag.");

    expect(result.kind).toBe("system");
    expect(result.userMessage).toBe(
      "Could not save the tag. Something with that name already exists.",
    );
    expect(result.userMessage).not.toContain("doc_tag");
    expect(result.ref).toBeNull();
    expect(result.logMessage).toBe(
      "Could not save the tag. · SQLITE_CONSTRAINT_UNIQUE: UNIQUE constraint failed: doc_tag.name",
    );
  });

  it("explains a locked database", () => {
    const error = codedError("SqliteError", "database is locked", "SQLITE_BUSY");

    expect(classifyError(error, FALLBACK).userMessage).toBe(
      "Could not save the entry. The database is busy. Try again in a moment.",
    );
  });

  it("explains a missing file without leaking its path", () => {
    const error = codedError(
      "Error",
      "ENOENT: no such file or directory, open '//NAS_DS223/app/x.pdf'",
      "ENOENT",
      { syscall: "open", path: "//NAS_DS223/app/x.pdf" },
    );

    const result = classifyError(error, "Could not open the document.");

    expect(result.kind).toBe("system");
    expect(result.userMessage).toBe(
      "Could not open the document. A file or folder it needs couldn't be found.",
    );
    expect(result.userMessage).not.toContain("NAS_DS223");
    // The path is what whoever reads the log needs.
    expect(result.logDetail).toContain("path: //NAS_DS223/app/x.pdf");
    expect(result.logDetail).toContain("syscall: open");
  });

  it("reads Node's `fetch failed` as a network failure, not a bug", () => {
    const error = new TypeError("fetch failed", {
      cause: codedError("Error", "connect ECONNREFUSED", "ECONNREFUSED"),
    });

    const result = classifyError(error, "Could not refresh the quote.");

    expect(result.kind).toBe("system");
    expect(result.userMessage).toBe(
      "Could not refresh the quote. A server it depends on couldn't be reached.",
    );
    expect(result.logDetail).toContain("Caused by:");
  });

  it("explains a timeout", () => {
    const error = new Error("The operation was aborted due to timeout");
    error.name = "TimeoutError";

    expect(classifyError(error, FALLBACK)).toMatchObject({
      kind: "system",
      userMessage: "Could not save the entry. A server it depends on didn't answer in time.",
    });
  });
});

describe("classifyError — bug", () => {
  it("hides a TypeError behind the fallback and a reference code", () => {
    const error = new TypeError("Cannot read properties of undefined (reading 'id')");

    const result = classifyError(error, FALLBACK, fixedRef);

    expect(result.kind).toBe("bug");
    expect(result.ref).toBe("7KQ2XA");
    expect(result.userMessage).toBe(
      "Could not save the entry. Something went wrong on the server (ref 7KQ2XA).",
    );
    expect(result.logMessage).toBe(
      "Ref 7KQ2XA · Could not save the entry. · TypeError: Cannot read properties of undefined (reading 'id')",
    );
    expect(result.logDetail).toContain("TypeError");
  });

  it("treats a thrown non-Error as a bug", () => {
    const result = classifyError("oops", FALLBACK, fixedRef);

    expect(result.kind).toBe("bug");
    expect(result.logDetail).toBe("Thrown value (string): oops");
  });

  it("adds a full stop when the fallback has none", () => {
    const result = classifyError(new RangeError("Invalid time value"), "Could not save", fixedRef);

    expect(result.userMessage).toBe(
      "Could not save. Something went wrong on the server (ref 7KQ2XA).",
    );
  });
});

describe("makeErrorRef", () => {
  it("is six characters from an alphabet with no look-alikes", () => {
    for (let i = 0; i < 200; i += 1) {
      const ref = makeErrorRef();
      expect(ref).toHaveLength(ERROR_REF_LENGTH);
      expect(ref).toMatch(/^[2-9A-HJKMNP-TV-Z]+$/);
    }
  });
});

describe("failureResult", () => {
  it("wraps the reader's message in a failed ActionResult", () => {
    expect(failureResult(classifyError(new Error("Nope."), FALLBACK))).toEqual({
      ok: false,
      error: "Nope.",
    });
  });
});
