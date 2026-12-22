import { documentLibraryFor, type ProductDocumentLibrary } from "@/lib/household";
import { getModuleBySlug } from "@/lib/modules";
import { userHasModuleAccess, type User } from "@/lib/user";
import { deps } from "@/lib/wiring";
import { documentFiles, documentLimits } from "./documents-root";

// Home Products' linked documents (migration 0216) cross two modules: the product is
// Household's, the document is the Document Library's. Every read or change of a link
// needs BOTH. The actions check Household first, with `requireModuleAccess`, and then
// ask this whether the reader may also see Documents.
//
// A plain module rather than part of the `"use server"` actions file, which may only
// export async functions. The upload route uses it too.

/** The Document Library's full slug, matched exactly. */
export const DOCUMENTS_MODULE_SLUG = "documents";

/** Whether this reader holds the Document Library. Admins do by role. */
export function canUseDocuments(user: User): boolean {
  const appModule = getModuleBySlug(deps.moduleRepo, DOCUMENTS_MODULE_SLUG);
  return Boolean(appModule && userHasModuleAccess(user, appModule.id, deps.userRepo));
}

/** Throws unless the reader holds the Document Library. */
export function requireDocumentsToo(user: User): void {
  if (!canUseDocuments(user)) throw new Error("You don't have access to the Document Library.");
}

/** The library port over the real repository, share and limits, read per call. */
export function productDocumentLibrary(createdBy: number | null): ProductDocumentLibrary {
  return documentLibraryFor({
    repo: deps.documentsRepo,
    files: documentFiles(),
    limits: documentLimits(),
    createdBy,
  });
}
