"use server";

// Server actions for journal persons (migration 0189): the Meta Data → Person
// card, the "Map existing tag → person" tool, and the entry form's people field.
// Each one authorises first, then hands straight to a `@/lib/journal` use-case.

import { revalidatePath } from "next/cache";
import {
  clearPersonHeadshot,
  createPerson,
  deletePerson,
  linkPersonToEntries,
  listPersons,
  listPersonsForEntry,
  previewPersonTagMapping,
  setPersonHeadshot,
  updatePerson,
  type JournalPerson,
  type PersonTagMappingPreview,
  type SavePersonInput,
} from "@/lib/journal";
import type { ImageUploadInput } from "@/lib/shared/image-upload";
import { deps } from "@/lib/wiring";
import { requireModuleAccess } from "../../require-access";

const JOURNAL_MODULE_SLUG = "journal";
const JOURNAL_MODULE_PATH = "/modules/journal";

export interface PersonActionResult {
  ok: boolean;
  error?: string;
}

export interface PersonListResult extends PersonActionResult {
  persons?: JournalPerson[];
}

export interface SavePersonResult extends PersonActionResult {
  person?: JournalPerson;
}

export interface DeletePersonResult extends PersonActionResult {
  /** How many entries lost their link to the person. */
  unlinkedCount?: number;
}

export interface PersonTagPreviewResult extends PersonActionResult {
  preview?: PersonTagMappingPreview;
}

export interface LinkPersonResult extends PersonActionResult {
  createdCount?: number;
}

function toError(error: unknown, fallback: string): PersonActionResult {
  return { ok: false, error: error instanceof Error ? error.message : fallback };
}

/** Every person — for the entry form's picker, which loads its own options. */
export async function listJournalPersonsAction(): Promise<PersonListResult> {
  await requireModuleAccess(JOURNAL_MODULE_SLUG);
  try {
    return { ok: true, persons: listPersons(deps.journalPersonRepo) };
  } catch (error) {
    return toError(error, "Failed to load the people.");
  }
}

/** The people linked to one entry — the viewer's Misc Info and the editor's Misc tab. */
export async function listPersonsForEntryAction(entryId: number): Promise<PersonListResult> {
  await requireModuleAccess(JOURNAL_MODULE_SLUG);
  try {
    return { ok: true, persons: listPersonsForEntry(deps.journalPersonRepo, entryId) };
  } catch (error) {
    return toError(error, "Failed to load the entry's people.");
  }
}

/** Creates a person (no `id`) or updates one. */
export async function saveJournalPersonAction(
  id: number | undefined,
  input: SavePersonInput,
): Promise<SavePersonResult> {
  await requireModuleAccess(JOURNAL_MODULE_SLUG);
  let person: JournalPerson;
  try {
    person =
      id === undefined
        ? createPerson(deps.journalPersonRepo, input)
        : updatePerson(deps.journalPersonRepo, id, input);
  } catch (error) {
    return toError(error, "Failed to save the person.");
  }
  revalidatePath(JOURNAL_MODULE_PATH, "layout");
  return { ok: true, person };
}

export async function deleteJournalPersonAction(id: number): Promise<DeletePersonResult> {
  await requireModuleAccess(JOURNAL_MODULE_SLUG);
  let unlinkedCount: number;
  try {
    unlinkedCount = deletePerson(deps.journalPersonRepo, id);
  } catch (error) {
    return toError(error, "Failed to delete the person.");
  }
  revalidatePath(JOURNAL_MODULE_PATH, "layout");
  return { ok: true, unlinkedCount };
}

/**
 * Stores a headshot. Base64 for the same reason as every other image upload in
 * the app: it survives server-action serialization, and the use-case decodes it
 * and enforces the type and size limits.
 */
export async function saveJournalPersonHeadshotAction(
  id: number,
  mimeType: string,
  base64Data: string,
): Promise<PersonActionResult> {
  await requireModuleAccess(JOURNAL_MODULE_SLUG);
  try {
    setPersonHeadshot(deps.journalPersonRepo, id, { mimeType, base64Data } as ImageUploadInput);
  } catch (error) {
    return toError(error, "Failed to save the headshot.");
  }
  revalidatePath(JOURNAL_MODULE_PATH, "layout");
  return { ok: true };
}

export async function clearJournalPersonHeadshotAction(id: number): Promise<PersonActionResult> {
  await requireModuleAccess(JOURNAL_MODULE_SLUG);
  try {
    clearPersonHeadshot(deps.journalPersonRepo, id);
  } catch (error) {
    return toError(error, "Failed to remove the headshot.");
  }
  revalidatePath(JOURNAL_MODULE_PATH, "layout");
  return { ok: true };
}

/** "Map now": the entries carrying the tag, flagged where already linked. Writes nothing. */
export async function previewPersonTagMappingAction(
  tagName: string,
  personId: number,
): Promise<PersonTagPreviewResult> {
  await requireModuleAccess(JOURNAL_MODULE_SLUG);
  try {
    return { ok: true, preview: previewPersonTagMapping(deps.journalPersonRepo, tagName, personId) };
  } catch (error) {
    return toError(error, "Failed to find the entries with that tag.");
  }
}

/** "Create Links for # entries". */
export async function linkPersonToEntriesAction(
  personId: number,
  entryIds: number[],
): Promise<LinkPersonResult> {
  await requireModuleAccess(JOURNAL_MODULE_SLUG);
  let createdCount: number;
  try {
    createdCount = linkPersonToEntries(deps.journalPersonRepo, personId, entryIds);
  } catch (error) {
    return toError(error, "Failed to create the links.");
  }
  revalidatePath(JOURNAL_MODULE_PATH, "layout");
  return { ok: true, createdCount };
}
