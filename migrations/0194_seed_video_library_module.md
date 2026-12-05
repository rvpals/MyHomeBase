# Migration 0194: seed the Video Library module

**Date:** 2026-12-04
**Type:** data-only (one `sys_modules` row)

## What this does

Registers `video-library` — "Video Library" / "My Video Library", sequence 15, icon
`video`. Its tables were created in 0193.

The same values are in `DEFAULT_MODULES` (`src/lib/modules/defaults.ts`). That is not a
duplicate to tidy away: this migration builds a fresh database, and `DEFAULT_MODULES` is
what admin **Reset to Default** restores the table from.

## The `video` icon

A new module concept, added for this module (Min's call) rather than borrowing `folder` the
way Documents did. It is drawn three ways, which is what a module concept needs to exist:
the hand-drawn classic glyph in `src/components/module-icons.tsx`, a name in
`MODULE_ICON_NAMES`, and a candidate per icon set in `scripts/gen-icon-glyphs.mjs` (then
`npm run gen:icons` regenerates `module-icon-sets.generated.ts`).

## Access

A freshly seeded module is granted to nobody. Admins see it by role; grant it to anyone else
in Administration → User Management.

## Rollback

`DELETE FROM sys_modules WHERE slug = 'video-library';`
