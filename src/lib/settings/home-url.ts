// The application's HOME URL -- the `home_url` application setting (migration 0230),
// edited at Administration → Configuration → Application.
//
// It is the address the Synology NAS answers on from outside, and every link the app
// hands out is built on it by appending a path: a shared exhibition is
// `<HOME URL>/share/exhibition/<token>`. Blank means "not set", and callers say so
// rather than guessing an address (the browser's own origin may be a LAN name that
// means nothing to the person the link is sent to).
//
// The rules are pure; `getHomeUrl` / `setHomeUrl` are the use-cases the admin screen
// and the CLI (`npm run cli -- home-url`) both call, over the settings repository. Read
// per request, so a change takes effect without a restart.

import type { SettingsRepository } from "./ports";

export const HOME_URL_SETTING_KEY = "home_url";

export const HOME_URL_DESCRIPTION =
  "The address this application is reached at from outside (e.g. https://home.example.com). Links the app hands out, like a shared exhibition, start with it. Blank = not set.";

/** Long enough for any real address; a guard against a pasted page, not a design limit. */
export const MAX_HOME_URL_LENGTH = 500;

export type HomeUrlResult = { ok: true; value: string } | { ok: false; error: string };

/**
 * Checks and normalises a HOME URL as typed. Blank is allowed (it clears the setting).
 * Otherwise: `http://` or `https://`, a host, an optional port and path, no query or
 * fragment (a path appended after either would land inside it). Stored without a
 * trailing slash, so appending `/share/...` never doubles one.
 */
export function normaliseHomeUrl(raw: string): HomeUrlResult {
  const trimmed = raw.trim();
  if (trimmed === "") return { ok: true, value: "" };
  if (trimmed.length > MAX_HOME_URL_LENGTH) {
    return { ok: false, error: `A HOME URL is at most ${MAX_HOME_URL_LENGTH} characters.` };
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return { ok: false, error: "Enter a full address, starting with https:// or http://." };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return { ok: false, error: "A HOME URL starts with https:// or http://." };
  }
  if (url.hostname === "") return { ok: false, error: "A HOME URL needs a host name." };
  if (url.username !== "" || url.password !== "") {
    return { ok: false, error: "Leave the user name and password out of the HOME URL." };
  }
  if (url.search !== "" || url.hash !== "") {
    return { ok: false, error: "A HOME URL can't carry a ?query or #fragment." };
  }

  const path = url.pathname.replace(/\/+$/, "");
  return { ok: true, value: `${url.protocol}//${url.host}${path}` };
}

/**
 * The stored HOME URL, or `""` when it is missing, blank, or holds something that no
 * longer passes `normaliseHomeUrl` (a garbled row builds no links rather than bad ones).
 */
export function resolveHomeUrl(rows: { key: string; value: string }[]): string {
  const stored = rows.find((row) => row.key === HOME_URL_SETTING_KEY)?.value ?? "";
  const result = normaliseHomeUrl(stored);
  return result.ok ? result.value : "";
}

/**
 * The HOME URL with `path` appended, or `undefined` when no HOME URL is set. `path` may
 * be written with or without its leading slash.
 */
export function buildHomeUrl(homeUrl: string, path: string): string | undefined {
  if (homeUrl === "") return undefined;
  return `${homeUrl.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
}

/** The HOME URL in effect, or `""` when none is set. */
export function getHomeUrl(repo: Pick<SettingsRepository, "listSettings">): string {
  return resolveHomeUrl(repo.listSettings());
}

/**
 * Stores a HOME URL as typed (blank clears it). Returns the value as stored, read back,
 * so the screen shows what is really in effect, or why it was refused.
 */
export function setHomeUrl(
  repo: Pick<SettingsRepository, "listSettings" | "setValue">,
  raw: unknown,
): HomeUrlResult {
  if (typeof raw !== "string") return { ok: false, error: "A HOME URL is text." };
  const result = normaliseHomeUrl(raw);
  if (!result.ok) return result;
  repo.setValue(HOME_URL_SETTING_KEY, result.value);
  return { ok: true, value: getHomeUrl(repo) };
}
