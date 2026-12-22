// Home Products: use-case and repository tests against a real in-memory SQLite built
// from the module's own migration, so the schema under test is the one the app has.
import path from "node:path";
import { readFileSync } from "node:fs";
import Database from "better-sqlite3";
import { beforeEach, describe, expect, it } from "vitest";
import { SqliteProductRepository } from "./product-repository";
import { MAX_PRODUCT_BRAND_LOGO_BYTES } from "./product-types";
import {
  applyProductImageChanges,
  clearProductBrandLogo,
  clearProductImage,
  createProduct,
  deleteProductListEntry,
  deleteProducts,
  getProduct,
  getProductBrandLogo,
  getProductImage,
  setProductBrandLogo,
  setProductsStatus,
  listProductBrands,
  listProductPickLists,
  listProducts,
  saveProductListEntry,
  setProductImage,
  updateProduct,
} from "./products";

/** A fresh database with the Home Products tables. */
function newProductRepo(): SqliteProductRepository {
  const db = new Database(":memory:");
  // 0211 also updates Household's description, so the table it touches must exist.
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

const DISHWASHER = {
  brand: "Bosch",
  productName: "Dishwasher",
  modelNumber: "SHX878",
  serialNumber: "FD9901",
  productType: "Appliance",
  linkUrl: "https://example.com/bosch-shx878",
  description: "Quiet.",
  features: "Third rack\nWi-Fi",
  specification: "44 dB",
  purchasedFrom: "Home Depot",
  purchaseDate: "2026-03-14",
  purchasePrice: "$1,049.99",
  personalNote: "Installed by Dave.",
  myRating: 8,
  tags: ["Kitchen", "warranty", "kitchen"],
};

/** A one-pixel PNG, base64. */
const PNG_PIXEL =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

describe("Home Products use-cases", () => {
  let repo: SqliteProductRepository;
  beforeEach(() => {
    repo = newProductRepo();
  });

  it("creates a product with every field, price in cents and tags de-duplicated", () => {
    const product = createProduct(repo, DISHWASHER);

    expect(product).toMatchObject({
      brand: "Bosch",
      productName: "Dishwasher",
      serialNumber: "FD9901",
      purchasePriceCents: 104999,
      purchaseDate: "2026-03-14",
      myRating: 8,
      features: "Third rack\nWi-Fi",
      hasImage: false,
      tags: ["kitchen", "warranty"],
    });
  });

  it("adds new Type, vendor and tag names to their lists, keeping a listed spelling", () => {
    saveProductListEntry(repo, { kind: "vendor", name: "HOME DEPOT" });
    const product = createProduct(repo, DISHWASHER);

    // The vendor took the listed spelling; Type and tags were added as new names.
    expect(product.purchasedFrom).toBe("HOME DEPOT");
    const lists = listProductPickLists(repo);
    expect(lists.types.map((item) => item.name)).toEqual(["Appliance"]);
    expect(lists.vendors.map((item) => item.name)).toEqual(["HOME DEPOT"]);
    expect(lists.tags.map((item) => item.name)).toEqual(["kitchen", "warranty"]);
  });

  it("leaves the optional fields as not recorded when blank", () => {
    const product = createProduct(repo, { productName: "Kettle", purchasePrice: "", myRating: "" });

    expect(product.purchasePriceCents).toBeNull();
    expect(product.purchaseDate).toBeNull();
    expect(product.myRating).toBeNull();
    expect(product.productType).toBe("");
  });

  it("accepts a price of zero, which is a real price", () => {
    expect(createProduct(repo, { productName: "Free sample", purchasePrice: "0" }).purchasePriceCents).toBe(0);
  });

  it("refuses a product with no name", () => {
    expect(() => createProduct(repo, { productName: "  " })).toThrow("A product needs a name.");
  });

  it("refuses a rating outside 1-10, a bad price, a bad date and a non-web link", () => {
    expect(() => createProduct(repo, { productName: "X", myRating: 11 })).toThrow();
    expect(() => createProduct(repo, { productName: "X", purchasePrice: "12.345" })).toThrow();
    expect(() => createProduct(repo, { productName: "X", purchaseDate: "2026-02-30" })).toThrow();
    expect(() => createProduct(repo, { productName: "X", linkUrl: "javascript:alert(1)" })).toThrow();
  });

  it("updates every field and replaces the tags", () => {
    const created = createProduct(repo, DISHWASHER);
    const updated = updateProduct(repo, created.id, { ...DISHWASHER, productName: "Dishwasher 800", tags: ["laundry"] });

    expect(updated.productName).toBe("Dishwasher 800");
    expect(updated.tags).toEqual(["laundry"]);
  });

  it("throws when updating an unknown product", () => {
    expect(() => updateProduct(repo, 999, DISHWASHER)).toThrow("No product with id 999.");
  });

  it("lists summaries without the long text, and the full record has it", () => {
    const created = createProduct(repo, DISHWASHER);
    const [summary] = listProducts(repo);

    expect(summary).not.toHaveProperty("features");
    expect(getProduct(repo, created.id)?.features).toBe("Third rack\nWi-Fi");
  });

  it("deletes products with their tag links and reports how many went", () => {
    const first = createProduct(repo, DISHWASHER);
    const second = createProduct(repo, { productName: "Kettle" });

    expect(deleteProducts(repo, [first.id, second.id, 999])).toBe(2);
    expect(listProducts(repo)).toEqual([]);
  });

  it("suggests each brand once, whatever its case", () => {
    createProduct(repo, { productName: "A", brand: "Bosch" });
    createProduct(repo, { productName: "B", brand: "bosch" });
    createProduct(repo, { productName: "C", brand: "Dyson" });

    expect(listProductBrands(repo)).toHaveLength(2);
  });

  it("stores, serves and clears a picture, refusing a non-image", async () => {
    const product = createProduct(repo, DISHWASHER);
    await setProductImage(repo, product.id, { mimeType: "image/png", base64Data: PNG_PIXEL });

    expect(getProduct(repo, product.id)?.hasImage).toBe(true);
    expect(getProductImage(repo, product.id)?.mimeType).toBe("image/png");

    clearProductImage(repo, product.id);
    expect(getProductImage(repo, product.id)).toBeUndefined();

    await expect(
      setProductImage(repo, product.id, { mimeType: "image/svg+xml" as never, base64Data: PNG_PIXEL }),
    ).rejects.toThrow();
  });

  it("keeps a product's text when its name is deleted from a list", () => {
    const product = createProduct(repo, DISHWASHER);
    deleteProductListEntry(repo, "type", "appliance");

    expect(listProductPickLists(repo).types).toEqual([]);
    expect(getProduct(repo, product.id)?.productType).toBe("Appliance");
  });

  it("updates a listed name's description rather than adding a second spelling", () => {
    saveProductListEntry(repo, { kind: "type", name: "Appliance" });
    saveProductListEntry(repo, { kind: "type", name: "appliance", description: "Big kit" });

    expect(listProductPickLists(repo).types).toMatchObject([{ name: "Appliance", description: "Big kit" }]);
  });

  it("adds a product's brand to the Brands list, keeping a listed spelling", () => {
    saveProductListEntry(repo, { kind: "brand", name: "BOSCH" });
    const product = createProduct(repo, DISHWASHER);
    createProduct(repo, { productName: "Vacuum", brand: "Dyson" });

    expect(product.brand).toBe("BOSCH");
    expect(listProductPickLists(repo).brands.map((brand) => brand.name)).toEqual(["BOSCH", "Dyson"]);
    expect(listProductBrands(repo)).toEqual(["BOSCH", "Dyson"]);
  });

  it("stores, serves and clears a brand logo by name, refusing bad input", () => {
    createProduct(repo, DISHWASHER);
    const before = listProductPickLists(repo).brands[0];
    expect(before).toMatchObject({ name: "Bosch", hasIcon: false });

    setProductBrandLogo(repo, "bosch", { mimeType: "image/png", base64Data: PNG_PIXEL });
    const withLogo = listProductPickLists(repo).brands[0];
    expect(withLogo.hasIcon).toBe(true);
    expect(getProductBrandLogo(repo, withLogo.id)?.mimeType).toBe("image/png");

    clearProductBrandLogo(repo, "Bosch");
    expect(getProductBrandLogo(repo, withLogo.id)).toBeUndefined();

    expect(() =>
      setProductBrandLogo(repo, "Bosch", { mimeType: "image/svg+xml" as never, base64Data: PNG_PIXEL }),
    ).toThrow();
    expect(() =>
      setProductBrandLogo(repo, "Nobody", { mimeType: "image/png", base64Data: PNG_PIXEL }),
    ).toThrow(/No brand/);
    expect(() => clearProductBrandLogo(repo, " ")).toThrow();
  });

  it("refuses a brand logo over the size cap", () => {
    saveProductListEntry(repo, { kind: "brand", name: "Bosch" });
    const big = Buffer.alloc(MAX_PRODUCT_BRAND_LOGO_BYTES + 1).toString("base64");
    expect(() => setProductBrandLogo(repo, "Bosch", { mimeType: "image/png", base64Data: big })).toThrow();
  });

  it("still suggests a product brand deleted from the Brands list", () => {
    createProduct(repo, DISHWASHER);
    deleteProductListEntry(repo, "brand", "Bosch");

    expect(listProductPickLists(repo).brands).toEqual([]);
    expect(listProductBrands(repo)).toEqual(["Bosch"]);
  });

  it("starts a product in use, and an update without a status keeps the stored one", () => {
    const product = createProduct(repo, DISHWASHER);
    expect(product.status).toBe("in-use");

    updateProduct(repo, product.id, { ...DISHWASHER, status: "not-in-use" });
    expect(getProduct(repo, product.id)?.status).toBe("not-in-use");

    // No status given, as a CSV without a Status column: unchanged.
    updateProduct(repo, product.id, DISHWASHER);
    expect(getProduct(repo, product.id)?.status).toBe("not-in-use");
  });

  it("marks several products' status at once, refusing a bad status or no ids", () => {
    const a = createProduct(repo, { productName: "A" });
    const b = createProduct(repo, { productName: "B" });

    expect(setProductsStatus(repo, [a.id, b.id, 999], "not-in-use")).toBe(2);
    expect(listProducts(repo).map((row) => row.status)).toEqual(["not-in-use", "not-in-use"]);

    expect(() => setProductsStatus(repo, [a.id], "broken" as never)).toThrow();
    expect(() => setProductsStatus(repo, [], "in-use")).toThrow();
  });

  it("stores Product Image 2 apart from the first picture", async () => {
    const product = createProduct(repo, DISHWASHER);
    await setProductImage(repo, product.id, { mimeType: "image/png", base64Data: PNG_PIXEL }, undefined, 2);

    expect(listProducts(repo)[0]).toMatchObject({ hasImage: false, hasImage2: true });
    expect(getProductImage(repo, product.id, 2)?.mimeType).toBe("image/png");
    expect(getProductImage(repo, product.id, 1)).toBeUndefined();

    clearProductImage(repo, product.id, 2);
    expect(getProductImage(repo, product.id, 2)).toBeUndefined();
    expect(() => getProductImage(repo, product.id, 3 as never)).toThrow();
  });

  it("applies both pictures' changes in one call, logging each step's time", async () => {
    const product = createProduct(repo, DISHWASHER);
    await setProductImage(repo, product.id, { mimeType: "image/png", base64Data: PNG_PIXEL }, undefined, 2);
    const lines: string[] = [];
    const log = { debug: (_source: string, message: string | (() => string)) => void lines.push(typeof message === "function" ? message() : message) };

    await applyProductImageChanges(
      repo,
      product.id,
      [
        { slot: 1, kind: "set", image: { mimeType: "image/png", base64Data: PNG_PIXEL } },
        { slot: 2, kind: "clear" },
      ],
      undefined,
      log,
    );

    expect(getProductImage(repo, product.id, 1)?.mimeType).toBe("image/png");
    expect(getProductImage(repo, product.id, 2)).toBeUndefined();
    expect(lines.some((line) => /slot 1 resized in \d+ ms/.test(line))).toBe(true);
    expect(lines.at(-1)).toMatch(/pictures done in \d+ ms/);
  });

  it("writes no picture when any of them is bad, and refuses a repeated slot", async () => {
    const product = createProduct(repo, DISHWASHER);

    await expect(
      applyProductImageChanges(repo, product.id, [
        { slot: 1, kind: "set", image: { mimeType: "image/png", base64Data: PNG_PIXEL } },
        { slot: 2, kind: "set", image: { mimeType: "image/svg+xml" as never, base64Data: PNG_PIXEL } },
      ]),
    ).rejects.toThrow();
    expect(getProductImage(repo, product.id, 1)).toBeUndefined();

    await expect(
      applyProductImageChanges(repo, product.id, [
        { slot: 1, kind: "clear" },
        { slot: 1, kind: "clear" },
      ]),
    ).rejects.toThrow(/only once/);
    await expect(applyProductImageChanges(repo, 999, [{ slot: 1, kind: "clear" }])).rejects.toThrow(/No product/);
  });

  it("refuses a blank list name and an unknown list", () => {
    expect(() => saveProductListEntry(repo, { kind: "type", name: " " })).toThrow();
    expect(() => deleteProductListEntry(repo, "colour" as never, "Red")).toThrow();
  });
});
