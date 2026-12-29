// The Change history checklist from the terminal: the same use-cases as the ticks on
// Administration → About → Change history (migration 0221).
//
//   npm run cli -- change-checks                         list what isn't checked yet
//   npm run cli -- change-checks summary                 per-release progress
//   npm run cli -- change-checks check <key>[,<key>...]
//   npm run cli -- change-checks check --release 1       tick every item of a release
//   npm run cli -- change-checks uncheck <key>[,<key>...]
//   npm run cli -- change-checks uncheck --release 1
//
// `--release N` counts releases from the top of the log, 1 being the newest. The items
// are read from CHANGE_HISTORY.md in the working directory, the ticks from MYHOMEBASE_DB.

import {
  buildChangeChecklist,
  checklistProgress,
  getChangeHistory,
  getCheckedKeys,
  setChangeChecks,
  uncheckedItems,
} from "@/lib/change-history";
import { deps } from "@/lib/wiring";
import { messageOf } from "./error-message";
import { parseFlags } from "./parse-flags";

const USAGE = `Usage:
  change-checks [list]                      what isn't checked yet
  change-checks summary                     checked / total per release
  change-checks check <key>[,<key>...]      or: check --release <n>
  change-checks uncheck <key>[,<key>...]    or: uncheck --release <n>`;

export async function changeChecksCommand(args: string[]): Promise<void> {
  const [action, ...rest] = args;

  try {
    const { markdown } = getChangeHistory(deps.changeHistoryRepo);
    if (markdown === null) {
      console.error("No CHANGE_HISTORY.md in the working directory.");
      process.exitCode = 1;
      return;
    }
    const checklist = buildChangeChecklist(markdown);
    const checked = new Set(getCheckedKeys(deps.changeCheckRepo));

    switch (action) {
      case undefined:
      case "list": {
        const left = uncheckedItems(checklist, checked);
        if (left.length === 0) {
          console.log(`All ${checklist.items.length} items are checked.`);
          return;
        }
        console.log(`${left.length} of ${checklist.items.length} items not checked yet:`);
        let release = "";
        for (const item of left) {
          if (item.release !== release) {
            release = item.release;
            console.log(`\n## ${release}`);
          }
          console.log(`  ${item.key}  ${item.text}`);
        }
        return;
      }

      case "summary": {
        checklistProgress(checklist, checked).forEach((release, index) => {
          if (release.total === 0) return;
          const mark = release.checked === release.total ? "done" : "    ";
          console.log(
            `${String(index + 1).padStart(4)}  ${mark}  ${release.checked}/${release.total}  ${release.title}`,
          );
        });
        return;
      }

      case "check":
      case "uncheck": {
        const flags = parseFlags(rest);
        let keys: string[];
        if ("release" in flags) {
          const position = Number(flags.release);
          const release = checklist.releases[position - 1];
          if (!Number.isInteger(position) || !release) {
            throw new Error(
              `No release ${flags.release}. The log has ${checklist.releases.length}, 1 being the newest.`,
            );
          }
          keys = release.itemKeys;
          console.log(`## ${release.title}`);
        } else {
          keys = (rest[0] ?? "")
            .split(",")
            .map((part) => part.trim())
            .filter((part) => part !== "");
        }
        if (keys.length === 0) throw new Error("Which items? Pass keys or --release <n>.");

        const changed = setChangeChecks(
          deps.changeCheckRepo,
          { keys, checked: action === "check" },
          null,
        );
        console.log(`${action === "check" ? "Checked" : "Unchecked"} ${changed} of ${keys.length}.`);
        return;
      }

      default:
        console.error(`Unknown action: ${action}`);
        console.error(USAGE);
        process.exitCode = 1;
    }
  } catch (error) {
    console.error(messageOf(error));
    process.exitCode = 1;
  }
}
