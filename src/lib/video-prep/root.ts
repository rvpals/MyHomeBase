import { listModuleSettingsFor, type ModuleSettingsRepository } from "../module-settings";
import { getModuleBySlug, type ModuleRepository } from "../modules";
import { VIDEO_PREP_MODULE_SLUG, resolveVideoPrepRoot } from "./settings";

/** The configured root folder, or `""` when none is set (the tool is then off). */
export function getVideoPrepRoot(moduleRepo: ModuleRepository, settingsRepo: ModuleSettingsRepository): string {
  const toolsModule = getModuleBySlug(moduleRepo, VIDEO_PREP_MODULE_SLUG);
  if (!toolsModule) return "";
  return resolveVideoPrepRoot(listModuleSettingsFor(settingsRepo, toolsModule.id));
}
