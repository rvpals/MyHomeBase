import { listModuleSettingsFor, type ModuleSettingsRepository } from "../module-settings";
import { getModuleBySlug, type ModuleRepository } from "../modules";
import { FILE_CENTER_MODULE_SLUG, resolveFileCenterRoot } from "./settings";

/**
 * The configured root folder, or `""` when none is set (File Center is then off).
 *
 * Read per call by every adapter, so a root the admin just changed applies to the next
 * click with no restart.
 */
export function getFileCenterRoot(
  moduleRepo: ModuleRepository,
  settingsRepo: ModuleSettingsRepository,
): string {
  const toolsModule = getModuleBySlug(moduleRepo, FILE_CENTER_MODULE_SLUG);
  if (!toolsModule) return "";
  return resolveFileCenterRoot(listModuleSettingsFor(settingsRepo, toolsModule.id));
}
