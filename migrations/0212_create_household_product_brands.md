# Migration 0212: Home Products brands, with a logo

**Date:** 2026-12-20
**Type:** schema (one new table, seeded)

## What this does

| Table | Holds |
|---|---|
| `hsh_product_brands` | `id`, `name` (unique, case-insensitive), `description`, `logo_image` + `logo_image_mime_type` (NULL = no logo), `created_at`, `updated_at` (trigger-maintained). One row per brand |

The table is seeded with every brand already entered on a product, one spelling per
case-insensitive group.

Brands are kept on **Household → Types, Brands, Vendors & Tags**, where each row takes a
logo upload. A product's brand shows as a badge (logo + name) in the Home Products list,
in the top-left corner of each card, and on the CoverFlow cover.

## Decisions (Min, 2026-12-20)

- **Brand is a fourth pick list**, not a new column. A product keeps storing the brand's
  name as text, the same snapshot rule as Type and Purchased From. Saving a product with a
  brand that isn't listed adds it, as types, vendors and tags are added.
- **The logo is found by name**, case-insensitive. Deleting a brand drops its logo; the
  products keep their brand text and show a name-only pill.
- **A brand with no logo** shows a name-only pill.
- **Logos:** PNG, JPEG, WebP or GIF, up to 256 KB, stored as uploaded (no resize). SVG is
  refused, as everywhere in the app.

## Rollback

`DROP TABLE hsh_product_brands;` (the trigger and index go with it). This loses every
logo and brand description. Products are untouched: their brand text lives on
`hsh_products`.
