-- Household: Home Products' Brands list, the fourth pick list beside Types, Vendors and
-- Tags (0211), and the one that carries a picture: the brand's logo.
--
-- A product still stores the brand's NAME as text (0211's hsh_products.brand), the same
-- snapshot rule Type and Purchased From follow. The list view, the cards and CoverFlow
-- find a product's logo by matching that name case-insensitively against this table, so
-- deleting a brand here only drops its logo and its place in the suggestions.
--
-- The logo is the per-row image pattern (coding-guide.md, "Per-row images"), with the
-- blob in the initial CREATE as exp_vendors (0068) has it. Served by
-- /api/household/product-brands/<id>/logo, keyed by id. Reads of the list select columns
-- explicitly and derive `logo_image IS NOT NULL`, never SELECT *.

CREATE TABLE hsh_product_brands (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  name                  TEXT    NOT NULL,
  description           TEXT    NOT NULL DEFAULT '',
  logo_image            BLOB,                          -- NULL = no logo
  logo_image_mime_type  TEXT,
  created_at            TEXT    NOT NULL DEFAULT (datetime('now')),
  -- Bumped by the trigger below; the views put it on the logo URL as a cache-buster.
  updated_at            TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX idx_hsh_product_brands_name ON hsh_product_brands (name COLLATE NOCASE);

CREATE TRIGGER hsh_product_brands_set_updated_at
AFTER UPDATE ON hsh_product_brands
FOR EACH ROW
BEGIN
  UPDATE hsh_product_brands SET updated_at = datetime('now') WHERE id = old.id;
END;

-- Seed the list from the brands already on products, one spelling per case-insensitive
-- group (MIN picks it deterministically, as the editor's suggestions did), so the
-- Brands card is not empty on its first day.
INSERT INTO hsh_product_brands (name)
SELECT MIN(brand) FROM hsh_products
 WHERE brand <> ''
 GROUP BY brand COLLATE NOCASE;
