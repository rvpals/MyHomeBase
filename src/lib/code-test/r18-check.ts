// Code Tester → source check (Min, 2026-12-23; first r18.dev only, the same day): why
// can't Video Library Preparation reach a source from THIS server? Walks the chain one
// timed step at a time — name, connection (IPv4 and IPv6 apart), TLS, the home page,
// the first page a lookup asks, the tool's own full lookup, the cover download — and
// ends with a one-line diagnosis. Any of the four sources: r18.dev, libredmm, JavBus,
// Jav321.
//
// Unlike a dependency probe, a failed step does NOT stop the run: the point is to see
// every link, e.g. IPv6 failing while IPv4 works. Runs on the step/report engine in
// `dependency-checks.ts`; the network sits behind `R18Network` (real one:
// `r18-network.ts`), so this file is tested with fakes.

import {
  JAVBUS_BASE_URL,
  JAVBUS_HEADERS,
  Jav321Source,
  JavbusSource,
  LIBREDMM_BASE_URL,
  LibredmmSource,
  METADATA_USER_AGENT,
  R18DevSource,
  ScrapeError,
  compactVideoId,
  downloadCover,
  javbusSearchUrls,
  libredmmApiUrl,
  r18devDvdIdUrl,
  type MetadataHttp,
  type MovieMetadataSource,
  type ScrapedMovie,
} from "@/lib/video-metadata";
import {
  R18_CHECK_ID,
  describeError,
  formatMs,
  runDependencyProbe,
  type DependencyCheckLog,
  type DependencyProbe,
  type DependencyRecorder,
  type DependencyReport,
  type RuntimeInfo,
} from "./dependency-checks";
import {
  CHECK_SOURCE_INFO,
  REPLY_KIND_LABELS,
  bodySnippet,
  classifyReplyBody,
  diagnoseR18,
  isTimeoutError,
  tellingHeaders,
  type CheckSourceId,
  type HttpObservation,
  type R18Observations,
  type R18Verdict,
  type ReplyKind,
} from "./r18-diagnosis";

/** One plain HTTP reply, as the check reads it. */
export interface R18HttpReply {
  status: number;
  headers: Record<string, string>;
  /** The start of the body (the adapter keeps a few KB). */
  body: string;
  /** Where it ended up after redirects. */
  finalUrl: string;
}

/** The network, layer by layer. Each throws on failure; a timeout's message says so. */
export interface R18Network {
  /** Every address the name resolves to. */
  resolve(host: string, timeoutMs: number): Promise<{ address: string; family: number }[]>;
  /** Opens (then closes) a TCP connection to one address. */
  connect(address: string, family: number, port: number, timeoutMs: number): Promise<void>;
  tlsHandshake(host: string, timeoutMs: number): Promise<{ protocol: string; issuer: string; validTo: string; remoteAddress: string }>;
  /** A GET with the app's User-Agent. Any status is an answer, not a throw. */
  get(url: string, headers: Record<string, string>, timeoutMs: number): Promise<R18HttpReply>;
  /** The proxy environment variables set on this process (Node's fetch ignores them). */
  proxyEnv(): Record<string, string>;
}

type Judge = (reply: R18HttpReply, kind: ReplyKind) => { passed: boolean; detail: string; level?: "warn" | "fail" };

/** How to check one source: where it lives, what a lookup asks first, how to build it. */
export interface CheckSource {
  id: CheckSourceId;
  host: string;
  homeUrl: string;
  homeHeaders: Record<string, string>;
  /** The first page a lookup GETs, judged on its own. Absent when that is a form POST (Jav321). */
  firstPage?: { name: (videoId: string) => string; url: (videoId: string) => string; headers: Record<string, string>; judge: Judge };
  /** The source as a run builds it, over the given client. */
  makeSource: (http: MetadataHttp) => MovieMetadataSource;
  /** The client a run uses for it: its User-Agent, retries and rate gap. */
  http: MetadataHttp;
}

export interface R18CheckDeps {
  network: R18Network;
  /** The checkable sources, as wired; `defaultCheckSources` builds them. */
  sources: readonly CheckSource[];
  /** The client a run downloads covers with. */
  covers: MetadataHttp;
  runtime: () => RuntimeInfo;
  now: () => number;
  clock: () => Date;
  log?: DependencyCheckLog;
}

export const R18_DNS_TIMEOUT_MS = 10_000;
export const R18_TCP_TIMEOUT_MS = 10_000;
/** The tool's own per-request timeout, so a page that would time out the tool times out here. */
export const R18_HTTP_TIMEOUT_MS = 30_000;

const PAGE_HEADERS = { Accept: "text/html,application/json;q=0.9,*/*;q=0.8" };

/** The four sources as Video Library Preparation wires them, over its own clients. */
export function defaultCheckSources(clients: { r18dev: MetadataHttp; libredmm: MetadataHttp; javbus: MetadataHttp; jav321: MetadataHttp }): CheckSource[] {
  return [
    {
      id: "r18dev",
      host: CHECK_SOURCE_INFO.r18dev.host,
      homeUrl: "https://r18.dev/",
      homeHeaders: PAGE_HEADERS,
      firstPage: {
        name: (videoId) => `GET the API: dvd_id=${compactVideoId(videoId)}`,
        url: (videoId) => r18devDvdIdUrl(compactVideoId(videoId)),
        headers: { Accept: "application/json, text/html, */*", Referer: "https://r18.dev/" },
        judge: (reply, kind) => {
          if (reply.status === 200 && kind === "json") {
            const hasContentId = /"content_id"\s*:\s*"[^"]+"/.test(reply.body);
            return { passed: hasContentId, detail: hasContentId ? "HTTP 200, JSON with a content_id" : "HTTP 200, JSON without a content_id", level: "warn" };
          }
          if (reply.status === 404) return { passed: false, detail: "HTTP 404: r18.dev has no record under that dvd_id (try another ID)", level: "warn" };
          return { passed: false, detail: `HTTP ${reply.status}, ${REPLY_KIND_LABELS[kind]}` };
        },
      },
      makeSource: (http) => new R18DevSource(http),
      http: clients.r18dev,
    },
    {
      id: "libredmm",
      host: CHECK_SOURCE_INFO.libredmm.host,
      homeUrl: `${LIBREDMM_BASE_URL}/`,
      homeHeaders: PAGE_HEADERS,
      firstPage: {
        name: (videoId) => `GET the API: movies/${videoId}`,
        url: (videoId) => libredmmApiUrl(videoId),
        headers: { Accept: "application/json, text/plain, */*" },
        judge: (reply, kind) => {
          if (reply.status === 200 && kind === "json") {
            const hasMovie = /"movie"\s*:\s*\{/.test(reply.body);
            return { passed: hasMovie, detail: hasMovie ? "HTTP 200, JSON with a movie" : "HTTP 200, JSON without a movie", level: "warn" };
          }
          if (reply.status === 202) return { passed: false, detail: "HTTP 202: libredmm is still fetching it (the lookup waits and asks again)", level: "warn" };
          if (reply.status === 404) return { passed: false, detail: "HTTP 404: libredmm has no such video (try another ID)", level: "warn" };
          return { passed: false, detail: `HTTP ${reply.status}, ${REPLY_KIND_LABELS[kind]}` };
        },
      },
      makeSource: (http) => new LibredmmSource(http),
      http: clients.libredmm,
    },
    {
      id: "javbus",
      host: CHECK_SOURCE_INFO.javbus.host,
      homeUrl: `${JAVBUS_BASE_URL}/`,
      homeHeaders: JAVBUS_HEADERS,
      firstPage: {
        name: (videoId) => `GET the search for ${videoId}`,
        url: (videoId) => javbusSearchUrls(JAVBUS_BASE_URL, videoId)[0],
        headers: JAVBUS_HEADERS,
        judge: (reply, kind) => {
          if (reply.status === 200 && kind === "html") {
            const listed = /class="[^"]*movie-box/.test(reply.body);
            return { passed: listed, detail: listed ? "HTTP 200, a result list" : "HTTP 200, but no results for this ID on the censored search", level: "warn" };
          }
          return { passed: false, detail: `HTTP ${reply.status}, ${REPLY_KIND_LABELS[kind]}` };
        },
      },
      makeSource: (http) => new JavbusSource(http, "en"),
      http: clients.javbus,
    },
    {
      id: "jav321",
      host: CHECK_SOURCE_INFO.jav321.host,
      homeUrl: "https://jp.jav321.com/",
      homeHeaders: PAGE_HEADERS,
      makeSource: (http) => new Jav321Source(http),
      http: clients.jav321,
    },
  ];
}

type Attempt<T> = { ok: true; value: T } | { ok: false; error: unknown };
type AttemptFn = <T>(name: string, run: () => Promise<T>, describe?: (value: T) => string) => Promise<Attempt<T>>;

/** The probe for one source, plus the verdict it reaches (read after it has run). */
export function createR18Probe(network: R18Network, spec: CheckSource, covers: MetadataHttp, videoId: string, now: () => number) {
  const info = CHECK_SOURCE_INFO[spec.id];
  let verdict: R18Verdict = { status: "fail", text: "The check did not finish." };

  const probe: DependencyProbe = {
    id: R18_CHECK_ID,
    label: info.label,
    purpose: "A source Tools → Video Library Preparation looks videos up on. Every step runs, even after a failure.",
    async run(record: DependencyRecorder) {
      const obs: R18Observations = { videoId, site: info.label, tcp: [] };

      // `record.step` stops the probe on a throw; this keeps going, holding the error.
      const attempt: AttemptFn = async (name, run, describe) => {
        let caught: unknown;
        try {
          const value = await record.step(
            name,
            async () => {
              try {
                return await run();
              } catch (error) {
                caught = error;
                throw error;
              }
            },
            describe,
          );
          return { ok: true, value };
        } catch {
          return { ok: false, error: caught };
        }
      };

      record.version(`ID ${videoId}`);
      record.fact("Source", `${info.label} (${spec.host})`);
      record.fact("Video ID looked up", videoId);
      record.fact("User-Agent sent", METADATA_USER_AGENT);
      record.fact("Timeouts", `DNS ${R18_DNS_TIMEOUT_MS / 1000} s, TCP ${R18_TCP_TIMEOUT_MS / 1000} s, HTTP ${R18_HTTP_TIMEOUT_MS / 1000} s`);
      const proxies = Object.entries(network.proxyEnv());
      record.fact("Proxy variables", proxies.length === 0 ? "none set" : proxies.map(([name, value]) => `${name}=${value}`).join("; "));
      if (proxies.length > 0) record.fact("Proxy note", "Node's fetch ignores these: the tool connects directly.");

      // 1. The name.
      const dns = await attempt(
        `DNS lookup ${spec.host}`,
        () => network.resolve(spec.host, R18_DNS_TIMEOUT_MS),
        (list) => (list.length === 0 ? "no addresses" : list.map((entry) => `${entry.address} (IPv${entry.family})`).join(", ")),
      );
      const addresses = dns.ok ? dns.value : [];
      obs.dns = { ok: dns.ok && addresses.length > 0, families: [...new Set(addresses.map((entry) => entry.family))] };

      // 2. A connection, per address family — a broken IPv6 route can hang a request.
      for (const family of [4, 6]) {
        const target = addresses.find((entry) => entry.family === family);
        if (!target) {
          if (dns.ok) record.check(`TCP connect (IPv${family})`, family === 6, `Skipped: ${spec.host} has no IPv${family} address here.`, "warn");
          continue;
        }
        const connected = await attempt(
          `TCP connect ${target.address}:443 (IPv${family})`,
          () => network.connect(target.address, family, 443, R18_TCP_TIMEOUT_MS),
          () => "connected",
        );
        obs.tcp.push({ family, ok: connected.ok, timedOut: !connected.ok && isTimeoutError(connected.error) });
      }

      // 3. TLS.
      if (obs.tcp.some((entry) => entry.ok)) {
        const handshake = await attempt(
          "TLS handshake",
          () => network.tlsHandshake(spec.host, R18_TCP_TIMEOUT_MS),
          (tls) => `${tls.protocol}, certificate from ${tls.issuer}, valid to ${tls.validTo}, via ${tls.remoteAddress}`,
        );
        obs.tls = { ok: handshake.ok, timedOut: !handshake.ok && isTimeoutError(handshake.error) };
      }

      // 4 and 5. The home page, then the first page a lookup asks.
      obs.homepage = await page(network, record, attempt, "home", `GET ${spec.homeUrl}`, spec.homeUrl, spec.homeHeaders, (reply, kind) =>
        reply.status === 200 && (kind === "html" || kind === "json")
          ? { passed: true, detail: `HTTP 200, ${REPLY_KIND_LABELS[kind]}` }
          : { passed: false, detail: `HTTP ${reply.status}, ${REPLY_KIND_LABELS[kind]}` },
      );
      if (spec.firstPage) {
        const first = spec.firstPage;
        obs.api = await page(network, record, attempt, "lookup page", first.name(videoId), first.url(videoId), first.headers, first.judge);
      }

      // 6. The tool's own lookup, through its own client — every request it makes, listed.
      const requests: string[] = [];
      const lookup = await attempt(
        `Full lookup of ${videoId} (the tool's own client)`,
        () => spec.makeSource(watchRequests(spec.http, requests, now)).lookup(videoId),
        (movie: ScrapedMovie) => `${movie.id}: ${movie.title || "(no title)"}, after ${requests.length} request(s)`,
      );
      obs.lookup = lookup.ok ? { ok: true } : { ok: false, kind: lookup.error instanceof ScrapeError ? lookup.error.kind : "unknown" };

      // 7. The cover, as a run downloads it.
      if (lookup.ok && lookup.value.coverUrl !== "") {
        const coverUrl = lookup.value.coverUrl;
        await attempt(
          "Download the cover",
          () => downloadCover(watchRequests(covers, requests, now), coverUrl),
          (cover) => `${Math.round(cover.bytes.length / 1024)} KB from ${new URL(cover.url).host}`,
        );
      } else {
        record.check("Download the cover", false, lookup.ok ? `Skipped: ${info.label} lists no cover for it.` : "Skipped: the lookup found nothing.", "warn");
      }
      requests.forEach((line, index) => record.fact(`Tool request ${index + 1}`, line));

      verdict = diagnoseR18(obs);
      record.check("Diagnosis", verdict.status === "pass", verdict.text, verdict.status === "warn" ? "warn" : "fail");
    },
  };

  return { probe, verdict: () => verdict };
}

/** GETs one page as a step, records its telling headers, and judges the reply as a check. */
async function page(
  network: R18Network,
  record: DependencyRecorder,
  attempt: AttemptFn,
  factPrefix: string,
  name: string,
  url: string,
  headers: Record<string, string>,
  judge: Judge,
): Promise<HttpObservation> {
  const result = await attempt(
    name,
    () => network.get(url, headers, R18_HTTP_TIMEOUT_MS),
    (reply) => `HTTP ${reply.status}${reply.finalUrl !== url ? ` (ended at ${reply.finalUrl})` : ""}`,
  );
  if (!result.ok) {
    return { answered: false, timedOut: isTimeoutError(result.error), error: describeError(result.error) };
  }
  const reply = result.value;
  const kind = classifyReplyBody(reply.headers["content-type"] ?? "", reply.body);
  for (const [header, value] of tellingHeaders(reply.headers)) record.fact(`${factPrefix}: ${header}`, value);
  record.fact(`${factPrefix}: body starts`, bodySnippet(reply.body) || "(empty)");
  const verdict = judge(reply, kind);
  record.check(`${name}: what came back`, verdict.passed, verdict.detail, verdict.level ?? "fail");
  return { answered: true, status: reply.status, kind };
}

/** `http`, with every request listed as `200 · 312 ms · <url>` (or the error). */
function watchRequests(http: MetadataHttp, lines: string[], now: () => number): MetadataHttp {
  const watch = async <T extends { status: number }>(url: string, send: () => Promise<T>): Promise<T> => {
    const startedAt = now();
    try {
      const reply = await send();
      lines.push(`${reply.status} · ${formatMs(now() - startedAt)} · ${url}`);
      return reply;
    } catch (error) {
      lines.push(`no reply · ${formatMs(now() - startedAt)} · ${url} · ${describeError(error)}`);
      throw error;
    }
  };
  return {
    getText: (url, headers) => watch(url, () => http.getText(url, headers)),
    getBytes: (url, headers) => watch(url, () => http.getBytes(url, headers)),
    postForm: (url, fields, headers) => watch(`POST ${url}`, () => http.postForm(url, fields, headers)),
  };
}

/**
 * Runs the check on one source and returns it as a one-result `DependencyReport`, so
 * the screen and the CLI show it with the Dependency test's rows and report text. Its
 * status and summary are the diagnosis's, not the worst step's: an IPv6 failure beside
 * a working IPv4 is a warning, not a failure.
 */
export async function runR18Check(deps: R18CheckDeps, input: { videoId: string; source?: CheckSourceId }): Promise<DependencyReport> {
  const ranAt = deps.clock().toISOString();
  const wanted = input.source ?? "r18dev";
  const spec = deps.sources.find((candidate) => candidate.id === wanted);
  if (!spec) throw new Error(`No source "${wanted}" is wired for the check.`);
  const { probe, verdict } = createR18Probe(deps.network, spec, deps.covers, input.videoId, deps.now);
  const result = await runDependencyProbe(probe, deps.now, deps.log, () => deps.runtime().rssMb);
  const { status, text } = verdict();
  return { ranAt, runtime: deps.runtime(), status, results: [{ ...result, status, summary: text }] };
}
