import { describe, expect, it } from "vitest";
import full from "@/lib/video-metadata/fixtures/ipx535_full_response.json";
import { r18devCombinedUrl, r18devDvdIdUrl, type MetadataHttp } from "@/lib/video-metadata";
import { formatDependencyReport, type RuntimeInfo } from "./dependency-checks";
import { defaultCheckSources, runR18Check, type R18HttpReply, type R18Network } from "./r18-check";
import type { CheckSourceId } from "./r18-diagnosis";

const RUNTIME: RuntimeInfo = {
  node: "v24.0.0",
  abi: "137",
  platform: "linux",
  arch: "arm64",
  hostname: "nas",
  cwd: "/app",
  rssMb: 100,
  uptimeSeconds: 1,
};

/** A JPEG-looking cover, big enough to pass the cover check. */
const COVER = (() => {
  const bytes = new Uint8Array(20 * 1024).fill(7);
  bytes.set([0xff, 0xd8, 0xff]);
  return bytes;
})();

interface NetworkScript {
  addresses?: { address: string; family: number }[];
  dnsError?: Error;
  /** Address -> error thrown on connect. */
  connectErrors?: Record<string, Error>;
  tlsError?: Error;
  /** URL -> reply, or an error to throw. Anything else is a 404. */
  pages?: Record<string, Partial<R18HttpReply> | Error>;
}

function fakeNetwork(script: NetworkScript = {}): R18Network {
  return {
    async resolve() {
      if (script.dnsError) throw script.dnsError;
      return script.addresses ?? [
        { address: "104.21.59.27", family: 4 },
        { address: "2606:4700::1", family: 6 },
      ];
    },
    async connect(address) {
      const error = script.connectErrors?.[address];
      if (error) throw error;
    },
    async tlsHandshake() {
      if (script.tlsError) throw script.tlsError;
      return { protocol: "TLSv1.3", issuer: "Google Trust Services", validTo: "Mar 1 2027", remoteAddress: "104.21.59.27" };
    },
    async get(url) {
      const page = script.pages?.[url] ?? (url === "https://r18.dev/" ? { body: "<!DOCTYPE html><html>r18</html>", headers: { "content-type": "text/html", server: "cloudflare" } } : undefined);
      if (page instanceof Error) throw page;
      if (page === undefined) return { status: 404, headers: {}, body: "", finalUrl: url };
      return { status: 200, headers: {}, body: "", finalUrl: url, ...page };
    },
    proxyEnv: () => ({}),
  };
}

/** The tool's client, scripted the same way: IPX-535 found, its cover served. */
function fakeHttp(fail?: Error): MetadataHttp {
  return {
    async getText(url) {
      if (fail) throw fail;
      if (url === r18devDvdIdUrl("ipx535")) return { status: 200, contentType: "application/json", body: JSON.stringify({ dvd_id: "IPX-535", content_id: "1ipx00535" }) };
      if (url === r18devCombinedUrl("1ipx00535")) return { status: 200, contentType: "application/json", body: JSON.stringify(full) };
      return { status: 404, contentType: "application/json", body: "{}" };
    },
    async getBytes() {
      if (fail) throw fail;
      return { status: 200, contentType: "image/jpeg", bytes: COVER };
    },
    async postForm() {
      if (fail) throw fail;
      return { status: 404, contentType: "text/html", body: "" };
    },
  };
}

const API = r18devDvdIdUrl("ipx535");
const apiJson = { body: JSON.stringify({ dvd_id: "IPX-535", content_id: "1ipx00535" }), headers: { "content-type": "application/json" } };

async function check(network: R18Network, http: MetadataHttp = fakeHttp(), source: CheckSourceId = "r18dev") {
  let tick = 0;
  const sources = defaultCheckSources({ r18dev: http, libredmm: http, javbus: http, jav321: http });
  return runR18Check(
    { network, sources, covers: http, runtime: () => RUNTIME, now: () => (tick += 5), clock: () => new Date("2026-12-23T09:00:00Z") },
    { videoId: "IPX-535", source },
  );
}

describe("runR18Check", () => {
  it("walks every link and passes when they all work", async () => {
    const report = await check(fakeNetwork({ pages: { [API]: apiJson } }));
    const [result] = report.results;
    expect(report.status).toBe("pass");
    expect(result.summary).toBe("r18.dev answers normally from this server. Video Library Preparation can use it.");
    expect(result.steps.map((step) => step.name)).toEqual([
      "DNS lookup r18.dev",
      "TCP connect 104.21.59.27:443 (IPv4)",
      "TCP connect 2606:4700::1:443 (IPv6)",
      "TLS handshake",
      "GET https://r18.dev/",
      "GET https://r18.dev/: what came back",
      "GET the API: dvd_id=ipx535",
      "GET the API: dvd_id=ipx535: what came back",
      "Full lookup of IPX-535 (the tool's own client)",
      "Download the cover",
      "Diagnosis",
    ]);
    expect(result.steps.every((step) => step.status === "pass")).toBe(true);
    // The tool's own requests are listed, and the home page's telling headers are kept.
    expect(result.facts.find((fact) => fact.label === "Tool request 1")?.value).toContain("200");
    expect(result.facts.find((fact) => fact.label === "home: server")?.value).toBe("cloudflare");
    expect(formatDependencyReport(report, "r18.dev check")).toMatch(/^r18\.dev check - 2026-12-23T09:00:00\.000Z/);
  });

  it("keeps going after a failed step, and warns when only IPv6 is broken", async () => {
    const report = await check(
      fakeNetwork({ pages: { [API]: apiJson }, connectErrors: { "2606:4700::1": Object.assign(new Error("connect ENETUNREACH"), { code: "ENETUNREACH" }) } }),
    );
    const [result] = report.results;
    expect(result.steps.find((step) => step.name.includes("IPv6"))?.status).toBe("fail");
    // Everything after it still ran.
    expect(result.steps.find((step) => step.name === "Download the cover")?.status).toBe("pass");
    expect(report.status).toBe("warn");
    expect(result.summary).toContain("IPv6 fails but IPv4 works");
  });

  it("diagnoses the run's symptom: connections open, but r18.dev never answers", async () => {
    const timeout = Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" });
    const report = await check(
      fakeNetwork({ pages: { "https://r18.dev/": timeout, [API]: timeout } }),
      fakeHttp(new Error("r18.dev timed out.")),
    );
    const [result] = report.results;
    expect(report.status).toBe("fail");
    expect(result.summary).toContain("doesn't answer in time");
    expect(result.steps.find((step) => step.name === "Download the cover")).toMatchObject({ status: "warn", detail: "Skipped: the lookup found nothing." });
    expect(result.facts.find((fact) => fact.label === "Tool request 1")?.value).toContain("no reply");
  });

  it("diagnoses a Cloudflare block from the page that came back", async () => {
    const challenge = { status: 403, body: "<html><title>Just a moment...</title></html>", headers: { "content-type": "text/html", "cf-mitigated": "challenge" } };
    const report = await check(fakeNetwork({ pages: { "https://r18.dev/": challenge, [API]: challenge } }));
    expect(report.status).toBe("fail");
    expect(report.results[0].summary).toContain("blocking or challenging this server's IP");
    expect(report.results[0].facts.find((fact) => fact.label === "lookup page: cf-mitigated")?.value).toBe("challenge");
  });

  it("checks a fallback source on its own host, and names JavBus's age wall", async () => {
    const wall = { body: "<html><title>Age Verification JavBus - JavBus</title><a href='/doc/driver-verify'>x</a></html>", headers: { "content-type": "text/html" } };
    const resolved: string[] = [];
    const base = fakeNetwork({ pages: { "https://www.javbus.com/": wall, "https://www.javbus.com/search/IPX-535&type=0&parent=uc": wall } });
    const network: R18Network = { ...base, resolve: async (host, timeout) => (resolved.push(host), base.resolve(host, timeout)) };
    const report = await check(network, fakeHttp(), "javbus");
    const [result] = report.results;
    expect(resolved).toEqual(["www.javbus.com"]);
    expect(result.label).toBe("JavBus");
    expect(result.steps.map((step) => step.name)).toContain("GET the search for IPX-535");
    expect(report.status).toBe("fail");
    expect(result.summary).toContain("JavBus shows its age / driver verification page");
  });

  it("stops at DNS with a DNS diagnosis, and lists proxy variables when set", async () => {
    const network = { ...fakeNetwork({ dnsError: Object.assign(new Error("getaddrinfo ENOTFOUND r18.dev"), { code: "ENOTFOUND" }) }), proxyEnv: () => ({ HTTPS_PROXY: "http://proxy:8080" }) };
    const report = await check(network, fakeHttp(new Error("r18.dev could not be reached.")));
    expect(report.results[0].summary).toContain("can't resolve r18.dev");
    expect(report.results[0].facts.find((fact) => fact.label === "Proxy variables")?.value).toBe("HTTPS_PROXY=http://proxy:8080");
  });
});
