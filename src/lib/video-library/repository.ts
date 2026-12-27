// The Video Library's SQLite repository — the only file in this module that knows SQL.
// Returns domain types, never raw rows.

import type Database from "better-sqlite3";
import type { DecodedImage } from "@/lib/shared/image-upload";
import type {
  TaxonomyCombo,
  TaxonomyComboGroup,
  TaxonomyComboGroupWriteData,
  TaxonomyComboWriteData,
} from "@/lib/shared/taxonomy-combos";
import { SqliteTaxonomyComboStore } from "@/lib/taxonomy-combo-store/repository";
import type {
  ScreenshotWriteData,
  VideoCreateData,
  VideoFileWriteData,
  VideoLibraryRepository,
  VideoPathUpdates,
  VideoWriteData,
} from "./ports";
import {
  parseStoredVideoPrefillFields,
  type VideoPrefillTemplate,
  type VideoPrefillTemplateWriteData,
} from "./prefill";
import { parseStoredVideoFilter } from "./entry-filter";
import type { SavedVideoFilter, SavedVideoFilterWriteData } from "./saved-filters";
import type { IntakeTagRule, IntakeTagRuleWriteData } from "./intake-tag-rules";
import { DEFAULT_VIDEO_LANGUAGE, VIDEO_LANGUAGES, type VideoFilterInput, type VideoLanguage } from "./schema";
import type {
  RecycledVideo,
  Video,
  VideoActor,
  VideoAlbum,
  VideoAlbumSummary,
  VideoFile,
  VideoScreenshot,
  VideoBookmark,
  VideoTaxonomyItem,
  WatchPosition,
} from "./types";

interface VideoRow {
  id: number;
  video_code: string;
  title: string;
  description: string;
  duration_seconds: number;
  is_vr: number;
  /** Summed over the parts in the query (migration 0195) — not a column. */
  file_size_bytes: number;
  language: string;
  has_captions: number;
  has_thumbnail: number;
  is_favorite: number;
  personal_rating: number;
  personal_note: string;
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

interface WatchPositionRow {
  user_id: number;
  video_id: number;
  file_id: number;
  position_seconds: number;
  duration_seconds: number;
  updated_at: string;
}

interface BookmarkRow {
  id: number;
  video_id: number;
  file_id: number;
  position_seconds: number;
  note: string;
  created_by: number | null;
  created_at: string;
  updated_at: string;
}

function toBookmark(row: BookmarkRow): VideoBookmark {
  return {
    id: row.id,
    videoId: row.video_id,
    fileId: row.file_id,
    positionSeconds: row.position_seconds,
    note: row.note,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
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
  file_size_bytes: number;
  is_vr: number;
  screenshot_count: number;
  deleted_at: string;
}

interface FileRow {
  id: number;
  video_id: number;
  part_number: number;
  relative_path: string;
  original_file_name: string;
  file_size_bytes: number;
  duration_seconds: number;
  created_at: string;
}

/**
 * Every column of `vid_videos` a reader needs — and NOT the thumbnail's bytes, which are
 * replaced by `has_thumbnail`. A `SELECT *` here would pull every thumbnail into memory on
 * every list render; this constant is what stops that. The total size is summed over the
 * parts rather than stored (migration 0195).
 */
const VIDEO_COLUMNS = `v.id, v.video_code, v.title, v.description, v.duration_seconds, v.is_vr,
  (SELECT COALESCE(SUM(f.file_size_bytes), 0) FROM vid_video_files f WHERE f.video_id = v.id) AS file_size_bytes,
  v.language, v.has_captions,
  (v.thumbnail_relative_path IS NOT NULL OR v.thumbnail_image IS NOT NULL) AS has_thumbnail,
  EXISTS (SELECT 1 FROM vid_favorite_videos fv WHERE fv.video_id = v.id) AS is_favorite,
  v.personal_rating, v.personal_note,
  v.created_by, v.created_at, v.updated_at`;

/** The same rule for the taxonomy lists: name the columns, omit the icon bytes. */
const TAXONOMY_COLUMNS = "name, description, icon_image_mime_type, created_at, updated_at";

/** The columns copied between the live table and the bin, in one order for both. */
const MOVED_COLUMNS = `video_code, title, description, duration_seconds, is_vr, language, has_captions,
  thumbnail_image, thumbnail_mime_type, thumbnail_relative_path, personal_rating, personal_note, created_by, created_at, updated_at`;

/** What the bin's list shows: the row, its parts' total size and its screenshot count. */
const RECYCLED_COLUMNS = `r.id, r.video_id, r.video_code, r.title, r.is_vr, r.deleted_at,
  (SELECT COALESCE(SUM(f.file_size_bytes), 0) FROM vid_recycled_video_files f WHERE f.recycled_video_id = r.id)
    AS file_size_bytes,
  (SELECT COUNT(*) FROM vid_recycled_video_screenshots s WHERE s.recycled_video_id = r.id) AS screenshot_count`;

/** The part columns copied between the live table and the bin. */
const MOVED_FILE_COLUMNS = "part_number, relative_path, original_file_name, file_size_bytes, duration_seconds, created_at";

function toFile(row: FileRow): VideoFile {
  return {
    id: row.id,
    videoId: row.video_id,
    partNumber: row.part_number,
    relativePath: row.relative_path,
    originalFileName: row.original_file_name,
    fileSizeBytes: row.file_size_bytes,
    durationSeconds: row.duration_seconds,
    createdAt: row.created_at,
  };
}

/** A stored language the code no longer offers reads as the default, not an error. */
function toLanguage(value: string): VideoLanguage {
  return (VIDEO_LANGUAGES as readonly string[]).includes(value) ? (value as VideoLanguage) : DEFAULT_VIDEO_LANGUAGE;
}

function toVideo(row: VideoRow, categories: string[], tags: string[], files: VideoFile[], actors: string[]): Video {
  return {
    id: row.id,
    videoCode: row.video_code,
    title: row.title,
    description: row.description,
    durationSeconds: row.duration_seconds,
    isVr: row.is_vr === 1,
    files,
    fileSizeBytes: row.file_size_bytes,
    language: toLanguage(row.language),
    hasCaptions: row.has_captions === 1,
    hasThumbnail: row.has_thumbnail === 1,
    isFavorite: row.is_favorite === 1,
    personalRating: row.personal_rating,
    personalNote: row.personal_note,
    categories,
    tags,
    actors,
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
  /** Combos and their groups (`vid_taxonomy_combo*`): same connection, so a
   *  category/tag delete's transaction covers the strip below. */
  private readonly combos: SqliteTaxonomyComboStore;

  constructor(private readonly db: Database.Database) {
    this.combos = new SqliteTaxonomyComboStore(db, "vid");
  }

  // -------------------------------------------------------------------------
  // Videos
  // -------------------------------------------------------------------------

  listVideos(filter: VideoFilterInput): Video[] {
    const where: string[] = [];
    const params: Record<string, unknown> = {};

    if (filter.search !== "") {
      where.push(
        `(v.video_code LIKE @search ESCAPE '\\' OR v.title LIKE @search ESCAPE '\\'
          OR v.description LIKE @search ESCAPE '\\'
          OR EXISTS (SELECT 1 FROM vid_video_actors va WHERE va.video_id = v.id AND va.actor_name LIKE @search ESCAPE '\\')
          OR EXISTS (SELECT 1 FROM vid_bookmarks b WHERE b.video_id = v.id AND b.note LIKE @search ESCAPE '\\'))`,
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
    filter.actors.forEach((name, index) => {
      // The column is NOCASE (migration 0205), so `=` already ignores case.
      where.push(`EXISTS (SELECT 1 FROM vid_video_actors va WHERE va.video_id = v.id AND va.actor_name = @actor${index})`);
      params[`actor${index}`] = name;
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

    // The taxonomy and the parts for the whole page in three queries rather than three per row.
    const ids = rows.map((row) => row.id);
    const categories = this.namesForMany("vid_video_categories", "category_name", ids);
    const tags = this.namesForMany("vid_video_tags", "tag_name", ids);
    const files = this.filesForMany(ids);
    const actors = this.actorsForMany(ids);
    return rows.map((row) =>
      toVideo(row, categories.get(row.id) ?? [], tags.get(row.id) ?? [], files.get(row.id) ?? [], actors.get(row.id) ?? []),
    );
  }

  /** These videos' actors in one query (migration 0205), keyed by video, in typed order. */
  private actorsForMany(videoIds: number[]): Map<number, string[]> {
    const placeholders = videoIds.map(() => "?").join(", ");
    const rows = this.db
      .prepare(
        `SELECT video_id, actor_name FROM vid_video_actors
          WHERE video_id IN (${placeholders}) ORDER BY video_id, sort_order, actor_name`,
      )
      .all(...videoIds) as { video_id: number; actor_name: string }[];
    const byVideo = new Map<number, string[]>();
    for (const row of rows) {
      const list = byVideo.get(row.video_id);
      if (list) list.push(row.actor_name);
      else byVideo.set(row.video_id, [row.actor_name]);
    }
    return byVideo;
  }

  private actorsFor(videoId: number): string[] {
    return this.actorsForMany([videoId]).get(videoId) ?? [];
  }

  /**
   * Replaces a video's actors with `actors`, in order. Each name takes the spelling
   * already in use elsewhere in the library, so "aoi sora" typed fresh joins "Aoi Sora".
   */
  private writeActors(videoId: number, actors: string[]): void {
    this.db.prepare(`DELETE FROM vid_video_actors WHERE video_id = ?`).run(videoId);
    // A profile's spelling first (migration 0206), then one already on a video.
    const insert = this.db.prepare(
      `INSERT OR IGNORE INTO vid_video_actors (video_id, actor_name, sort_order)
       VALUES (@videoId,
               COALESCE((SELECT name FROM vid_actors WHERE name = @name),
                        (SELECT actor_name FROM vid_video_actors WHERE actor_name = @name LIMIT 1),
                        @name),
               @sortOrder)`,
    );
    actors.forEach((name, sortOrder) => insert.run({ videoId, name, sortOrder }));
  }

  listActorNames(): { name: string; videoCount: number }[] {
    // MIN() picks one spelling per actor; the column is NOCASE, so the GROUP BY ignores case.
    return (
      this.db
        .prepare(
          `SELECT MIN(a.actor_name) AS name, COUNT(DISTINCT a.video_id) AS video_count
             FROM vid_video_actors a JOIN vid_videos v ON v.id = a.video_id
            GROUP BY a.actor_name ORDER BY name`,
        )
        .all() as { name: string; video_count: number }[]
    ).map((row) => ({ name: row.name, videoCount: row.video_count }));
  }

  // -------------------------------------------------------------------------
  // Actor profiles (migration 0206). Every comparison is on NOCASE columns.
  // -------------------------------------------------------------------------

  listActors(): VideoActor[] {
    // Profiles first (their spelling wins), then the names only videos carry.
    const rows = this.db
      .prepare(
        `SELECT p.name, p.description, (p.headshot_image IS NOT NULL) AS has_headshot, 1 AS has_profile,
                p.updated_at,
                (SELECT COUNT(DISTINCT a.video_id) FROM vid_video_actors a JOIN vid_videos v ON v.id = a.video_id
                  WHERE a.actor_name = p.name) AS video_count
           FROM vid_actors p
         UNION ALL
         SELECT MIN(a.actor_name), '', 0, 0, '', COUNT(DISTINCT a.video_id)
           FROM vid_video_actors a JOIN vid_videos v ON v.id = a.video_id
          WHERE NOT EXISTS (SELECT 1 FROM vid_actors p WHERE p.name = a.actor_name)
          GROUP BY a.actor_name
         ORDER BY 1 COLLATE NOCASE`,
      )
      .all() as {
      name: string;
      description: string;
      has_headshot: number;
      has_profile: number;
      updated_at: string;
      video_count: number;
    }[];
    // The hearts (migration 0209) are a handful of names: one read, matched ignoring case.
    const favorites = new Set(
      (this.db.prepare(`SELECT name FROM vid_favorite_actors`).all() as { name: string }[]).map((row) =>
        row.name.toLowerCase(),
      ),
    );
    return rows.map((row) => ({
      name: row.name,
      description: row.description,
      hasHeadshot: row.has_headshot === 1,
      hasProfile: row.has_profile === 1,
      videoCount: row.video_count,
      updatedAt: row.updated_at,
      isFavorite: favorites.has(row.name.toLowerCase()),
    }));
  }

  getActor(name: string): VideoActor | undefined {
    // The whole list is a household's actors — small — so one rule, not a second query.
    const key = name.toLowerCase();
    return this.listActors().find((actor) => actor.name.toLowerCase() === key);
  }

  /** The spelling an actor already has: the profile's, else a video's, else `name`. */
  private actorSpelling(name: string): string {
    const row = this.db
      .prepare(
        `SELECT COALESCE((SELECT name FROM vid_actors WHERE name = @name),
                         (SELECT actor_name FROM vid_video_actors WHERE actor_name = @name LIMIT 1),
                         @name) AS name`,
      )
      .get({ name }) as { name: string };
    return row.name;
  }

  saveActorProfile(name: string, description: string): void {
    this.db
      .prepare(
        `INSERT INTO vid_actors (name, description) VALUES (@name, @description)
         ON CONFLICT (name) DO UPDATE SET description = excluded.description, updated_at = datetime('now')`,
      )
      .run({ name: this.actorSpelling(name), description });
  }

  deleteActorProfile(name: string): void {
    this.db.prepare(`DELETE FROM vid_actors WHERE name = ?`).run(name);
  }

  renameActor(from: string, to: string): void {
    this.db.transaction(() => {
      if (from.toLowerCase() === to.toLowerCase()) {
        // A re-spelling: same actor, new capitalisation, everywhere.
        this.db.prepare(`UPDATE vid_video_actors SET actor_name = @to WHERE actor_name = @from`).run({ from, to });
        this.db.prepare(`UPDATE vid_recycled_video_actors SET actor_name = @to WHERE actor_name = @from`).run({ from, to });
        this.db.prepare(`UPDATE vid_actors SET name = @to, updated_at = datetime('now') WHERE name = @from`).run({ from, to });
        this.db.prepare(`UPDATE vid_favorite_actors SET name = @to WHERE name = @from`).run({ from, to });
        return;
      }
      const target = this.actorSpelling(to);
      // The heart follows the name; onto a favourite, the merged actor stays one.
      this.db
        .prepare(
          `INSERT OR IGNORE INTO vid_favorite_actors (name, created_at)
             SELECT @target, created_at FROM vid_favorite_actors WHERE name = @from`,
        )
        .run({ from, target });
      this.db.prepare(`DELETE FROM vid_favorite_actors WHERE name = ?`).run(from);
      // A video already naming the target keeps that pairing and drops the old one.
      this.db
        .prepare(
          `DELETE FROM vid_video_actors WHERE actor_name = @from
             AND video_id IN (SELECT video_id FROM vid_video_actors WHERE actor_name = @target)`,
        )
        .run({ from, target });
      this.db.prepare(`UPDATE vid_video_actors SET actor_name = @target WHERE actor_name = @from`).run({ from, target });
      this.db
        .prepare(
          `DELETE FROM vid_recycled_video_actors WHERE actor_name = @from
             AND recycled_video_id IN (SELECT recycled_video_id FROM vid_recycled_video_actors WHERE actor_name = @target)`,
        )
        .run({ from, target });
      this.db
        .prepare(`UPDATE vid_recycled_video_actors SET actor_name = @target WHERE actor_name = @from`)
        .run({ from, target });

      const hasTargetProfile = this.db.prepare(`SELECT 1 FROM vid_actors WHERE name = ?`).get(target) !== undefined;
      if (hasTargetProfile) {
        // Merge: the target keeps what it has, and takes the old profile's only where blank.
        this.db
          .prepare(
            `UPDATE vid_actors SET
               description = CASE WHEN description = ''
                 THEN COALESCE((SELECT description FROM vid_actors WHERE name = @from), '') ELSE description END,
               headshot_mime_type = CASE WHEN headshot_image IS NULL
                 THEN (SELECT headshot_mime_type FROM vid_actors WHERE name = @from) ELSE headshot_mime_type END,
               headshot_image = CASE WHEN headshot_image IS NULL
                 THEN (SELECT headshot_image FROM vid_actors WHERE name = @from) ELSE headshot_image END,
               updated_at = datetime('now')
             WHERE name = @target`,
          )
          .run({ from, target });
        this.db.prepare(`DELETE FROM vid_actors WHERE name = ?`).run(from);
      } else {
        this.db
          .prepare(`UPDATE vid_actors SET name = @target, updated_at = datetime('now') WHERE name = @from`)
          .run({ from, target });
      }
    })();
  }

  getActorHeadshot(name: string): DecodedImage | undefined {
    const row = this.db
      .prepare(`SELECT headshot_image, headshot_mime_type FROM vid_actors WHERE name = ?`)
      .get(name) as { headshot_image: Buffer | null; headshot_mime_type: string | null } | undefined;
    if (!row?.headshot_image || !row.headshot_mime_type) return undefined;
    return { data: row.headshot_image, mimeType: row.headshot_mime_type };
  }

  setActorHeadshot(name: string, image: DecodedImage | null): void {
    this.db.transaction(() => {
      this.db.prepare(`INSERT OR IGNORE INTO vid_actors (name) VALUES (?)`).run(this.actorSpelling(name));
      this.db
        .prepare(
          `UPDATE vid_actors SET headshot_image = @data, headshot_mime_type = @mimeType, updated_at = datetime('now')
            WHERE name = @name`,
        )
        .run({ name, data: image?.data ?? null, mimeType: image?.mimeType ?? null });
    })();
  }

  setActorFavorite(name: string, isFavorite: boolean): void {
    if (isFavorite) {
      this.db.prepare(`INSERT OR IGNORE INTO vid_favorite_actors (name) VALUES (?)`).run(this.actorSpelling(name));
    } else {
      this.db.prepare(`DELETE FROM vid_favorite_actors WHERE name = ?`).run(name);
    }
  }

  /** Every part of these videos in one query, keyed by video, in play order. */
  private filesForMany(videoIds: number[]): Map<number, VideoFile[]> {
    const placeholders = videoIds.map(() => "?").join(", ");
    const rows = this.db
      .prepare(
        `SELECT * FROM vid_video_files WHERE video_id IN (${placeholders}) ORDER BY video_id, part_number, id`,
      )
      .all(...videoIds) as FileRow[];
    const byVideo = new Map<number, VideoFile[]>();
    for (const row of rows) {
      const list = byVideo.get(row.video_id);
      if (list) list.push(toFile(row));
      else byVideo.set(row.video_id, [toFile(row)]);
    }
    return byVideo;
  }

  private filesFor(videoId: number): VideoFile[] {
    return (
      this.db.prepare(`SELECT * FROM vid_video_files WHERE video_id = ? ORDER BY part_number, id`).all(videoId) as FileRow[]
    ).map(toFile);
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

  getVideoTally(shortCategory: string): { count: number; shortCount: number; newestCreatedAt?: string } {
    // NOCASE: `isShortVideo` matches the category in any case.
    const row = this.db
      .prepare(
        `SELECT COUNT(*) AS count,
                COALESCE(SUM(EXISTS (SELECT 1 FROM vid_video_categories vc
                                     WHERE vc.video_id = v.id
                                       AND vc.category_name = ? COLLATE NOCASE)), 0) AS short_count,
                MAX(v.created_at) AS newest
           FROM vid_videos v`,
      )
      .get(shortCategory) as { count: number; short_count: number; newest: string | null };
    const tally = { count: row.count, shortCount: row.short_count };
    return row.newest === null ? tally : { ...tally, newestCreatedAt: row.newest };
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
      this.filesFor(id),
      this.actorsFor(id),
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
        `SELECT 1 FROM vid_video_files WHERE relative_path = @path COLLATE NOCASE
         UNION ALL
         SELECT 1 FROM vid_recycled_video_files WHERE relative_path = @path COLLATE NOCASE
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
             (video_code, title, description, duration_seconds, is_vr, language, has_captions,
              personal_rating, personal_note, created_by)
           VALUES
             (@videoCode, @title, @description, @durationSeconds, @isVr, @language, @hasCaptions,
              @personalRating, @personalNote, @createdBy)`,
        )
        .run({
          videoCode: data.videoCode,
          title: data.title,
          description: data.description,
          durationSeconds: data.durationSeconds,
          isVr: data.isVr ? 1 : 0,
          language: data.language,
          hasCaptions: data.hasCaptions ? 1 : 0,
          personalRating: data.personalRating ?? 0,
          personalNote: data.personalNote ?? "",
          createdBy: data.createdBy,
        });
      const newId = Number(result.lastInsertRowid);
      this.writeTaxonomy(newId, data.categories, data.tags);
      this.writeActors(newId, data.actors);
      this.insertFiles(newId, data.files, 1);
      return newId;
    })(input);
    return this.getVideoById(id)!;
  }

  /** Writes parts numbered from `firstPart`, in the order given. */
  private insertFiles(videoId: number, files: VideoFileWriteData[], firstPart: number): void {
    const insert = this.db.prepare(
      `INSERT INTO vid_video_files
         (video_id, part_number, relative_path, original_file_name, file_size_bytes, duration_seconds)
       VALUES (@videoId, @partNumber, @relativePath, @originalFileName, @fileSizeBytes, @durationSeconds)`,
    );
    files.forEach((file, index) => insert.run({ videoId, partNumber: firstPart + index, ...file }));
  }

  getFileById(id: number): VideoFile | undefined {
    const row = this.db.prepare(`SELECT * FROM vid_video_files WHERE id = ?`).get(id) as FileRow | undefined;
    return row ? toFile(row) : undefined;
  }

  addFiles(videoId: number, files: VideoFileWriteData[]): VideoFile[] {
    this.db.transaction(() => {
      const last = this.db
        .prepare(`SELECT COALESCE(MAX(part_number), 0) AS last FROM vid_video_files WHERE video_id = ?`)
        .get(videoId) as { last: number };
      this.insertFiles(videoId, files, last.last + 1);
      // Touch the video so "most recently changed first" reflects the new parts.
      this.db.prepare(`UPDATE vid_videos SET updated_at = datetime('now') WHERE id = ?`).run(videoId);
    })();
    return this.filesFor(videoId);
  }

  deleteFile(id: number): void {
    this.db.transaction(() => {
      const row = this.db.prepare(`SELECT video_id FROM vid_video_files WHERE id = ?`).get(id) as
        | { video_id: number }
        | undefined;
      this.db.prepare(`DELETE FROM vid_video_files WHERE id = ?`).run(id);
      if (!row) return;
      this.renumberParts(row.video_id, this.filesFor(row.video_id).map((file) => file.id));
      this.db.prepare(`UPDATE vid_videos SET updated_at = datetime('now') WHERE id = ?`).run(row.video_id);
    })();
  }

  setPartOrder(videoId: number, fileIds: number[]): void {
    this.db.transaction(() => {
      this.renumberParts(videoId, fileIds);
      this.db.prepare(`UPDATE vid_videos SET updated_at = datetime('now') WHERE id = ?`).run(videoId);
    })();
  }

  /** Numbers `fileIds` 1..n in the order given. Only rows of `videoId` are touched. */
  private renumberParts(videoId: number, fileIds: number[]): void {
    const update = this.db.prepare(`UPDATE vid_video_files SET part_number = ? WHERE id = ? AND video_id = ?`);
    fileIds.forEach((fileId, index) => update.run(index + 1, fileId, videoId));
  }

  updateVideo(id: number, input: VideoWriteData, paths?: VideoPathUpdates): Video {
    this.db.transaction((data: VideoWriteData) => {
      if (paths) {
        const setFile = this.db.prepare(`UPDATE vid_video_files SET relative_path = ? WHERE id = ? AND video_id = ?`);
        for (const file of paths.files) setFile.run(file.relativePath, file.id, id);
        const setShot = this.db.prepare(
          `UPDATE vid_video_screenshots SET relative_path = ? WHERE id = ? AND video_id = ?`,
        );
        for (const shot of paths.screenshots) setShot.run(shot.relativePath, shot.id, id);
        if (paths.thumbnailPath !== undefined) {
          this.db.prepare(`UPDATE vid_videos SET thumbnail_relative_path = ? WHERE id = ?`).run(paths.thumbnailPath, id);
        }
      }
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
      this.writeActors(id, data.actors);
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
      this.db.prepare(`DELETE FROM vid_video_actors WHERE video_id = ?`).run(id);
      this.db.prepare(`DELETE FROM vid_video_screenshots WHERE video_id = ?`).run(id);
      this.db.prepare(`DELETE FROM vid_video_files WHERE video_id = ?`).run(id);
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

  getThumbnailPath(videoId: number): string | undefined {
    const row = this.db.prepare(`SELECT thumbnail_relative_path FROM vid_videos WHERE id = ?`).get(videoId) as
      | { thumbnail_relative_path: string | null }
      | undefined;
    return row?.thumbnail_relative_path ?? undefined;
  }

  setThumbnailPath(videoId: number, relativePath: string | null): void {
    this.db
      .prepare(
        `UPDATE vid_videos
            SET thumbnail_relative_path = ?, thumbnail_image = NULL, thumbnail_mime_type = NULL
          WHERE id = ?`,
      )
      .run(relativePath, videoId);
  }

  listVideoIdsWithLegacyThumbnail(): number[] {
    return (
      this.db.prepare(`SELECT id FROM vid_videos WHERE thumbnail_image IS NOT NULL ORDER BY id`).all() as {
        id: number;
      }[]
    ).map((row) => row.id);
  }

  getRecycledThumbnailPath(recycledId: number): string | undefined {
    const row = this.db
      .prepare(`SELECT thumbnail_relative_path FROM vid_recycled_videos WHERE id = ?`)
      .get(recycledId) as { thumbnail_relative_path: string | null } | undefined;
    return row?.thumbnail_relative_path ?? undefined;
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

  listAllScreenshots(): VideoScreenshot[] {
    return (
      this.db
        .prepare(`SELECT * FROM vid_video_screenshots ORDER BY video_id, sort_order, id`)
        .all() as ScreenshotRow[]
    ).map(toScreenshot);
  }

  setScreenshotPath(id: number, relativePath: string): void {
    this.db.prepare(`UPDATE vid_video_screenshots SET relative_path = ? WHERE id = ?`).run(relativePath, id);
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
      this.stripNameFromCombos("categories_json", name);
    })();
  }

  deleteTag(name: string): void {
    this.db.transaction(() => {
      this.db.prepare(`DELETE FROM vid_video_tags WHERE tag_name = ? COLLATE NOCASE`).run(name);
      this.db.prepare(`DELETE FROM vid_tags WHERE name = ? COLLATE NOCASE`).run(name);
      this.stripNameFromCombos("tags_json", name);
    })();
  }

  mergeTags(from: string[], to: string): number {
    return this.db.transaction(() => {
      // The target's stored spelling — created here when it is a new tag.
      const target = this.upsertTaxonomy("vid_tags", to, "").name;
      const sources = from.filter((name) => name.toLowerCase() !== target.toLowerCase());
      const touched = new Set<number>();
      const videosWith = this.db.prepare(`SELECT video_id FROM vid_video_tags WHERE tag_name = ? COLLATE NOCASE`);
      const addTarget = this.db.prepare(
        `INSERT INTO vid_video_tags (video_id, tag_name)
         SELECT DISTINCT s.video_id, @target FROM vid_video_tags s
          WHERE s.tag_name = @source COLLATE NOCASE
            AND NOT EXISTS (SELECT 1 FROM vid_video_tags t
                             WHERE t.video_id = s.video_id AND t.tag_name = @target COLLATE NOCASE)`,
      );
      const addTargetRecycled = this.db.prepare(
        `INSERT INTO vid_recycled_video_tags (recycled_video_id, tag_name)
         SELECT DISTINCT s.recycled_video_id, @target FROM vid_recycled_video_tags s
          WHERE s.tag_name = @source COLLATE NOCASE
            AND NOT EXISTS (SELECT 1 FROM vid_recycled_video_tags t
                             WHERE t.recycled_video_id = s.recycled_video_id AND t.tag_name = @target COLLATE NOCASE)`,
      );
      for (const source of sources) {
        for (const row of videosWith.all(source) as { video_id: number }[]) touched.add(row.video_id);
        addTarget.run({ source, target });
        addTargetRecycled.run({ source, target });
        this.db.prepare(`DELETE FROM vid_video_tags WHERE tag_name = ? COLLATE NOCASE`).run(source);
        this.db.prepare(`DELETE FROM vid_recycled_video_tags WHERE tag_name = ? COLLATE NOCASE`).run(source);
        this.db.prepare(`DELETE FROM vid_tags WHERE name = ? COLLATE NOCASE`).run(source);
      }
      this.combos.replaceNames("tags", sources, target);
      this.replaceIntakeRuleTargets(sources, target);
      return touched.size;
    })();
  }

  renameTaxonomy(kind: "category" | "tag", from: string, to: string): number {
    const t =
      kind === "category"
        ? { table: "vid_categories", pairs: "vid_video_categories", bin: "vid_recycled_video_categories", column: "category_name", combo: "categories" as const }
        : { table: "vid_tags", pairs: "vid_video_tags", bin: "vid_recycled_video_tags", column: "tag_name", combo: "tags" as const };
    return this.db.transaction(() => {
      const touched = (
        this.db.prepare(`SELECT COUNT(DISTINCT video_id) AS n FROM ${t.pairs} WHERE ${t.column} = ? COLLATE NOCASE`).get(from) as {
          n: number;
        }
      ).n;
      const existing = this.db
        .prepare(`SELECT name FROM ${t.table} WHERE name = ? COLLATE NOCASE AND name <> ? COLLATE NOCASE`)
        .get(to, from) as { name: string } | undefined;
      const target = existing?.name ?? to;

      if (existing) {
        // Merge: the target keeps what it has, and takes the old row's only where blank.
        this.db
          .prepare(
            `UPDATE ${t.table} SET
               description = CASE WHEN description = ''
                 THEN COALESCE((SELECT description FROM ${t.table} WHERE name = @from COLLATE NOCASE), '') ELSE description END,
               icon_image_mime_type = CASE WHEN icon_image IS NULL
                 THEN (SELECT icon_image_mime_type FROM ${t.table} WHERE name = @from COLLATE NOCASE) ELSE icon_image_mime_type END,
               icon_image = CASE WHEN icon_image IS NULL
                 THEN (SELECT icon_image FROM ${t.table} WHERE name = @from COLLATE NOCASE) ELSE icon_image END
             WHERE name = @target`,
          )
          .run({ from, target });
        this.db.prepare(`DELETE FROM ${t.table} WHERE name = ? COLLATE NOCASE`).run(from);
        // A video already carrying the target keeps that pairing and drops the old one.
        this.db
          .prepare(
            `DELETE FROM ${t.pairs} WHERE ${t.column} = @from COLLATE NOCASE
               AND video_id IN (SELECT video_id FROM ${t.pairs} WHERE ${t.column} = @target COLLATE NOCASE)`,
          )
          .run({ from, target });
        this.db
          .prepare(
            `DELETE FROM ${t.bin} WHERE ${t.column} = @from COLLATE NOCASE
               AND recycled_video_id IN (SELECT recycled_video_id FROM ${t.bin} WHERE ${t.column} = @target COLLATE NOCASE)`,
          )
          .run({ from, target });
      } else {
        // A new name, or the same one re-spelled: the row keeps its description and icon.
        this.db.prepare(`UPDATE ${t.table} SET name = @target WHERE name = @from COLLATE NOCASE`).run({ from, target });
      }
      // UPDATE rather than re-insert, so each pairing keeps its row (and its id).
      this.db.prepare(`UPDATE ${t.pairs} SET ${t.column} = @target WHERE ${t.column} = @from COLLATE NOCASE`).run({ from, target });
      this.db.prepare(`UPDATE ${t.bin} SET ${t.column} = @target WHERE ${t.column} = @from COLLATE NOCASE`).run({ from, target });
      this.combos.replaceNames(t.combo, [from], target);
      if (kind === "tag") this.replaceIntakeRuleTargets([from], target);
      return touched;
    })();
  }

  /**
   * Swaps renamed or merged tags for `target` in every intake tag rule's targets, so
   * intake doesn't bring the old spelling back. A rule left naming `target` twice keeps
   * the first. Not a transaction of its own — the caller's covers it.
   */
  private replaceIntakeRuleTargets(sources: readonly string[], target: string): void {
    const update = this.db.prepare(`UPDATE vid_intake_tag_rule_targets SET tag_name = @target WHERE tag_name = @source COLLATE NOCASE`);
    for (const source of sources) update.run({ source, target });
    this.db
      .prepare(
        `DELETE FROM vid_intake_tag_rule_targets
          WHERE tag_name = @target COLLATE NOCASE
            AND id NOT IN (SELECT MIN(id) FROM vid_intake_tag_rule_targets
                            WHERE tag_name = @target COLLATE NOCASE GROUP BY rule_id)`,
      )
      .run({ target });
  }

  /**
   * Removes a deleted category or tag from every combo naming it (migration 0198) —
   * otherwise applying the combo and saving a video would re-create it. Called inside
   * the delete's transaction. `column` is one of two literals, never caller input.
   */
  private stripNameFromCombos(column: "categories_json" | "tags_json", name: string): void {
    this.combos.stripName(column === "categories_json" ? "categories" : "tags", name);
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
          // `file_id` (migration 0203) keeps each part's id, so a restore gives it back
          // and the bookmarks and watch positions that name it still find it.
          `INSERT INTO vid_recycled_video_files (recycled_video_id, file_id, ${MOVED_FILE_COLUMNS})
           SELECT ?, id, ${MOVED_FILE_COLUMNS} FROM vid_video_files WHERE video_id = ?`,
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
      this.db
        .prepare(
          `INSERT INTO vid_recycled_video_actors (recycled_video_id, actor_name, sort_order)
           SELECT ?, actor_name, sort_order FROM vid_video_actors WHERE video_id = ?`,
        )
        .run(recycledId, id);
      this.deleteVideo(id);
      return recycledId;
    })();
  }

  listRecycledVideos(): RecycledVideo[] {
    const rows = this.db
      .prepare(`SELECT ${RECYCLED_COLUMNS} FROM vid_recycled_videos r ORDER BY r.deleted_at DESC, r.id DESC`)
      .all() as RecycledRow[];
    return rows.map((row) => this.toRecycled(row));
  }

  getRecycledVideo(recycledId: number): RecycledVideo | undefined {
    const row = this.db.prepare(`SELECT ${RECYCLED_COLUMNS} FROM vid_recycled_videos r WHERE r.id = ?`).get(recycledId) as
      | RecycledRow
      | undefined;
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
      relativePaths: (
        this.db
          .prepare(`SELECT relative_path FROM vid_recycled_video_files WHERE recycled_video_id = ? ORDER BY part_number, id`)
          .all(row.id) as { relative_path: string }[]
      ).map((entry) => entry.relative_path),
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
      this.db
        .prepare(
          // The part's old id when the bin kept it (binned since migration 0203); NULL for
          // one binned before, which SQLite then numbers afresh. AUTOINCREMENT never hands
          // out an id twice, so the old one is still free.
          `INSERT INTO vid_video_files (id, video_id, ${MOVED_FILE_COLUMNS})
           SELECT file_id, ?, ${MOVED_FILE_COLUMNS} FROM vid_recycled_video_files WHERE recycled_video_id = ?`,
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
      this.writeActors(
        binned.video_id,
        (
          this.db
            .prepare(
              `SELECT actor_name FROM vid_recycled_video_actors WHERE recycled_video_id = ? ORDER BY sort_order, actor_name`,
            )
            .all(recycledId) as { actor_name: string }[]
        ).map((row) => row.actor_name),
      );
      this.deleteRecycledVideo(recycledId);
      return binned.video_id;
    })();
    return this.getVideoById(videoId)!;
  }

  deleteRecycledVideo(recycledId: number): void {
    this.db.transaction(() => {
      this.db.prepare(`DELETE FROM vid_recycled_video_screenshots WHERE recycled_video_id = ?`).run(recycledId);
      this.db.prepare(`DELETE FROM vid_recycled_video_files WHERE recycled_video_id = ?`).run(recycledId);
      this.db.prepare(`DELETE FROM vid_recycled_video_categories WHERE recycled_video_id = ?`).run(recycledId);
      this.db.prepare(`DELETE FROM vid_recycled_video_tags WHERE recycled_video_id = ?`).run(recycledId);
      this.db.prepare(`DELETE FROM vid_recycled_video_actors WHERE recycled_video_id = ?`).run(recycledId);
      this.db.prepare(`DELETE FROM vid_recycled_videos WHERE id = ?`).run(recycledId);
    })();
  }

  // -------------------------------------------------------------------------
  // Albums (migration 0196) — every read joins live videos
  // -------------------------------------------------------------------------

  listAlbums(): VideoAlbumSummary[] {
    const rows = this.db
      .prepare(
        `SELECT a.id, a.name, a.description, a.created_at, a.updated_at,
                (SELECT COUNT(*) FROM vid_album_videos av JOIN vid_videos v ON v.id = av.video_id
                  WHERE av.album_id = a.id) AS video_count,
                (SELECT v.id FROM vid_album_videos av JOIN vid_videos v ON v.id = av.video_id
                  WHERE av.album_id = a.id AND (v.thumbnail_relative_path IS NOT NULL OR v.thumbnail_image IS NOT NULL)
                  ORDER BY av.sort_order, av.id LIMIT 1) AS cover_video_id,
                (SELECT v.updated_at FROM vid_album_videos av JOIN vid_videos v ON v.id = av.video_id
                  WHERE av.album_id = a.id AND (v.thumbnail_relative_path IS NOT NULL OR v.thumbnail_image IS NOT NULL)
                  ORDER BY av.sort_order, av.id LIMIT 1) AS cover_updated_at
           FROM vid_albums a
          ORDER BY a.name COLLATE NOCASE`,
      )
      .all() as (AlbumRow & { video_count: number; cover_video_id: number | null; cover_updated_at: string | null })[];
    return rows.map((row) => ({
      ...toAlbum(row),
      videoCount: row.video_count,
      coverVideoId: row.cover_video_id ?? undefined,
      coverUpdatedAt: row.cover_updated_at ?? undefined,
    }));
  }

  getAlbumById(id: number): VideoAlbum | undefined {
    const row = this.db.prepare(`SELECT * FROM vid_albums WHERE id = ?`).get(id) as AlbumRow | undefined;
    return row ? toAlbum(row) : undefined;
  }

  getAlbumByName(name: string): VideoAlbum | undefined {
    const row = this.db.prepare(`SELECT * FROM vid_albums WHERE name = ? COLLATE NOCASE`).get(name) as AlbumRow | undefined;
    return row ? toAlbum(row) : undefined;
  }

  saveAlbum(input: { id?: number; name: string; description: string }): VideoAlbum {
    if (input.id !== undefined) {
      this.db.prepare(`UPDATE vid_albums SET name = ?, description = ? WHERE id = ?`).run(input.name, input.description, input.id);
      return this.getAlbumById(input.id)!;
    }
    const result = this.db.prepare(`INSERT INTO vid_albums (name, description) VALUES (?, ?)`).run(input.name, input.description);
    return this.getAlbumById(Number(result.lastInsertRowid))!;
  }

  deleteAlbum(id: number): void {
    this.db.transaction(() => {
      this.db.prepare(`DELETE FROM vid_album_videos WHERE album_id = ?`).run(id);
      this.db.prepare(`DELETE FROM vid_albums WHERE id = ?`).run(id);
    })();
  }

  listAlbumVideoIds(albumId: number): number[] {
    return (
      this.db
        .prepare(
          `SELECT av.video_id FROM vid_album_videos av JOIN vid_videos v ON v.id = av.video_id
            WHERE av.album_id = ? ORDER BY av.sort_order, av.id`,
        )
        .all(albumId) as { video_id: number }[]
    ).map((row) => row.video_id);
  }

  addVideosToAlbum(albumId: number, videoIds: number[]): void {
    this.db.transaction(() => {
      const last = this.db
        .prepare(`SELECT COALESCE(MAX(sort_order), -1) AS last FROM vid_album_videos WHERE album_id = ?`)
        .get(albumId) as { last: number };
      const insert = this.db.prepare(
        `INSERT OR IGNORE INTO vid_album_videos (album_id, video_id, sort_order) VALUES (?, ?, ?)`,
      );
      videoIds.forEach((videoId, index) => insert.run(albumId, videoId, last.last + 1 + index));
      this.touchAlbum(albumId);
    })();
  }

  removeVideosFromAlbum(albumId: number, videoIds: number[]): void {
    this.db.transaction(() => {
      const remove = this.db.prepare(`DELETE FROM vid_album_videos WHERE album_id = ? AND video_id = ?`);
      for (const videoId of videoIds) remove.run(albumId, videoId);
      this.renumberAlbum(albumId);
      this.touchAlbum(albumId);
    })();
  }

  setAlbumOrder(albumId: number, videoIds: number[]): void {
    this.db.transaction(() => {
      const update = this.db.prepare(`UPDATE vid_album_videos SET sort_order = ? WHERE album_id = ? AND video_id = ?`);
      videoIds.forEach((videoId, index) => update.run(index, albumId, videoId));
      this.touchAlbum(albumId);
    })();
  }

  /** Closes the gaps a removal leaves, keeping the order: 0, 1, 2… */
  private renumberAlbum(albumId: number): void {
    const rows = this.db
      .prepare(`SELECT id FROM vid_album_videos WHERE album_id = ? ORDER BY sort_order, id`)
      .all(albumId) as { id: number }[];
    const update = this.db.prepare(`UPDATE vid_album_videos SET sort_order = ? WHERE id = ?`);
    rows.forEach((row, index) => update.run(index, row.id));
  }

  /** "Most recently changed" for an album means its membership too. */
  private touchAlbum(albumId: number): void {
    this.db.prepare(`UPDATE vid_albums SET updated_at = datetime('now') WHERE id = ?`).run(albumId);
  }

  albumIdsContaining(videoId: number): number[] {
    return (
      this.db.prepare(`SELECT album_id FROM vid_album_videos WHERE video_id = ? ORDER BY album_id`).all(videoId) as {
        album_id: number;
      }[]
    ).map((row) => row.album_id);
  }

  // -------------------------------------------------------------------------
  // Favourites (migration 0196)
  // -------------------------------------------------------------------------

  listFavorites(): { videoId: number; note: string; favoritedAt: string }[] {
    return (
      this.db
        .prepare(
          `SELECT fv.video_id, fv.note, fv.created_at FROM vid_favorite_videos fv
             JOIN vid_videos v ON v.id = fv.video_id
            ORDER BY fv.created_at DESC, fv.video_id DESC`,
        )
        .all() as { video_id: number; note: string; created_at: string }[]
    ).map((row) => ({ videoId: row.video_id, note: row.note, favoritedAt: row.created_at }));
  }

  setFavorite(videoIds: number[], isFavorite: boolean): void {
    this.db.transaction(() => {
      // INSERT OR IGNORE: starring a starred video keeps its note and its date.
      const statement = isFavorite
        ? this.db.prepare(`INSERT OR IGNORE INTO vid_favorite_videos (video_id) VALUES (?)`)
        : this.db.prepare(`DELETE FROM vid_favorite_videos WHERE video_id = ?`);
      for (const videoId of videoIds) statement.run(videoId);
    })();
  }

  setFavoriteNote(videoId: number, note: string): void {
    this.db.prepare(`UPDATE vid_favorite_videos SET note = ? WHERE video_id = ?`).run(note, videoId);
  }

  forgetVideoInCollections(videoId: number): void {
    this.db.transaction(() => {
      const albumIds = this.albumIdsContaining(videoId);
      this.db.prepare(`DELETE FROM vid_album_videos WHERE video_id = ?`).run(videoId);
      for (const albumId of albumIds) this.renumberAlbum(albumId);
      this.db.prepare(`DELETE FROM vid_favorite_videos WHERE video_id = ?`).run(videoId);
      this.db.prepare(`DELETE FROM vid_watch_positions WHERE video_id = ?`).run(videoId);
      this.db.prepare(`DELETE FROM vid_bookmarks WHERE video_id = ?`).run(videoId);
    })();
  }

  // -------------------------------------------------------------------------
  // Bookmarks (migration 0203)
  // -------------------------------------------------------------------------

  listBookmarks(videoId?: number): VideoBookmark[] {
    // The JOIN on vid_videos is what hides a recycled video's bookmarks: their rows stay
    // for a restore, but no list shows them meanwhile.
    const base = `SELECT b.* FROM vid_bookmarks b JOIN vid_videos v ON v.id = b.video_id`;
    const rows = (
      videoId === undefined
        ? this.db.prepare(`${base} ORDER BY b.created_at DESC, b.id DESC`).all()
        : this.db
            .prepare(`${base} WHERE b.video_id = ? ORDER BY b.file_id, b.position_seconds, b.id`)
            .all(videoId)
    ) as BookmarkRow[];
    return rows.map(toBookmark);
  }

  getBookmarkById(id: number): VideoBookmark | undefined {
    const row = this.db
      .prepare(`SELECT b.* FROM vid_bookmarks b JOIN vid_videos v ON v.id = b.video_id WHERE b.id = ?`)
      .get(id) as BookmarkRow | undefined;
    return row ? toBookmark(row) : undefined;
  }

  createBookmark(data: Pick<VideoBookmark, "videoId" | "fileId" | "positionSeconds" | "note" | "createdBy">): VideoBookmark {
    const result = this.db
      .prepare(
        `INSERT INTO vid_bookmarks (video_id, file_id, position_seconds, note, created_by)
         VALUES (@videoId, @fileId, @positionSeconds, @note, @createdBy)`,
      )
      .run(data);
    return this.getBookmarkById(Number(result.lastInsertRowid))!;
  }

  updateBookmark(id: number, data: Pick<VideoBookmark, "positionSeconds" | "note">): void {
    this.db
      .prepare(`UPDATE vid_bookmarks SET position_seconds = ?, note = ?, updated_at = datetime('now') WHERE id = ?`)
      .run(data.positionSeconds, data.note, id);
  }

  deleteBookmark(id: number): void {
    this.db.prepare(`DELETE FROM vid_bookmarks WHERE id = ?`).run(id);
  }

  deleteBookmarksOfFile(fileId: number): void {
    this.db.prepare(`DELETE FROM vid_bookmarks WHERE file_id = ?`).run(fileId);
  }

  // -------------------------------------------------------------------------
  // Personal rating and note (migration 0202)
  // -------------------------------------------------------------------------

  setVideoPersonal(id: number, personal: { personalRating: number; personalNote: string }): void {
    // `updated_at` deliberately untouched: the thumbnail URL keys on it, and a star is
    // not a reason to refetch every picture.
    this.db
      .prepare(`UPDATE vid_videos SET personal_rating = ?, personal_note = ? WHERE id = ?`)
      .run(personal.personalRating, personal.personalNote, id);
  }

  // -------------------------------------------------------------------------
  // Watch positions (migration 0201)
  // -------------------------------------------------------------------------

  listWatchPositions(userId: number): WatchPosition[] {
    const rows = this.db
      .prepare(`SELECT * FROM vid_watch_positions WHERE user_id = ? ORDER BY updated_at DESC, video_id DESC`)
      .all(userId) as WatchPositionRow[];
    return rows.map((row) => ({
      userId: row.user_id,
      videoId: row.video_id,
      fileId: row.file_id,
      positionSeconds: row.position_seconds,
      durationSeconds: row.duration_seconds,
      updatedAt: row.updated_at,
    }));
  }

  saveWatchPosition(position: Omit<WatchPosition, "updatedAt">): void {
    this.db
      .prepare(
        `INSERT INTO vid_watch_positions (user_id, video_id, file_id, position_seconds, duration_seconds)
         VALUES (@userId, @videoId, @fileId, @positionSeconds, @durationSeconds)
         ON CONFLICT (user_id, video_id) DO UPDATE SET
           file_id = excluded.file_id,
           position_seconds = excluded.position_seconds,
           duration_seconds = excluded.duration_seconds,
           updated_at = datetime('now')`,
      )
      .run(position);
  }

  clearWatchPosition(userId: number, videoId: number): void {
    this.db.prepare(`DELETE FROM vid_watch_positions WHERE user_id = ? AND video_id = ?`).run(userId, videoId);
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

  // -------------------------------------------------------------------------
  // Library Entries' saved filters (migration 0207)
  // -------------------------------------------------------------------------

  listSavedFilters(): SavedVideoFilter[] {
    return (
      this.db
        .prepare(`SELECT * FROM vid_saved_filters ORDER BY category_name COLLATE NOCASE, name COLLATE NOCASE`)
        .all() as SavedFilterRow[]
    ).map(toSavedFilter);
  }

  getSavedFilterById(id: number): SavedVideoFilter | undefined {
    const row = this.db.prepare(`SELECT * FROM vid_saved_filters WHERE id = ?`).get(id) as SavedFilterRow | undefined;
    return row ? toSavedFilter(row) : undefined;
  }

  getSavedFilterByName(name: string): SavedVideoFilter | undefined {
    const row = this.db.prepare(`SELECT * FROM vid_saved_filters WHERE name = ? COLLATE NOCASE`).get(name) as
      | SavedFilterRow
      | undefined;
    return row ? toSavedFilter(row) : undefined;
  }

  saveSavedFilter(input: SavedVideoFilterWriteData): SavedVideoFilter {
    const values = {
      name: input.name,
      category: input.category,
      description: input.description,
      filterJson: JSON.stringify(input.filter),
    };
    if (input.id !== undefined) {
      this.db
        .prepare(
          `UPDATE vid_saved_filters
              SET name = @name, category_name = @category, description = @description, filter_json = @filterJson
            WHERE id = @id`,
        )
        .run({ ...values, id: input.id });
      return this.getSavedFilterById(input.id)!;
    }
    const result = this.db
      .prepare(
        `INSERT INTO vid_saved_filters (name, category_name, description, filter_json)
         VALUES (@name, @category, @description, @filterJson)`,
      )
      .run(values);
    return this.getSavedFilterById(Number(result.lastInsertRowid))!;
  }

  deleteSavedFilter(id: number): void {
    this.db.prepare(`DELETE FROM vid_saved_filters WHERE id = ?`).run(id);
  }

  // -------------------------------------------------------------------------
  // Meta Data → Intake Tag parsing (migration 0215)
  // -------------------------------------------------------------------------

  listIntakeTagRules(): IntakeTagRule[] {
    const rows = this.db
      .prepare(`SELECT * FROM vid_intake_tag_rules ORDER BY input_tag COLLATE NOCASE`)
      .all() as IntakeTagRuleRow[];
    const targets = this.db
      .prepare(`SELECT rule_id, tag_name FROM vid_intake_tag_rule_targets ORDER BY rule_id, sort_order`)
      .all() as IntakeTagRuleTargetRow[];
    const byRule = new Map<number, string[]>();
    for (const target of targets) {
      const list = byRule.get(target.rule_id) ?? [];
      list.push(target.tag_name);
      byRule.set(target.rule_id, list);
    }
    return rows.map((row) => toIntakeTagRule(row, byRule.get(row.id) ?? []));
  }

  getIntakeTagRuleById(id: number): IntakeTagRule | undefined {
    const row = this.db.prepare(`SELECT * FROM vid_intake_tag_rules WHERE id = ?`).get(id) as IntakeTagRuleRow | undefined;
    return row ? toIntakeTagRule(row, this.intakeTagRuleTargets(row.id)) : undefined;
  }

  getIntakeTagRuleByInput(inputTag: string): IntakeTagRule | undefined {
    const row = this.db.prepare(`SELECT * FROM vid_intake_tag_rules WHERE input_tag = ? COLLATE NOCASE`).get(inputTag) as
      | IntakeTagRuleRow
      | undefined;
    return row ? toIntakeTagRule(row, this.intakeTagRuleTargets(row.id)) : undefined;
  }

  saveIntakeTagRule(input: IntakeTagRuleWriteData): IntakeTagRule {
    const id = this.db.transaction((data: IntakeTagRuleWriteData) => {
      const values = { inputTag: data.inputTag, skip: data.skip ? 1 : 0 };
      let ruleId: number;
      if (data.id !== undefined) {
        this.db
          .prepare(`UPDATE vid_intake_tag_rules SET input_tag = @inputTag, skip = @skip WHERE id = @id`)
          .run({ ...values, id: data.id });
        ruleId = data.id;
      } else {
        const result = this.db
          .prepare(`INSERT INTO vid_intake_tag_rules (input_tag, skip) VALUES (@inputTag, @skip)`)
          .run(values);
        ruleId = Number(result.lastInsertRowid);
      }
      this.db.prepare(`DELETE FROM vid_intake_tag_rule_targets WHERE rule_id = ?`).run(ruleId);
      const insert = this.db.prepare(
        `INSERT INTO vid_intake_tag_rule_targets (rule_id, tag_name, sort_order) VALUES (?, ?, ?)`,
      );
      data.targetTags.forEach((tag, index) => insert.run(ruleId, tag, index));
      return ruleId;
    })(input);
    return this.getIntakeTagRuleById(id)!;
  }

  deleteIntakeTagRule(id: number): void {
    this.db.transaction(() => {
      this.db.prepare(`DELETE FROM vid_intake_tag_rule_targets WHERE rule_id = ?`).run(id);
      this.db.prepare(`DELETE FROM vid_intake_tag_rules WHERE id = ?`).run(id);
    })();
  }

  private intakeTagRuleTargets(ruleId: number): string[] {
    return (
      this.db
        .prepare(`SELECT tag_name FROM vid_intake_tag_rule_targets WHERE rule_id = ? ORDER BY sort_order`)
        .all(ruleId) as { tag_name: string }[]
    ).map((row) => row.tag_name);
  }

  // -------------------------------------------------------------------------
  // Taxonomy combos and their groups (migration 0198). The SQL is the shared
  // store's (`@/lib/taxonomy-combo-store`), on this connection; these only delegate.
  // -------------------------------------------------------------------------

  listCombos(): TaxonomyCombo[] {
    return this.combos.listCombos();
  }

  getComboById(id: number): TaxonomyCombo | undefined {
    return this.combos.getComboById(id);
  }

  getComboByName(name: string): TaxonomyCombo | undefined {
    return this.combos.getComboByName(name);
  }

  saveCombo(input: TaxonomyComboWriteData): TaxonomyCombo {
    return this.combos.saveCombo(input);
  }

  deleteCombo(id: number): void {
    this.combos.deleteCombo(id);
  }

  listComboGroups(): TaxonomyComboGroup[] {
    return this.combos.listComboGroups();
  }

  getComboGroupById(id: number): TaxonomyComboGroup | undefined {
    return this.combos.getComboGroupById(id);
  }

  getComboGroupByName(name: string): TaxonomyComboGroup | undefined {
    return this.combos.getComboGroupByName(name);
  }

  saveComboGroup(input: TaxonomyComboGroupWriteData): TaxonomyComboGroup {
    return this.combos.saveComboGroup(input);
  }

  deleteComboGroup(id: number): void {
    this.combos.deleteComboGroup(id);
  }

  getComboGroupIcon(id: number): DecodedImage | undefined {
    return this.combos.getComboGroupIcon(id);
  }

  setComboGroupIcon(id: number, image: DecodedImage | null): void {
    this.combos.setComboGroupIcon(id, image);
  }
}

interface AlbumRow {
  id: number;
  name: string;
  description: string;
  created_at: string;
  updated_at: string;
}

function toAlbum(row: AlbumRow): VideoAlbum {
  return { id: row.id, name: row.name, description: row.description, createdAt: row.created_at, updatedAt: row.updated_at };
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

interface SavedFilterRow {
  id: number;
  name: string;
  category_name: string;
  description: string;
  filter_json: string;
  created_at: string;
  updated_at: string;
}

interface IntakeTagRuleRow {
  id: number;
  input_tag: string;
  skip: number;
  created_at: string;
  updated_at: string;
}

interface IntakeTagRuleTargetRow {
  rule_id: number;
  tag_name: string;
}

function toIntakeTagRule(row: IntakeTagRuleRow, targetTags: string[]): IntakeTagRule {
  const skip = row.skip === 1;
  return {
    id: row.id,
    inputTag: row.input_tag,
    skip,
    // A row hand-edited to skip with targets left over: skip wins, as on save.
    targetTags: skip ? [] : targetTags,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** `?? ""` because a row hand-edited in the SQL Explorer can hold NULL; the UI groups on it. */
function toSavedFilter(row: SavedFilterRow): SavedVideoFilter {
  return {
    id: row.id,
    name: row.name,
    category: row.category_name ?? "",
    description: row.description ?? "",
    filter: parseStoredVideoFilter(row.filter_json),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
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
