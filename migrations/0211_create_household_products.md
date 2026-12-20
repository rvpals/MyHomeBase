# Migration 0211: Household → Home Products

**Date:** 2026-12-19
**Type:** schema (five new tables), plus one row update to `sys_modules`

## What this does

| Table | Holds |
|---|---|
| `hsh_products` | One bought product. Main: `brand`, `product_name` (required), `model_number`, `serial_number`, `product_type`, `link_url`. Product information: `product_image` + `product_image_mime_type`, `description`, `features`, `specification`. Purchase Info: `purchased_from`, `purchase_date` (nullable), `purchase_price_cents` (nullable). Personal: `personal_note`, `my_rating` (1-10, nullable). `created_at`, `updated_at` + trigger |
| `hsh_product_types` | The Type pick list: `name` (unique, case-insensitive), `description` |
| `hsh_product_vendors` | The Purchased From pick list: same shape |
| `hsh_product_tags` | The Tags pick list: same shape |
| `hsh_product_tag_links` | `product_id`, `tag_name`. Unique on the pair |

It also updates Household's description in `sys_modules` to mention home products.
`src/lib/modules/defaults.ts` carries the same text.

## Decisions (Min, 2026-12-19)

- **Type, Purchased From and Tags are stored as text**, not ids, the same as HSA's
  "Paid with". Renaming or deleting a name in Types, Vendors & Tags doesn't change any
  product already recorded.
- **Deleting a name only removes it from the pick list.** Products keep their text.
- **Brand has no list of its own.** The editor suggests brands already entered.
- **CSV import matches a duplicate** on Serial Number when the row has one, otherwise
  on Brand + Product Name + Model Number, ignoring case.

## Indexes

- `hsh_products (product_name COLLATE NOCASE)`: the list's ordering.
- `hsh_products (serial_number COLLATE NOCASE)`: the import's duplicate check.
- A unique `name COLLATE NOCASE` index on each pick list, and a unique
  `(product_id, tag_name)` index on the tag links.

## Rollback

```sql
DROP TABLE hsh_product_tag_links;
DROP TABLE hsh_product_tags;
DROP TABLE hsh_product_vendors;
DROP TABLE hsh_product_types;
DROP TABLE hsh_products;
UPDATE sys_modules
   SET description = 'Recipes, receipts and the HSA — the household''s paperwork.'
 WHERE slug = 'household';
```

This loses every product and picture. Nothing else is affected.
