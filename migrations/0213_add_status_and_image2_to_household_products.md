# Migration 0213: Home Products status and a second picture

**Date:** 2026-12-20
**Type:** schema (three columns added to one table)

## What this does

| Table | Column | Holds |
|---|---|---|
| `hsh_products` | `status` | `in-use` (default) or `not-in-use`. Every existing product becomes `in-use` |
| `hsh_products` | `product_image2`, `product_image2_mime_type` | A second picture, NULL when none |

## Decisions (Min, 2026-12-20)

- **Two statuses**, In use and Not in use, checked in zod rather than by a `CHECK`.
- **The Products screen shows only in-use products by default.** A **Show** switch
  (In use / Not in use / All), remembered per device, changes that for the List, Cards
  and CoverFlow alike.
- **The Household Home tile counts in-use products only.**
- **Bulk Mark in use / Mark not in use** sits beside Delete on the List's selection bar.
- **Product Image 2** has the same rules as the first picture (4 MB in, shrunk to 800px
  WebP). It is swapped in on hover on the cards and the CoverFlow cover.
- **CSV import** gains a Status field. A row that updates an existing product without a
  Status column keeps that product's status rather than resetting it.

## Rollback

SQLite 3.35+ can `ALTER TABLE hsh_products DROP COLUMN` each of the three columns. This
loses every status and every second picture; nothing else is affected.
