import { describe, expect, it } from "vitest";
import {
  DEFAULT_HTTP_TIMEOUT_SECONDS,
  HTTP_TIMEOUT_SETTING_KEY,
  MAX_HTTP_TIMEOUT_SECONDS,
  httpTimeoutValue,
  isValidHttpTimeoutSeconds,
  resolveHttpTimeoutMs,
  resolveHttpTimeoutSeconds,
  timeoutSignal,
} from "./http-timeout";

const rowsWith = (value: string) => [{ key: HTTP_TIMEOUT_SETTING_KEY, value }];

describe("resolveHttpTimeoutSeconds", () => {
  it("defaults to 0, no timeout, when the row is missing", () => {
    expect(DEFAULT_HTTP_TIMEOUT_SECONDS).toBe(0);
    expect(resolveHttpTimeoutSeconds([])).toBe(0);
  });

  it("reads a valid stored value, spaces trimmed", () => {
    expect(resolveHttpTimeoutSeconds(rowsWith("10"))).toBe(10);
    expect(resolveHttpTimeoutSeconds(rowsWith(" 30 "))).toBe(30);
    expect(resolveHttpTimeoutSeconds(rowsWith(String(MAX_HTTP_TIMEOUT_SECONDS)))).toBe(
      MAX_HTTP_TIMEOUT_SECONDS,
    );
  });

  it("falls back to no timeout for blank, garbage, fractional, negative or too-large values", () => {
    for (const bad of ["", "abc", "2.5", "-1", String(MAX_HTTP_TIMEOUT_SECONDS + 1)]) {
      expect(resolveHttpTimeoutSeconds(rowsWith(bad))).toBe(0);
    }
  });
});

describe("resolveHttpTimeoutMs", () => {
  it("is undefined for 0 and milliseconds otherwise", () => {
    expect(resolveHttpTimeoutMs(rowsWith("0"))).toBeUndefined();
    expect(resolveHttpTimeoutMs(rowsWith("8"))).toBe(8000);
  });
});

describe("timeoutSignal", () => {
  it("is undefined for no timeout, and an unaborted signal otherwise", () => {
    expect(timeoutSignal(undefined)).toBeUndefined();
    const signal = timeoutSignal(60_000);
    expect(signal).toBeInstanceOf(AbortSignal);
    expect(signal?.aborted).toBe(false);
  });
});

describe("isValidHttpTimeoutSeconds / httpTimeoutValue", () => {
  it("accepts 0 to the maximum, whole numbers only", () => {
    expect(isValidHttpTimeoutSeconds(0)).toBe(true);
    expect(isValidHttpTimeoutSeconds(MAX_HTTP_TIMEOUT_SECONDS)).toBe(true);
    expect(isValidHttpTimeoutSeconds(1.5)).toBe(false);
    expect(isValidHttpTimeoutSeconds(-1)).toBe(false);
  });

  it("stores the number as plain text", () => {
    expect(httpTimeoutValue(15)).toBe("15");
  });
});
