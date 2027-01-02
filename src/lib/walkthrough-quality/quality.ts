// Reading and saving a module's walk-through graphics quality. Three
// `sys_module_settings` rows per module, so no migration: a module with none draws
// the defaults (High on a screen, Standard and snap-turn in a headset).
//
// Set in each walk-through's Room settings (Min, 2027-01-01): Exhibitions' Exhibition
// settings, Library View's Library settings. A module setting, not a per-reader one,
// like the room dressing beside it: anyone granted the module may change it.

import { z } from "zod";
import {
  listModuleSettingsFor,
  saveModuleSettingsPartial,
  type ModuleSettingsRepository,
} from "@/lib/module-settings";
import { getModuleBySlug, type ModuleRepository } from "@/lib/modules";
import {
  DEFAULT_WALKTHROUGH_QUALITY,
  HEADSET_TURNS,
  WALKTHROUGH_MODULE_SLUGS,
  WALKTHROUGH_QUALITY_LEVELS,
  type WalkthroughModuleSlug,
  type WalkthroughQuality,
} from "./types";

export const WALKTHROUGH_QUALITY_KEYS = {
  screen: "walkthrough_quality_screen",
  headset: "walkthrough_quality_headset",
  headsetTurn: "walkthrough_headset_turn",
} as const;

export const walkthroughModuleSlugSchema = z.enum(WALKTHROUGH_MODULE_SLUGS, {
  message: "That module has no walk-through.",
});

export const walkthroughQualitySchema = z.object({
  screen: z.enum(WALKTHROUGH_QUALITY_LEVELS, { message: "Choose Low, Standard or High for a screen." }),
  headset: z.enum(WALKTHROUGH_QUALITY_LEVELS, { message: "Choose Low, Standard or High for a headset." }),
  headsetTurn: z.enum(HEADSET_TURNS, { message: "Choose snap or smooth turning." }),
});
export type WalkthroughQualityInput = z.input<typeof walkthroughQualitySchema>;

/**
 * The setting out of a module's rows, forgivingly: a missing, blank or hand-edited
 * value that isn't one of the choices falls back to its default rather than throwing.
 */
export function resolveWalkthroughQuality(rows: readonly { key: string; value: string }[]): WalkthroughQuality {
  const byKey = new Map(rows.map((row) => [row.key, row.value.trim().toLowerCase()]));
  const pick = <T extends string>(key: string, choices: readonly T[], fallback: T): T => {
    const value = byKey.get(key);
    return choices.includes(value as T) ? (value as T) : fallback;
  };
  return {
    screen: pick(WALKTHROUGH_QUALITY_KEYS.screen, WALKTHROUGH_QUALITY_LEVELS, DEFAULT_WALKTHROUGH_QUALITY.screen),
    headset: pick(WALKTHROUGH_QUALITY_KEYS.headset, WALKTHROUGH_QUALITY_LEVELS, DEFAULT_WALKTHROUGH_QUALITY.headset),
    headsetTurn: pick(WALKTHROUGH_QUALITY_KEYS.headsetTurn, HEADSET_TURNS, DEFAULT_WALKTHROUGH_QUALITY.headsetTurn),
  };
}

/** A module's setting. The defaults when the module isn't registered. */
export function getWalkthroughQuality(
  moduleRepo: ModuleRepository,
  settingsRepo: ModuleSettingsRepository,
  moduleSlug: WalkthroughModuleSlug,
): WalkthroughQuality {
  const appModule = getModuleBySlug(moduleRepo, walkthroughModuleSlugSchema.parse(moduleSlug));
  if (!appModule) return { ...DEFAULT_WALKTHROUGH_QUALITY };
  return resolveWalkthroughQuality(listModuleSettingsFor(settingsRepo, appModule.id));
}

/** Saves a module's setting whole, leaving its other settings alone. Returns it as stored. */
export function saveWalkthroughQuality(
  moduleRepo: ModuleRepository,
  settingsRepo: ModuleSettingsRepository,
  moduleSlug: WalkthroughModuleSlug,
  input: WalkthroughQualityInput,
): WalkthroughQuality {
  const slug = walkthroughModuleSlugSchema.parse(moduleSlug);
  const quality = walkthroughQualitySchema.parse(input);
  const appModule = getModuleBySlug(moduleRepo, slug);
  if (!appModule) throw new Error(`The ${slug} module is not registered.`);
  saveModuleSettingsPartial(settingsRepo, appModule.id, [
    { key: WALKTHROUGH_QUALITY_KEYS.screen, value: quality.screen, description: "Walk-through graphics quality on a screen." },
    { key: WALKTHROUGH_QUALITY_KEYS.headset, value: quality.headset, description: "Walk-through graphics quality in a VR headset." },
    { key: WALKTHROUGH_QUALITY_KEYS.headsetTurn, value: quality.headsetTurn, description: "Snap or smooth turning in a VR headset." },
  ]);
  return getWalkthroughQuality(moduleRepo, settingsRepo, slug);
}
