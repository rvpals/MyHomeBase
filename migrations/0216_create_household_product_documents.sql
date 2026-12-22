-- Household: Home Products can link to documents in the Document Library (doc_documents,
-- 0159): a manual, a warranty, a receipt. Any number per product, and one document can
-- serve several products (two units of the same model share one manual).
--
-- A link table and nothing else. The document itself, its file and its categories live
-- in the Document Library; filing a manual from the product editor creates an ordinary
-- document there (category "Manuals" by default) and then a row here.
--
-- No DB-level foreign keys, following the project convention. Deleting a product
-- deletes its rows here (the repository does it, as it does for tag links) and keeps the
-- documents: paperwork outlives the product (Min, 2026-12-22). A document that is
-- recycled, purged or restored at a new id leaves its row behind; the product screen
-- shows it as missing rather than failing (Min: "don't worry about it").

CREATE TABLE hsh_product_documents (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id   INTEGER NOT NULL,   -- hsh_products.id
  document_id  INTEGER NOT NULL,   -- doc_documents.id
  created_at   TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- One link per pair; also serves "the documents of this product".
CREATE UNIQUE INDEX idx_hsh_product_documents_pair
  ON hsh_product_documents (product_id, document_id);
-- "Which products link this document".
CREATE INDEX idx_hsh_product_documents_document
  ON hsh_product_documents (document_id);
