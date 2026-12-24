// Checks, from this server, every link Tools → Video Library Preparation needs to reach
// a source — the same use-case as Admin → Code Tester → source check, from a terminal.
// Run it over SSH on the NAS: a laptop on another network proves nothing about the NAS.
//
// Usage:
//   npm run cli -- check-r18                                 r18.dev, looks up IPX-535
//   npm run cli -- check-r18 --id ADN-574                    r18.dev, that ID
//   npm run cli -- check-r18 --source javbus --id ADN-574    JavBus (or libredmm, jav321)
//
// Contacts the chosen source and, for the cover, its image host. Exit code 1 when the
// diagnosis is a failure.

import { CHECK_SOURCE_INFO, formatDependencyReport, r18CheckSchema, runR18Check } from "@/lib/code-test";
import { deps } from "@/lib/wiring";
import { parseFlags } from "./parse-flags";

export async function checkR18Command(args: string[]): Promise<void> {
  const flags = parseFlags(args);
  const parsed = r18CheckSchema.safeParse({ videoId: flags.id ?? "", source: flags.source ?? "r18dev" });
  if (!parsed.success) {
    console.error(parsed.error.issues[0]?.message ?? "Not a valid video ID.");
    console.error("Usage: check-r18 [--source r18dev|libredmm|javbus|jav321] [--id ADN-574]");
    process.exitCode = 1;
    return;
  }

  const report = await runR18Check(
    { ...deps.codeTestR18, now: () => performance.now(), clock: () => new Date(), log: deps.systemLogger },
    parsed.data,
  );
  console.log(formatDependencyReport(report, `${CHECK_SOURCE_INFO[parsed.data.source].label} check`));
  process.exitCode = report.status === "fail" ? 1 : 0;
}
