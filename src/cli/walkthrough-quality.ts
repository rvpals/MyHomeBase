// A walk-through's graphics quality from the terminal: the same use-cases as Exhibition
// settings and Library settings.
//
//   npm run cli -- walk-quality picture-gallery                  show it
//   npm run cli -- walk-quality video-library screen=standard headset=low turn=smooth
//
// Levels: low | standard | high. Turn: snap | smooth. Only the keys named change.

import {
  getWalkthroughQuality,
  saveWalkthroughQuality,
  walkthroughModuleSlugSchema,
  type WalkthroughQuality,
} from "@/lib/walkthrough-quality";
import { deps } from "@/lib/wiring";
import { messageOf } from "./error-message";

const USAGE = `Usage:
  walk-quality <picture-gallery|video-library>
  walk-quality <picture-gallery|video-library> [screen=<low|standard|high>] [headset=<low|standard|high>] [turn=<snap|smooth>]`;

function print(slug: string, quality: WalkthroughQuality): void {
  console.log(`${slug}: screen ${quality.screen}, headset ${quality.headset}, ${quality.headsetTurn} turning in a headset`);
}

export async function walkthroughQualityCommand(args: string[]): Promise<void> {
  const [rawSlug, ...pairs] = args;
  try {
    if (rawSlug === undefined) {
      console.error(USAGE);
      process.exitCode = 1;
      return;
    }
    const slug = walkthroughModuleSlugSchema.parse(rawSlug);
    const current = getWalkthroughQuality(deps.moduleRepo, deps.moduleSettingsRepo, slug);
    if (pairs.length === 0) {
      print(slug, current);
      return;
    }
    const next: Record<string, string> = { ...current };
    for (const pair of pairs) {
      const [key, value] = pair.split("=");
      const field = key === "turn" ? "headsetTurn" : key;
      if (!["screen", "headset", "headsetTurn"].includes(field) || value === undefined) {
        throw new Error(`Unknown setting "${pair}".\n${USAGE}`);
      }
      next[field] = value.trim().toLowerCase();
    }
    print(slug, saveWalkthroughQuality(deps.moduleRepo, deps.moduleSettingsRepo, slug, next as never));
  } catch (error) {
    console.error(messageOf(error));
    process.exitCode = 1;
  }
}
