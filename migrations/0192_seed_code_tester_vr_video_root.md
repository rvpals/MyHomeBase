# Migration 0192: seed code_tester_vr_video_root setting

**Date:** 2026-12-04
**Type:** data-only (no schema change — `sys_app_settings` already exists)

## What this does

Adds the `code_tester_vr_video_root` row to `sys_app_settings`, value `''` (blank). It is
edited at **Administration → Configuration → Application → VR video folder**.

| Value | Code Tester → VR Video |
|---|---|
| blank (default) | Off: the card says no folder is set and points to the setting |
| a folder path | Browses and streams `.mp4` files inside it, read-only; nothing outside it |

## Why a setting, and why no env var fallback

The card first read `MYHOMEBASE_VR_VIDEO_ROOT` from the environment. That can only be
corrected by editing the server's `.env` and restarting, which is why the photo archive's
root became a setting too. The env var is gone with no fallback: one source of truth, and
nothing had come to rely on it.

## Reading and writing it

`resolveVrVideoRoot` in `src/lib/code-test/vr-video-settings.ts` trims the value; blank is
off. It is read on every request, so a changed folder applies without a restart.
`saveVrVideoRoot` refuses a non-blank folder the server can't open and keeps the old
value, then writes through `setValue` (an upsert), so saving works even before this runs.

`ON CONFLICT DO NOTHING`, so re-running against a DB that already has the row is a no-op.
Mirrored in `src/lib/settings/defaults.ts` (`DEFAULT_APP_SETTINGS`): keep both in sync.
