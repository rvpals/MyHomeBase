import { describe, expect, it } from "vitest";
import {
  buildHomeUrl,
  getHomeUrl,
  HOME_URL_SETTING_KEY,
  MAX_HOME_URL_LENGTH,
  normaliseHomeUrl,
  resolveHomeUrl,
  setHomeUrl,
} from "./home-url";

/** An in-memory settings store holding just what these use-cases touch. */
function fakeRepo() {
  const rows = new Map<string, string>();
  return {
    rows,
    listSettings: () => [...rows].map(([key, value]) => ({ key, value })),
    setValue: (key: string, value: string) => void rows.set(key, value),
  };
}

describe("setHomeUrl / getHomeUrl", () => {
  it("stores the normalised address and reads it back", () => {
    const repo = fakeRepo();
    expect(setHomeUrl(repo, "https://home.example.com/")).toEqual({ ok: true, value: "https://home.example.com" });
    expect(repo.rows.get(HOME_URL_SETTING_KEY)).toBe("https://home.example.com");
    expect(getHomeUrl(repo)).toBe("https://home.example.com");
  });

  it("clears it with blank", () => {
    const repo = fakeRepo();
    setHomeUrl(repo, "https://home.example.com");
    expect(setHomeUrl(repo, "")).toEqual({ ok: true, value: "" });
    expect(getHomeUrl(repo)).toBe("");
  });

  it("refuses a bad address or a non-string and writes nothing", () => {
    const repo = fakeRepo();
    expect(setHomeUrl(repo, "home.example.com").ok).toBe(false);
    expect(setHomeUrl(repo, 42).ok).toBe(false);
    expect(repo.rows.size).toBe(0);
  });
});

describe("normaliseHomeUrl", () => {
  it("accepts https and http addresses, trimming spaces and trailing slashes", () => {
    expect(normaliseHomeUrl(" https://home.example.com/ ")).toEqual({ ok: true, value: "https://home.example.com" });
    expect(normaliseHomeUrl("http://192.168.1.20:3000")).toEqual({ ok: true, value: "http://192.168.1.20:3000" });
  });

  it("keeps a sub-path and a port", () => {
    expect(normaliseHomeUrl("https://nas.example.com:5001/myhomebase//")).toEqual({
      ok: true,
      value: "https://nas.example.com:5001/myhomebase",
    });
  });

  it("lower-cases the scheme and host, as URL does", () => {
    expect(normaliseHomeUrl("HTTPS://Home.Example.COM")).toEqual({ ok: true, value: "https://home.example.com" });
  });

  it("allows blank, which clears the setting", () => {
    expect(normaliseHomeUrl("   ")).toEqual({ ok: true, value: "" });
  });

  it("refuses a missing scheme, another scheme, credentials, a query or a fragment", () => {
    for (const bad of [
      "home.example.com",
      "ftp://home.example.com",
      "javascript:alert(1)",
      "https://user:pw@home.example.com",
      "https://home.example.com/?a=1",
      "https://home.example.com/#top",
    ]) {
      expect(normaliseHomeUrl(bad).ok, bad).toBe(false);
    }
  });

  it("refuses an address longer than the limit", () => {
    expect(normaliseHomeUrl(`https://h.com/${"a".repeat(MAX_HOME_URL_LENGTH)}`).ok).toBe(false);
  });
});

describe("resolveHomeUrl", () => {
  const rowsWith = (value: string) => [{ key: HOME_URL_SETTING_KEY, value }];

  it("reads a valid stored value", () => {
    expect(resolveHomeUrl(rowsWith("https://home.example.com/"))).toBe("https://home.example.com");
  });

  it("is blank when the row is missing, blank or garbled", () => {
    expect(resolveHomeUrl([])).toBe("");
    expect(resolveHomeUrl(rowsWith(""))).toBe("");
    expect(resolveHomeUrl(rowsWith("not a url"))).toBe("");
  });
});

describe("buildHomeUrl", () => {
  it("appends a path with exactly one slash between", () => {
    expect(buildHomeUrl("https://home.example.com", "/share/exhibition/abc")).toBe(
      "https://home.example.com/share/exhibition/abc",
    );
    expect(buildHomeUrl("https://home.example.com/app/", "share/x")).toBe("https://home.example.com/app/share/x");
  });

  it("builds nothing when no HOME URL is set", () => {
    expect(buildHomeUrl("", "/share/exhibition/abc")).toBeUndefined();
  });
});
