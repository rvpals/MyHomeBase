// A plain `Video` for the pure-function tests (keywords, review), with one part unless
// told otherwise. Not a fake of a port — just a fixture builder.

import type { Video, VideoFile } from "./types";

export function testVideo(
  id: number,
  overrides: Partial<Omit<Video, "files">> & { parts?: Partial<VideoFile>[] } = {},
): Video {
  const { parts = [{}], ...rest } = overrides;
  const files: VideoFile[] = parts.map((part, index) => ({
    id: id * 100 + index,
    videoId: id,
    partNumber: index + 1,
    relativePath: `MISC/${id}-${index + 1}.mp4`,
    originalFileName: `${id}-${index + 1}.mp4`,
    fileSizeBytes: 0,
    durationSeconds: 0,
    createdAt: "",
    ...part,
  }));
  return {
    id,
    videoCode: "",
    title: `Video ${id}`,
    description: "",
    durationSeconds: 0,
    isVr: false,
    files,
    fileSizeBytes: files.reduce((total, file) => total + file.fileSizeBytes, 0),
    language: "japanese",
    hasCaptions: false,
    hasThumbnail: false,
    isFavorite: false,
    personalRating: 0,
    personalNote: "",
    categories: [],
    tags: [],
    actors: [],
    createdBy: null,
    createdAt: "",
    updatedAt: "",
    ...rest,
  };
}
