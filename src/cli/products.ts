import {
  PRODUCT_LIST_KINDS,
  PRODUCT_STATUS_LABELS,
  createProduct,
  deleteProductListEntry,
  deleteProducts,
  getProduct,
  listProductPickLists,
  listProducts,
  parseProductStatus,
  saveProductListEntry,
  type ProductListKind,
  defaultProductDocumentTags,
  defaultProductDocumentTitle,
  documentLibraryFor,
  fileProductDocument,
  linkProductDocument,
  listProductDocuments,
  unlinkProductDocument,
} from "@/lib/household";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { getDocumentLimits, getDocumentSettings } from "@/lib/documents";
import { formatCents } from "@/lib/shared/money";
import { deps } from "@/lib/wiring";
import { parseFlags } from "./parse-flags";

/** The Document Library over the real share and limits. Filed with no user: the CLI. */
function cliDocumentLibrary() {
  const root = getDocumentSettings(deps.moduleRepo, deps.moduleSettingsRepo).documentRoot;
  return documentLibraryFor({
    repo: deps.documentsRepo,
    files: { store: deps.documentFileStore, root },
    limits: getDocumentLimits(deps.moduleRepo, deps.moduleSettingsRepo),
    createdBy: null,
  });
}

/**
 * Household → Home Products from the terminal: the same use-cases the web app calls.
 *
 *   products                                   list everything
 *   products --show 3                          print one product in full
 *   products --add "Dishwasher" --brand Bosch --model SHX878 --serial FD9901 \
 *            --type Appliance --vendor "Home Depot" --date 2026-03-14 --price 899.00 \
 *            --rating 8 --tags "kitchen, warranty" --link https://… [--status "not in use"]
 *   products --delete 3
 *   products --lists                           print the Types, Brands, Vendors and Tags lists
 *   products --add-to-list vendor --name "Costco"
 *   products --remove-from-list vendor --name "Costco"
 *   products --documents 3                     list the documents linked to #3
 *   products --attach-document 3 --file manual.pdf [--title T] [--category "Manuals"] [--tags "a, b"]
 *                                              file a new document (Manuals by default) and link it
 *   products --link-document 3 --document 17   link a document already in the library
 *   products --unlink-document 3 --document 17 remove the link; the document stays
 *
 * `--add` also takes `--description`, `--features`, `--specification` and `--note`, with
 * `\n` escapes for line breaks. The picture is web-only: the use-case takes decoded,
 * validated image bytes, and a file path is not that.
 */
export async function productsCommand(args: string[]): Promise<void> {
  const flags = parseFlags(args);
  const repo = deps.productRepo;

  try {
    if (flags.lists !== undefined) {
      const lists = listProductPickLists(repo);
      for (const [title, items] of [
        ["Types", lists.types],
        ["Brands", lists.brands],
        ["Vendors", lists.vendors],
        ["Tags", lists.tags],
      ] as const) {
        console.log(`${title}: ${items.length === 0 ? "(none)" : items.map((item) => item.name).join(", ")}`);
      }
      return;
    }

    const listKind = flags["add-to-list"] ?? flags["remove-from-list"];
    if (listKind !== undefined) {
      if (!(PRODUCT_LIST_KINDS as readonly string[]).includes(listKind)) {
        console.error(`The list must be one of: ${PRODUCT_LIST_KINDS.join(", ")}.`);
        process.exitCode = 1;
        return;
      }
      const name = flags.name ?? "";
      if (flags["add-to-list"] !== undefined) {
        saveProductListEntry(repo, { kind: listKind as ProductListKind, name, description: flags.description ?? "" });
        console.log(`Saved "${name}" in the ${listKind} list.`);
      } else {
        deleteProductListEntry(repo, listKind as ProductListKind, name);
        console.log(`Removed "${name}" from the ${listKind} list. Products that carry it keep it.`);
      }
      return;
    }

    if (flags.show) {
      const product = getProduct(repo, Number(flags.show));
      if (!product) {
        console.error(`No product with id ${flags.show}.`);
        process.exitCode = 1;
        return;
      }
      const line = (label: string, value: string) => {
        if (value) console.log(`${label.padEnd(15)} ${value}`);
      };
      console.log(`${product.brand ? `${product.brand} ` : ""}${product.productName}  [#${product.id}]`);
      line("Model Number", product.modelNumber);
      line("Serial Number", product.serialNumber);
      line("Type", product.productType);
      line("Link", product.linkUrl);
      line("Tags", product.tags.join(", "));
      line("Purchased From", product.purchasedFrom);
      line("Purchase Date", product.purchaseDate ?? "");
      line("Purchase Price", product.purchasePriceCents === null ? "" : formatCents(product.purchasePriceCents));
      line("My Rating", product.myRating === null ? "" : `${product.myRating}/10`);
      line("Status", PRODUCT_STATUS_LABELS[product.status]);
      line("Picture", product.hasImage ? "yes" : "");
      line("Picture 2", product.hasImage2 ? "yes" : "");
      for (const [label, text] of [
        ["Description", product.description],
        ["Features", product.features],
        ["Specification", product.specification],
        ["Note", product.personalNote],
      ] as const) {
        if (text) console.log(`\n${label}:\n${text}`);
      }
      return;
    }

    if (flags.add) {
      const unescape = (value: string | undefined) => (value ?? "").replace(/\\n/g, "\n");
      const product = createProduct(repo, {
        productName: flags.add,
        brand: flags.brand ?? "",
        modelNumber: flags.model ?? "",
        serialNumber: flags.serial ?? "",
        productType: flags.type ?? "",
        linkUrl: flags.link ?? "",
        purchasedFrom: flags.vendor ?? "",
        purchaseDate: flags.date ?? null,
        purchasePrice: flags.price ?? null,
        myRating: flags.rating ?? null,
        description: unescape(flags.description),
        features: unescape(flags.features),
        specification: unescape(flags.specification),
        personalNote: unescape(flags.note),
        tags: (flags.tags ?? "").split(",").map((tag) => tag.trim()).filter((tag) => tag !== ""),
        // "In use" / "not in use" / "no"… as a CSV cell takes it; absent means in use.
        status: parseProductStatus(flags.status ?? ""),
      });
      console.log(`Added #${product.id}: ${product.productName}.`);
      return;
    }

    // Linked documents (migration 0216).
    if (flags.documents) {
      const links = listProductDocuments(repo, cliDocumentLibrary(), Number(flags.documents));
      if (links.length === 0) console.log("No documents linked.");
      for (const link of links) {
        console.log(
          link.missing
            ? `#${link.documentId}\t(no longer in the library)`
            : `#${link.documentId}\t${link.title}\t${link.categories.join(", ")}\t${link.fileCount} file(s)`,
        );
      }
      return;
    }

    if (flags["attach-document"]) {
      const productId = Number(flags["attach-document"]);
      const product = getProduct(repo, productId);
      if (!product) throw new Error(`No product with id ${productId}.`);
      const filePath = flags.file ?? "";
      if (!filePath) throw new Error("Give the file with --file <path>.");
      const result = await fileProductDocument(repo, cliDocumentLibrary(), {
        productId,
        title: flags.title ?? defaultProductDocumentTitle(product),
        categories: (flags.category ?? "").split(","),
        tags: flags.tags !== undefined ? flags.tags.split(",") : defaultProductDocumentTags(product),
        files: [{ name: path.basename(filePath), data: await readFile(filePath) }],
      });
      console.log(`Filed document #${result.documentId} and linked it to #${productId}.`);
      for (const duplicate of result.duplicates) {
        console.log(`Note: ${duplicate.name} is also filed in ${duplicate.alsoIn.join(", ")}.`);
      }
      return;
    }

    if (flags["link-document"] || flags["unlink-document"]) {
      const productId = Number(flags["link-document"] ?? flags["unlink-document"]);
      const documentId = Number(flags.document);
      if (flags["link-document"]) {
        const link = linkProductDocument(repo, cliDocumentLibrary(), { productId, documentId });
        console.log(`Linked "${link.title}" to #${productId}.`);
      } else {
        const removed = unlinkProductDocument(repo, { productId, documentId });
        console.log(removed ? `Unlinked document #${documentId}. It stays in the library.` : "That link did not exist.");
      }
      return;
    }

    if (flags.delete) {
      const deleted = deleteProducts(repo, [Number(flags.delete)]);
      console.log(deleted === 1 ? `Deleted #${flags.delete}.` : `No product with id ${flags.delete}.`);
      return;
    }

    const products = listProducts(repo);
    if (products.length === 0) {
      console.log("No products yet.");
      return;
    }
    for (const product of products) {
      const price = product.purchasePriceCents === null ? "" : formatCents(product.purchasePriceCents);
      console.log(
        [`#${product.id}`, product.brand, product.productName, product.modelNumber, product.purchaseDate ?? "", price, product.status === "not-in-use" ? "(not in use)" : ""]
          .filter((part) => part !== "")
          .join("\t"),
      );
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : "The products command failed.");
    process.exitCode = 1;
  }
}
