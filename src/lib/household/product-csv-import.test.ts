import { beforeEach, describe, expect, it } from "vitest";
import {
  autoMapProductHeaders,
  defaultProductFieldOptions,
  importProductsCsv,
  planProductImport,
  testProductImport,
} from "./product-csv-import";
import path from "node:path";
import { readFileSync } from "node:fs";
import Database from "better-sqlite3";
import { SqliteProductRepository } from "./product-repository";
import { createProduct, listProductPickLists, listProducts } from "./products";

/**
 * A fresh database from the real migration. Built here rather than imported from
 * products.test.ts, because importing a test file runs its tests a second time.
 */
function newProductRepo(): SqliteProductRepository {
  const db = new Database(":memory:");
  db.exec(`CREATE TABLE sys_modules (slug TEXT PRIMARY KEY, description TEXT NOT NULL DEFAULT '')`);
  // 0212 too: saving a product registers its brand on the Brands list. 0213 adds status.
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

const HEADER = "Brand,Product Name,Model,Serial Number,Price,Purchase Date,Tags,Vendor";
const MAPPING = {
  "0": "brand",
  "1": "productName",
  "2": "modelNumber",
  "3": "serialNumber",
  "4": "purchasePrice",
  "5": "purchaseDate",
  "6": "tags",
  "7": "purchasedFrom",
};
const OPTIONS = { "5": { dateFormat: "M/D/YYYY" }, "6": { delimiter: ";" } };

function csv(...rows: string[]): string {
  return [HEADER, ...rows].join("\n");
}

describe("autoMapProductHeaders", () => {
  it("maps recognised headers and seeds each field's default options", () => {
    const { columnMapping, fieldOptions } = autoMapProductHeaders(HEADER.split(","));

    expect(columnMapping).toEqual(MAPPING);
    expect(fieldOptions["5"]).toEqual(defaultProductFieldOptions("purchaseDate"));
    expect(fieldOptions["6"]).toEqual({ delimiter: "," });
  });

  it("leaves an unrecognised header unmapped rather than guessing", () => {
    expect(autoMapProductHeaders(["Product Name", "Warranty months"]).columnMapping).toEqual({
      "0": "productName",
    });
  });
});

describe("importProductsCsv", () => {
  let repo: SqliteProductRepository;
  beforeEach(() => {
    repo = newProductRepo();
  });

  it("imports rows, parsing price, date and tags, and adds new names to the lists", () => {
    const summary = importProductsCsv(
      repo,
      csv('Bosch,Dishwasher,SHX878,FD9901,"$1,049.99",3/14/2026,kitchen;warranty,Home Depot'),
      MAPPING,
      OPTIONS,
    );

    expect(summary.importedCount).toBe(1);
    expect(listProducts(repo)[0]).toMatchObject({
      purchasePriceCents: 104999,
      purchaseDate: "2026-03-14",
      tags: ["kitchen", "warranty"],
      purchasedFrom: "Home Depot",
    });
    expect(listProductPickLists(repo).vendors.map((item) => item.name)).toEqual(["Home Depot"]);
  });

  it("skips a row whose serial number is already stored, ignoring case", () => {
    createProduct(repo, { productName: "Old name", serialNumber: "fd9901" });
    const summary = importProductsCsv(repo, csv("Bosch,Dishwasher,SHX878,FD9901,,,,"), MAPPING, OPTIONS);

    expect(summary.skippedCount).toBe(1);
    expect(summary.results[0].reason).toContain("serial number");
  });

  it("matches on brand + name + model when the row has no serial number", () => {
    createProduct(repo, { productName: "Kettle", brand: "Breville", modelNumber: "BKE820" });
    const plan = planProductImport(
      repo,
      csv("breville,kettle,bke820,,,,,", "Breville,Kettle,OTHER,,,,,"),
      MAPPING,
      OPTIONS,
    );

    expect(plan.rows.map((row) => row.action)).toEqual(["skip", "create"]);
  });

  it("overwrites the matched product when asked, keeping the plan and the import in step", () => {
    const stored = createProduct(repo, { productName: "Dishwasher", serialNumber: "FD9901" });
    const file = csv("Bosch,Dishwasher 800,SHX878,FD9901,,,,");

    const plan = planProductImport(repo, file, MAPPING, OPTIONS, { overwrite: true });
    expect(plan.rows[0]).toMatchObject({ action: "update", productId: stored.id });

    const summary = importProductsCsv(repo, file, MAPPING, OPTIONS, { overwrite: true });
    expect(summary.updatedCount).toBe(1);
    expect(listProducts(repo)[0].productName).toBe("Dishwasher 800");
  });

  it("reports a row with no product name, a bad price or a bad date as a skip, with a reason", () => {
    const summary = importProductsCsv(
      repo,
      csv("Bosch,,M1,S1,,,,", "Bosch,Fridge,M2,S2,lots,,,", "Bosch,Oven,M3,S3,,14th March,,"),
      MAPPING,
      OPTIONS,
    );

    expect(summary.skippedCount).toBe(3);
    expect(summary.results.map((result) => result.rowNumber)).toEqual([2, 3, 4]);
    expect(summary.results[1].reason).toBe("Enter the price in dollars, like 249.99.");
  });

  it("reads a Status column, and reports an unknown status as a skip", () => {
    const file = ["Product Name,Status", "Kettle,Not in-Use", "Toaster,In-Use", "Fan,broken"].join("\n");
    const summary = importProductsCsv(repo, file, { "0": "productName", "1": "status" }, {});

    expect(summary.skippedCount).toBe(1);
    expect(summary.results.find((result) => result.status === "skipped")?.reason).toMatch(/not a status/);
    expect(listProducts(repo).map((row) => [row.productName, row.status])).toEqual([
      ["Kettle", "not-in-use"],
      ["Toaster", "in-use"],
    ]);
  });

  it("imports a whole-number 0 rating as unrated when '0 is blank' is ticked", () => {
    const file = ["Product Name,Rating", "Kettle,0", "Toaster,00", "Fan,7", "Lamp,0.0"].join("\n");
    const summary = importProductsCsv(
      repo,
      file,
      { "0": "productName", "1": "myRating" },
      { "1": { zeroIsBlank: true } },
    );

    // "0.0" is not a whole-number zero, so it goes to the 1-10 check and fails.
    expect(summary.skippedCount).toBe(1);
    expect(summary.results.find((result) => result.status === "skipped")?.rowNumber).toBe(5);
    expect(listProducts(repo).map((row) => [row.productName, row.myRating])).toEqual([
      ["Fan", 7],
      ["Kettle", null],
      ["Toaster", null],
    ]);
  });

  it("refuses a 0 rating when '0 is blank' is not ticked", () => {
    const file = ["Product Name,Rating", "Kettle,0"].join("\n");
    const summary = importProductsCsv(repo, file, { "0": "productName", "1": "myRating" }, {});

    expect(summary.skippedCount).toBe(1);
    expect(summary.results[0].reason).toMatch(/My Rating must be/);
  });

  it("keeps a stored status when an overwrite has no Status column", () => {
    const stored = createProduct(repo, { productName: "Dishwasher", serialNumber: "FD9901", status: "not-in-use" });
    importProductsCsv(repo, csv("Bosch,Dishwasher 800,SHX878,FD9901,,,,"), MAPPING, OPTIONS, { overwrite: true });

    expect(listProducts(repo).find((row) => row.id === stored.id)?.status).toBe("not-in-use");
  });

  it("drops rows the reader unticked, rather than reporting them", () => {
    const summary = importProductsCsv(repo, csv("Bosch,A,,,,,,", "Bosch,B,,,,,,"), MAPPING, OPTIONS, {
      excludedRowIndexes: [0],
    });

    expect(summary.importedCount).toBe(1);
    expect(summary.results).toHaveLength(1);
    expect(listProducts(repo)[0].productName).toBe("B");
  });

  it("imports two identical new rows in one file, since neither matches a stored product", () => {
    const summary = importProductsCsv(repo, csv("Bosch,A,M,,,,,", "Bosch,A,M,,,,,"), MAPPING, OPTIONS);

    // Neither matches anything stored BEFORE the run, so both are additions.
    expect(summary.importedCount).toBe(2);
  });
});

describe("testProductImport", () => {
  it("shows what each mapped field would store, writing nothing", () => {
    const [row] = testProductImport(csv("Bosch,Dishwasher,SHX878,,249.5,3/1/2026,a;b,"), MAPPING, OPTIONS);

    expect(row.label).toBe("Bosch Dishwasher (SHX878)");
    expect(row.fields.find((field) => field.label === "Purchase Date")?.value).toBe("2026-03-01");
    expect(row.fields.find((field) => field.label === "Tags")?.value).toBe("a, b");
  });
});
