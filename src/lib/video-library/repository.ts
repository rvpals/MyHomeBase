// The Video Library's SQLite repository — the only file in this module that knows SQL.
// Returns domain types, never raw rows.

import type Database from "better-sqlite3";
import type { DecodedImage } from "@/lib/shared/image-upload";
import type {
  ScreenshotWriteData,
  VideoCreateData,
  VideoLibraryRepository,
  VideoWriteData,
} from "./ports";
import {
  parseStoredVideoPrefillFields,
  type VideoPrefillTemplate,
  type VideoPrefillTemplateWriteData,
} from "./prefill";
import { DEFAULT_VIDEO_LANGUAGE, VIDEO_LANGUAGES, type VideoFilterInput, type VideoLanguage } from "./schema";
import type { RecycledVideo, Video, VideoScreenshot, VideoTaxonomyItem } from "./types";

interface VideoRow {
  id: number;
  video_code: string;
  title: string;
  description: string;
  duration_seconds: number;
  is_vr: number;
  original_file_name: string;
  relative_path: string;
  file_size_bytes: number;
  language: string;
  has_captions: number;
  has_thumbnail: number;
  created_by: number | null;
  created_at: string;
  updated_at: string;
}

interface ScreenshotRow {
  id: number;
  video_id: number;
  relative_path: string;
  width: number;
  height: number;
  byte_size: number;
  sort_order: number;
  created_at: string;
}

interface TaxonomyRow {
  name: string;
  description: string;
  icon_image_mime_type: string | null;
  created_at: string;
  updated_at: string;
}

interface RecycledRow {
  id: number;
  video_id: number;
  video_code: string;
  title: string;
  relative_path: string;
  file_size_bytes: number;
  is_vr: number;
  screenshot_count: number;
  deleted_at: string;
}

/**
 * Every column of `vid_videos` a reader needs — and NOT the thumbnail's bytes, which are
 * replaced by `has_thumbnail`. A `SELECT *` here would pull every thumbnail into memory on
 * every list render; this constant is what stops that.
 */
const VIDEO_COLUMNS = `v.id, v.video_code, v.title, v.description, v.duration_seconds, v.is_vr,
  v.original_file_name, v.relative_path, v.file_size_bytes, v.language, v.has_captions,
  (v.thumbnail_image IS NOT NULL) AS has_thumbnail, v.created_by, v.created_at, v.updated_at`;

/** The same rule for the taxonomy lists: name the columns, omit the icon bytes. */
const TAXONOMY_COLUMNS = "name, description, icon_image_mime_type, created_at, updated_at";

/** The columns copied between the live table and the bin, in one order for both. */
const MOVED_COLUMNS = `video_code, title, description, duration_seconds, is_vr, original_file_name,
  relative_path, file_size_bytes, language, has_captions, thumbnail_image, thumbnail_mime_type,
  created_by, created_at, updated_at`;

/** A stored language the code no longer offers reads as the default, not an error. */
function toLanguage(value: string): VideoLanguage {
  return (VIDEO_LANGUAGES as readonly string[]).includes(value) ? (value as VideoLanguage) : DEFAULT_VIDEO_LANGUAGE;
}

function toVideo(row: VideoRow, categories: string[], tags: string[]): Video {
  return {
    id: row.id,
    videoCode: row.video_code,
    title: row.title,
    description: row.description,
    durationSeconds: row.duration_seconds,
    isVr: row.is_vr === 1,
    originalFileName: row.original_file_name,
    relativePath: row.relative_path,
    fileSizeBytes: row.file_size_bytes,
    language: toLanguage(row.language),
    hasCaptions: row.has_captions === 1,
    hasThumbnail: row.has_thumbnail === 1,
    categories,
    tags,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toScreenshot(row: ScreenshotRow): VideoScreenshot {
  return {
    id: row.id,
    videoId: row.video_id,
    relativePath: row.relative_path,
    width: row.width,
    height: row.height,
    byteSize: row.byte_size,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
  };
}

function toTaxonomyItem(row: TaxonomyRow): VideoTaxonomyItem {
  return {
    name: row.name,
    description: row.description,
    hasIcon: row.icon_image_mime_type !== null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** `%` and `_` typed into a search box are literal characters to a reader. */
function likePattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, "\\$&")}%`;
}

export class SqliteVideoLibraryRepository implements VideoLibraryRepository {
  constructor(private readonly db: Database.Database) {}

  // -------------------------------------------------------------------------
  // Videos
  // -------------------------------------------------------------------------

  listVideos(filter: VideoFilterInput): Video[] {
    const where: string[] = [];
    const params: Record<string, unknown> = {};

    if (filter.search !== "") {
      where.push(
        `(v.video_code LIKE @search ESCAPE '\\' OR v.title LIKE @search ESCAPE '\\'
          OR v.description LIKE @search ESCAPE '\\')`,
      );
      params.search = likePattern(filter.search);
    }
    // One EXISTS per name, so two tags mean "has both" — narrowing returns fewer rows.
    filter.categories.forEach((name, index) => {
      where.push(
        `EXISTS (SELECT 1 FROM vid_video_categories vc
                  WHERE vc.video_id = v.id AND vc.category_name = @cat${index} COLLATE NOCASE)`,
      );
      params[`cat${index}`] = name;
    });
    filter.tags.forEach((name, index) => {
      where.push(
        `EXISTS (SELECT 1 FROM vid_video_tags vt
                  WHERE vt.video_id = v.id AND vt.tag_name = @tag${index} COLLATE NOCASE)`,
      );
      params[`tag${index}`] = name;
    });
    if (filter.kind === "vr") where.push("v.is_vr = 1");
    if (filter.kind === "flat") where.push("v.is_vr = 0");

    const rows = this.db
      .prepare(
        `SELECT ${VIDEO_COLUMNS} FROM vid_videos v
          ${where.length > 0 ? `WHERE ${where.join(" AND ")}` : ""}
          ORDER BY v.updated_at DESC, v.id DESC`,
      )
      .all(params) as VideoRow[];
    if (rows.length === 0) return [];

    // The taxonomy for the whole page in two queries rather than two per row.
    const ids = rows.map((row) => row.id);
    const categories = this.namesForMany("vid_video_categories", "category_name", ids);
    const tags = this.namesForMany("vid_video_tags", "tag_name", ids);
    return rows.map((row) => toVideo(row, categories.get(row.id) ?? [], tags.get(row.id) ?? []));
  }

  private namesForMany(table: string, column: string, videoIds: number[]): Map<number, string[]> {
    const placeholders = videoIds.map(() => "?").join(", ");
    const rows = this.db
      .prepare(
        `SELECT video_id, ${column} AS name FROM ${table}
          WHERE video_id IN (${placeholders}) ORDER BY ${column} COLLATE NOCASE`,
      )
      .all(...videoIds) as { video_id: number; name: string }[];
    const byVideo = new Map<number, string[]>();
    for (const row of rows) {
      const list = byVideo.get(row.video_id);
      if (list) list.push(row.name);
      else byVideo.set(row.video_id, [row.name]);
    }
    return byVideo;
  }

  private namesFor(table: string, column: string, videoId: number): string[] {
    return (
      this.db
        .prepare(`SELECT ${column} AS name FROM ${table} WHERE video_id = ? ORDER BY ${column} COLLATE NOCASE`)
        .all(videoId) as { name: string }[]
    ).map((row) => row.name);
  }

  getVideoById(id: number): Video | undefined {
    const row = this.db.prepare(`SELECT ${VIDEO_COLUMNS} FROM vid_videos v WHERE v.id = ?`).get(id) as
      | VideoRow
      | undefined;
    if (!row) return undefined;
    return toVideo(
      row,
      this.namesFor("vid_video_categories", "category_name", id),
      this.namesFor("vid_video_tags", "tag_name", id),
    );
  }

  findVideoByCode(videoCode: string): Video | undefined {
    if (videoCode === "") return undefined;
    const row = this.db
      .prepare(`SELECT id FROM vid_videos WHERE video_code = ? COLLATE NOCASE AND video_code <> ''`)
      .get(videoCode) as { id: number } | undefined;
    return row ? this.getVideoById(row.id) : undefined;
  }

  isRelativePathTaken(relativePath: string): boolean {
    // Case-insensitive: the dev box reaches the NAS over SMB, where `MISC/a.mp4` and
    // `misc/a.mp4` are one file.
    const row = this.db
      .prepare(
        `SELECT 1 FROM vid_videos WHERE relative_path = @path COLLATE NOCASE
         UNION ALL
         SELECT 1 FROM vid_recycled_videos WHERE relative_path = @path COLLATE NOCASE
         LIMIT 1`,
      )
      .get({ path: relativePath });
    return row !== undefined;
  }

  createVideo(input: VideoCreateData): Video {
    const id = this.db.transaction((data: VideoCreateData) => {
      const result = this.db
        .prepare(
          `INSERT INTO vid_videos
             (video_code, title, description, duration_seconds, is_vr, original_file_name,
              relative_path, file_size_bytes, language, has_captions, created_by)
           VALUES
             (@videoCode, @title, @description, @durationSeconds, @isVr, @originalFileName,
              @relativePath, @fileSizeBytes, @language, @hasCaptions, @createdBy)`,
        )
        .run({
          videoCode: data.videoCode,
          title: data.title,
          description: data.description,
          durationSeconds: data.durationSeconds,
          isVr: data.isVr ? 1 : 0,
          originalFileName: data.originalFileName,
          relativePath: data.relativePath,
          fileSizeBytes: data.fileSizeBytes,
          language: data.language,
          hasCaptions: data.hasCaptions ? 1 : 0,
          createdBy: data.createdBy,
        });
      const newId = Number(result.lastInsertRowid);
      this.writeTaxonomy(newId, data.categories, data.tags);
      return newId;
    })(input);
    return this.getVideoById(id)!;
  }

  updateVideo(id: number, input: VideoWriteData): Video {
    this.db.transaction((data: VideoWriteData) => {
      this.db
        .prepare(
          `UPDATE vid_videos SET
             video_code = @videoCode, title = @title, description = @description,
             duration_seconds = @durationSeconds, is_vr = @isVr, language = @language,
             has_captions = @hasCaptions
           WHERE id = @id`,
        )
        .run({
          id,
          videoCode: data.videoCode,
          title: data.title,
          description: data.description,
          durationSeconds: data.durationSeconds,
          isVr: data.isVr ? 1 : 0,
          language: data.language,
          hasCaptions: data.hasCaptions ? 1 : 0,
        });
      // A full replace: clear then rewrite, so a removed chip actually goes.
      this.db.prepare(`DELETE FROM vid_video_categories WHERE video_id = ?`).run(id);
      this.db.prepare(`DELETE FROM vid_video_tags WHERE video_id = ?`).run(id);
      this.writeTaxonomy(id, data.categories, data.tags);
    })(input);
    return this.getVideoById(id)!;
  }

  /**
   * Pairs a video with its names, creating any category/tag that does not exist yet —
   * the editor's TokenPicker lets a reader type a new one, and it must land in the list.
   */
  private writeTaxonomy(videoId: number, categories: string[], tags: string[]): void {
    const ensureCategory = this.db.prepare(`INSERT OR IGNORE INTO vid_categories (name) VALUES (?)`);
    const pairCategory = this.db.prepare(
      `INSERT OR IGNORE INTO vid_video_categories (video_id, category_name)
       VALUES (?, COALESCE((SELECT name FROM vid_categories WHERE name = ? COLLATE NOCASE), ?))`,
    );
    for (const name of categories) {
      if (!this.db.prepare(`SELECT 1 FROM vid_categories WHERE name = ? COLLATE NOCASE`).get(name)) {
        ensureCategory.run(name);
      }
      pairCategory.run(videoId, name, name);
    }
    const ensureTag = this.db.prepare(`INSERT OR IGNORE INTO vid_tags (name) VALUES (?)`);
    const pairTag = this.db.prepare(
      `INSERT OR IGNORE INTO vid_video_tags (video_id, tag_name)
       VALUES (?, COALESCE((SELECT name FROM vid_tags WHERE name = ? COLLATE NOCASE), ?))`,
    );
    for (const name of tags) {
      if (!this.db.prepare(`SELECT 1 FROM vid_tags WHERE name = ? COLLATE NOCASE`).get(name)) {
        ensureTag.run(name);
      }
      pairTag.run(videoId, name, name);
    }
  }

  deleteVideo(id: number): void {
    this.db.transaction(() => {
      this.db.prepare(`DELETE FROM vid_video_categories WHERE video_id = ?`).run(id);
      this.db.prepare(`DELETE FROM vid_video_tags WHERE video_id = ?`).run(id);
      this.db.prepare(`DELETE FROM vid_video_screenshots WHERE video_id = ?`).run(id);
      this.db.prepare(`DELETE FROM vid_videos WHERE id = ?`).run(id);
    })();
  }

  // -------------------------------------------------------------------------
  // Thumbnail and screenshots
  // -------------------------------------------------------------------------

  getThumbnail(videoId: number): DecodedImage | undefined {
    const row = this.db
      .prepare(`SELECT thumbnail_image, thumbnail_mime_type FROM vid_videos WHERE id = ?`)
      .get(videoId) as { thumbnail_image: Buffer | null; thumbnail_mime_type: string | null } | undefined;
    if (!row?.thumbnail_image || !row.thumbnail_mime_type) return undefined;
    return { data: row.thumbnail_image, mimeType: row.thumbnail_mime_type };
  }

  setThumbnail(videoId: number, image: DecodedImage | null): void {
    this.db
      .prepare(`UPDATE vid_videos SET thumbnail_image = @data, thumbnail_mime_type = @mimeType WHERE id = @id`)
      .run({ id: videoId, data: image?.data ?? null, mimeType: image?.mimeType ?? null });
  }

  listScreenshots(videoId: number): VideoScreenshot[] {
    return (
      this.db
        .prepare(`SELECT * FROM vid_video_screenshots WHERE video_id = ? ORDER BY sort_order, id`)
        .all(videoId) as ScreenshotRow[]
    ).map(toScreenshot);
  }

  getScreenshotById(id: number): VideoScreenshot | undefined {
    const row = this.db.prepare(`SELECT * FROM vid_video_screenshots WHERE id = ?`).get(id) as
      | ScreenshotRow
      | undefined;
    return row ? toScreenshot(row) : undefined;
  }

  addScreenshot(input: ScreenshotWriteData): VideoScreenshot {
    const id = this.db.transaction((data: ScreenshotWriteData) => {
      const result = this.db
        .prepare(
          `INSERT INTO vid_video_screenshots (video_id, relative_path, width, height, byte_size, sort_order)
           VALUES (@videoId, @relativePath, @width, @height, @byteSize, @sortOrder)`,
        )
        .run(data);
      // Touch the video so "most recently touched first" reflects the new picture.
      this.db.prepare(`UPDATE vid_videos SET updated_at = datetime('now') WHERE id = ?`).run(data.videoId);
      return Number(result.lastInsertRowid);
    })(input);
    return this.getScreenshotById(id)!;
  }

  deleteScreenshot(id: number): void {
    this.db.transaction(() => {
      const row = this.db.prepare(`SELECT video_id FROM vid_video_screenshots WHERE id = ?`).get(id) as
        | { video_id: number }
        | undefined;
      this.db.prepare(`DELETE FROM vid_video_screenshots WHERE id = ?`).run(id);
      if (row) this.db.prepare(`UPDATE vid_videos SET updated_at = datetime('now') WHERE id = ?`).run(row.video_id);
    })();
  }

  // -------------------------------------------------------------------------
  // Taxonomy
  // -------------------------------------------------------------------------

  listCategories(): VideoTaxonomyItem[] {
    return (
      this.db.prepare(`SELECT ${TAXONOMY_COLUMNS} FROM vid_categories ORDER BY name COLLATE NOCASE`).all() as TaxonomyRow[]
    ).map(toTaxonomyItem);
  }

  listTags(): VideoTaxonomyItem[] {
    return (
      this.db.prepare(`SELECT ${TAXONOMY_COLUMNS} FROM vid_tags ORDER BY name COLLATE NOCASE`).all() as TaxonomyRow[]
    ).map(toTaxonomyItem);
  }

  upsertCategory(name: string, description: string): VideoTaxonomyItem {
    return this.upsertTaxonomy("vid_categories", name, description);
  }

  upsertTag(name: string, description: string): VideoTaxonomyItem {
    return this.upsertTaxonomy("vid_tags", name, description);
  }

  private upsertTaxonomy(table: string, name: string, description: string): VideoTaxonomyItem {
    // Matched NOCASE before inserting, so "drama" updates an existing "Drama" rather than
    // tripping the unique index. An empty description never wipes a typed one.
    const existing = this.db.prepare(`SELECT name FROM ${table} WHERE name = ? COLLATE NOCASE`).get(name) as
      | { name: string }
      | undefined;
    if (existing) {
      if (description !== "") {
        this.db.prepare(`UPDATE ${table} SET description = ? WHERE name = ?`).run(description, existing.name);
      }
    } else {
      this.db.prepare(`INSERT INTO ${table} (name, description) VALUES (?, ?)`).run(name, description);
    }
    return toTaxonomyItem(
      this.db.prepare(`SELECT ${TAXONOMY_COLUMNS} FROM ${table} WHERE name = ? COLLATE NOCASE`).get(name) as TaxonomyRow,
    );
  }

  deleteCategory(name: string): void {
    this.db.transaction(() => {
      this.db.prepare(`DELETE FROM vid_video_categories WHERE category_name = ? COLLATE NOCASE`).run(name);
      this.db.prepare(`DELETE FROM vid_categories WHERE name = ? COLLATE NOCASE`).run(name);
    })();
  }

  deleteTag(name: string): void {
    this.db.transaction(() => {
      this.db.prepare(`DELETE FROM vid_video_tags WHERE tag_name = ? COLLATE NOCASE`).run(name);
      this.db.prepare(`DELETE FROM vid_tags WHERE name = ? COLLATE NOCASE`).run(name);
    })();
  }

  getCategoryIcon(name: string): DecodedImage | undefined {
    return this.getIcon("vid_categories", name);
  }

  getTagIcon(name: string): DecodedImage | undefined {
    return this.getIcon("vid_tags", name);
  }

  private getIcon(table: string, name: string): DecodedImage | undefined {
    const row = this.db
      .prepare(`SELECT icon_image, icon_image_mime_type FROM ${table} WHERE name = ? COLLATE NOCASE`)
      .get(name) as { icon_image: Buffer | null; icon_image_mime_type: string | null } | undefined;
    if (!row?.icon_image || !row.icon_image_mime_type) return undefined;
    return { data: row.icon_image, mimeType: row.icon_image_mime_type };
  }

  setCategoryIcon(name: string, image: DecodedImage | null): void {
    this.setIcon("vid_categories", name, image);
  }

  setTagIcon(name: string, image: DecodedImage | null): void {
    this.setIcon("vid_tags", name, image);
  }

  private setIcon(table: string, name: string, image: DecodedImage | null): void {
    this.db
      .prepare(
        `UPDATE ${table} SET icon_image = @data, icon_image_mime_type = @mimeType WHERE name = @name COLLATE NOCASE`,
      )
      .run({ name, data: image?.data ?? null, mimeType: image?.mimeType ?? null });
  }

  // -------------------------------------------------------------------------
  // The recycle bin
  // -------------------------------------------------------------------------

  recycleVideo(id: number): number {
    return this.db.transaction(() => {
      const result = this.db
        .prepare(
          `INSERT INTO vid_recycled_videos (video_id, ${MOVED_COLUMNS})
           SELECT id, ${MOVED_COLUMNS} FROM vid_videos WHERE id = ?`,
        )
        .run(id);
      if (result.changes === 0) throw new Error("That video no longer exists.");
      const recycledId = Number(result.lastInsertRowid);
      this.db
        .prepare(
          `INSERT INTO vid_recycled_video_screenshots
             (recycled_video_id, relative_path, width, height, byte_size, sort_order, created_at)
           SELECT ?, relative_path, width, height, byte_size, sort_order, created_at
             FROM vid_video_screenshots WHERE video_id = ?`,
        )
        .run(recycledId, id);
      this.db
        .prepare(
          `INSERT INTO vid_recycled_video_categories (recycled_video_id, category_name)
           SELECT ?, category_name FROM vid_video_categories WHERE video_id = ?`,
        )
        .run(recycledId, id);
      this.db
        .prepare(
          `INSERT INTO vid_recycled_video_tags (recycled_video_id, tag_name)
           SELECT ?, tag_name FROM vid_video_tags WHERE video_id = ?`,
        )
        .run(recycledId, id);
      this.deleteVideo(id);
      return recycledId;
    })();
  }

  listRecycledVideos(): RecycledVideo[] {
    const rows = this.db
      .prepare(
        `SELECT r.id, r.video_id, r.video_code, r.title, r.relative_path, r.file_size_bytes, r.is_vr,
                r.deleted_at,
                (SELECT COUNT(*) FROM vid_recycled_video_screenshots s WHERE s.recycled_video_id = r.id)
                  AS screenshot_count
           FROM vid_recycled_videos r
          ORDER BY r.deleted_at DESC, r.id DESC`,
      )
      .all() as RecycledRow[];
    return rows.map((row) => this.toRecycled(row));
  }

  getRecycledVideo(recycledId: number): RecycledVideo | undefined {
    const row = this.db
      .prepare(
        `SELECT r.id, r.video_id, r.video_code, r.title, r.relative_path, r.file_size_bytes, r.is_vr,
                r.deleted_at,
                (SELECT COUNT(*) FROM vid_recycled_video_screenshots s WHERE s.recycled_video_id = r.id)
                  AS screenshot_count
           FROM vid_recycled_videos r WHERE r.id = ?`,
      )
      .get(recycledId) as RecycledRow | undefined;
    return row ? this.toRecycled(row) : undefined;
  }

  private toRecycled(row: RecycledRow): RecycledVideo {
    const names = (table: string, column: string) =>
      (
        this.db
          .prepare(`SELECT ${column} AS name FROM ${table} WHERE recycled_video_id = ? ORDER BY ${column} COLLATE NOCASE`)
          .all(row.id) as { name: string }[]
      ).map((entry) => entry.name);
    return {
      id: row.id,
      videoId: row.video_id,
      videoCode: row.video_code,
      title: row.title,
      relativePath: row.relative_path,
      fileSizeBytes: row.file_size_bytes,
      isVr: row.is_vr === 1,
      screenshotCount: row.screenshot_count,
      categories: names("vid_recycled_video_categories", "category_name"),
      tags: names("vid_recycled_video_tags", "tag_name"),
      deletedAt: row.deleted_at,
    };
  }

  listRecycledScreenshotPaths(recycledId: number): string[] {
    return (
      this.db
        .prepare(`SELECT relative_path FROM vid_recycled_video_screenshots WHERE recycled_video_id = ? ORDER BY sort_order, id`)
        .all(recycledId) as { relative_path: string }[]
    ).map((row) => row.relative_path);
  }

  isVideoIdTaken(id: number): boolean {
    return this.db.prepare(`SELECT 1 FROM vid_videos WHERE id = ?`).get(id) !== undefined;
  }

  restoreRecycledVideo(recycledId: number): Video {
    const videoId = this.db.transaction(() => {
      const binned = this.db.prepare(`SELECT video_id FROM vid_recycled_videos WHERE id = ?`).get(recycledId) as
        | { video_id: number }
        | undefined;
      if (!binned) throw new Error("That video is no longer in the bin.");
      this.db
        .prepare(
          `INSERT INTO vid_videos (id, ${MOVED_COLUMNS})
           SELECT video_id, ${MOVED_COLUMNS} FROM vid_recycled_videos WHERE id = ?`,
        )
        .run(recycledId);
      this.db
        .prepare(
          `INSERT INTO vid_video_screenshots (video_id, relative_path, width, height, byte_size, sort_order, created_at)
           SELECT ?, relative_path, width, height, byte_size, sort_order, created_at
             FROM vid_recycled_video_screenshots WHERE recycled_video_id = ?`,
        )
        .run(binned.video_id, recycledId);
      // Through `writeTaxonomy`, so a category deleted while the video was binned is
      // recreated rather than leaving a pairing to a name no list holds.
      const names = (table: string, column: string) =>
        (
          this.db.prepare(`SELECT ${column} AS name FROM ${table} WHERE recycled_video_id = ?`).all(recycledId) as {
            name: string;
          }[]
        ).map((row) => row.name);
      this.writeTaxonomy(
        binned.video_id,
        names("vid_recycled_video_categories", "category_name"),
        names("vid_recycled_video_tags", "tag_name"),
      );
      this.deleteRecycledVideo(recycledId);
      return binned.video_id;
    })();
    return this.getVideoById(videoId)!;
  }

  deleteRecycledVideo(recycledId: number): void {
    this.db.transaction(() => {
      this.db.prepare(`DELETE FROM vid_recycled_video_screenshots WHERE recycled_video_id = ?`).run(recycledId);
      this.db.prepare(`DELETE FROM vid_recycled_video_categories WHERE recycled_video_id = ?`).run(recycledId);
      this.db.prepare(`DELETE FROM vid_recycled_video_tags WHERE recycled_video_id = ?`).run(recycledId);
      this.db.prepare(`DELETE FROM vid_recycled_videos WHERE id = ?`).run(recycledId);
    })();
  }

  // -------------------------------------------------------------------------
  // Prefill templates
  // -------------------------------------------------------------------------

  listPrefillTemplates(): VideoPrefillTemplate[] {
    return (
      this.db.prepare(`SELECT * FROM vid_prefill_templates ORDER BY name COLLATE NOCASE`).all() as TemplateRow[]
    ).map(toTemplate);
  }

  getPrefillTemplateById(id: number): VideoPrefillTemplate | undefined {
    const row = this.db.prepare(`SELECT * FROM vid_prefill_templates WHERE id = ?`).get(id) as TemplateRow | undefined;
    return row ? toTemplate(row) : undefined;
  }

  getPrefillTemplateByName(name: string): VideoPrefillTemplate | undefined {
    const row = this.db.prepare(`SELECT * FROM vid_prefill_templates WHERE name = ? COLLATE NOCASE`).get(name) as
      | TemplateRow
      | undefined;
    return row ? toTemplate(row) : undefined;
  }

  savePrefillTemplate(input: VideoPrefillTemplateWriteData): VideoPrefillTemplate {
    const values = {
      name: input.name,
      description: input.description,
      isEnabled: input.isEnabled ? 1 : 0,
      fieldsJson: JSON.stringify(input.fields),
    };
    if (input.id !== undefined) {
      this.db
        .prepare(
          `UPDATE vid_prefill_templates
              SET name = @name, description = @description, is_enabled = @isEnabled, fields_json = @fieldsJson
            WHERE id = @id`,
        )
        .run({ ...values, id: input.id });
      return this.getPrefillTemplateById(input.id)!;
    }
    const result = this.db
      .prepare(
        `INSERT INTO vid_prefill_templates (name, description, is_enabled, fields_json)
         VALUES (@name, @description, @isEnabled, @fieldsJson)`,
      )
      .run(values);
    return this.getPrefillTemplateById(Number(result.lastInsertRowid))!;
  }

  deletePrefillTemplate(id: number): void {
    this.db.prepare(`DELETE FROM vid_prefill_templates WHERE id = ?`).run(id);
  }

  setPrefillTemplateEnabled(id: number, isEnabled: boolean): VideoPrefillTemplate {
    this.db.prepare(`UPDATE vid_prefill_templates SET is_enabled = ? WHERE id = ?`).run(isEnabled ? 1 : 0, id);
    return this.getPrefillTemplateById(id)!;
  }
}

interface TemplateRow {
  id: number;
  name: string;
  description: string;
  is_enabled: number;
  fields_json: string;
  created_at: string;
  updated_at: string;
}

function toTemplate(row: TemplateRow): VideoPrefillTemplate {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    isEnabled: row.is_enabled === 1,
    fields: parseStoredVideoPrefillFields(row.fields_json),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
