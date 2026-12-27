// In-memory fakes of the Video Library's ports, shared by its tests. Fakes over mocks,
// per ARCHITECTURE.md: readable, reusable, and not coupled to call order.

import type { DecodedImage } from "@/lib/shared/image-upload";
import type {
  TaxonomyCombo,
  TaxonomyComboGroup,
  TaxonomyComboGroupWriteData,
  TaxonomyComboWriteData,
} from "@/lib/shared/taxonomy-combos";
import { FakeTaxonomyComboStore } from "@/lib/taxonomy-combo-store/fakes";
import type {
  FolderListing,
  ScreenshotWriteData,
  VideoCreateData,
  VideoFileWriteData,
  VideoFolderCheck,
  VideoImageProcessor,
  VideoLibraryFiles,
  VideoLibraryFileStore,
  VideoLibraryRepository,
  VideoPathUpdates,
  VideoWriteData,
} from "./ports";
import type { VideoPrefillTemplate, VideoPrefillTemplateWriteData } from "./prefill";
import type { SavedVideoFilter, SavedVideoFilterWriteData } from "./saved-filters";
import type { IntakeTagRule, IntakeTagRuleWriteData } from "./intake-tag-rules";
import { isVideoFileName } from "@/lib/video/formats";
import { VideoUploadTooLargeError, type VideoFilterInput } from "./schema";
import type {
  IntakeFile,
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

const NOW = "2026-12-04 10:00:00";

interface StoredVideo extends Omit<Video, "hasThumbnail" | "files" | "fileSizeBytes" | "isFavorite"> {
  /** The old BLOB thumbnail (before migration 0208). */
  thumbnail: DecodedImage | null;
  /** The thumbnail file's path (migration 0208). */
  thumbnailPath: string | null;
}

interface BinnedVideo {
  recycledId: number;
  video: StoredVideo;
  files: VideoFile[];
  screenshots: VideoScreenshot[];
  deletedAt: string;
}

const lower = (value: string) => value.toLowerCase();

export class FakeVideoLibraryRepository implements VideoLibraryRepository {
  videos = new Map<number, StoredVideo>();
  screenshots = new Map<number, VideoScreenshot>();
  categories = new Map<string, VideoTaxonomyItem & { icon: DecodedImage | null }>();
  tags = new Map<string, VideoTaxonomyItem & { icon: DecodedImage | null }>();
  bin = new Map<number, BinnedVideo>();
  /** Every live part, keyed by its id. */
  files = new Map<number, VideoFile>();
  /** When set, `createVideo` throws it — to prove the files are moved back. */
  failNextCreate?: Error;
  /** Thrown by the next `updateVideo` — to prove moved files go back when the row can't be saved. */
  failNextUpdate?: Error;
  private nextVideoId = 1;
  private nextScreenshotId = 1;
  private nextRecycledId = 1;
  private nextFileId = 1;

  private filesOf(videoId: number): VideoFile[] {
    return [...this.files.values()].filter((file) => file.videoId === videoId).sort((a, b) => a.partNumber - b.partNumber);
  }

  private toVideo(stored: StoredVideo): Video {
    const { thumbnail, thumbnailPath, ...rest } = stored;
    const files = this.filesOf(stored.id).map((file) => ({ ...file }));
    return {
      ...rest,
      files,
      fileSizeBytes: files.reduce((total, file) => total + file.fileSizeBytes, 0),
      hasThumbnail: thumbnail !== null || thumbnailPath !== null,
      isFavorite: this.favorites.has(stored.id),
      categories: [...rest.categories],
      tags: [...rest.tags],
      actors: [...rest.actors],
    };
  }

  private insertFiles(videoId: number, files: VideoFileWriteData[], firstPart: number) {
    files.forEach((file, index) => {
      const id = this.nextFileId++;
      this.files.set(id, { ...file, id, videoId, partNumber: firstPart + index, createdAt: NOW });
    });
  }

  getFileById(id: number): VideoFile | undefined {
    return this.files.get(id);
  }

  addFiles(videoId: number, files: VideoFileWriteData[]): VideoFile[] {
    this.insertFiles(videoId, files, this.filesOf(videoId).length + 1);
    return this.filesOf(videoId);
  }

  deleteFile(id: number): void {
    const file = this.files.get(id);
    this.files.delete(id);
    if (file) this.setPartOrder(file.videoId, this.filesOf(file.videoId).map((part) => part.id));
  }

  setPartOrder(videoId: number, fileIds: number[]): void {
    fileIds.forEach((fileId, index) => {
      const file = this.files.get(fileId);
      if (file && file.videoId === videoId) this.files.set(fileId, { ...file, partNumber: index + 1 });
    });
  }

  listVideos(filter: VideoFilterInput): Video[] {
    const search = lower(filter.search);
    return [...this.videos.values()]
      .filter((video) =>
        search === ""
          ? true
          : [
              video.videoCode,
              video.title,
              video.description,
              ...video.actors,
              ...this.bookmarks.filter((bookmark) => bookmark.videoId === video.id).map((bookmark) => bookmark.note),
            ].some((text) => lower(text).includes(search)),
      )
      .filter((video) => filter.categories.every((name) => video.categories.some((c) => lower(c) === lower(name))))
      .filter((video) => filter.tags.every((name) => video.tags.some((t) => lower(t) === lower(name))))
      .filter((video) => filter.actors.every((name) => video.actors.some((a) => lower(a) === lower(name))))
      .filter((video) => (filter.kind === "vr" ? video.isVr : filter.kind === "flat" ? !video.isVr : true))
      .sort((a, b) => b.id - a.id)
      .map((video) => this.toVideo(video));
  }

  getVideoById(id: number): Video | undefined {
    const stored = this.videos.get(id);
    return stored ? this.toVideo(stored) : undefined;
  }

  getVideoTally(shortCategory: string): { count: number; shortCount: number; newestCreatedAt?: string } {
    const all = [...this.videos.values()];
    const wanted = shortCategory.toLowerCase();
    const shortCount = all.filter((video) => video.categories.some((name) => name.toLowerCase() === wanted)).length;
    // Stamps share one shape, so the string maximum is the newest, as in SQL's MAX.
    const newest = all.map((video) => video.createdAt).sort().at(-1);
    const tally = { count: all.length, shortCount };
    return newest === undefined ? tally : { ...tally, newestCreatedAt: newest };
  }

  findVideoByCode(videoCode: string): Video | undefined {
    if (videoCode === "") return undefined;
    const found = [...this.videos.values()].find((video) => lower(video.videoCode) === lower(videoCode));
    return found ? this.toVideo(found) : undefined;
  }

  isRelativePathTaken(relativePath: string): boolean {
    const paths = [
      ...[...this.files.values()].map((file) => file.relativePath),
      ...[...this.bin.values()].flatMap((entry) => entry.files.map((file) => file.relativePath)),
    ];
    return paths.some((path) => lower(path) === lower(relativePath));
  }

  createVideo(input: VideoCreateData): Video {
    if (this.failNextCreate) {
      const error = this.failNextCreate;
      this.failNextCreate = undefined;
      throw error;
    }
    const id = this.nextVideoId++;
    this.ensureTaxonomy(input.categories, input.tags);
    this.videos.set(id, {
      id,
      videoCode: input.videoCode,
      title: input.title,
      description: input.description,
      durationSeconds: input.durationSeconds,
      isVr: input.isVr,
      language: input.language,
      hasCaptions: input.hasCaptions,
      personalRating: input.personalRating ?? 0,
      personalNote: input.personalNote ?? "",
      categories: [...input.categories],
      tags: [...input.tags],
      actors: [...input.actors],
      createdBy: input.createdBy,
      createdAt: NOW,
      updatedAt: NOW,
      thumbnail: null,
      thumbnailPath: null,
    });
    this.insertFiles(id, input.files, 1);
    return this.getVideoById(id)!;
  }

  updateVideo(id: number, input: VideoWriteData, paths?: VideoPathUpdates): Video {
    if (this.failNextUpdate) {
      const error = this.failNextUpdate;
      this.failNextUpdate = undefined;
      throw error;
    }
    const stored = this.videos.get(id)!;
    if (paths) {
      for (const { id: fileId, relativePath } of paths.files) {
        const file = this.files.get(fileId);
        if (file && file.videoId === id) this.files.set(fileId, { ...file, relativePath });
      }
      for (const { id: shotId, relativePath } of paths.screenshots) this.setScreenshotPath(shotId, relativePath);
      if (paths.thumbnailPath !== undefined) stored.thumbnailPath = paths.thumbnailPath;
    }
    this.ensureTaxonomy(input.categories, input.tags);
    this.videos.set(id, {
      ...stored,
      ...input,
      categories: [...input.categories],
      tags: [...input.tags],
      actors: [...input.actors],
    });
    return this.getVideoById(id)!;
  }

  private ensureTaxonomy(categories: string[], tags: string[]) {
    for (const name of categories) if (!this.categories.has(lower(name))) this.upsertCategory(name, "");
    for (const name of tags) if (!this.tags.has(lower(name))) this.upsertTag(name, "");
  }

  deleteVideo(id: number): void {
    this.videos.delete(id);
    for (const [shotId, shot] of this.screenshots) if (shot.videoId === id) this.screenshots.delete(shotId);
    for (const [fileId, file] of this.files) if (file.videoId === id) this.files.delete(fileId);
  }

  getThumbnail(videoId: number): DecodedImage | undefined {
    return this.videos.get(videoId)?.thumbnail ?? undefined;
  }

  setThumbnail(videoId: number, image: DecodedImage | null): void {
    const stored = this.videos.get(videoId);
    if (stored) stored.thumbnail = image;
  }

  getThumbnailPath(videoId: number): string | undefined {
    return this.videos.get(videoId)?.thumbnailPath ?? undefined;
  }

  setThumbnailPath(videoId: number, relativePath: string | null): void {
    const stored = this.videos.get(videoId);
    if (!stored) return;
    stored.thumbnailPath = relativePath;
    stored.thumbnail = null;
  }

  listVideoIdsWithLegacyThumbnail(): number[] {
    return [...this.videos.values()].filter((video) => video.thumbnail !== null).map((video) => video.id);
  }

  getRecycledThumbnailPath(recycledId: number): string | undefined {
    return this.bin.get(recycledId)?.video.thumbnailPath ?? undefined;
  }

  listScreenshots(videoId: number): VideoScreenshot[] {
    return [...this.screenshots.values()]
      .filter((shot) => shot.videoId === videoId)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }

  getScreenshotById(id: number): VideoScreenshot | undefined {
    return this.screenshots.get(id);
  }

  addScreenshot(input: ScreenshotWriteData): VideoScreenshot {
    const shot: VideoScreenshot = { ...input, id: this.nextScreenshotId++, createdAt: NOW };
    this.screenshots.set(shot.id, shot);
    return shot;
  }

  deleteScreenshot(id: number): void {
    this.screenshots.delete(id);
  }

  listAllScreenshots(): VideoScreenshot[] {
    return [...this.screenshots.values()].sort((a, b) => a.videoId - b.videoId || a.sortOrder - b.sortOrder);
  }

  setScreenshotPath(id: number, relativePath: string): void {
    const shot = this.screenshots.get(id);
    if (shot) this.screenshots.set(id, { ...shot, relativePath });
  }

  listCategories(): VideoTaxonomyItem[] {
    return [...this.categories.values()].map(({ icon, ...item }) => ({ ...item, hasIcon: icon !== null }));
  }

  listTags(): VideoTaxonomyItem[] {
    return [...this.tags.values()].map(({ icon, ...item }) => ({ ...item, hasIcon: icon !== null }));
  }

  listActorNames(): { name: string; videoCount: number }[] {
    const byKey = new Map<string, { name: string; videoCount: number }>();
    for (const video of this.videos.values()) {
      for (const name of video.actors) {
        const entry = byKey.get(lower(name));
        if (entry) entry.videoCount += 1;
        else byKey.set(lower(name), { name, videoCount: 1 });
      }
    }
    return [...byKey.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Actor profiles (migration 0206), keyed by lower-cased name. */
  actorProfiles = new Map<string, { name: string; description: string; headshot: DecodedImage | null; updatedAt: string }>();

  /** Hearted performers (migration 0209), lower-cased. */
  favoriteActors = new Set<string>();

  listActors(): VideoActor[] {
    const byKey = new Map<string, VideoActor>();
    for (const profile of this.actorProfiles.values()) {
      byKey.set(lower(profile.name), {
        name: profile.name,
        description: profile.description,
        hasHeadshot: profile.headshot !== null,
        hasProfile: true,
        videoCount: 0,
        updatedAt: profile.updatedAt,
        isFavorite: this.favoriteActors.has(lower(profile.name)),
      });
    }
    for (const video of this.videos.values()) {
      for (const name of video.actors) {
        const entry = byKey.get(lower(name));
        if (entry) entry.videoCount += 1;
        else
          byKey.set(lower(name), {
            name,
            description: "",
            hasHeadshot: false,
            hasProfile: false,
            videoCount: 1,
            updatedAt: "",
            isFavorite: this.favoriteActors.has(lower(name)),
          });
      }
    }
    return [...byKey.values()].sort((a, b) => lower(a.name).localeCompare(lower(b.name)));
  }

  getActor(name: string): VideoActor | undefined {
    return this.listActors().find((actor) => lower(actor.name) === lower(name));
  }

  private actorSpelling(name: string): string {
    return this.getActor(name)?.name ?? name;
  }

  saveActorProfile(name: string, description: string): void {
    const existing = this.actorProfiles.get(lower(name));
    this.actorProfiles.set(lower(name), {
      name: existing?.name ?? this.actorSpelling(name),
      description,
      headshot: existing?.headshot ?? null,
      updatedAt: NOW,
    });
  }

  deleteActorProfile(name: string): void {
    this.actorProfiles.delete(lower(name));
  }

  renameActor(from: string, to: string): void {
    const target = lower(from) === lower(to) ? to : this.actorSpelling(to);
    for (const [id, video] of this.videos) {
      if (!video.actors.some((name) => lower(name) === lower(from))) continue;
      const hasTarget = lower(from) !== lower(to) && video.actors.some((name) => lower(name) === lower(target));
      const actors = hasTarget
        ? video.actors.filter((name) => lower(name) !== lower(from))
        : video.actors.map((name) => (lower(name) === lower(from) ? target : name));
      this.videos.set(id, { ...video, actors });
    }
    if (this.favoriteActors.delete(lower(from))) this.favoriteActors.add(lower(target));
    const source = this.actorProfiles.get(lower(from));
    if (!source) return;
    this.actorProfiles.delete(lower(from));
    const existing = this.actorProfiles.get(lower(target));
    this.actorProfiles.set(lower(target), {
      name: existing?.name ?? target,
      description: existing && existing.description !== "" ? existing.description : source.description,
      headshot: existing?.headshot ?? source.headshot,
      updatedAt: NOW,
    });
  }

  getActorHeadshot(name: string): DecodedImage | undefined {
    return this.actorProfiles.get(lower(name))?.headshot ?? undefined;
  }

  setActorHeadshot(name: string, image: DecodedImage | null): void {
    const existing = this.actorProfiles.get(lower(name));
    this.actorProfiles.set(lower(name), {
      name: existing?.name ?? this.actorSpelling(name),
      description: existing?.description ?? "",
      headshot: image,
      updatedAt: NOW,
    });
  }

  setActorFavorite(name: string, isFavorite: boolean): void {
    if (isFavorite) this.favoriteActors.add(lower(name));
    else this.favoriteActors.delete(lower(name));
  }

  private upsert(map: FakeVideoLibraryRepository["categories"], name: string, description: string) {
    const existing = map.get(lower(name));
    if (existing) {
      if (description !== "") existing.description = description;
    } else {
      map.set(lower(name), { name, description, hasIcon: false, createdAt: NOW, updatedAt: NOW, icon: null });
    }
    const { icon, ...item } = map.get(lower(name))!;
    return { ...item, hasIcon: icon !== null };
  }

  upsertCategory(name: string, description: string): VideoTaxonomyItem {
    return this.upsert(this.categories, name, description);
  }

  upsertTag(name: string, description: string): VideoTaxonomyItem {
    return this.upsert(this.tags, name, description);
  }

  deleteCategory(name: string): void {
    this.categories.delete(lower(name));
    for (const video of this.videos.values()) video.categories = video.categories.filter((c) => lower(c) !== lower(name));
    this.comboStore.stripName("categories", name);
  }

  deleteTag(name: string): void {
    this.tags.delete(lower(name));
    for (const video of this.videos.values()) video.tags = video.tags.filter((t) => lower(t) !== lower(name));
    this.comboStore.stripName("tags", name);
  }

  mergeTags(from: string[], to: string): number {
    const target = this.upsertTag(to, "").name;
    const keys = new Set(from.map(lower).filter((key) => key !== lower(target)));
    const retag = (tags: string[]) => {
      if (!tags.some((tag) => keys.has(lower(tag)))) return tags;
      const kept = tags.filter((tag) => !keys.has(lower(tag)));
      return kept.some((tag) => lower(tag) === lower(target)) ? kept : [...kept, target];
    };
    let touched = 0;
    for (const video of this.videos.values()) {
      const next = retag(video.tags);
      if (next !== video.tags) touched++;
      video.tags = next;
    }
    for (const entry of this.bin.values()) entry.video.tags = retag(entry.video.tags);
    for (const key of keys) this.tags.delete(key);
    this.comboStore.replaceNames("tags", [...keys], target);
    this.replaceIntakeRuleTargets([...keys], target);
    return touched;
  }

  renameTaxonomy(kind: "category" | "tag", from: string, to: string): number {
    const map = kind === "category" ? this.categories : this.tags;
    const field = kind === "category" ? "categories" : "tags";
    const source = map.get(lower(from))!;
    const existing = lower(to) !== lower(from) ? map.get(lower(to)) : undefined;
    const target = existing?.name ?? to;
    if (existing) {
      if (existing.description === "") existing.description = source.description;
      if (existing.icon === null) {
        existing.icon = source.icon;
        existing.hasIcon = source.icon !== null;
      }
    } else {
      map.set(lower(to), { ...source, name: target });
    }
    if (lower(to) !== lower(from)) map.delete(lower(from));
    const rename = (names: string[]) => {
      if (!names.some((name) => lower(name) === lower(from))) return names;
      const out: string[] = [];
      for (const name of names) {
        const next = lower(name) === lower(from) ? target : name;
        if (!out.some((kept) => lower(kept) === lower(next))) out.push(next);
      }
      return out;
    };
    let touched = 0;
    for (const video of this.videos.values()) {
      const next = rename(video[field]);
      if (next !== video[field]) touched++;
      video[field] = next;
    }
    for (const entry of this.bin.values()) entry.video[field] = rename(entry.video[field]);
    this.comboStore.replaceNames(field, [from], target);
    if (kind === "tag") this.replaceIntakeRuleTargets([from], target);
    return touched;
  }

  private replaceIntakeRuleTargets(sources: string[], target: string): void {
    const keys = new Set(sources.map(lower));
    for (const rule of this.intakeTagRules.values()) {
      const out: string[] = [];
      for (const name of rule.targetTags) {
        const next = keys.has(lower(name)) ? target : name;
        if (!out.some((kept) => lower(kept) === lower(next))) out.push(next);
      }
      rule.targetTags = out;
    }
  }

  getCategoryIcon(name: string) {
    return this.categories.get(lower(name))?.icon ?? undefined;
  }

  getTagIcon(name: string) {
    return this.tags.get(lower(name))?.icon ?? undefined;
  }

  setCategoryIcon(name: string, image: DecodedImage | null): void {
    const item = this.categories.get(lower(name));
    if (item) item.icon = image;
  }

  setTagIcon(name: string, image: DecodedImage | null): void {
    const item = this.tags.get(lower(name));
    if (item) item.icon = image;
  }

  recycleVideo(id: number): number {
    const video = this.videos.get(id);
    if (!video) throw new Error("That video no longer exists.");
    const recycledId = this.nextRecycledId++;
    this.bin.set(recycledId, {
      recycledId,
      video,
      files: this.filesOf(id),
      screenshots: this.listScreenshots(id),
      deletedAt: NOW,
    });
    this.deleteVideo(id);
    return recycledId;
  }

  private toRecycled(entry: BinnedVideo): RecycledVideo {
    return {
      id: entry.recycledId,
      videoId: entry.video.id,
      videoCode: entry.video.videoCode,
      title: entry.video.title,
      relativePaths: entry.files.map((file) => file.relativePath),
      fileSizeBytes: entry.files.reduce((total, file) => total + file.fileSizeBytes, 0),
      isVr: entry.video.isVr,
      screenshotCount: entry.screenshots.length,
      categories: entry.video.categories,
      tags: entry.video.tags,
      deletedAt: entry.deletedAt,
    };
  }

  listRecycledVideos(): RecycledVideo[] {
    return [...this.bin.values()].map((entry) => this.toRecycled(entry));
  }

  getRecycledVideo(recycledId: number): RecycledVideo | undefined {
    const entry = this.bin.get(recycledId);
    return entry ? this.toRecycled(entry) : undefined;
  }

  listRecycledScreenshotPaths(recycledId: number): string[] {
    return this.bin.get(recycledId)?.screenshots.map((shot) => shot.relativePath) ?? [];
  }

  isVideoIdTaken(id: number): boolean {
    return this.videos.has(id);
  }

  restoreRecycledVideo(recycledId: number): Video {
    const entry = this.bin.get(recycledId)!;
    this.videos.set(entry.video.id, entry.video);
    for (const shot of entry.screenshots) this.screenshots.set(shot.id, shot);
    for (const file of entry.files) this.files.set(file.id, file);
    this.bin.delete(recycledId);
    return this.getVideoById(entry.video.id)!;
  }

  deleteRecycledVideo(recycledId: number): void {
    this.bin.delete(recycledId);
  }

  // --- Albums and favourites. Reads skip ids that are not live, as the SQL joins do.
  albums = new Map<number, VideoAlbum>();
  /** albumId -> video ids in album order. */
  albumVideos = new Map<number, number[]>();
  favorites = new Map<number, { note: string; favoritedAt: string }>();
  private nextAlbumId = 1;
  private favoriteClock = 0;

  listAlbums(): VideoAlbumSummary[] {
    return [...this.albums.values()]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((album) => {
        const ids = this.listAlbumVideoIds(album.id);
        const cover = ids.map((id) => this.videos.get(id)).find((video) => video?.thumbnail || video?.thumbnailPath);
        return { ...album, videoCount: ids.length, coverVideoId: cover?.id, coverUpdatedAt: cover?.updatedAt };
      });
  }

  getAlbumById(id: number): VideoAlbum | undefined {
    return this.albums.get(id);
  }

  getAlbumByName(name: string): VideoAlbum | undefined {
    return [...this.albums.values()].find((album) => lower(album.name) === lower(name));
  }

  saveAlbum(input: { id?: number; name: string; description: string }): VideoAlbum {
    const id = input.id ?? this.nextAlbumId++;
    const album: VideoAlbum = { id, name: input.name, description: input.description, createdAt: NOW, updatedAt: NOW };
    this.albums.set(id, album);
    if (!this.albumVideos.has(id)) this.albumVideos.set(id, []);
    return album;
  }

  deleteAlbum(id: number): void {
    this.albums.delete(id);
    this.albumVideos.delete(id);
  }

  listAlbumVideoIds(albumId: number): number[] {
    return (this.albumVideos.get(albumId) ?? []).filter((id) => this.videos.has(id));
  }

  addVideosToAlbum(albumId: number, videoIds: number[]): void {
    const current = this.albumVideos.get(albumId) ?? [];
    this.albumVideos.set(albumId, [...current, ...videoIds.filter((id) => !current.includes(id))]);
  }

  removeVideosFromAlbum(albumId: number, videoIds: number[]): void {
    this.albumVideos.set(albumId, (this.albumVideos.get(albumId) ?? []).filter((id) => !videoIds.includes(id)));
  }

  setAlbumOrder(albumId: number, videoIds: number[]): void {
    this.albumVideos.set(albumId, [...videoIds]);
  }

  albumIdsContaining(videoId: number): number[] {
    return [...this.albumVideos.entries()].filter(([, ids]) => ids.includes(videoId)).map(([albumId]) => albumId);
  }

  listFavorites(): { videoId: number; note: string; favoritedAt: string }[] {
    return [...this.favorites.entries()]
      .filter(([videoId]) => this.videos.has(videoId))
      .map(([videoId, entry]) => ({ videoId, ...entry }))
      .sort((a, b) => b.favoritedAt.localeCompare(a.favoritedAt));
  }

  setFavorite(videoIds: number[], isFavorite: boolean): void {
    for (const videoId of videoIds) {
      if (!isFavorite) this.favorites.delete(videoId);
      else if (!this.favorites.has(videoId)) {
        // A clock that only moves forward, so "newest first" is testable.
        this.favoriteClock += 1;
        this.favorites.set(videoId, { note: "", favoritedAt: `2026-12-05 10:00:${String(this.favoriteClock).padStart(2, "0")}` });
      }
    }
  }

  setFavoriteNote(videoId: number, note: string): void {
    const entry = this.favorites.get(videoId);
    if (entry) entry.note = note;
  }

  forgetVideoInCollections(videoId: number): void {
    for (const [albumId, ids] of this.albumVideos) this.albumVideos.set(albumId, ids.filter((id) => id !== videoId));
    this.favorites.delete(videoId);
    this.watchPositions = this.watchPositions.filter((position) => position.videoId !== videoId);
    this.bookmarks = this.bookmarks.filter((bookmark) => bookmark.videoId !== videoId);
  }

  // --- Bookmarks. Reads skip binned videos, as the SQL's JOIN does.
  bookmarks: VideoBookmark[] = [];
  private nextBookmarkId = 1;

  listBookmarks(videoId?: number): VideoBookmark[] {
    const live = this.bookmarks.filter((bookmark) => this.videos.has(bookmark.videoId));
    return videoId === undefined
      ? [...live].sort((a, b) => b.id - a.id)
      : live
          .filter((bookmark) => bookmark.videoId === videoId)
          .sort((a, b) => a.fileId - b.fileId || a.positionSeconds - b.positionSeconds || a.id - b.id);
  }

  getBookmarkById(id: number): VideoBookmark | undefined {
    const bookmark = this.bookmarks.find((entry) => entry.id === id);
    return bookmark && this.videos.has(bookmark.videoId) ? { ...bookmark } : undefined;
  }

  createBookmark(data: Pick<VideoBookmark, "videoId" | "fileId" | "positionSeconds" | "note" | "createdBy">): VideoBookmark {
    const bookmark = { ...data, id: this.nextBookmarkId++, createdAt: NOW, updatedAt: NOW };
    this.bookmarks.push(bookmark);
    return { ...bookmark };
  }

  updateBookmark(id: number, data: Pick<VideoBookmark, "positionSeconds" | "note">): void {
    const bookmark = this.bookmarks.find((entry) => entry.id === id);
    if (bookmark) Object.assign(bookmark, data);
  }

  deleteBookmark(id: number): void {
    this.bookmarks = this.bookmarks.filter((entry) => entry.id !== id);
  }

  deleteBookmarksOfFile(fileId: number): void {
    this.bookmarks = this.bookmarks.filter((entry) => entry.fileId !== fileId);
  }

  setVideoPersonal(id: number, personal: { personalRating: number; personalNote: string }): void {
    const stored = this.videos.get(id);
    if (stored) Object.assign(stored, personal);
  }

  // --- Watch positions. A list, newest first, like the SQL's ORDER BY.
  watchPositions: WatchPosition[] = [];
  private watchClock = 0;

  listWatchPositions(userId: number): WatchPosition[] {
    return this.watchPositions.filter((position) => position.userId === userId);
  }

  saveWatchPosition(position: Omit<WatchPosition, "updatedAt">): void {
    this.clearWatchPosition(position.userId, position.videoId);
    this.watchClock += 1;
    this.watchPositions.unshift({ ...position, updatedAt: `2026-12-07 10:00:${String(this.watchClock).padStart(2, "0")}` });
  }

  clearWatchPosition(userId: number, videoId: number): void {
    this.watchPositions = this.watchPositions.filter(
      (position) => !(position.userId === userId && position.videoId === videoId),
    );
  }

  templates = new Map<number, VideoPrefillTemplate>();
  private nextTemplateId = 1;

  listPrefillTemplates(): VideoPrefillTemplate[] {
    return [...this.templates.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  getPrefillTemplateById(id: number): VideoPrefillTemplate | undefined {
    return this.templates.get(id);
  }

  getPrefillTemplateByName(name: string): VideoPrefillTemplate | undefined {
    return [...this.templates.values()].find((template) => lower(template.name) === lower(name));
  }

  savePrefillTemplate(input: VideoPrefillTemplateWriteData): VideoPrefillTemplate {
    const id = input.id ?? this.nextTemplateId++;
    const template: VideoPrefillTemplate = {
      id,
      name: input.name,
      description: input.description,
      isEnabled: input.isEnabled,
      fields: input.fields.map((entry) => ({ ...entry })),
      createdAt: NOW,
      updatedAt: NOW,
    };
    this.templates.set(id, template);
    return template;
  }

  deletePrefillTemplate(id: number): void {
    this.templates.delete(id);
  }

  setPrefillTemplateEnabled(id: number, isEnabled: boolean): VideoPrefillTemplate {
    const template = { ...this.templates.get(id)!, isEnabled };
    this.templates.set(id, template);
    return template;
  }

  // --- Library Entries' saved filters (migration 0207).
  savedFilters = new Map<number, SavedVideoFilter>();
  private nextSavedFilterId = 1;

  listSavedFilters(): SavedVideoFilter[] {
    return [...this.savedFilters.values()].sort(
      (a, b) => lower(a.category).localeCompare(lower(b.category)) || lower(a.name).localeCompare(lower(b.name)),
    );
  }

  getSavedFilterById(id: number): SavedVideoFilter | undefined {
    return this.savedFilters.get(id);
  }

  getSavedFilterByName(name: string): SavedVideoFilter | undefined {
    return [...this.savedFilters.values()].find((filter) => lower(filter.name) === lower(name));
  }

  saveSavedFilter(input: SavedVideoFilterWriteData): SavedVideoFilter {
    const id = input.id ?? this.nextSavedFilterId++;
    const saved: SavedVideoFilter = {
      id,
      name: input.name,
      category: input.category,
      description: input.description,
      // A round trip through JSON, as the real column does, so a test can't lean on shared references.
      filter: JSON.parse(JSON.stringify(input.filter)),
      createdAt: this.savedFilters.get(id)?.createdAt ?? NOW,
      updatedAt: NOW,
    };
    this.savedFilters.set(id, saved);
    return saved;
  }

  deleteSavedFilter(id: number): void {
    this.savedFilters.delete(id);
  }

  // --- Meta Data → Intake Tag parsing (migration 0215).
  intakeTagRules = new Map<number, IntakeTagRule>();
  private nextIntakeTagRuleId = 1;

  listIntakeTagRules(): IntakeTagRule[] {
    return [...this.intakeTagRules.values()]
      .sort((a, b) => lower(a.inputTag).localeCompare(lower(b.inputTag)))
      .map((rule) => ({ ...rule, targetTags: [...rule.targetTags] }));
  }

  getIntakeTagRuleById(id: number): IntakeTagRule | undefined {
    const rule = this.intakeTagRules.get(id);
    return rule ? { ...rule, targetTags: [...rule.targetTags] } : undefined;
  }

  getIntakeTagRuleByInput(inputTag: string): IntakeTagRule | undefined {
    const rule = [...this.intakeTagRules.values()].find((entry) => lower(entry.inputTag) === lower(inputTag));
    return rule ? { ...rule, targetTags: [...rule.targetTags] } : undefined;
  }

  saveIntakeTagRule(input: IntakeTagRuleWriteData): IntakeTagRule {
    const id = input.id ?? this.nextIntakeTagRuleId++;
    const saved: IntakeTagRule = {
      id,
      inputTag: input.inputTag,
      skip: input.skip,
      targetTags: [...input.targetTags],
      createdAt: this.intakeTagRules.get(id)?.createdAt ?? NOW,
      updatedAt: NOW,
    };
    this.intakeTagRules.set(id, saved);
    return { ...saved, targetTags: [...saved.targetTags] };
  }

  deleteIntakeTagRule(id: number): void {
    this.intakeTagRules.delete(id);
  }

  // --- Taxonomy combos (migration 0198): the shared fake, delegated to — the
  // same split as the real repository and `SqliteTaxonomyComboStore`.
  readonly comboStore = new FakeTaxonomyComboStore(NOW);

  listCombos(): TaxonomyCombo[] {
    return this.comboStore.listCombos();
  }

  getComboById(id: number): TaxonomyCombo | undefined {
    return this.comboStore.getComboById(id);
  }

  getComboByName(name: string): TaxonomyCombo | undefined {
    return this.comboStore.getComboByName(name);
  }

  saveCombo(input: TaxonomyComboWriteData): TaxonomyCombo {
    return this.comboStore.saveCombo(input);
  }

  deleteCombo(id: number): void {
    this.comboStore.deleteCombo(id);
  }

  listComboGroups(): TaxonomyComboGroup[] {
    return this.comboStore.listComboGroups();
  }

  getComboGroupById(id: number): TaxonomyComboGroup | undefined {
    return this.comboStore.getComboGroupById(id);
  }

  getComboGroupByName(name: string): TaxonomyComboGroup | undefined {
    return this.comboStore.getComboGroupByName(name);
  }

  saveComboGroup(input: TaxonomyComboGroupWriteData): TaxonomyComboGroup {
    return this.comboStore.saveComboGroup(input);
  }

  deleteComboGroup(id: number): void {
    this.comboStore.deleteComboGroup(id);
  }

  getComboGroupIcon(id: number): DecodedImage | undefined {
    return this.comboStore.getComboGroupIcon(id);
  }

  setComboGroupIcon(id: number, image: DecodedImage | null): void {
    this.comboStore.setComboGroupIcon(id, image);
  }
}

/** A share in memory: one map of `<root>|<relative>` -> bytes. */
export class FakeVideoLibraryFileStore implements VideoLibraryFileStore {
  files = new Map<string, Buffer>();
  removedFolders: string[] = [];
  /** Relative paths whose delete throws — to prove a failure is reported, not swallowed. */
  undeletable = new Set<string>();
  /** Relative paths whose move throws — to prove a half-done move is put back. */
  unmovable = new Set<string>();

  private key(root: string, relativePath: string) {
    return `${root}|${relativePath.toLowerCase()}`;
  }

  put(root: string, relativePath: string, data: Buffer | string = "x") {
    this.files.set(this.key(root, relativePath), Buffer.isBuffer(data) ? data : Buffer.from(data));
  }

  has(root: string, relativePath: string): boolean {
    return this.files.has(this.key(root, relativePath));
  }

  async listFileNames(root: string): Promise<string[]> {
    // A file `put` as (R, "a/b.x") is also in folder `R/a`, as on a real disk.
    const names = [...this.files.keys()].flatMap((key) => {
      const bar = key.indexOf("|");
      const full = `${key.slice(0, bar)}/${key.slice(bar + 1)}`;
      const slash = full.lastIndexOf("/");
      return full.slice(0, slash).toLowerCase() === root.toLowerCase() ? [full.slice(slash + 1)] : [];
    });
    if (names.length === 0 && !this.folders.has(root)) throw new Error(`There is no folder at ${root}.`);
    return names;
  }

  /** Folders that exist even with no file in them — for `listFileNames` on an empty folder. */
  folders = new Set<string>();

  async listIntake(intakeRoot: string): Promise<IntakeFile[]> {
    return [...this.files.entries()]
      .filter(([key]) => key.startsWith(`${intakeRoot}|`) && !key.slice(intakeRoot.length + 1).includes("/"))
      // The real store's rule (V19): every container the app plays, any case.
      .filter(([key]) => isVideoFileName(key))
      .map(([key, data], index) => ({
        fileName: key.slice(intakeRoot.length + 1),
        byteSize: data.length,
        modifiedAt: `2026-12-0${(index % 9) + 1}T00:00:00.000Z`,
      }));
  }

  async statFile(root: string, relativePath: string) {
    const data = this.files.get(this.key(root, relativePath));
    return data ? { bytes: data.length } : undefined;
  }

  async readRange(root: string, relativePath: string, start: number, length: number): Promise<Uint8Array> {
    const data = this.files.get(this.key(root, relativePath)) ?? Buffer.alloc(0);
    return new Uint8Array(data.subarray(start, start + length));
  }

  async exists(root: string, relativePath: string) {
    return this.has(root, relativePath);
  }

  async moveFile(fromRoot: string, fromRelative: string, toRoot: string, toRelative: string) {
    const data = this.files.get(this.key(fromRoot, fromRelative));
    if (!data) throw new Error(`${fromRelative} is not there.`);
    if (this.unmovable.has(fromRelative)) throw new Error(`${fromRelative} could not be moved.`);
    if (this.has(toRoot, toRelative)) throw new Error(`${toRelative} already exists in the destination folder.`);
    this.files.delete(this.key(fromRoot, fromRelative));
    this.files.set(this.key(toRoot, toRelative), data);
  }

  async saveIntakeUpload(intakeRoot: string, fileName: string, stream: ReadableStream<Uint8Array>, maxBytes: number) {
    if (this.has(intakeRoot, fileName)) throw new Error(`“${fileName}” is already in the intake folder.`);
    const chunks: Buffer[] = [];
    let byteSize = 0;
    const reader = stream.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      byteSize += value.byteLength;
      // Like the real store: refused mid-stream, and nothing is left behind.
      if (byteSize > maxBytes) {
        await reader.cancel();
        throw new VideoUploadTooLargeError(maxBytes);
      }
      chunks.push(Buffer.from(value));
    }
    if (byteSize === 0) throw new Error("That file is empty.");
    this.put(intakeRoot, fileName, Buffer.concat(chunks));
    return { byteSize };
  }

  async deleteFile(root: string, relativePath: string) {
    if (this.undeletable.has(relativePath)) throw new Error(`Cannot delete ${relativePath}.`);
    this.files.delete(this.key(root, relativePath));
  }

  async writeFile(root: string, relativePath: string, data: Buffer) {
    this.put(root, relativePath, data);
  }

  async readFile(root: string, relativePath: string) {
    return this.files.get(this.key(root, relativePath));
  }

  async removeEmptyFolder(_root: string, relativePath: string) {
    this.removedFolders.push(relativePath);
  }

  /** Full paths `deleteFolder` erased, in order. */
  deletedFolders: string[] = [];

  /** Drops every file whose root is `absolutePath` or below it. */
  async deleteFolder(absolutePath: string) {
    for (const key of [...this.files.keys()]) {
      const root = key.slice(0, key.indexOf("|"));
      if (root === absolutePath || root.startsWith(`${absolutePath}/`)) this.files.delete(key);
    }
    this.folders.delete(absolutePath);
    this.deletedFolders.push(absolutePath);
  }

  async checkFolder(path: string): Promise<VideoFolderCheck> {
    if (path.trim() === "") return { kind: "not-configured" };
    if (path.includes("missing")) return { kind: "missing", path };
    return { kind: "ok", path };
  }

  /**
   * The sub-folders of `absolutePath`: every root (a file's or one in `folders`) one level
   * below it, A–Z. A sub-folder exists here when a file was `put` under it as a root —
   * `put(\`${INTAKE}/Drop\`, "a.mp4")` — or it was added to `folders`.
   */
  async listFolders(absolutePath: string): Promise<FolderListing> {
    const prefix = `${absolutePath}/`;
    const roots = [...[...this.files.keys()].map((key) => key.slice(0, key.indexOf("|"))), ...this.folders];
    const children = new Set(
      roots.filter((root) => root.startsWith(prefix)).map((root) => root.slice(prefix.length).split("/")[0]),
    );
    return { path: absolutePath, parent: null, folders: [...children].sort() };
  }
}

/** Pretends to shrink: returns the bytes as they came, with the box as the size. */
export class FakeVideoImageProcessor implements VideoImageProcessor {
  calls: number[] = [];
  async shrinkToJpeg(image: DecodedImage, maxEdge: number) {
    this.calls.push(maxEdge);
    return { data: image.data, width: maxEdge, height: Math.round(maxEdge * 0.5625) };
  }
}

export const INTAKE = "//NAS/INTAKE";
export const LIBRARY = "//NAS/VIDEO";

export function fakeFiles(store = new FakeVideoLibraryFileStore()): VideoLibraryFiles & {
  store: FakeVideoLibraryFileStore;
} {
  return { store, intakeRoot: INTAKE, libraryRoot: LIBRARY };
}

/** A tiny valid PNG, base64 — what a browser would send. */
export const PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
