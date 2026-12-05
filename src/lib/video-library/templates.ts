// The Prefill Templates use-cases. The schema, types and apply rule are in `prefill.ts`;
// these are the reads and writes, callable identically from the web and the CLI.

import type { VideoLibraryRepository } from "./ports";
import {
  saveVideoPrefillTemplateSchema,
  type SaveVideoPrefillTemplateInput,
  type VideoPrefillTemplate,
} from "./prefill";

export function listVideoPrefillTemplates(repo: VideoLibraryRepository): VideoPrefillTemplate[] {
  return repo.listPrefillTemplates();
}

/** What the New Video form's picker offers: the enabled ones only. */
export function listEnabledVideoPrefillTemplates(repo: VideoLibraryRepository): VideoPrefillTemplate[] {
  return repo.listPrefillTemplates().filter((template) => template.isEnabled);
}

/** Creates or edits a template. Names are unique, case-insensitively. */
export function saveVideoPrefillTemplate(
  repo: VideoLibraryRepository,
  input: SaveVideoPrefillTemplateInput,
): VideoPrefillTemplate {
  const parsed = saveVideoPrefillTemplateSchema.parse(input);
  const clash = repo.getPrefillTemplateByName(parsed.name);
  if (clash && clash.id !== parsed.id) {
    throw new Error(`A prefill template named "${clash.name}" already exists.`);
  }
  if (parsed.id !== undefined && !repo.getPrefillTemplateById(parsed.id)) {
    throw new Error(`Prefill template ${parsed.id} no longer exists.`);
  }
  return repo.savePrefillTemplate(parsed);
}

export function deleteVideoPrefillTemplate(repo: VideoLibraryRepository, id: number): void {
  if (!Number.isInteger(id) || id <= 0) throw new Error(`A template id must be a positive whole number, got ${id}.`);
  repo.deletePrefillTemplate(id);
}

export function setVideoPrefillTemplateEnabled(
  repo: VideoLibraryRepository,
  id: number,
  isEnabled: boolean,
): VideoPrefillTemplate {
  if (!repo.getPrefillTemplateById(id)) throw new Error(`Prefill template ${id} no longer exists.`);
  return repo.setPrefillTemplateEnabled(id, isEnabled);
}
