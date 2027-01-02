// The application's HOME URL from the terminal: the same use-cases as Administration →
// Configuration → Application → HOME URL (migration 0230).
//
//   npm run cli -- home-url                                   show it
//   npm run cli -- home-url https://home.example.com          set it
//   npm run cli -- home-url --clear                           clear it
//
// Links the app hands out (a shared exhibition) are this address with a path appended.

import { getHomeUrl, setHomeUrl } from "@/lib/settings";
import { deps } from "@/lib/wiring";
import { messageOf } from "./error-message";

export async function homeUrlCommand(args: string[]): Promise<void> {
  const [raw] = args;
  try {
    if (raw === undefined) {
      const url = getHomeUrl(deps.settingsRepo);
      console.log(url === "" ? "HOME URL: (not set)" : `HOME URL: ${url}`);
      return;
    }
    const result = setHomeUrl(deps.settingsRepo, raw === "--clear" ? "" : raw);
    if (!result.ok) {
      console.error(result.error);
      process.exitCode = 1;
      return;
    }
    console.log(result.value === "" ? "HOME URL cleared." : `HOME URL set to ${result.value}`);
  } catch (error) {
    console.error(messageOf(error));
    process.exitCode = 1;
  }
}
