"use server";

import { requireAdmin } from "../../../require-access";
import { deps } from "@/lib/wiring";
import { resolveVrVideoRoot, saveVrVideoRoot, type SaveVrVideoRootResult } from "@/lib/code-test";

// Code Tester -> VR Video's folder, on Application Configuration.
//
// Its own action rather than the admin shell's Save button, for the reason
// `system-log-actions.ts` gives: this is a `sys_app_settings` row, which the shell
// models as named fields rather than an open draft. Unlike the log switches it has its
// own Save, not a write per keystroke: a half-typed path is not a folder, and the save
// checks that the server can open what was typed.

/** The stored folder, blank when off. */
export async function loadVrVideoRootAction(): Promise<string> {
  await requireAdmin();
  return resolveVrVideoRoot(deps.settingsRepo.listSettings());
}

/** Saves the folder (blank = off). Refused, with the old value kept, when the server can't open it. */
export async function saveVrVideoRootAction(root: string): Promise<SaveVrVideoRootResult> {
  await requireAdmin();
  try {
    return await saveVrVideoRoot({ settingsRepo: deps.settingsRepo, storeFor: deps.codeTestVrVideoStoreFor }, root);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Could not save the folder." };
  }
}
