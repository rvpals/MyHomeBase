// How long a call to an outside service may take before it is abandoned -- the
// `http_request_timeout_seconds` application setting (migration 0204), edited at
// Administration → Configuration → Application.
//
// It governs the clients that had no timeout of their own: Google sign-in, Nominatim
// geocoding, LRCLIB lyrics, Songfacts, Open-Meteo weather and YouTube. The clients
// that already set one (Yahoo, news, logos, word definitions, Iconify, calendar
// feeds) keep their own tuned values.
//
// 0 means NO timeout, and is the default: before this setting existed those six
// waited for as long as the other end took, and a fresh install keeps doing so until
// an admin chooses a number.
//
// Pure -- no I/O. The clients read it per request through `wiring.ts`, so a change
// takes effect on the next call without a restart.

export const HTTP_TIMEOUT_SETTING_KEY = "http_request_timeout_seconds";

/** No timeout. */
export const DEFAULT_HTTP_TIMEOUT_SECONDS = 0;

/** The longest wait the setting accepts. A minute or two is already a hung request. */
export const MAX_HTTP_TIMEOUT_SECONDS = 120;

export const HTTP_TIMEOUT_DESCRIPTION =
  "Seconds a request to an outside service (Google sign-in, geocoding, lyrics, song stories, weather, YouTube) may take before it is abandoned. 0 = no timeout.";

/** Whether `seconds` is a value the setting may hold: a whole number, 0 to the maximum. */
export function isValidHttpTimeoutSeconds(seconds: number): boolean {
  return Number.isInteger(seconds) && seconds >= 0 && seconds <= MAX_HTTP_TIMEOUT_SECONDS;
}

/**
 * The stored seconds, or the default (0, no timeout) when the row is missing or holds
 * anything that isn't a valid value. Falling back to "no timeout" rather than to some
 * number keeps a garbled row from cutting off calls that used to work.
 */
export function resolveHttpTimeoutSeconds(rows: { key: string; value: string }[]): number {
  const stored = rows.find((row) => row.key === HTTP_TIMEOUT_SETTING_KEY)?.value.trim();
  if (stored === undefined || stored === "") return DEFAULT_HTTP_TIMEOUT_SECONDS;
  const seconds = Number(stored);
  return isValidHttpTimeoutSeconds(seconds) ? seconds : DEFAULT_HTTP_TIMEOUT_SECONDS;
}

/** The same, in milliseconds, with `undefined` for "no timeout". */
export function resolveHttpTimeoutMs(rows: { key: string; value: string }[]): number | undefined {
  const seconds = resolveHttpTimeoutSeconds(rows);
  return seconds === 0 ? undefined : seconds * 1000;
}

/**
 * The `signal` for one request: one that aborts after `timeoutMs`, or `undefined` for
 * no timeout. Spread straight into `fetch`'s init.
 */
export function timeoutSignal(timeoutMs: number | undefined): AbortSignal | undefined {
  return timeoutMs === undefined ? undefined : AbortSignal.timeout(timeoutMs);
}

/** The stored spelling. */
export function httpTimeoutValue(seconds: number): string {
  return String(seconds);
}
