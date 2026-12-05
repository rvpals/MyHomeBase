// In-memory fakes of the Video Library's ports, shared by its tests. Fakes over mocks,
// per ARCHITECTURE.md: readable, reusable, and not coupled to call order.

import type { DecodedImage } from "@/lib/shared/image-upload";
import type {
  FolderListing,
  ScreenshotWriteData,
  VideoCreateData,
  VideoFolderCheck,
  VideoImageProcessor,
  VideoLibraryFiles,
  VideoLibraryFileStore,
  VideoLibraryRepository,
  VideoWriteData,
} from "./ports";
import type { VideoPrefillTemplate, VideoPrefillTemplateWriteData } from "./prefill";
import type { VideoFilterInput } from "./schema";
import type { IntakeFile, RecycledVideo, Video, VideoScreenshot, VideoTaxonomyItem } from "./types";

const NOW = "2026-12-04 10:00:00";

interface StoredVideo extends Omit<Video, "hasThumbnail"> {
  thumbnail: DecodedImage | null;
}

interface BinnedVideo {
  recycledId: number;
  video: StoredVideo;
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
  /** When set, `createVideo` throws it — to prove the file is moved back. */
  failNextCreate?: Error;
  private nextVideoId = 1;
  private nextScreenshotId = 1;
  private nextRecycledId = 1;

  private toVideo(stored: StoredVideo): Video {
    const { thumbnail, ...rest } = stored;
    return { ...rest, hasThumbnail: thumbnail !== null, categories: [...rest.categories], tags: [...rest.tags] };
  }

  listVideos(filter: VideoFilterInput): Video[] {
    const search = lower(filter.search);
    return [...this.videos.values()]
      .filter((video) =>
        search === ""
          ? true
          : [video.videoCode, video.title, video.description].some((text) => lower(text).includes(search)),
      )
      .filter((video) => filter.categories.every((name) => video.categories.some((c) => lower(c) === lower(name))))
      .filter((video) => filter.tags.every((name) => video.tags.some((t) => lower(t) === lower(name))))
      .filter((video) => (filter.kind === "vr" ? video.isVr : filter.kind === "flat" ? !video.isVr : true))
      .sort((a, b) => b.id - a.id)
      .map((video) => this.toVideo(video));
  }

  getVideoById(id: number): Video | undefined {
    const stored = this.videos.get(id);
    return stored ? this.toVideo(stored) : undefined;
  }

  findVideoByCode(videoCode: string): Video | undefined {
    if (videoCode === "") return undefined;
    const found = [...this.videos.values()].find((video) => lower(video.videoCode) === lower(videoCode));
    return found ? this.toVideo(found) : undefined;
  }

  isRelativePathTaken(relativePath: string): boolean {
    const paths = [
      ...[...this.videos.values()].map((video) => video.relativePath),
      ...[...this.bin.values()].map((entry) => entry.video.relativePath),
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
      originalFileName: input.originalFileName,
      relativePath: input.relativePath,
      fileSizeBytes: input.fileSizeBytes,
      language: input.language,
      hasCaptions: input.hasCaptions,
      categories: [...input.categories],
      tags: [...input.tags],
      createdBy: input.createdBy,
      createdAt: NOW,
      updatedAt: NOW,
      thumbnail: null,
    });
    return this.getVideoById(id)!;
  }

  updateVideo(id: number, input: VideoWriteData): Video {
    const stored = this.videos.get(id)!;
    this.ensureTaxonomy(input.categories, input.tags);
    this.videos.set(id, { ...stored, ...input, categories: [...input.categories], tags: [...input.tags] });
    return this.getVideoById(id)!;
  }

  private ensureTaxonomy(categories: string[], tags: string[]) {
    for (const name of categories) if (!this.categories.has(lower(name))) this.upsertCategory(name, "");
    for (const name of tags) if (!this.tags.has(lower(name))) this.upsertTag(name, "");
  }

  deleteVideo(id: number): void {
    this.videos.delete(id);
    for (const [shotId, shot] of this.screenshots) if (shot.videoId === id) this.screenshots.delete(shotId);
  }

  getThumbnail(videoId: number): DecodedImage | undefined {
    return this.videos.get(videoId)?.thumbnail ?? undefined;
  }

  setThumbnail(videoId: number, image: DecodedImage | null): void {
    const stored = this.videos.get(videoId);
    if (stored) stored.thumbnail = image;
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

  listCategories(): VideoTaxonomyItem[] {
    return [...this.categories.values()].map(({ icon, ...item }) => ({ ...item, hasIcon: icon !== null }));
  }

  listTags(): VideoTaxonomyItem[] {
    return [...this.tags.values()].map(({ icon, ...item }) => ({ ...item, hasIcon: icon !== null }));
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
  }

  deleteTag(name: string): void {
    this.tags.delete(lower(name));
    for (const video of this.videos.values()) video.tags = video.tags.filter((t) => lower(t) !== lower(name));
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
    this.bin.set(recycledId, { recycledId, video, screenshots: this.listScreenshots(id), deletedAt: NOW });
    this.deleteVideo(id);
    return recycledId;
  }

  private toRecycled(entry: BinnedVideo): RecycledVideo {
    return {
      id: entry.recycledId,
      videoId: entry.video.id,
      videoCode: entry.video.videoCode,
      title: entry.video.title,
      relativePath: entry.video.relativePath,
      fileSizeBytes: entry.video.fileSizeBytes,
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
    this.bin.delete(recycledId);
    return this.getVideoById(entry.video.id)!;
  }

  deleteRecycledVideo(recycledId: number): void {
    this.bin.delete(recycledId);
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
}

/** A share in memory: one map of `<root>|<relative>` -> bytes. */
export class FakeVideoLibraryFileStore implements VideoLibraryFileStore {
  files = new Map<string, Buffer>();
  removedFolders: string[] = [];
  /** Relative paths whose delete throws — to prove a failure is reported, not swallowed. */
  undeletable = new Set<string>();

  private key(root: string, relativePath: string) {
    return `${root}|${relativePath.toLowerCase()}`;
  }

  put(root: string, relativePath: string, data: Buffer | string = "x") {
    this.files.set(this.key(root, relativePath), Buffer.isBuffer(data) ? data : Buffer.from(data));
  }

  has(root: string, relativePath: string): boolean {
    return this.files.has(this.key(root, relativePath));
  }

  async listIntake(intakeRoot: string): Promise<IntakeFile[]> {
    return [...this.files.entries()]
      .filter(([key]) => key.startsWith(`${intakeRoot}|`) && !key.slice(intakeRoot.length + 1).includes("/"))
      .filter(([key]) => key.endsWith(".mp4"))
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
    if (this.has(toRoot, toRelative)) throw new Error(`${toRelative} already exists in the destination folder.`);
    this.files.delete(this.key(fromRoot, fromRelative));
    this.files.set(this.key(toRoot, toRelative), data);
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

  async checkFolder(path: string): Promise<VideoFolderCheck> {
    if (path.trim() === "") return { kind: "not-configured" };
    if (path.includes("missing")) return { kind: "missing", path };
    return { kind: "ok", path };
  }

  async listFolders(absolutePath: string): Promise<FolderListing> {
    return { path: absolutePath, parent: null, folders: [] };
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
