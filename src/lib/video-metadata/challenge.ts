// Is this page a bot wall rather than the page asked for? A source that gets one says
// "blocked", never "not found": the video may well be there.
//
// The Cloudflare rules are ported from Javinizer-Go (MIT, Copyright (c) 2026 Javinizer
// contributors), `internal/challengedetect/challenge.go`; the JavBus driver-verify page
// from `scraper/javbus/javbus.go`. Pure.

const CLOUDFLARE = "cloudflare";
const CHALLENGE_PLATFORM = "/cdn-cgi/challenge-platform/";

const HIGH_CONFIDENCE = [
  "cf-browser-verification",
  "cf_chl_",
  "cf-challenge",
  "cf-please-wait",
  "cf-captcha-container",
  "cf_captcha_kind",
  "/cdn-cgi/l/chk_jschl",
  "checking your browser before accessing",
  "enable javascript and cookies to continue",
  "ddos protection by cloudflare",
];

const TITLE_CORROBORATION = [
  CLOUDFLARE,
  "/cdn-cgi/",
  "challenge-platform",
  "ray id",
  "cf-ray",
  "cf-error-details",
  "cf-wrapper",
  "turnstile",
  "captcha",
  "challenge-running",
  "challenge-stage",
  "challenge-error-text",
  "enable javascript",
  "checking if the site connection is secure",
  "verify you are human",
  "sorry, you have been blocked",
  "please complete the security check",
];

const BLOCK_WORDING = [
  "sorry, you have been blocked",
  "you are unable to access",
  "you are being rate limited",
  "please complete the security check",
  "why have i been blocked",
  "attention required",
];

const containsAny = (text: string, markers: readonly string[]) => markers.some((marker) => text.includes(marker));

function hasChallengeOrchestratePath(lower: string): boolean {
  let offset = 0;
  for (;;) {
    const index = lower.indexOf(CHALLENGE_PLATFORM, offset);
    if (index === -1) return false;
    let rest = lower.slice(index + CHALLENGE_PLATFORM.length);
    const end = rest.search(/["'<> \t\r\n)]/);
    if (end !== -1) rest = rest.slice(0, end);
    if (containsAny(rest, ["orchestrate/chl_", "orchestrate/jsch", "orchestrate/managed"])) return true;
    offset = index + CHALLENGE_PLATFORM.length;
  }
}

function extractTitle(lower: string): string {
  const match = /<title(?:[ \t\r\n][^>]*)?>([\s\S]*?)<\/title>/.exec(lower);
  return match ? match[1].trim() : "";
}

function isChallengeTitle(title: string): boolean {
  if (title === "") return false;
  const normalized = title.split(/\s+/).filter((word) => word !== "").join(" ");
  const trimmed = normalized.replace(/[.…! ]+$/, "");
  if (trimmed === "just a moment" || trimmed === "attention required" || trimmed === "one more step") return true;
  if (!normalized.includes(CLOUDFLARE)) return false;
  return ["attention required", "access denied", "please wait", "one more step"].some((start) => normalized.startsWith(start));
}

function hasCloudflareBlockSignature(lower: string): boolean {
  if (lower.includes("cf-error-details") && containsAny(lower, [CLOUDFLARE, "ray id", "cf-ray"])) return true;
  return lower.includes("cloudflare ray id") && containsAny(lower, BLOCK_WORDING);
}

/** Whether a body is a Cloudflare challenge or block page. */
export function isCloudflareChallengePage(body: string): boolean {
  const lower = body.trim().toLowerCase();
  if (lower === "") return false;
  if (hasChallengeOrchestratePath(lower) || containsAny(lower, HIGH_CONFIDENCE)) return true;
  if (isChallengeTitle(extractTitle(lower)) && containsAny(lower, TITLE_CORROBORATION)) return true;
  return hasCloudflareBlockSignature(lower);
}

/** Whether a body is JavBus's driver / age verification page (`/doc/driver-verify`). */
export function isJavbusDriverVerifyPage(body: string, finalUrl = ""): boolean {
  if (finalUrl.toLowerCase().includes("/doc/driver-verify")) return true;
  const lower = body.toLowerCase();
  return containsAny(lower, ["/doc/driver-verify", "age verification javbus", "driver verification", "driver-verify?referer="]);
}

/** Whether a body is a web filter's block page (a proxy between this server and the site). */
export function isProxyBlockPage(body: string): boolean {
  return /web\s*site\s*blocked/i.test(body);
}
