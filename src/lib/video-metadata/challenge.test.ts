// The Cloudflare cases are Javinizer-Go's own (MIT, Copyright (c) 2026 Javinizer
// contributors), `internal/challengedetect/challenge_test.go`.
import { describe, expect, it } from "vitest";
import { isCloudflareChallengePage, isJavbusDriverVerifyPage, isProxyBlockPage } from "./challenge";

const CASES: [string, string, boolean][] = [
  ["empty", "", false],
  ["whitespace", " \n\t ", false],
  ["normal", "<html><head><title>ATID-712 | JavDB</title></head><body><h1>ATID-712</h1></body></html>", false],
  [
    "benign cf scripts",
    '<title>EYAN-172</title><div class="cf-turnstile"></div><input name="captcha"><script src="/cdn-cgi/challenge-platform/scripts/jsd/main.js"></script><script src="https://static.cloudflareinsights.com/beacon.min.js"></script>',
    false,
  ],
  ["title phrase non-cf", "<html><head><title>IPX-123 Just a moment | JavDB</title></head><body>Attention required</body></html>", false],
  ["spa just a moment", "<title>Just a moment...</title><div>Loading</div>", false],
  ["non-cf access denied", "<title>Access denied | Example</title>", false],
  ["cf docs title", "<title>Cloudflare Docs - Getting Started</title>", false],
  ["malformed title", "<titlebar>Just a moment...</titlebar><title", false],
  ["unclosed title tag", '<title lang="en"', false],
  ["missing closing title", "<title>Just a moment...", false],
  ["cf-error-details alone", '<div id="cf-error-details">err</div>', false],
  ["ray id alone", "<footer>Cloudflare Ray ID: 8a1b2c3d</footer>", false],
  ["orchestrate chl_page", '<script src="/cdn-cgi/challenge-platform/h/b/orchestrate/chl_page/v1?ray=a"></script>', true],
  [
    "orchestrate after jsd",
    '<script src="/cdn-cgi/challenge-platform/scripts/jsd/main.js"></script><script src="/cdn-cgi/challenge-platform/h/g/orchestrate/chl_page/v1"></script>',
    true,
  ],
  ["orchestrate chl_hr", "/cdn-cgi/challenge-platform/h/b/orchestrate/chl_hr/v1", true],
  ["orchestrate jsch", '<script src="/cdn-cgi/challenge-platform/h/g/orchestrate/jsch/v1"></script>', true],
  ["orchestrate managed", '<script src="/cdn-cgi/challenge-platform/h/b/orchestrate/managed/v1"></script>', true],
  ["cf_chl_opt", "<title>请稍候…</title><script>window._cf_chl_opt={};</script>", true],
  ["cf-browser-verification", '<div class="cf-browser-verification"></div>', true],
  ["cf-challenge", '<div id="cf-challenge-running"></div>', true],
  ["cf-please-wait", '<div id="cf-please-wait"></div>', true],
  ["cf-captcha-container", '<div class="cf-captcha-container"></div>', true],
  ["chk_jschl", '<form action="/cdn-cgi/l/chk_jschl"></form>', true],
  ["checking your browser", "Checking your browser before accessing example.com", true],
  ["enable js and cookies", "Enable JavaScript and cookies to continue", true],
  ["ddos protection", "DDoS protection by Cloudflare", true],
  ["just a moment + platform", "<title>Just a moment...</title><script>challenge-platform</script>", true],
  ["just a moment attrs", '<titlebar>x</titlebar><title dir="ltr">  Just   a   moment…  </title><div id="turnstile-wrapper"></div>', true],
  ["attention required cf", "<title>Attention Required! | Cloudflare</title>", true],
  ["attention required ray", "<title>Attention Required!</title><p>Ray ID: 1234</p>", true],
  ["access denied cf", "<title>Access denied | javdb.com used Cloudflare to restrict access</title>", true],
  ["please wait cf", "<title>Please Wait... | Cloudflare</title>", true],
  ["one more step captcha", "<title>One more step</title><p>captcha</p>", true],
  ["one more step cf", "<title>One more step | Cloudflare</title>", true],
  ["waf cf-error-details ray", '<div id="cf-error-details">Ray ID: 8a1b</div>', true],
  ["waf blocked ray", "<h1>Sorry, you have been blocked</h1><p>Cloudflare Ray ID: 8a1b</p>", true],
  ["waf rate limited ray", "<p>You are being rate limited</p><p>Cloudflare Ray ID: 8a1b</p>", true],
];

describe("isCloudflareChallengePage (Javinizer's table)", () => {
  it.each(CASES)("%s", (_name, body, want) => {
    expect(isCloudflareChallengePage(body)).toBe(want);
  });
});

describe("other walls", () => {
  it("spots JavBus's driver-verify page by its URL or its body", () => {
    expect(isJavbusDriverVerifyPage("", "https://www.javbus.com/doc/driver-verify?referer=/ABC-123")).toBe(true);
    expect(isJavbusDriverVerifyPage("<title>Age Verification JavBus - JavBus</title>")).toBe(true);
    expect(isJavbusDriverVerifyPage("<title>ABC-123 Title - JavBus</title>")).toBe(false);
  });

  it("spots a web filter's block page", () => {
    expect(isProxyBlockPage("<title>Web Site Blocked</title>")).toBe(true);
    expect(isProxyBlockPage("<title>r18.dev</title>")).toBe(false);
  });
});
