import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE_NAME, getCurrentUser } from "@/lib/auth";
import { getSetting } from "@/lib/settings";
import { resolveSignupMode } from "@/lib/user";
import { deps } from "@/lib/wiring";
import { RegisterView } from "./view";

export default async function RegisterPage() {
  const sessionId = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const currentUser = getCurrentUser(sessionId, deps.sessionRepo, deps.userRepo);
  if (currentUser) redirect("/");

  // Signup closed (`allow_public_signup`, migration 0190): back to sign-in. The page
  // is only the courtesy half — `registerAction` refuses on its own either way.
  // `admin_only` (the .env recovery override) keeps the page, with the secret required.
  const signupMode = resolveSignupMode(deps.settingsRepo.listSettings(), deps.adminOnlySignupOverride);
  if (signupMode === "closed") redirect("/login");

  const appName = getSetting(deps.settingsRepo, "application_name")?.value ?? "MyHomeBase";

  return <RegisterView appName={appName} adminOnly={signupMode === "admin_only"} />;
}
