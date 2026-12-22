// Home Products ↔ Document Library (migration 0216): the link use-cases against a real
// in-memory product schema and a hand-written fake of the library port.
import path from "node:path";
import { readFileSync } from "node:fs";
import Database from "better-sqlite3";
import { beforeEach, describe, expect, it } from "vitest";
import type { DocumentWithAttachments } from "@/lib/documents";
import { defaultProductDocumentTags, defaultProductDocumentTitle } from "./product-document-defaults";
import {
  fileProductDocument,
  linkProductDocument,
  listProductDocuments,
  unlinkProductDocument,
  type ProductDocumentLibrary,
} from "./product-documents";
import { SqliteProductRepository } from "./product-repository";
import { createProduct, deleteProducts, listProducts } from "./products";

function newProductRepo(): SqliteProductRepository {
  const db = new Database(":memory:");
  db.exec(`CREATE TABLE sys_modules (slug TEXT PRIMARY KEY, description TEXT NOT NULL DEFAULT '')`);
  for (const file of [
    "0211_create_household_products.sql",
    "0212_create_household_product_brands.sql",
    "0213_add_status_and_image2_to_household_products.sql",
    "0216_create_household_product_documents.sql",
  ]) {
    db.exec(readFileSync(path.join(process.cwd(), "migrations", file), "utf8"));
  }
  return new SqliteProductRepository(db);
}

/** An in-memory library. Files named `bad*` are refused, as an over-size file would be. */
class FakeLibrary implements ProductDocumentLibrary {
  docs = new Map<number, DocumentWithAttachments>();
  discarded: number[] = [];
  private nextId = 1;
  private nextAttachmentId = 1;

  createDocument(input: { title: string; categories: string[]; tags: string[] }): number {
    const id = this.nextId++;
    this.docs.set(id, {
      document: { id, title: input.title, description: "", categories: input.categories, tags: input.tags, createdBy: null, createdAt: "", updatedAt: "" },
      attachments: [],
    });
    return id;
  }

  async attachFile(documentId: number, fileName: string, data: Buffer): Promise<{ alsoIn: string[] }> {
    if (fileName.startsWith("bad")) throw new Error(`${fileName} is too large.`);
    const found = this.docs.get(documentId)!;
    found.attachments.push({
      id: this.nextAttachmentId++,
      documentId,
      fileName,
      originalName: fileName,
      relativePath: `doc_${documentId}/${fileName}`,
      mimeType: fileName.endsWith(".pdf") ? "application/pdf" : "application/zip",
      byteSize: data.byteLength,
      contentHash: "",
      sortOrder: found.attachments.length,
      createdAt: "",
    });
    return { alsoIn: fileName === "shared.pdf" ? ["Other manual"] : [] };
  }

  async discardDocument(documentId: number): Promise<void> {
    this.docs.delete(documentId);
    this.discarded.push(documentId);
  }

  getDocument(documentId: number): DocumentWithAttachments | undefined {
    return this.docs.get(documentId);
  }
}

const pdf = (name: string) => ({ name, data: Buffer.from("%PDF-1.4") });

describe("product documents", () => {
  let repo: SqliteProductRepository;
  let library: FakeLibrary;
  let productId: number;

  beforeEach(() => {
    repo = newProductRepo();
    library = new FakeLibrary();
    productId = createProduct(repo, {
      brand: "Bosch",
      productName: "Dishwasher",
      modelNumber: "SHX878",
      productType: "Appliance",
    }).id;
  });

  it("files an upload under Manuals by default, links it, and counts it on the list", async () => {
    const result = await fileProductDocument(repo, library, {
      productId,
      title: "Bosch Dishwasher SHX878 manual",
      files: [pdf("manual.pdf")],
    });

    expect(result.stored).toEqual(["manual.pdf"]);
    expect(library.getDocument(result.documentId)!.document.categories).toEqual(["Manuals"]);

    const links = listProductDocuments(repo, library, productId);
    expect(links).toHaveLength(1);
    expect(links[0]).toMatchObject({
      title: "Bosch Dishwasher SHX878 manual",
      missing: false,
      fileCount: 1,
      firstFile: { name: "manual.pdf", inline: true },
    });
    expect(listProducts(repo)[0]!.documentCount).toBe(1);
  });

  it("keeps the categories the reader chose and reports duplicates and partial failures", async () => {
    const result = await fileProductDocument(repo, library, {
      productId,
      title: "Warranty",
      categories: [" Warranty ", ""],
      files: [pdf("shared.pdf"), pdf("bad.pdf")],
    });

    expect(library.getDocument(result.documentId)!.document.categories).toEqual(["Warranty"]);
    expect(result.duplicates).toEqual([{ name: "shared.pdf", alsoIn: ["Other manual"] }]);
    expect(result.failed).toEqual([{ name: "bad.pdf", error: "bad.pdf is too large." }]);
  });

  it("throws the empty document away when no file could be stored", async () => {
    await expect(
      fileProductDocument(repo, library, { productId, title: "Manual", files: [pdf("bad.pdf")] }),
    ).rejects.toThrow("bad.pdf is too large.");

    expect(library.discarded).toEqual([1]);
    expect(listProductDocuments(repo, library, productId)).toEqual([]);
  });

  it("refuses an upload with no file, no title, or an unknown product", async () => {
    await expect(fileProductDocument(repo, library, { productId, title: "Manual", files: [] })).rejects.toThrow(
      "Choose a file to upload.",
    );
    await expect(fileProductDocument(repo, library, { productId, title: "  ", files: [pdf("a.pdf")] })).rejects.toThrow(
      "Give the document a title.",
    );
    await expect(
      fileProductDocument(repo, library, { productId: 999, title: "Manual", files: [pdf("a.pdf")] }),
    ).rejects.toThrow("That product no longer exists.");
    expect(library.docs.size).toBe(0);
  });

  it("links an existing document once, however often it is linked", () => {
    const documentId = library.createDocument({ title: "Receipt", categories: ["Receipts"], tags: [] });

    linkProductDocument(repo, library, { productId, documentId });
    linkProductDocument(repo, library, { productId, documentId });

    const links = listProductDocuments(repo, library, productId);
    expect(links).toHaveLength(1);
    expect(links[0]).toMatchObject({ title: "Receipt", firstFile: null, fileCount: 0 });
  });

  it("refuses to link a document that is not in the library, or to an unknown product", () => {
    expect(() => linkProductDocument(repo, library, { productId, documentId: 42 })).toThrow(
      "That document is not in the library.",
    );
    const documentId = library.createDocument({ title: "Receipt", categories: [], tags: [] });
    expect(() => linkProductDocument(repo, library, { productId: 999, documentId })).toThrow(
      "That product no longer exists.",
    );
  });

  it("shows a link whose document has left the library as missing, and can unlink it", () => {
    const documentId = library.createDocument({ title: "Manual", categories: [], tags: [] });
    linkProductDocument(repo, library, { productId, documentId });
    library.docs.delete(documentId);

    expect(listProductDocuments(repo, library, productId)).toEqual([
      { documentId, title: "", categories: [], missing: true, firstFile: null, fileCount: 0 },
    ]);
    expect(unlinkProductDocument(repo, { productId, documentId })).toBe(true);
    expect(unlinkProductDocument(repo, { productId, documentId })).toBe(false);
    expect(listProductDocuments(repo, library, productId)).toEqual([]);
  });

  it("drops a deleted product's links but leaves the documents", () => {
    const documentId = library.createDocument({ title: "Manual", categories: [], tags: [] });
    linkProductDocument(repo, library, { productId, documentId });

    deleteProducts(repo, [productId]);

    expect(repo.listProductDocumentIds(productId)).toEqual([]);
    expect(library.getDocument(documentId)).toBeDefined();
  });

  it("prefills an upload's title and tags from the product", () => {
    expect(defaultProductDocumentTitle({ brand: "Bosch", productName: "Dishwasher", modelNumber: "" })).toBe(
      "Bosch Dishwasher manual",
    );
    expect(defaultProductDocumentTags({ productType: " Appliance " })).toEqual(["Appliance"]);
    expect(defaultProductDocumentTags({ productType: "" })).toEqual([]);
  });
});
