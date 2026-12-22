// Home Products ↔ Document Library (migration 0216).
//
// A product links to any number of documents: a manual, a warranty, a receipt. The
// documents live in the Document Library like any other; this file only links them,
// and files a new one when the reader uploads from the product editor.
//
// The Document Library is reached through a narrow port, `ProductDocumentLibrary`,
// rather than its repository: the use-cases below only need "file one", "attach a
// file", "throw away an empty one" and "read one", and a port that small has a
// four-method fake. `documentLibraryFor` builds the real one from the Documents
// module's front door, so nothing here reaches into its internals.

import { z } from "zod";
import {
  DOCUMENT_TITLE_MAX_LENGTH,
  addAttachment,
  createDocument,
  deleteDocument,
  getDocument,
  isInlineRenderable,
  type DocumentFiles,
  type DocumentLimitsInput,
  type DocumentsRepository,
  type DocumentWithAttachments,
} from "@/lib/documents";
import type { ProductRepository } from "./product-ports";
import { DEFAULT_PRODUCT_DOCUMENT_CATEGORY, type ProductDocumentLink } from "./product-types";

/** What the product use-cases need from the Document Library. */
export interface ProductDocumentLibrary {
  /** Files a new document with no files yet; returns its id. */
  createDocument(input: { title: string; categories: string[]; tags: string[] }): number;
  /** Stores one file on a document; returns the titles of documents already holding these bytes. */
  attachFile(documentId: number, fileName: string, data: Buffer): Promise<{ alsoIn: string[] }>;
  /** Permanently removes a document this flow just created and could not fill. */
  discardDocument(documentId: number): Promise<void>;
  /** The document with its files, or `undefined` when it is not in the library. */
  getDocument(documentId: number): DocumentWithAttachments | undefined;
}

/** The real library, over the Documents module's own use-cases. */
export function documentLibraryFor(deps: {
  repo: DocumentsRepository;
  files: DocumentFiles;
  limits: DocumentLimitsInput;
  /** Who is filing, for the document's attribution. `null` from the CLI. */
  createdBy: number | null;
}): ProductDocumentLibrary {
  return {
    createDocument: (input) =>
      createDocument(deps.repo, { ...input, description: "" }, deps.createdBy).id,
    attachFile: async (documentId, fileName, data) => {
      const result = await addAttachment(deps.repo, deps.files, deps.limits, {
        documentId,
        fileName,
        data,
      });
      return { alsoIn: [...new Set(result.duplicates.map((match) => match.documentTitle))] };
    },
    discardDocument: (documentId) =>
      deleteDocument(deps.repo, deps.files, { id: documentId, deleteFiles: true }),
    getDocument: (documentId) => getDocument(deps.repo, documentId),
  };
}

const productIdSchema = z.number().int().positive("Pick a product.");
const documentIdSchema = z.number().int().positive("Pick a document.");

/** A category or tag list from a boundary: trimmed, blanks dropped. */
const nameListSchema = z
  .array(z.string())
  .default([])
  .transform((names) => names.map((name) => name.trim()).filter((name) => name.length > 0));

/** Linking or unlinking one document. */
export const productDocumentLinkSchema = z.object({
  productId: productIdSchema,
  documentId: documentIdSchema,
});
export type ProductDocumentLinkInput = z.input<typeof productDocumentLinkSchema>;

/**
 * Filing a new document from the product editor. Categories default to Manuals when
 * none are given: the reader can change them, but an empty list falls back rather
 * than filing an uncategorised document.
 */
export const fileProductDocumentSchema = z.object({
  productId: productIdSchema,
  title: z
    .string()
    .trim()
    .min(1, "Give the document a title.")
    .max(DOCUMENT_TITLE_MAX_LENGTH, `Keep the title under ${DOCUMENT_TITLE_MAX_LENGTH} characters.`),
  categories: nameListSchema.transform((names) =>
    names.length > 0 ? names : [DEFAULT_PRODUCT_DOCUMENT_CATEGORY],
  ),
  tags: nameListSchema,
  files: z
    .array(z.object({ name: z.string().min(1), data: z.instanceof(Buffer) }))
    .min(1, "Choose a file to upload."),
});
export type FileProductDocumentInput = z.input<typeof fileProductDocumentSchema>;

export interface FileProductDocumentResult {
  documentId: number;
  /** Files stored. */
  stored: string[];
  /** Files that could not be stored, with why. The document keeps the ones that were. */
  failed: { name: string; error: string }[];
  /** Files whose exact bytes were already in the library, and where. Advisory. */
  duplicates: { name: string; alsoIn: string[] }[];
}

function requireProduct(repo: ProductRepository, productId: number): void {
  if (!repo.getProductById(productId)) throw new Error("That product no longer exists.");
}

function toLink(documentId: number, found: DocumentWithAttachments | undefined): ProductDocumentLink {
  if (!found) {
    return { documentId, title: "", categories: [], missing: true, firstFile: null, fileCount: 0 };
  }
  const first = found.attachments[0];
  return {
    documentId,
    title: found.document.title,
    categories: found.document.categories,
    missing: false,
    firstFile: first
      ? { attachmentId: first.id, name: first.originalName, inline: isInlineRenderable(first.mimeType) }
      : null,
    fileCount: found.attachments.length,
  };
}

/** A product's linked documents, oldest link first. A document no longer there is `missing`. */
export function listProductDocuments(
  repo: ProductRepository,
  library: ProductDocumentLibrary,
  productId: number,
): ProductDocumentLink[] {
  const id = productIdSchema.parse(productId);
  return repo.listProductDocumentIds(id).map((documentId) => toLink(documentId, library.getDocument(documentId)));
}

/** Links a document already in the library. Linking it twice is harmless. */
export function linkProductDocument(
  repo: ProductRepository,
  library: ProductDocumentLibrary,
  input: ProductDocumentLinkInput,
): ProductDocumentLink {
  const { productId, documentId } = productDocumentLinkSchema.parse(input);
  requireProduct(repo, productId);
  const found = library.getDocument(documentId);
  if (!found) throw new Error("That document is not in the library.");
  repo.linkProductDocument(productId, documentId);
  return toLink(documentId, found);
}

/** Removes a link. The document stays in the library. Returns whether there was one. */
export function unlinkProductDocument(repo: ProductRepository, input: ProductDocumentLinkInput): boolean {
  const { productId, documentId } = productDocumentLinkSchema.parse(input);
  return repo.unlinkProductDocument(productId, documentId);
}

/**
 * Files a new document in the library from the uploaded files and links it.
 *
 * Document first, then files, then the link. Files are stored one at a time and a
 * failure is collected rather than thrown, as the Documents upload route does. If
 * **no** file could be stored, the empty document is thrown away and the first error
 * is raised: an empty "manual" in the library would be worse than nothing.
 */
export async function fileProductDocument(
  repo: ProductRepository,
  library: ProductDocumentLibrary,
  input: FileProductDocumentInput,
): Promise<FileProductDocumentResult> {
  const parsed = fileProductDocumentSchema.parse(input);
  requireProduct(repo, parsed.productId);

  const documentId = library.createDocument({
    title: parsed.title,
    categories: parsed.categories,
    tags: parsed.tags,
  });

  const stored: string[] = [];
  const failed: { name: string; error: string }[] = [];
  const duplicates: { name: string; alsoIn: string[] }[] = [];
  for (const file of parsed.files) {
    try {
      const { alsoIn } = await library.attachFile(documentId, file.name, file.data);
      stored.push(file.name);
      if (alsoIn.length > 0) duplicates.push({ name: file.name, alsoIn });
    } catch (error) {
      failed.push({ name: file.name, error: error instanceof Error ? error.message : "Upload failed." });
    }
  }

  if (stored.length === 0) {
    await library.discardDocument(documentId);
    throw new Error(failed[0]?.error ?? "No file could be stored.");
  }

  repo.linkProductDocument(parsed.productId, documentId);
  return { documentId, stored, failed, duplicates };
}
