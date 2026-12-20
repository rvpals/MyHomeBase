import type Database from "better-sqlite3";
import type { DecodedImage } from "@/lib/shared/image-upload";
import type { ProductRepository } from "./product-ports";
import type { ProductWriteData } from "./product-schema";
import type { Product, ProductListItem, ProductListKind, ProductSummary } from "./product-types";

interface ProductSummaryRow {
  id: number;
  brand: string;
  product_name: string;
  model_number: string;
  serial_number: string;
  product_type: string;
  link_url: string;
  purchased_from: string;
  purchase_date: string | null;
  purchase_price_cents: number | null;
  my_rating: number | null;
  has_image: number;
  tags: string | null;
  created_at: string;
  updated_at: string;
}

interface ProductRow extends ProductSummaryRow {
  description: string;
  features: string;
  specification: string;
  personal_note: string;
}

/** Each pick list's table. A closed map, so no caller-supplied text reaches the SQL. */
const PICK_LIST_TABLES: Record<ProductListKind, string> = {
  type: "hsh_product_types",
  vendor: "hsh_product_vendors",
  tag: "hsh_product_tags",
};

/**
 * The list projection.
 *
 * Not selected: the picture and the four long text fields. `product_image IS NOT NULL`
 * is derived in SQL so a list reads no image bytes. Tags arrive as one joined string from
 * a correlated subquery, as the recipe list does, so the product row is not multiplied
 * per tag. The separator is a control character rather than a comma because nothing
 * stops a tag containing a comma.
 */
const SUMMARY_COLUMNS = `
  p.id,
  p.brand,
  p.product_name,
  p.model_number,
  p.serial_number,
  p.product_type,
  p.link_url,
  p.purchased_from,
  p.purchase_date,
  p.purchase_price_cents,
  p.my_rating,
  p.product_image IS NOT NULL AS has_image,
  (SELECT group_concat(t.tag_name, char(31))
     FROM (SELECT tag_name FROM hsh_product_tag_links
            WHERE product_id = p.id ORDER BY tag_name) AS t) AS tags,
  p.created_at,
  p.updated_at
`;

const TAG_SEPARATOR = String.fromCharCode(31);

function toSummary(row: ProductSummaryRow): ProductSummary {
  return {
    id: row.id,
    brand: row.brand,
    productName: row.product_name,
    modelNumber: row.model_number,
    serialNumber: row.serial_number,
    productType: row.product_type,
    linkUrl: row.link_url,
    purchasedFrom: row.purchased_from,
    purchaseDate: row.purchase_date,
    purchasePriceCents: row.purchase_price_cents,
    myRating: row.my_rating,
    hasImage: row.has_image === 1,
    tags: row.tags ? row.tags.split(TAG_SEPARATOR).filter((tag) => tag.length > 0) : [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toProduct(row: ProductRow): Product {
  return {
    ...toSummary(row),
    description: row.description,
    features: row.features,
    specification: row.specification,
    personalNote: row.personal_note,
  };
}

/** The columns a create or update writes, in one order for both statements. */
function writeValues(data: ProductWriteData): (string | number | null)[] {
  return [
    data.brand,
    data.productName,
    data.modelNumber,
    data.serialNumber,
    data.productType,
    data.linkUrl,
    data.description,
    data.features,
    data.specification,
    data.purchasedFrom,
    data.purchaseDate,
    data.purchasePriceCents,
    data.personalNote,
    data.myRating,
  ];
}

export class SqliteProductRepository implements ProductRepository {
  constructor(private readonly db: Database.Database) {}

  listProducts(): ProductSummary[] {
    const rows = this.db
      .prepare(
        `SELECT ${SUMMARY_COLUMNS} FROM hsh_products AS p
          ORDER BY p.product_name COLLATE NOCASE, p.id`,
      )
      .all() as ProductSummaryRow[];
    return rows.map(toSummary);
  }

  getProductById(id: number): Product | undefined {
    const row = this.db
      .prepare(
        `SELECT ${SUMMARY_COLUMNS}, p.description, p.features, p.specification, p.personal_note
           FROM hsh_products AS p WHERE p.id = ?`,
      )
      .get(id) as ProductRow | undefined;
    return row ? toProduct(row) : undefined;
  }

  createProduct(input: ProductWriteData): Product {
    const create = this.db.transaction((data: ProductWriteData): number => {
      const result = this.db
        .prepare(
          `INSERT INTO hsh_products
             (brand, product_name, model_number, serial_number, product_type, link_url,
              description, features, specification, purchased_from, purchase_date,
              purchase_price_cents, personal_note, my_rating)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(...writeValues(data));
      const id = Number(result.lastInsertRowid);
      this.writeTags(id, data.tags);
      return id;
    });

    const id = create(input);
    // Non-null: the row was just inserted inside the transaction above.
    return this.getProductById(id)!;
  }

  updateProduct(id: number, input: ProductWriteData): Product | undefined {
    const update = this.db.transaction((data: ProductWriteData): boolean => {
      const result = this.db
        .prepare(
          `UPDATE hsh_products
              SET brand = ?, product_name = ?, model_number = ?, serial_number = ?,
                  product_type = ?, link_url = ?, description = ?, features = ?,
                  specification = ?, purchased_from = ?, purchase_date = ?,
                  purchase_price_cents = ?, personal_note = ?, my_rating = ?
            WHERE id = ?`,
        )
        .run(...writeValues(data), id);
      if (result.changes === 0) return false;

      // Replaced wholesale rather than diffed: the set is tiny, and delete-then-insert
      // cannot leave a stale row behind.
      this.db.prepare(`DELETE FROM hsh_product_tag_links WHERE product_id = ?`).run(id);
      this.writeTags(id, data.tags);
      return true;
    });

    return update(input) ? this.getProductById(id) : undefined;
  }

  deleteProducts(ids: number[]): number {
    // No DB-level foreign keys, so the cascade to the tag links is done here.
    const removeMany = this.db.transaction((productIds: number[]): number => {
      const deleteTags = this.db.prepare(`DELETE FROM hsh_product_tag_links WHERE product_id = ?`);
      const deleteProduct = this.db.prepare(`DELETE FROM hsh_products WHERE id = ?`);
      let removed = 0;
      for (const productId of productIds) {
        deleteTags.run(productId);
        // An id that no longer exists counts 0: a stale selection is not an error.
        removed += deleteProduct.run(productId).changes;
      }
      return removed;
    });
    return removeMany(ids);
  }

  getProductImage(id: number): DecodedImage | undefined {
    const row = this.db
      .prepare(`SELECT product_image, product_image_mime_type FROM hsh_products WHERE id = ?`)
      .get(id) as { product_image: Buffer | null; product_image_mime_type: string | null } | undefined;
    if (!row?.product_image || !row.product_image_mime_type) return undefined;
    return { data: row.product_image, mimeType: row.product_image_mime_type };
  }

  setProductImage(id: number, image: DecodedImage): void {
    this.db
      .prepare(`UPDATE hsh_products SET product_image = ?, product_image_mime_type = ? WHERE id = ?`)
      .run(image.data, image.mimeType, id);
  }

  clearProductImage(id: number): void {
    this.db
      .prepare(
        `UPDATE hsh_products SET product_image = NULL, product_image_mime_type = NULL WHERE id = ?`,
      )
      .run(id);
  }

  listBrands(): string[] {
    // `MIN(brand)` picks one spelling per case-insensitive group deterministically.
    const rows = this.db
      .prepare(
        `SELECT MIN(brand) AS brand FROM hsh_products
          WHERE brand <> ''
          GROUP BY brand COLLATE NOCASE
          ORDER BY brand COLLATE NOCASE`,
      )
      .all() as { brand: string }[];
    return rows.map((row) => row.brand);
  }

  findProductIdsByMatchKey(key: {
    serialNumber: string;
    brand: string;
    productName: string;
    modelNumber: string;
  }): number[] {
    const rows = (
      key.serialNumber !== ""
        ? this.db
            .prepare(
              `SELECT id FROM hsh_products WHERE serial_number = ? COLLATE NOCASE ORDER BY id`,
            )
            .all(key.serialNumber)
        : this.db
            .prepare(
              `SELECT id FROM hsh_products
                WHERE brand = ? COLLATE NOCASE
                  AND product_name = ? COLLATE NOCASE
                  AND model_number = ? COLLATE NOCASE
                ORDER BY id`,
            )
            .all(key.brand, key.productName, key.modelNumber)
    ) as { id: number }[];
    return rows.map((row) => row.id);
  }

  listPickList(kind: ProductListKind): ProductListItem[] {
    return this.db
      .prepare(
        `SELECT id, name, description FROM ${PICK_LIST_TABLES[kind]} ORDER BY name COLLATE NOCASE`,
      )
      .all() as ProductListItem[];
  }

  findPickListName(kind: ProductListKind, name: string): string | undefined {
    const row = this.db
      .prepare(`SELECT name FROM ${PICK_LIST_TABLES[kind]} WHERE name = ? COLLATE NOCASE`)
      .get(name) as { name: string } | undefined;
    return row?.name;
  }

  savePickListEntry(kind: ProductListKind, name: string, description: string): void {
    // The unique index is `name COLLATE NOCASE`, so "costco" finds "Costco" here and
    // updates it rather than adding a second spelling. The stored spelling is kept.
    this.db
      .prepare(
        `INSERT INTO ${PICK_LIST_TABLES[kind]} (name, description) VALUES (?, ?)
           ON CONFLICT DO UPDATE SET description = excluded.description`,
      )
      .run(name, description);
  }

  deletePickListEntry(kind: ProductListKind, name: string): void {
    this.db
      .prepare(`DELETE FROM ${PICK_LIST_TABLES[kind]} WHERE name = ? COLLATE NOCASE`)
      .run(name);
  }

  /** `OR IGNORE` leans on the unique index, so re-adding a tag is a no-op. */
  private writeTags(productId: number, tags: string[]): void {
    const insert = this.db.prepare(
      `INSERT OR IGNORE INTO hsh_product_tag_links (product_id, tag_name) VALUES (?, ?)`,
    );
    for (const tag of tags) insert.run(productId, tag);
  }
}
