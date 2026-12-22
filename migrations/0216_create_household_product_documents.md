# Migration 0216: Home Products link to documents

**Date:** 2026-12-22
**Type:** schema (one new table)

## What this does

| Table | Holds |
|---|---|
| `hsh_product_documents` | `id`, `product_id`, `document_id`, `created_at`. Unique on (`product_id`, `document_id`), indexed on `document_id` |

It links a Home Product to documents in the Document Library. From the product editor's
Main tab a document can be **uploaded**, which files a new document (category
**Manuals** by default) and links it, or an **existing** document can be linked. A small
book button opens the linked documents from the editor, from each card and from a
column in the list.

## Decisions (Min, 2026-12-22)

- **Any document, any number**, with Manuals as the default category for an upload.
- **Deleting a product keeps its documents** and drops only the links.
- **A document recycled, purged or restored at a new id is shown as missing.** Nothing
  in the Document Library updates the links.
- **A product must be saved before documents can be linked.**
- Reading or changing links needs access to **both** Household and Documents.

## Rollback

`DROP TABLE hsh_product_documents;`. This loses every link. Products and documents
aren't affected.
