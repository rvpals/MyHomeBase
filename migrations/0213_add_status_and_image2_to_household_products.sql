-- Household: Home Products gains a Status and a second picture.
--
-- status: 'in-use' or 'not-in-use', checked in zod (PRODUCT_STATUSES) rather than by a
-- CHECK, so the message reaches the form and a third value needs no table rebuild.
-- Every existing product becomes 'in-use' through the DEFAULT. The Products screen shows
-- only in-use products until its Show filter is changed (Min, 2026-12-20).
ALTER TABLE hsh_products ADD COLUMN status TEXT NOT NULL DEFAULT 'in-use';

-- Product Image 2: the per-row image pattern again (coding-guide.md, "Per-row
-- images"), beside product_image. Served by /api/household/products/<id>/image?slot=2.
-- List reads derive `product_image2 IS NOT NULL`, never the bytes. The cards and
-- CoverFlow swap it in on hover.
ALTER TABLE hsh_products ADD COLUMN product_image2 BLOB;            -- NULL = no second picture
ALTER TABLE hsh_products ADD COLUMN product_image2_mime_type TEXT;
