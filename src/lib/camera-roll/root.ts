import { listModuleSettingsFor, type ModuleSettingsRepository } from "../module-settings";
import { getModuleBySlug, type ModuleRepository } from "../modules";
import { CAMERA_ROLL_MODULE_SLUG, resolveCameraRollRoot } from "./settings";

/** The configured root folder, or `""` when none is set (the tool is then off). */
export function getCameraRollRoot(
  moduleRepo: ModuleRepository,
  settingsRepo: ModuleSettingsRepository,
): string {
  const toolsModule = getModuleBySlug(moduleRepo, CAMERA_ROLL_MODULE_SLUG);
  if (!toolsModule) return "";
  return resolveCameraRollRoot(listModuleSettingsFor(settingsRepo, toolsModule.id));
}
