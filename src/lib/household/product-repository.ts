import type Database from "better-sqlite3";
import type { DecodedImage } from "@/lib/shared/image-upload";
import type { ProductRepository } from "./product-ports";
import type { ProductWriteData } from "./product-schema";
import type {
  Product,
  ProductImageSlot,
  ProductListItem,
  ProductListKind,
  ProductStatus,
  ProductSummary,
} from "./product-types";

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
  status: string;
  has_image: number;
  has_image2: number;
  tags: string | null;
  document_count: number;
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
  brand: "hsh_product_brands",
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
  p.status,
  p.product_image IS NOT NULL AS has_image,
  p.product_image2 IS NOT NULL AS has_image2,
  (SELECT group_concat(t.tag_name, char(31))
     FROM (SELECT tag_name FROM hsh_product_tag_links
            WHERE product_id = p.id ORDER BY tag_name) AS t) AS tags,
  (SELECT COUNT(*) FROM hsh_product_documents WHERE product_id = p.id) AS document_count,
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
    // Anything but the one other value reads as in use, the column's default.
    status: row.status === "not-in-use" ? "not-in-use" : "in-use",
    hasImage: row.has_image === 1,
    hasImage2: row.has_image2 === 1,
    tags: row.tags ? row.tags.split(TAG_SEPARATOR).filter((tag) => tag.length > 0) : [],
    documentCount: row.document_count,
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
    data.status,
  ];
}

/**
 * Each picture's two columns. A closed map, so no caller-supplied text reaches the SQL.
 */
const IMAGE_COLUMNS: Record<ProductImageSlot, { data: string; mime: string }> = {
  1: { data: "product_image", mime: "product_image_mime_type" },
  2: { data: "product_image2", mime: "product_image2_mime_type" },
};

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
              purchase_price_cents, personal_note, my_rating, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
                  purchase_price_cents = ?, personal_note = ?, my_rating = ?, status = ?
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
    // No DB-level foreign keys, so the cascade to the tag and document links is done
    // here. The linked documents themselves stay in the library.
    const removeMany = this.db.transaction((productIds: number[]): number => {
      const deleteTags = this.db.prepare(`DELETE FROM hsh_product_tag_links WHERE product_id = ?`);
      const deleteDocs = this.db.prepare(`DELETE FROM hsh_product_documents WHERE product_id = ?`);
      const deleteProduct = this.db.prepare(`DELETE FROM hsh_products WHERE id = ?`);
      let removed = 0;
      for (const productId of productIds) {
        deleteTags.run(productId);
        deleteDocs.run(productId);
        // An id that no longer exists counts 0: a stale selection is not an error.
        removed += deleteProduct.run(productId).changes;
      }
      return removed;
    });
    return removeMany(ids);
  }

  listProductDocumentIds(productId: number): number[] {
    const rows = this.db
      .prepare(`SELECT document_id FROM hsh_product_documents WHERE product_id = ? ORDER BY id`)
      .all(productId) as { document_id: number }[];
    return rows.map((row) => row.document_id);
  }

  linkProductDocument(productId: number, documentId: number): boolean {
    const result = this.db
      .prepare(`INSERT OR IGNORE INTO hsh_product_documents (product_id, document_id) VALUES (?, ?)`)
      .run(productId, documentId);
    return result.changes > 0;
  }

  unlinkProductDocument(productId: number, documentId: number): boolean {
    const result = this.db
      .prepare(`DELETE FROM hsh_product_documents WHERE product_id = ? AND document_id = ?`)
      .run(productId, documentId);
    return result.changes > 0;
  }

  setProductsStatus(ids: number[], status: ProductStatus): number {
    const setMany = this.db.transaction((productIds: number[]): number => {
      const update = this.db.prepare(`UPDATE hsh_products SET status = ? WHERE id = ?`);
      let changed = 0;
      for (const productId of productIds) changed += update.run(status, productId).changes;
      return changed;
    });
    return setMany(ids);
  }

  getProductImage(id: number, slot: ProductImageSlot): DecodedImage | undefined {
    const column = IMAGE_COLUMNS[slot];
    const row = this.db
      .prepare(`SELECT ${column.data} AS data, ${column.mime} AS mime FROM hsh_products WHERE id = ?`)
      .get(id) as { data: Buffer | null; mime: string | null } | undefined;
    if (!row?.data || !row.mime) return undefined;
    return { data: row.data, mimeType: row.mime };
  }

  setProductImage(id: number, slot: ProductImageSlot, image: DecodedImage): void {
    const column = IMAGE_COLUMNS[slot];
    this.db
      .prepare(`UPDATE hsh_products SET ${column.data} = ?, ${column.mime} = ? WHERE id = ?`)
      .run(image.data, image.mimeType, id);
  }

  clearProductImage(id: number, slot: ProductImageSlot): void {
    const column = IMAGE_COLUMNS[slot];
    this.db
      .prepare(`UPDATE hsh_products SET ${column.data} = NULL, ${column.mime} = NULL WHERE id = ?`)
      .run(id);
  }

  listBrands(): string[] {
    // The Brands list's spelling wins; a product brand the list lacks (one entered before
    // 0212 and since deleted from the list) is still suggested. `MIN(brand)` picks one
    // spelling per case-insensitive group deterministically.
    const rows = this.db
      .prepare(
        `SELECT name AS brand FROM hsh_product_brands
         UNION ALL
         SELECT MIN(p.brand) FROM hsh_products AS p
          WHERE p.brand <> ''
            AND NOT EXISTS (SELECT 1 FROM hsh_product_brands AS b
                             WHERE b.name = p.brand COLLATE NOCASE)
          GROUP BY p.brand COLLATE NOCASE
         ORDER BY brand COLLATE NOCASE`,
      )
      .all() as { brand: string }[];
    return rows.map((row) => row.brand);
  }

  getBrandLogo(id: number): DecodedImage | undefined {
    const row = this.db
      .prepare(`SELECT logo_image, logo_image_mime_type FROM hsh_product_brands WHERE id = ?`)
      .get(id) as { logo_image: Buffer | null; logo_image_mime_type: string | null } | undefined;
    if (!row?.logo_image || !row.logo_image_mime_type) return undefined;
    return { data: row.logo_image, mimeType: row.logo_image_mime_type };
  }

  setBrandLogo(name: string, image: DecodedImage): boolean {
    return (
      this.db
        .prepare(
          `UPDATE hsh_product_brands SET logo_image = ?, logo_image_mime_type = ?
            WHERE name = ? COLLATE NOCASE`,
        )
        .run(image.data, image.mimeType, name).changes > 0
    );
  }

  clearBrandLogo(name: string): boolean {
    return (
      this.db
        .prepare(
          `UPDATE hsh_product_brands SET logo_image = NULL, logo_image_mime_type = NULL
            WHERE name = ? COLLATE NOCASE`,
        )
        .run(name).changes > 0
    );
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
    if (kind === "brand") {
      // The one list with a picture: presence and a cache-buster, never the bytes.
      const rows = this.db
        .prepare(
          `SELECT id, name, description, logo_image IS NOT NULL AS has_logo, updated_at
             FROM hsh_product_brands ORDER BY name COLLATE NOCASE`,
        )
        .all() as { id: number; name: string; description: string; has_logo: number; updated_at: string }[];
      return rows.map((row) => ({
        id: row.id,
        name: row.name,
        description: row.description,
        hasIcon: row.has_logo === 1,
        updatedAt: row.updated_at,
      }));
    }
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
