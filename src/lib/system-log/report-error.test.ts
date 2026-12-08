import { describe, expect, it } from "vitest";

import { classifyError } from "@/lib/shared/action-result";
import { FakeSystemLogger } from "./fakes";
import { reportClassifiedError } from "./report-error";

describe("reportClassifiedError", () => {
  it("writes nothing for a user failure", () => {
    const log = new FakeSystemLogger();

    reportClassifiedError(log, "journal-actions", classifyError(new Error("Name is required."), "x"));

    expect(log.lines).toHaveLength(0);
  });

  it("writes one ERROR line for a bug, carrying its ref", () => {
    const log = new FakeSystemLogger();
    const classified = classifyError(new TypeError("boom"), "Could not save the entry.", {
      makeRef: () => "7KQ2XA",
    });

    reportClassifiedError(log, "journal-actions", classified);

    expect(log.lines).toHaveLength(1);
    expect(log.lines[0]).toMatchObject({ kind: "error", source: "journal-actions" });
    expect(log.lines[0].message).toContain("Ref 7KQ2XA");
    expect(log.lines[0].detail).toContain("TypeError: boom");
  });

  it("writes one ERROR line for a system failure", () => {
    const log = new FakeSystemLogger();
    const error = Object.assign(new Error("database is locked"), { code: "SQLITE_BUSY" });
    error.name = "SqliteError";

    reportClassifiedError(log, "documents-actions", classifyError(error, "Could not save."));

    expect(log.messagesOf("error")).toEqual(["Could not save. · SQLITE_BUSY: database is locked"]);
  });

  it("does not throw when the logger does", () => {
    const throwing = new FakeSystemLogger();
    throwing.error = () => {
      throw new Error("logger broke");
    };

    // A bug always reaches the logger, so this is the path that would throw.
    expect(() =>
      reportClassifiedError(throwing, "a", classifyError(new TypeError("boom"), "x")),
    ).not.toThrow();
  });
});
