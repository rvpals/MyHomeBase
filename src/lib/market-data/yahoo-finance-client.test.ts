// The HTTP adapter, exercised against a stubbed `fetch`. Everything else in this
// module is tested through hand-written fakes; this file exists because two
// specific bugs in the crumb handshake were invisible from that level — both
// failed silently and left an empty list rather than an error.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { YahooFinanceClient } from "./yahoo-finance-client";

const CRUMB = "test-crumb-value";
const COOKIE = "A3=d=abc123&s=xyz; Path=/; Domain=.yahoo.com";

interface StubOptions {
  /** Reject the crumb request unless a browser User-Agent is sent. */
  requireUserAgent?: boolean;
}

/** Counts of each endpoint, so a test can assert how often it was called. */
interface StubCounts {
  cupcake: number;
  getcrumb: number;
  quoteSummary: number;
  unauthorized: number;
}

function stubYahoo(options: StubOptions = {}): StubCounts {
  const counts: StubCounts = { cupcake: 0, getcrumb: 0, quoteSummary: 0, unauthorized: 0 };

  vi.stubGlobal("fetch", async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    const headers = new Headers(init?.headers);
    const userAgent = headers.get("User-Agent") ?? "";

    if (url.includes("fc.yahoo.com/cupcake")) {
      counts.cupcake += 1;
      // Yahoo really does answer 404 here; the cookie is the point, not the body.
      return new Response("", { status: 404, headers: { "set-cookie": COOKIE } });
    }

    if (url.includes("/v1/test/getcrumb")) {
      counts.getcrumb += 1;
      if (options.requireUserAgent && !userAgent.includes("Mozilla")) {
        return new Response("Too Many Requests\r\n", { status: 429 });
      }
      return new Response(CRUMB, { status: 200 });
    }

    if (url.includes("/v10/finance/quoteSummary")) {
      counts.quoteSummary += 1;
      const sentCrumb = new URL(url).searchParams.get("crumb");
      // Yahoo pairs the crumb with the cookie it was minted for. A request
      // carrying one without the other is exactly the mismatch the
      // single-flight refresh exists to prevent.
      if (sentCrumb !== CRUMB || !headers.get("Cookie")) {
        counts.unauthorized += 1;
        return Response.json(
          { finance: { result: null, error: { code: "Unauthorized" } } },
          { status: 401 },
        );
      }
      return Response.json({
        quoteSummary: {
          result: [
            {
              earningsHistory: {
                history: [
                  {
                    quarter: { raw: 1_759_190_400 },
                    epsActual: { raw: 1.85 },
                    epsEstimate: { raw: 1.77 },
                  },
                ],
              },
            },
          ],
        },
      });
    }

    // The chart endpoint — no dividends or splits, which is a valid answer.
    return Response.json({ chart: { result: [{ meta: {}, timestamp: [], indicators: {} }] } });
  });

  return counts;
}

beforeEach(() => stubYahoo());
afterEach(() => vi.unstubAllGlobals());

describe("YahooFinanceClient crumb handshake", () => {
  it("sends a browser User-Agent, without which the crumb endpoint 429s", async () => {
    // Restub with the guard switched on: the default undici agent gets thrown out.
    vi.unstubAllGlobals();
    stubYahoo({ requireUserAgent: true });

    const events = await new YahooFinanceClient().getEvents("AAPL", "1y");

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ kind: "earnings", epsActualCents: 185 });
  });

  it("refreshes the crumb once when several calls race for it", async () => {
    vi.unstubAllGlobals();
    const counts = stubYahoo();
    const client = new YahooFinanceClient();

    // Two quoteSummary-backed reads at once, which is what opening the dialog
    // does. Before the single-flight fix each refreshed the crumb, and the
    // second overwrote the cookie the first was mid-flight with.
    const [first, second] = await Promise.all([
      client.getEvents("AAPL", "1y"),
      client.getEvents("MSFT", "1y"),
    ]);

    expect(counts.getcrumb).toBe(1);
    expect(counts.cupcake).toBe(1);
    expect(counts.unauthorized).toBe(0);
    expect(first).toHaveLength(1);
    expect(second).toHaveLength(1);
  });

  it("reuses the crumb across later calls instead of refetching it", async () => {
    vi.unstubAllGlobals();
    const counts = stubYahoo();
    const client = new YahooFinanceClient();

    await client.getEvents("AAPL", "1y");
    await client.getEvents("AAPL", "1y");

    expect(counts.getcrumb).toBe(1);
  });

  it("reports no earnings rather than throwing when the provider stays hostile", async () => {
    vi.unstubAllGlobals();
    vi.stubGlobal("fetch", async (input: string | URL) => {
      const url = String(input);
      if (url.includes("/v8/finance/chart")) {
        return Response.json({ chart: { result: [{ meta: {}, timestamp: [], indicators: {} }] } });
      }
      return new Response("nope", { status: 503 });
    });

    // An events strip is a nice-to-have; a dead quoteSummary must not fail the
    // whole request.
    await expect(new YahooFinanceClient().getEvents("AAPL", "1y")).resolves.toEqual([]);
  });
});

describe("YahooFinanceClient getQuote", () => {
  /** Stub the chart endpoint with the given meta; count quoteSummary calls. */
  function stubChart(meta: Record<string, unknown>): { quoteSummary: number } {
    const counts = { quoteSummary: 0 };
    vi.unstubAllGlobals();
    vi.stubGlobal("fetch", async (input: string | URL) => {
      const url = String(input);
      if (url.includes("/v8/finance/chart")) {
        return Response.json({ chart: { result: [{ meta, indicators: {} }] } });
      }
      if (url.includes("/v10/finance/quoteSummary")) {
        counts.quoteSummary += 1;
        return Response.json({
          quoteSummary: { result: [{ summaryDetail: { trailingAnnualDividendRate: { raw: 1.04 } } }] },
        });
      }
      if (url.includes("/v1/test/getcrumb")) return new Response(CRUMB, { status: 200 });
      return new Response("", { status: 404, headers: { "set-cookie": COOKIE } });
    });
    return counts;
  }

  it("throws rather than returning a NaN price when the meta has no price", async () => {
    const counts = stubChart({ shortName: "Delisted Co" });

    await expect(new YahooFinanceClient().getQuote("GONE")).rejects.toThrow("No quote price for GONE.");
    // A dead ticker shouldn't also spend the dividend lookup.
    expect(counts.quoteSummary).toBe(0);
  });

  it("treats a dividend rate of 0 as an answer and makes no second request", async () => {
    const counts = stubChart({ regularMarketPrice: 424.76, trailingAnnualDividendRate: 0 });

    const quote = await new YahooFinanceClient().getQuote("TSLA");

    expect(quote.priceCents).toBe(42476);
    expect(quote.dividendRateCents).toBe(0);
    expect(counts.quoteSummary).toBe(0);
  });

  it("falls back to quoteSummary when the meta omits the dividend rate", async () => {
    const counts = stubChart({ regularMarketPrice: 346.85 });

    const quote = await new YahooFinanceClient().getQuote("AAPL");

    expect(quote.priceCents).toBe(34685);
    expect(quote.dividendRateCents).toBe(104);
    expect(counts.quoteSummary).toBe(1);
  });

  it("reads the header fields — names, ranges, session — off the chart meta", async () => {
    stubChart({
      regularMarketPrice: 428.19,
      trailingAnnualDividendRate: 3.32,
      shortName: "Microsoft Corporation",
      longName: "Microsoft Corporation",
      fullExchangeName: "NasdaqGS",
      instrumentType: "EQUITY",
      regularMarketDayHigh: 443.05,
      regularMarketDayLow: 427.95,
      regularMarketVolume: 25_730_043,
      regularMarketTime: 1_797_282_001,
      fiftyTwoWeekHigh: 559.15,
      fiftyTwoWeekLow: 349.2,
      currentTradingPeriod: { regular: { start: 1_797_258_600, end: 1_797_282_000 } },
    });

    const quote = await new YahooFinanceClient().getQuote("MSFT");

    expect(quote).toMatchObject({
      longName: "Microsoft Corporation",
      exchangeName: "NasdaqGS",
      instrumentType: "EQUITY",
      dayHighCents: 44305,
      dayLowCents: 42795,
      fiftyTwoWeekHighCents: 55915,
      fiftyTwoWeekLowCents: 34920,
      volume: 25_730_043,
      marketTime: 1_797_282_001,
      sessionStart: 1_797_258_600,
      sessionEnd: 1_797_282_000,
    });
  });

  it("leaves the header fields undefined when the meta omits them", async () => {
    stubChart({ regularMarketPrice: 10, trailingAnnualDividendRate: 0, fiftyTwoWeekHigh: 0 });

    const quote = await new YahooFinanceClient().getQuote("XYZ");

    expect(quote.longName).toBeUndefined();
    expect(quote.exchangeName).toBeUndefined();
    // A 0 high is the provider's placeholder, not a range.
    expect(quote.fiftyTwoWeekHighCents).toBeUndefined();
    expect(quote.fiftyTwoWeekLowCents).toBeUndefined();
    expect(quote.volume).toBeUndefined();
    expect(quote.sessionStart).toBeUndefined();
    // No meta high/low and no bars: the day range stays 0, as before.
    expect(quote.dayHighCents).toBe(0);
    expect(quote.dayLowCents).toBe(0);
  });

  it("gives up on a request that never answers, with a readable error", async () => {
    vi.unstubAllGlobals();
    // Hangs until the timeout's signal aborts it, the way a stalled socket does.
    vi.stubGlobal(
      "fetch",
      (_input: string | URL, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        }),
    );

    await expect(new YahooFinanceClient({ timeoutMs: 20 }).getQuote("AAPL")).rejects.toThrow(
      "Yahoo didn't answer within 0.02s.",
    );
  });

  it("waits and retries once after a 429", async () => {
    vi.unstubAllGlobals();
    let chartCalls = 0;
    vi.stubGlobal("fetch", async (input: string | URL) => {
      if (!String(input).includes("/v8/finance/chart")) return new Response("", { status: 404 });
      chartCalls += 1;
      if (chartCalls === 1) return new Response("Too Many Requests", { status: 429 });
      return Response.json({
        chart: { result: [{ meta: { regularMarketPrice: 10, trailingAnnualDividendRate: 0 } }] },
      });
    });

    const quote = await new YahooFinanceClient({ backoffMs: 0 }).getQuote("AAPL");

    expect(chartCalls).toBe(2);
    expect(quote.priceCents).toBe(1000);
  });

  it("retries a 429 only once, then reports it", async () => {
    vi.unstubAllGlobals();
    let chartCalls = 0;
    vi.stubGlobal("fetch", async () => {
      chartCalls += 1;
      return new Response("Too Many Requests", { status: 429 });
    });

    await expect(new YahooFinanceClient({ backoffMs: 0 }).getQuote("AAPL")).rejects.toThrow(
      "Yahoo quote AAPL: HTTP 429",
    );
    expect(chartCalls).toBe(2);
  });

  it("fails the quote on a malformed body instead of returning junk", async () => {
    vi.unstubAllGlobals();
    vi.stubGlobal("fetch", async () => new Response("<html>not json</html>", { status: 200 }));

    await expect(new YahooFinanceClient().getQuote("AAPL")).rejects.toThrow();
  });
});
