import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE_NAME, completeGoogleLogin } from "@/lib/auth";
import { resolveSignupMode } from "@/lib/user";
import { deps } from "@/lib/wiring";
import { STATE_COOKIE_NAME } from "../state-cookie";

function redirectToLogin(request: NextRequest, error: string): NextResponse {
  return NextResponse.redirect(new URL(`/login?error=${error}`, request.url));
}

export async function GET(request: NextRequest) {
  if (!deps.googleOAuthClient) {
    return redirectToLogin(request, "google_failed");
  }

  const store = await cookies();
  const expectedState = store.get(STATE_COOKIE_NAME)?.value;
  store.delete(STATE_COOKIE_NAME);

  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");

  if (!code || !state || !expectedState || state !== expectedState) {
    return redirectToLogin(request, "google_failed");
  }

  let result;
  try {
    result = await completeGoogleLogin(code, deps.googleOAuthClient, deps.userRepo, deps.sessionRepo, {
      // Only `open`: the .env admin-recovery override never creates Google accounts.
      allowNewAccounts:
        resolveSignupMode(deps.settingsRepo.listSettings(), deps.adminOnlySignupOverride) === "open",
    });
  } catch {
    return redirectToLogin(request, "google_failed");
  }

  if (!result.ok) {
    const errorCode =
      result.reason === "account_disabled"
        ? "google_account_disabled"
        : result.reason === "signup_closed"
          ? "google_signup_closed"
          : "google_failed";
    return redirectToLogin(request, errorCode);
  }

  const response = NextResponse.redirect(new URL("/", request.url));
  response.cookies.set(SESSION_COOKIE_NAME, result.session.id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(result.session.expiresAt),
  });
  return response;
}
