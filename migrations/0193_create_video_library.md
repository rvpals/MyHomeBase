# Migration 0193: create the Video Library tables

**Date:** 2026-12-04
**Type:** schema (new tables, prefix `vid_`)

## What this does

Creates the tables behind the **Video Library** module (registered in 0194). It is modelled
on the Document Library (0159, 0163, 0169), with one real difference: a video is never
uploaded. It is dropped into the configured **intake folder** on the NAS, and filing it
**moves** the file into the **library folder**. Both folders are `sys_module_settings` rows
(`intake_folder`, `video_library_folder`) and need no migration.

| Table | Holds |
|---|---|
| `vid_videos` | One catalogued video: code, title, description, length, VR flag, original name, path in the library, size, language, captions flag, thumbnail BLOB |
| `vid_video_screenshots` | Up to three shrunk JPEG screenshots per video, as files under `<library>/images/vid_<id>/` |
| `vid_categories`, `vid_tags` | The two managed lists, each with an optional icon |
| `vid_video_categories`, `vid_video_tags` | The pairings |
| `vid_recycled_videos`, `vid_recycled_video_screenshots`, `vid_recycled_video_categories`, `vid_recycled_video_tags` | The recycle bin |
| `vid_prefill_templates` | Named field sets a new video can start from |

## Decisions (agreed with Min, 2026-12-04)

- **`video_code`** is the commercial id (`3DVR-344`), upper-cased by the schema, blank
  allowed. A partial unique index (`WHERE video_code <> ''`, `COLLATE NOCASE`) stops two live
  videos sharing a code while letting any number of home videos have none. Binned videos are
  in their own table, so a code can be reused while its old owner sits in the bin; a restore
  then refuses with a reason rather than creating a duplicate.
- **`is_vr` only, no format column.** Min expects only VR or flat .mp4. The player works out a
  VR file's layout from its name (`guessVrFormatFromName`), defaulting to 180° side-by-side.
- **Library layout** (`src/lib/video-library/library-layout.ts`): `<PREFIX>/<CODE>.mp4`,
  where the prefix is the code's text before the first `-` (2–10 letters/digits, at least one
  letter). No code or no clear prefix goes to `MISC/` under the original file name. A clash
  gets `-2`, `-3`. **`relative_path` is fixed at filing** — editing the code later does not
  move the file.
- **Thumbnail is a BLOB on the row** (Min's call), shrunk to 640px JPEG — tens of KB. List
  reads name their columns and never select it; `/api/video-library/[id]/thumbnail` serves it.
- **Screenshots are files**, under `<library>/images/` (Min's call), shrunk to 1280px. The
  table indexes them. The `images` prefix is reserved: a code like `IMAGES-1` files to `MISC/`.
- **Delete:** unticked sends the entry to the bin and leaves the file in place, so a restore
  needs no file moved. Ticked ("Also delete the file") removes the entry, the .mp4 and its
  screenshots permanently and skips the bin. Purging from the bin asks the same question.
- **Categories/tags keyed by name**, `COLLATE NOCASE`, exactly as `doc_categories` — not an
  integer id, deliberately matching the Document Library so its patterns carry over.
- **`fields_json`** on `vid_prefill_templates` is a JSON list, which the database guide
  normally rejects. Kept to match `doc_prefill_templates` and reuse its handling; flagged to
  Min with the schema.

## Rollback

Drop every `vid_` table. Loses the catalogue only — the video files stay in the library
folder, where they were moved to.
