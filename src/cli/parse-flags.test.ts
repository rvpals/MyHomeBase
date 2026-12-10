import { describe, expect, it } from "vitest";
import { parseFlags } from "./parse-flags";

describe("parseFlags", () => {
  it("reads --key value pairs", () => {
    expect(parseFlags(["--source", "/a", "--target", "/b"])).toEqual({ source: "/a", target: "/b" });
  });

  it("treats a flag followed by another flag as a bare switch, without swallowing it", () => {
    expect(parseFlags(["--dry-run", "--verify", "--source", "/a"])).toEqual({
      "dry-run": "",
      verify: "",
      source: "/a",
    });
  });

  it("treats a trailing flag as a bare switch", () => {
    expect(parseFlags(["--source", "/a", "--dry-run"])).toEqual({ source: "/a", "dry-run": "" });
  });

  it("still accepts a single-dash value such as a negative number", () => {
    expect(parseFlags(["--offset", "-5"])).toEqual({ offset: "-5" });
  });

  it("ignores positional arguments and keeps an explicit value as before", () => {
    expect(parseFlags(["file.csv", "--dry-run", "true"])).toEqual({ "dry-run": "true" });
  });
});
