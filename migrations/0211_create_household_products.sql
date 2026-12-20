-- Household: Home Products, a record of the products the household has bought.
--
-- Same hsh_ prefix as the recipe box (0118) and the HSA Tracker (0128): the prefix is
-- the module's namespace, not an abbreviation of its first feature.
--
-- No DB-level foreign keys, following the project convention. Nothing here references
-- another table by id anyway: Type, Purchased From and Tags are stored on the product
-- as TEXT (Min's call, 2026-12-19, the same one HSA's `paid_with` made), so renaming or
-- deleting a name in Types, Vendors & Tags never rewrites a product already recorded.

CREATE TABLE hsh_products (
  id                       INTEGER PRIMARY KEY AUTOINCREMENT,

  -- Main tab.
  -- Brand has no catalog table: the editor suggests brands already entered, fed by
  -- SELECT DISTINCT, the same way a recipe's Category is.
  brand                    TEXT    NOT NULL DEFAULT '',
  product_name             TEXT    NOT NULL,
  model_number             TEXT    NOT NULL DEFAULT '',
  -- The serial number of THIS unit, not of the product line. It is also the CSV
  -- importer's first duplicate key, hence the index below.
  serial_number            TEXT    NOT NULL DEFAULT '',
  -- The type's NAME as picked from hsh_product_types: a snapshot, not an id.
  product_type             TEXT    NOT NULL DEFAULT '',
  -- http(s) only, checked in zod. Blank = none.
  link_url                 TEXT    NOT NULL DEFAULT '',

  -- Product information tab.
  -- The picture, with its mime type alongside: the per-row image pattern
  -- (coding-guide.md, "Per-row images"). Served by /api/household/products/<id>/image.
  -- Reads of the LIST select columns explicitly and derive `product_image IS NOT NULL`,
  -- never SELECT *, or every list pulls every picture.
  product_image            BLOB,                       -- NULL = no picture
  product_image_mime_type  TEXT,
  description              TEXT    NOT NULL DEFAULT '',
  features                 TEXT    NOT NULL DEFAULT '',
  specification            TEXT    NOT NULL DEFAULT '',

  -- Purchase Info tab.
  -- The vendor's NAME as picked from hsh_product_vendors: a snapshot, not an id.
  purchased_from           TEXT    NOT NULL DEFAULT '',
  purchase_date            TEXT,                       -- YYYY-MM-DD, NULL = not recorded
  -- Integer cents, never a float. NULL = not recorded, which is a different fact from
  -- 0 (a free product).
  purchase_price_cents     INTEGER,

  -- Personal tab.
  personal_note            TEXT    NOT NULL DEFAULT '',
  -- 1-10, NULL = unrated. The bound is enforced in zod rather than by a CHECK, so the
  -- message reaches the form and widening the scale needs no table rebuild.
  my_rating                INTEGER,

  created_at               TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at               TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- The list's default ordering.
CREATE INDEX idx_hsh_products_product_name ON hsh_products (product_name COLLATE NOCASE);
-- The CSV importer's duplicate check on a serial number.
CREATE INDEX idx_hsh_products_serial_number ON hsh_products (serial_number COLLATE NOCASE);

CREATE TRIGGER hsh_products_set_updated_at
AFTER UPDATE ON hsh_products
FOR EACH ROW
BEGIN
  UPDATE hsh_products SET updated_at = datetime('now') WHERE id = old.id;
END;

-- The three editable lists behind Type, Purchased From and Tags, kept on the
-- Types, Vendors & Tags screen. Each holds names to pick from, nothing more: a
-- product stores the name itself, so deleting a row here only stops it being offered.
CREATE TABLE hsh_product_types (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL,
  description TEXT    NOT NULL DEFAULT '',
  created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX idx_hsh_product_types_name ON hsh_product_types (name COLLATE NOCASE);

CREATE TABLE hsh_product_vendors (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL,
  description TEXT    NOT NULL DEFAULT '',
  created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX idx_hsh_product_vendors_name ON hsh_product_vendors (name COLLATE NOCASE);

CREATE TABLE hsh_product_tags (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL,
  description TEXT    NOT NULL DEFAULT '',
  created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX idx_hsh_product_tags_name ON hsh_product_tags (name COLLATE NOCASE);

-- Which tags a product carries, by NAME (a snapshot, like Type and Purchased From).
-- Rows rather than a comma-separated column, the same call hsh_recipe_tags made.
CREATE TABLE hsh_product_tag_links (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id  INTEGER NOT NULL,                        -- -> hsh_products.id
  tag_name    TEXT    NOT NULL,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);
-- Re-tagging is idempotent: the repository inserts with OR IGNORE.
CREATE UNIQUE INDEX idx_hsh_product_tag_links_unique
  ON hsh_product_tag_links (product_id, tag_name);

-- Household's description now names its third half. Mirrored in
-- src/lib/modules/defaults.ts (DEFAULT_MODULES), which "Reset to Default" restores from.
UPDATE sys_modules
   SET description = 'Recipes, receipts, the HSA and home products — the household''s paperwork.'
 WHERE slug = 'household';
