-- Picture Gallery → Exhibitions: share an exhibition outside the app, by link, with or
-- without a password. See 0229_add_exhibition_sharing.md.
--
-- Every default keeps today's behaviour: an exhibition is private (signed-in readers
-- granted Picture Gallery only) until someone chooses otherwise.
--
-- `share_mode` values are checked in `src/lib/exhibitions/schema.ts`, not here, like the
-- room settings in 0224. Blank, never NULL, for the password (coding-guide.md); the token
-- is NULL until the exhibition is first shared, so the unique index ignores unshared rows.

ALTER TABLE pho_exhibitions ADD COLUMN share_mode     TEXT NOT NULL DEFAULT 'private';
-- The random part of the public link. Kept when the exhibition goes back to private,
-- so sharing it again brings back the same link; replaced only by "New link".
ALTER TABLE pho_exhibitions ADD COLUMN share_token    TEXT;
-- The share code a visitor types in password mode. Stored readable on purpose (Min,
-- 2027-01-01): the owner has to be able to see it again to pass it on. It is a share
-- code, never a login password.
ALTER TABLE pho_exhibitions ADD COLUMN share_password TEXT NOT NULL DEFAULT '';

CREATE UNIQUE INDEX idx_pho_exhibitions_share_token ON pho_exhibitions (share_token);
