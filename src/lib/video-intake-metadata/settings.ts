// Video Library → Intake with metadata's own settings (Min, 2026-12-28): a CLONE of the
// Intake's, so changing one never changes the other. "Share the intake folder and ffmpeg
// path and clone the rest": the intake folder, the library folder and ffmpeg are read
// from the Video Library's settings; the queue limit is this process's own.
//
// Its two erase switches went on 2026-12-29 (Min): the working folder is always removed
// when the run ends (work-folder.ts). Their old rows, if any, are simply no longer read.
//
// `sys_module_settings` rows on the video-library module, like the Intake's — no table,
// no migration. A missing row means the default.

import {
  listModuleSettingsFor,
  saveModuleSettingsPartial,
  type ModuleSettingEntry,
  type ModuleSettingsRepository,
} from "@/lib/module-settings";
import { getModuleBySlug, type ModuleRepository } from "@/lib/modules";
import { DEFAULT_INTAKE_QUEUE_LIMIT, intakeQueueLimitSchema } from "@/lib/video-library/intake-queue";
import { z } from "zod";

/** Its rows live on the Video Library module, whose access its actions check. */
export const INTAKE_METADATA_MODULE_SLUG = "video-library";

export const INTAKE_METADATA_SETTING_KEYS = {
  /** Clone of `intake_queue_limit`: how many videos the queue holds. */
  queueLimit: "intake_metadata_queue_limit",
} as const;

export interface IntakeMetadataSettings {
  queueLimit: number;
}

/** Reads the settings out of the module's rows, defaulting anything absent or out of range. Never throws. */
export function resolveIntakeMetadataSettings(rows: readonly { key: string; value: string }[]): IntakeMetadataSettings {
  const byKey = new Map(rows.map((row) => [row.key, row.value]));
  const rawLimit = byKey.get(INTAKE_METADATA_SETTING_KEYS.queueLimit);
  const limit = rawLimit === undefined || rawLimit.trim() === "" ? undefined : intakeQueueLimitSchema.safeParse(rawLimit.trim());
  return {
    queueLimit: limit?.success ? limit.data : DEFAULT_INTAKE_QUEUE_LIMIT,
  };
}

export function getIntakeMetadataSettings(
  moduleRepo: ModuleRepository,
  settingsRepo: ModuleSettingsRepository,
): IntakeMetadataSettings {
  const appModule = getModuleBySlug(moduleRepo, INTAKE_METADATA_MODULE_SLUG);
  if (!appModule) return resolveIntakeMetadataSettings([]);
  return resolveIntakeMetadataSettings(listModuleSettingsFor(settingsRepo, appModule.id));
}

/** A change from the Configuration card, the rest left as stored. */
export const intakeMetadataSettingsChangeSchema = z
  .object({
    queueLimit: intakeQueueLimitSchema.optional(),
  })
  .strict();

/** Saves a change. Returns the settings as stored. Throws a worded error on bad input. */
export function setIntakeMetadataSettings(
  moduleRepo: ModuleRepository,
  settingsRepo: ModuleSettingsRepository,
  rawChange: unknown,
): IntakeMetadataSettings {
  const change = intakeMetadataSettingsChangeSchema.parse(rawChange);
  const appModule = getModuleBySlug(moduleRepo, INTAKE_METADATA_MODULE_SLUG);
  if (!appModule) throw new Error("The Video Library module is not registered.");
  const entries: ModuleSettingEntry[] = [];
  if (change.queueLimit !== undefined) {
    entries.push({
      key: INTAKE_METADATA_SETTING_KEYS.queueLimit,
      value: String(change.queueLimit),
      description: "Intake with metadata: how many videos its queue holds at once.",
    });
  }
  if (entries.length > 0) saveModuleSettingsPartial(settingsRepo, appModule.id, entries);
  return getIntakeMetadataSettings(moduleRepo, settingsRepo);
}
