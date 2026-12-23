import { describe, expect, it } from "vitest";
import {
  bodySnippet,
  classifyReplyBody,
  diagnoseR18,
  isTimeoutError,
  tellingHeaders,
  type R18Observations,
} from "./r18-diagnosis";

describe("classifyReplyBody", () => {
  it("tells JSON, block pages and plain HTML apart", () => {
    expect(classifyReplyBody("application/json", '{"content_id":"x"}')).toBe("json");
    expect(classifyReplyBody("", ' [{"a":1}]')).toBe("json");
    expect(classifyReplyBody("text/html", "<html><title>Just a moment...</title>")).toBe("cloudflare-challenge");
    expect(classifyReplyBody("text/html", '<script src="/cdn-cgi/challenge-platform/h/b/orchestrate/x"></script>')).toBe(
      "cloudflare-challenge",
    );
    expect(classifyReplyBody("text/html", '<div id="cf-error-details">Sorry, you have been blocked</div>')).toBe("cloudflare-block");
    expect(classifyReplyBody("text/html", "<html><title>Web Site Blocked</title></html>")).toBe("proxy-block");
    expect(classifyReplyBody("text/html", "<!DOCTYPE html><html><body>r18</body></html>")).toBe("html");
    expect(classifyReplyBody("text/plain", "   ")).toBe("empty");
    expect(classifyReplyBody("text/plain", "hello")).toBe("other");
  });
});

describe("tellingHeaders / bodySnippet / isTimeoutError", () => {
  it("picks the headers that explain a block, in a fixed order, ignoring case", () => {
    expect(tellingHeaders({ "CF-Ray": "abc-NRT", Server: "cloudflare", "x-other": "no", "Retry-After": "60" })).toEqual([
      ["server", "cloudflare"],
      ["cf-ray", "abc-NRT"],
      ["retry-after", "60"],
    ]);
  });

  it("turns a page into one short plain line", () => {
    expect(bodySnippet("<html><style>x{}</style><h1>Web  Site\nBlocked</h1></html>")).toBe("Web Site Blocked");
    expect(bodySnippet("a".repeat(300))).toHaveLength(200);
  });

  it("finds a timeout at any layer, including in fetch's cause", () => {
    expect(isTimeoutError(new Error("TCP connect to 1.2.3.4:443 timed out after 10 s"))).toBe(true);
    const fetchFailed = new TypeError("fetch failed", { cause: Object.assign(new Error("Connect Timeout Error"), { code: "UND_ERR_CONNECT_TIMEOUT" }) });
    expect(isTimeoutError(fetchFailed)).toBe(true);
    expect(isTimeoutError(Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" }))).toBe(true);
    expect(isTimeoutError(new TypeError("fetch failed", { cause: Object.assign(new Error("refused"), { code: "ECONNREFUSED" }) }))).toBe(false);
    expect(isTimeoutError("timed out")).toBe(false);
  });
});

/** Everything working, over IPv4 and IPv6. */
function healthy(overrides: Partial<R18Observations> = {}): R18Observations {
  return {
    videoId: "IPX-535",
    dns: { ok: true, families: [4, 6] },
    tcp: [
      { family: 4, ok: true },
      { family: 6, ok: true },
    ],
    tls: { ok: true },
    homepage: { answered: true, status: 200, kind: "html" },
    api: { answered: true, status: 200, kind: "json" },
    lookup: { ok: true },
    ...overrides,
  };
}

describe("diagnoseR18", () => {
  it("passes when every link works", () => {
    expect(diagnoseR18(healthy())).toEqual({
      status: "pass",
      text: "r18.dev answers normally from this server. Video Library Preparation should work.",
    });
  });

  it("names DNS first", () => {
    expect(diagnoseR18(healthy({ dns: { ok: false, families: [] }, tcp: [] }))).toMatchObject({ status: "fail", text: expect.stringContaining("DNS") });
  });

  it("names a connection that times out on every address", () => {
    const verdict = diagnoseR18(healthy({ tcp: [{ family: 4, ok: false, timedOut: true }, { family: 6, ok: false }], tls: undefined }));
    expect(verdict.status).toBe("fail");
    expect(verdict.text).toContain("No connection to r18.dev:443 on any address (it times out)");
  });

  it("names a proxy's block page before Cloudflare", () => {
    const verdict = diagnoseR18(healthy({ homepage: { answered: true, status: 403, kind: "proxy-block" }, lookup: { ok: false, kind: "blocked" } }));
    expect(verdict.text).toContain("web filter or proxy");
  });

  it("names Cloudflare blocking this IP, and rate limiting", () => {
    expect(diagnoseR18(healthy({ api: { answered: true, status: 403, kind: "cloudflare-challenge" }, lookup: { ok: false, kind: "blocked" } })).text).toContain(
      "blocking or challenging this server's IP",
    );
    expect(diagnoseR18(healthy({ api: { answered: true, status: 429, kind: "json" }, lookup: { ok: false, kind: "rate_limited" } })).text).toContain("HTTP 429");
  });

  it("names a site that accepts the connection but never answers — the timeouts in a run", () => {
    const verdict = diagnoseR18(
      healthy({ homepage: { answered: false, timedOut: true }, api: { answered: false, timedOut: true }, lookup: { ok: false, kind: "unavailable" } }),
    );
    expect(verdict).toMatchObject({ status: "fail", text: expect.stringContaining("doesn't answer in time") });
  });

  it("names r18.dev's own 5xx", () => {
    expect(diagnoseR18(healthy({ api: { answered: true, status: 502, kind: "html" }, lookup: { ok: false, kind: "unavailable" } })).text).toContain("HTTP 5xx");
  });

  it("warns, rather than fails, when only IPv6 is broken", () => {
    const verdict = diagnoseR18(healthy({ tcp: [{ family: 4, ok: true }, { family: 6, ok: false }] }));
    expect(verdict.status).toBe("warn");
    expect(verdict.text).toContain("IPv6 fails but IPv4 works");
  });

  it("warns when r18.dev is reachable but doesn't know the video", () => {
    const verdict = diagnoseR18(healthy({ api: { answered: true, status: 404, kind: "json" }, lookup: { ok: false, kind: "not_found" } }));
    expect(verdict).toMatchObject({ status: "warn", text: expect.stringContaining("no video IPX-535") });
  });
});
