"use server";

// Web adapters for the Document Library's taxonomy combos and their groups (migration
// 0199). Each authorises first (inside the try, so a denial renders inline), calls the
// use-case — which parses its own input with the module's zod schema — and revalidates.
// No logic here; the CLI drives the same functions.

import { revalidatePath } from "next/cache";
import type { ImageUploadInput } from "@/lib/shared/image-upload";
import {
  clearDocumentComboGroupIcon,
  deleteDocumentCombo,
  deleteDocumentComboGroup,
  saveDocumentCombo,
  saveDocumentComboGroup,
  setDocumentComboGroupIcon,
  type SaveDocumentComboGroupInput,
  type SaveDocumentComboInput,
  type DocumentComboGroup,
  type DocumentTaxonomyCombo,
} from "@/lib/documents";
import { deps } from "@/lib/wiring";
import { requireModuleAccess } from "../../require-access";

/** The module these actions belong to, matched exactly by `requireModuleAccess`. */
const ACCESS_MODULE_SLUG = "documents";

export interface DocumentComboResult {
  ok: boolean;
  error?: string;
  combo?: DocumentTaxonomyCombo;
  group?: DocumentComboGroup;
}

function toErrorResult(error: unknown, fallback: string): DocumentComboResult {
  return { ok: false, error: error instanceof Error ? error.message : fallback };
}

/** The picker is on File a document and on Edit, the manager on Meta Data: the whole module. */
function refreshModule(): void {
  revalidatePath("/modules/documents", "layout");
}

export async function saveDocumentComboAction(input: SaveDocumentComboInput): Promise<DocumentComboResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    const combo = saveDocumentCombo(deps.documentsRepo, input);
    refreshModule();
    return { ok: true, combo };
  } catch (error) {
    return toErrorResult(error, "Could not save the combo.");
  }
}

export async function deleteDocumentComboAction(id: number): Promise<DocumentComboResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    deleteDocumentCombo(deps.documentsRepo, id);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not delete the combo.");
  }
}

export async function saveDocumentComboGroupAction(input: SaveDocumentComboGroupInput): Promise<DocumentComboResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    const group = saveDocumentComboGroup(deps.documentsRepo, input);
    refreshModule();
    return { ok: true, group };
  } catch (error) {
    return toErrorResult(error, "Could not save the group.");
  }
}

/** Deletes a group; its combos move to Ungrouped. */
export async function deleteDocumentComboGroupAction(id: number): Promise<DocumentComboResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    deleteDocumentComboGroup(deps.documentsRepo, id);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not delete the group.");
  }
}

/** Base64 as a plain argument, like the taxonomy icon actions: capped at 128 KB. */
export async function saveDocumentComboGroupIconAction(
  id: number,
  mimeType: string,
  base64Data: string,
): Promise<DocumentComboResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    setDocumentComboGroupIcon(deps.documentsRepo, id, { mimeType, base64Data } as ImageUploadInput);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not save the group icon.");
  }
}

export async function clearDocumentComboGroupIconAction(id: number): Promise<DocumentComboResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    clearDocumentComboGroupIcon(deps.documentsRepo, id);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not remove the group icon.");
  }
}
