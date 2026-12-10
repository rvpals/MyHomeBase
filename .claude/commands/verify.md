---
description: Run every quality gate in order — typecheck, lint, library boundary, unit tests, and a migration dry-run against a copy of the dev DB. Fix failures and re-run until green.
---

# Verify

The full quality gate for this repo. Run the stages **in order** — each is cheaper than
the one after it, so a failure should be found as early as possible.

`npm run verify` chains all of it. Run the stages individually when you need to see
where something breaks, or when iterating on one failure.

This is the verification counterpart to `/release` (deploy) and overlaps
`/build_project` (which also runs typecheck / lint / test, plus a production build and
the changelog ritual). Use `/verify` while working; use `/build_project` at a release
checkpoint.

## Ground rules

- **Never run a gate against the real database.** Stage 3 copies the development
  database into `.verify/` and works on the copy. The copy step refuses to run if
  `MYHOMEBASE_DB` is unset or resolves inside the repo's `data/` folder — that fallback
  is what once let a migration hit the wrong database.
- **The deployed instance at `C:\webapp\MHB` is a separate tree.** Nothing here touches
  it, and a green `/verify` says nothing about what is deployed.
- **Loop until green.** After fixing anything, re-run from the failing stage. Do not
  report completion while a gate is red.
- **Report, don't silently fix, someone else's work in progress.** If a failure is
  inside uncommitted work you didn't write, say what broke and where, and ask before
  changing it.

## 0. Clear `.next` — first, not last

```
npm run clean:next
```

`npm run verify` does this **before** the typecheck.

`tsconfig.json` includes `.next/dev/types/**/*.ts`, so `tsc` typechecks route types the
**dev server** generated. Those files are not cleaned up when a route is deleted, so a
long-dead page can fail the very first stage with an error naming a file that no longer
exists — `Cannot find module '.../admin/history/page.js'`. The same leftovers break
`next build`, which is why `npm run build` now clears `.next` too.

## 1. Typecheck

```
npm run typecheck
```

`tsc --noEmit` over the whole repo, including `scripts/`.

## 2. Lint and the library boundary

```
npm run lint
npm run check:lib-boundary
```

The boundary check enforces ARCHITECTURE.md's one hard rule: nothing under `src/lib/`
may import `react`, `next`, or `next/*`. It prints `file:line` for every violation.

## 3. Migration dry-run against a copy of the dev database

```
npm run db:migrate:dry-run
```

Copies the development database (`.db` plus its `-wal`/`-shm` sidecars, or recent
commits would be lost) to `.verify/migration-dry-run.db`, then runs the real
`scripts/migrate.ts` against the copy. It echoes both the source and the copy path —
**read them** and confirm the source is the database you expected.

A failure here means a pending migration is broken. The development database is
untouched either way.

## 4. Report

State which stages passed, and for anything red give the `file:line`, the actual
error, and what you changed. If you stopped short of fixing something, say so
explicitly.

No gate opens a page in a browser. A green `/verify` says nothing about whether the UI
renders; Min checks that by eye.
