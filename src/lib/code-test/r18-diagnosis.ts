// Code Tester → r18.dev check (Min, 2026-12-23): the pure half. What kind of page a
// reply is, which of its headers explain a block, and the one-line verdict drawn from
// everything the check saw. No I/O — tested on its own; the probe is `r18-check.ts`.
//
// Pure leaf: the Code Tester screen imports it directly for the default ID.

import type { DependencyStatus } from "./dependency-checks";

export const R18_HOST = "r18.dev";

/** The ID the check looks up when none is given: a well-known title r18.dev has. */
export const DEFAULT_R18_CHECK_VIDEO_ID = "IPX-535";

/** What a reply's body turned out to be. */
export type ReplyKind =
  | "json"
  | "cloudflare-challenge"
  | "cloudflare-block"
  | "proxy-block"
  | "html"
  | "empty"
  | "other";

export const REPLY_KIND_LABELS: Record<ReplyKind, string> = {
  json: "JSON (the API answering)",
  "cloudflare-challenge": "a Cloudflare challenge page (bot check)",
  "cloudflare-block": "a Cloudflare block or error page",
  "proxy-block": "a web filter's \"Web Site Blocked\" page (a proxy between this server and r18.dev)",
  html: "an HTML page",
  empty: "an empty body",
  other: "something else",
};

/** Classifies a reply by its content type and the start of its body. */
export function classifyReplyBody(contentType: string, body: string): ReplyKind {
  if (body.trim() === "") return "empty";
  if (/web\s*site\s*blocked/i.test(body)) return "proxy-block";
  if (/cf_chl_|\/cdn-cgi\/challenge-platform|<title>\s*just a moment|cf-browser-verification|challenges\.cloudflare\.com/i.test(body)) {
    return "cloudflare-challenge";
  }
  if (/cf-error-details|<title>\s*attention required|error code:?\s*1\d{3}/i.test(body)) return "cloudflare-block";
  if (contentType.toLowerCase().includes("json") || /^\s*[[{]/.test(body)) return "json";
  if (/<html|<!doctype html/i.test(body)) return "html";
  return "other";
}

/** The headers that explain who answered and why, in this order, when present. */
export const TELLING_HEADERS = [
  "server",
  "cf-ray",
  "cf-mitigated",
  "cf-cache-status",
  "retry-after",
  "x-ratelimit-limit",
  "x-ratelimit-remaining",
  "x-ratelimit-reset",
  "content-type",
  "location",
  "via",
] as const;

/** The telling headers a reply carried, as `[name, value]`. Names compared ignoring case. */
export function tellingHeaders(headers: Readonly<Record<string, string>>): [string, string][] {
  const lower = new Map(Object.entries(headers).map(([name, value]) => [name.toLowerCase(), value]));
  return TELLING_HEADERS.flatMap((name) => (lower.has(name) ? [[name, lower.get(name)!] as [string, string]] : []));
}

/** The start of a body as one plain line: tags dropped, spaces collapsed, at most `max` characters. */
export function bodySnippet(body: string, max = 200): string {
  const text = body
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

/**
 * Whether an error is a timeout, whichever layer raised it. Walks the `cause` chain:
 * Node's fetch throws `TypeError: fetch failed` with the real reason (a connect or
 * headers timeout) as its cause.
 */
export function isTimeoutError(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current instanceof Error; depth += 1) {
    const code = String((current as { code?: unknown }).code ?? "");
    if (current.name === "TimeoutError" || /TIMEOUT|ETIMEDOUT/.test(code) || /timed?\s*out|timeout/i.test(current.message)) return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

/** One HTTP request as the check saw it. */
export interface HttpObservation {
  /** A reply arrived (any status). False = no reply: timeout, refused, reset. */
  answered: boolean;
  status?: number;
  kind?: ReplyKind;
  timedOut?: boolean;
  error?: string;
}

/** Everything the check saw, for the verdict. Absent = that step never ran. */
export interface R18Observations {
  videoId: string;
  dns?: { ok: boolean; families: number[] };
  /** One entry per address family tried. */
  tcp: { family: number; ok: boolean; timedOut?: boolean }[];
  tls?: { ok: boolean; timedOut?: boolean };
  homepage?: HttpObservation;
  api?: HttpObservation;
  lookup?: { ok: boolean; kind?: string };
}

export interface R18Verdict {
  status: DependencyStatus;
  text: string;
}

const isBlocked = (reply: HttpObservation | undefined) =>
  reply?.status === 403 || reply?.status === 401 || reply?.status === 451 || reply?.kind === "cloudflare-challenge" || reply?.kind === "cloudflare-block";

/**
 * The one-line answer to "why can't the tool reach r18.dev?", from the first broken
 * link in the chain: name → connection → TLS → HTTP reply → the real lookup.
 */
export function diagnoseR18(obs: R18Observations): R18Verdict {
  const replies = [obs.homepage, obs.api].filter((reply) => reply !== undefined);

  if (obs.dns && !obs.dns.ok) {
    return {
      status: "fail",
      text: "This server can't resolve r18.dev (DNS). Check the NAS's DNS servers (Control Panel → Network → General).",
    };
  }
  const tcpOk = obs.tcp.filter((attempt) => attempt.ok);
  const tcpFailed = obs.tcp.filter((attempt) => !attempt.ok);
  if (obs.tcp.length > 0 && tcpOk.length === 0) {
    const timedOut = tcpFailed.some((attempt) => attempt.timedOut);
    return {
      status: "fail",
      text:
        `No connection to r18.dev:443 on any address${timedOut ? " (it times out)" : ""}. ` +
        "This server can't reach r18.dev at all: check the NAS's internet connection and firewall. " +
        "r18.dev may also be dropping this server's IP after heavy use; try again later.",
    };
  }
  if (replies.some((reply) => reply.kind === "proxy-block")) {
    return { status: "fail", text: "A web filter or proxy between this server and r18.dev blocks the site (\"Web Site Blocked\")." };
  }
  if (replies.some(isBlocked)) {
    return {
      status: "fail",
      text:
        "r18.dev (behind Cloudflare) is blocking or challenging this server's IP. The tool can't pass a bot check: " +
        "wait for it to lift (often an hour or more after heavy use), or run from another connection.",
    };
  }
  if (replies.some((reply) => reply.status === 429)) {
    return { status: "fail", text: "r18.dev is rate-limiting this server (HTTP 429). Wait before the next run, and run smaller batches." };
  }
  if (obs.tls && !obs.tls.ok) {
    return {
      status: "fail",
      text: `The connection opens, but the TLS handshake with r18.dev fails${obs.tls.timedOut ? " (times out)" : ""}. Something on the path is interfering, or r18.dev is in trouble.`,
    };
  }
  if (replies.some((reply) => !reply.answered && reply.timedOut)) {
    return {
      status: "fail",
      text:
        "Connections to r18.dev open, but it doesn't answer in time. r18.dev is down or overloaded, " +
        "or it is quietly throttling this server's IP. Try again later.",
    };
  }
  if (replies.some((reply) => (reply.status ?? 0) >= 500)) {
    return { status: "fail", text: "r18.dev itself is failing (HTTP 5xx). It's their problem: try again later." };
  }
  if (replies.some((reply) => !reply.answered)) {
    return { status: "fail", text: "A request to r18.dev got no reply (connection refused or reset). See the failed step." };
  }

  const ipNote =
    tcpFailed.length > 0 && tcpOk.length > 0
      ? ` IPv${tcpFailed.map((attempt) => attempt.family).join("/")} fails but IPv${tcpOk.map((attempt) => attempt.family).join("/")} works; ` +
        "Node falls back on its own, so this is usually harmless (normal on a network without IPv6)."
      : "";
  if (obs.lookup?.ok) {
    return ipNote === ""
      ? { status: "pass", text: "r18.dev answers normally from this server. Video Library Preparation should work." }
      : { status: "warn", text: `r18.dev answers from this server.${ipNote}` };
  }
  if (obs.lookup && obs.lookup.kind === "not_found") {
    return {
      status: "warn",
      text: `r18.dev is reachable, but it has no video ${obs.videoId}. Try another ID to be sure.${ipNote}`,
    };
  }
  return { status: "fail", text: `Something else failed; the steps below show where.${ipNote}` };
}
