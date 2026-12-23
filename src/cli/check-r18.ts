// Checks, from this server, every link Tools → Video Library Preparation needs to reach
// r18.dev — the same use-case as Admin → Code Tester → r18.dev check, from a terminal.
// Run it over SSH on the NAS: a laptop on another network proves nothing about the NAS.
//
// Usage:
//   npm run cli -- check-r18                 looks up IPX-535
//   npm run cli -- check-r18 --id ADN-574    looks up that ID
//
// Contacts r18.dev and DMM's image hosts. Exit code 1 when the diagnosis is a failure.

import { formatDependencyReport, r18CheckSchema, runR18Check } from "@/lib/code-test";
import { deps } from "@/lib/wiring";
import { parseFlags } from "./parse-flags";

export async function checkR18Command(args: string[]): Promise<void> {
  const flags = parseFlags(args);
  const parsed = r18CheckSchema.safeParse({ videoId: flags.id ?? "" });
  if (!parsed.success) {
    console.error(parsed.error.issues[0]?.message ?? "Not a valid video ID.");
    console.error("Usage: check-r18 [--id ADN-574]");
    process.exitCode = 1;
    return;
  }

  const report = await runR18Check(
    { ...deps.codeTestR18, now: () => performance.now(), clock: () => new Date(), log: deps.systemLogger },
    parsed.data,
  );
  console.log(formatDependencyReport(report, "r18.dev check"));
  process.exitCode = report.status === "fail" ? 1 : 0;
}
