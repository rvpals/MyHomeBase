// The book a Library View card opens INSIDE A HEADSET (2026-12-30, Min: "Go to VR"). The
// page's own book (`video-library-library-book.tsx`) is HTML, which a headset can't
// show, so in VR the same two spreads are painted on a canvas and hung in front of the
// visitor as one plane:
//
//   Contents spread  left: the card's picture, name and count; right: its videos, eight
//                    rows a page, with ‹ Prev / Next › when there are more
//   Video spread     left: the cover, details and Play; right: the screenshots;
//                    ‹ Contents, ‹ Previous / Next ›
//
// Pointing a controller at it and pulling the trigger hits a button: `select` maps the
// hit's uv to the canvas and finds the region under it. The book turns its own pages;
// only Close and Play are handed back to the walk-through.
//
// Not a React component: plain three.js and a 2D canvas, built by the walk-through's
// effect, browser-only.

import { CanvasTexture, Color, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace, type Vector2 } from "three";
import { css } from "@/components/walkthrough-surfaces";
import { isPlayableVideoFileName } from "@/lib/video/formats";
import type { LibraryRoom, LibraryShelfItem } from "@/lib/video-library/library-view";
import { formatDuration } from "@/lib/video-library/schema";
import type { Video, VideoScreenshot } from "@/lib/video-library/types";

const WIDTH = 2048;
const HEIGHT = 1280;
/** The book's size in the room, metres: wide enough to read at arm's length. */
export const VR_BOOK_WIDTH = 1.3;
const ROWS_PER_PAGE = 8;
const ROW_HEIGHT = 118;

const ROOM_NOUN: Record<LibraryRoom["kind"], string> = {
  performers: "PERFORMER",
  categories: "CATEGORY",
  codes: "VIDEO ID",
};

/** What the book hands back to the walk-through after a trigger pull on it. */
export type VrBookAction =
  | { kind: "none" }
  | { kind: "close" }
  | { kind: "play"; videoId: number }
  /** A page turned; `videoId` is the video now shown, undefined on the contents. */
  | { kind: "turned"; videoId: number | undefined };

/** Everything one book shows. */
export interface VrBookSource {
  room: LibraryRoom;
  item: LibraryShelfItem;
  pictureUrl: string | undefined;
  videos: Video[];
  screenshots: Record<number, VideoScreenshot[]>;
  playPaths: Record<number, string[]>;
}

type Region = { x: number; y: number; w: number; h: number; action: () => VrBookAction };

export interface VrBook {
  mesh: Mesh;
  show: (source: VrBookSource) => void;
  /** The trigger pulled with the ray on the book, at this uv. */
  select: (uv: Vector2) => VrBookAction;
  dispose: () => void;
}

const thumbnailUrl = (video: Video) => `/api/video-library/${video.id}/thumbnail?v=${encodeURIComponent(video.updatedAt)}`;
const screenshotUrl = (shot: VideoScreenshot) => `/api/video-library/${shot.videoId}/screenshots/${shot.id}`;

function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}

/** `text` cut with an ellipsis to fit `maxWidth` in the current font. */
function fitText(context: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (context.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && context.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

/** Word-wrapped lines, at most `maxLines`, the last one cut with an ellipsis. */
function wrapLines(context: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter((part) => part !== "")) {
    const candidate = line === "" ? word : `${line} ${word}`;
    if (context.measureText(candidate).width <= maxWidth) {
      line = candidate;
      continue;
    }
    if (line !== "") lines.push(line);
    line = word;
  }
  if (line !== "") lines.push(line);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    lines[maxLines - 1] = fitText(context, `${lines[maxLines - 1]} …`, maxWidth);
  }
  return lines.map((entry) => fitText(context, entry, maxWidth));
}

function isPlayable(paths: readonly string[] | undefined): boolean {
  return paths !== undefined && paths.length > 0 && paths.every((path) => isPlayableVideoFileName(path));
}

export function createVrBook(theme: { paper: Color; raised: Color; ink: Color; brass: Color }): VrBook {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext("2d")!;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  const geometry = new PlaneGeometry(VR_BOOK_WIDTH, (VR_BOOK_WIDTH * HEIGHT) / WIDTH);
  const material = new MeshBasicMaterial({ map: texture, toneMapped: false });
  const mesh = new Mesh(geometry, material);

  const ink = css(theme.ink);
  const muted = css(theme.ink.clone().lerp(theme.raised, 0.45));
  const pageColor = css(theme.raised);
  const line = css(theme.ink.clone().lerp(theme.raised, 0.8));
  const brassDark = css(theme.brass.clone().lerp(theme.ink, 0.5));
  const brass = css(theme.brass);

  let source: VrBookSource | undefined;
  let videoId: number | undefined;
  let contentsPage = 0;
  let regions: Region[] = [];
  const images = new Map<string, HTMLImageElement | "loading" | "failed">();

  /** The image if loaded; starts loading it (and redraws on arrival) otherwise. */
  const imageFor = (url: string | undefined): HTMLImageElement | undefined => {
    if (url === undefined) return undefined;
    const known = images.get(url);
    if (known instanceof HTMLImageElement) return known;
    if (known === undefined) {
      images.set(url, "loading");
      const image = new Image();
      image.decoding = "async";
      image.onload = () => {
        images.set(url, image);
        draw();
      };
      image.onerror = () => images.set(url, "failed");
      image.src = url;
    }
    return undefined;
  };

  const drawImage = (url: string | undefined, x: number, y: number, w: number, h: number, mode: "cover" | "contain", placeholder = "") => {
    context.fillStyle = css(theme.paper);
    context.fillRect(x, y, w, h);
    const image = imageFor(url);
    if (image) {
      const scale =
        mode === "cover"
          ? Math.max(w / image.naturalWidth, h / image.naturalHeight)
          : Math.min(w / image.naturalWidth, h / image.naturalHeight);
      const dw = image.naturalWidth * scale;
      const dh = image.naturalHeight * scale;
      context.save();
      context.beginPath();
      context.rect(x, y, w, h);
      context.clip();
      context.drawImage(image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
      context.restore();
    } else if (placeholder !== "") {
      context.fillStyle = brassDark;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.font = `600 ${Math.round(h / 4)}px serif`;
      context.fillText(fitText(context, placeholder, w - 20), x + w / 2, y + h / 2);
    }
    context.strokeStyle = line;
    context.lineWidth = 2;
    context.strokeRect(x, y, w, h);
  };

  const button = (label: string, x: number, y: number, w: number, h: number, primary: boolean, action: () => VrBookAction) => {
    context.fillStyle = primary ? brass : pageColor;
    context.strokeStyle = primary ? brassDark : line;
    context.lineWidth = 3;
    context.beginPath();
    context.roundRect(x, y, w, h, h / 2);
    context.fill();
    context.stroke();
    context.fillStyle = primary ? css(theme.paper) : ink;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.font = `600 ${Math.round(h * 0.42)}px sans-serif`;
    context.fillText(label, x + w / 2, y + h / 2 + 2);
    regions.push({ x, y, w, h, action });
  };

  const text = (value: string, x: number, y: number, font: string, color: string, maxWidth: number, align: CanvasTextAlign = "left") => {
    context.font = font;
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = "alphabetic";
    context.fillText(fitText(context, value, maxWidth), x, y);
  };

  const turnTo = (next: number | undefined): VrBookAction => {
    videoId = next;
    draw();
    return { kind: "turned", videoId };
  };

  const drawContents = (book: VrBookSource) => {
    const { room, item, videos } = book;
    // Left page: what the book is.
    text(ROOM_NOUN[room.kind], 70, 100, "600 34px sans-serif", muted, 880);
    context.font = "700 80px serif";
    let size = 80;
    while (size > 40 && context.measureText(item.label).width > 880) {
      size -= 4;
      context.font = `700 ${size}px serif`;
    }
    text(item.label, 70, 195, `700 ${size}px serif`, ink, 880);
    text(videos.length === 1 ? "1 video" : `${videos.length} videos`, 70, 250, "32px sans-serif", muted, 880);
    drawImage(
      book.pictureUrl,
      175,
      300,
      675,
      900,
      item.picture.kind === "icon" ? "contain" : "cover",
      room.kind === "codes" ? item.label : initialsOf(item.label),
    );

    // Right page: the contents, eight rows a page.
    text("Contents", 1090, 105, "600 48px serif", ink, 600);
    const pages = Math.max(1, Math.ceil(videos.length / ROWS_PER_PAGE));
    contentsPage = Math.min(contentsPage, pages - 1);
    videos.slice(contentsPage * ROWS_PER_PAGE, (contentsPage + 1) * ROWS_PER_PAGE).forEach((video, row) => {
      const y = 150 + row * ROW_HEIGHT;
      drawImage(video.hasThumbnail ? thumbnailUrl(video) : undefined, 1090, y + 10, 150, 98, "cover", video.isVr ? "VR" : "");
      if (video.videoCode !== "") text(video.videoCode, 1265, y + 45, "600 28px sans-serif", brassDark, 520);
      text(video.title, 1265, y + 90, "32px sans-serif", ink, 700);
      const length = [video.isVr ? "VR" : "", video.durationSeconds > 0 ? formatDuration(video.durationSeconds) : ""]
        .filter(Boolean)
        .join(" · ");
      text(length, 1990, y + 45, "26px sans-serif", muted, 200, "right");
      context.fillStyle = line;
      context.fillRect(1090, y + ROW_HEIGHT - 2, 900, 2);
      regions.push({ x: 1090, y, w: 900, h: ROW_HEIGHT, action: () => turnTo(video.id) });
    });
    if (pages > 1) {
      if (contentsPage > 0) {
        button("‹ Prev", 1090, 1160, 220, 72, false, () => {
          contentsPage -= 1;
          return turnTo(undefined);
        });
      }
      text(`Page ${contentsPage + 1} of ${pages}`, 1545, 1208, "28px sans-serif", muted, 300, "center");
      if (contentsPage < pages - 1) {
        button("Next ›", 1770, 1160, 220, 72, false, () => {
          contentsPage += 1;
          return turnTo(undefined);
        });
      }
    }
  };

  const drawVideo = (book: VrBookSource, video: Video) => {
    const index = book.videos.findIndex((entry) => entry.id === video.id);
    // Left page: the cover, the details, Play.
    drawImage(video.hasThumbnail ? thumbnailUrl(video) : undefined, 64, 64, 896, 504, "contain", video.isVr ? "VR" : "—");
    if (video.videoCode !== "") text(video.videoCode, 64, 625, "600 30px sans-serif", brassDark, 896);
    context.font = "700 46px serif";
    wrapLines(context, video.title, 896, 2).forEach((entry, lineIndex) =>
      text(entry, 64, 685 + lineIndex * 54, "700 46px serif", ink, 896),
    );
    const details = [
      video.isVr ? "VR" : "",
      video.durationSeconds > 0 ? formatDuration(video.durationSeconds) : "",
      video.files.length > 1 ? `${video.files.length} parts` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    text(details, 64, 820, "30px sans-serif", muted, 896);
    if (video.actors.length > 0) text(video.actors.join(", "), 64, 870, "32px sans-serif", ink, 896);
    if (video.categories.length > 0) text(video.categories.join(" · "), 64, 920, "28px sans-serif", muted, 896);
    if (isPlayable(book.playPaths[video.id])) {
      button(video.isVr ? "▶ Play in VR" : "▶ Play", 64, 975, 440, 104, true, () => ({ kind: "play", videoId: video.id }));
    } else {
      text("This video can't play here.", 64, 1035, "30px sans-serif", muted, 896);
    }
    button("‹ Contents", 64, 1160, 300, 72, false, () => turnTo(undefined));

    // Right page: the screenshots.
    text("Screenshots", 1090, 105, "600 48px serif", ink, 600);
    const shots = (book.screenshots[video.id] ?? []).slice(0, 3);
    if (shots.length === 0) text("This video has no screenshots.", 1090, 200, "32px sans-serif", muted, 896);
    shots.forEach((shot, shotIndex) => drawImage(screenshotUrl(shot), 1090, 140 + shotIndex * 340, 896, 320, "contain"));
    if (index > 0) button("‹ Previous", 1090, 1160, 260, 72, false, () => turnTo(book.videos[index - 1].id));
    text(`${index + 1} of ${book.videos.length}`, 1545, 1208, "28px sans-serif", muted, 300, "center");
    if (index < book.videos.length - 1) button("Next ›", 1730, 1160, 260, 72, false, () => turnTo(book.videos[index + 1].id));
  };

  function draw() {
    regions = [];
    // The cover board, then two pages and the shadow of the spine.
    context.fillStyle = brassDark;
    context.fillRect(0, 0, WIDTH, HEIGHT);
    context.fillStyle = pageColor;
    context.fillRect(24, 24, WIDTH / 2 - 30, HEIGHT - 48);
    context.fillRect(WIDTH / 2 + 6, 24, WIDTH / 2 - 30, HEIGHT - 48);
    const spine = context.createLinearGradient(WIDTH / 2 - 60, 0, WIDTH / 2 + 60, 0);
    spine.addColorStop(0, "rgba(0,0,0,0)");
    spine.addColorStop(0.5, "rgba(0,0,0,0.18)");
    spine.addColorStop(1, "rgba(0,0,0,0)");
    context.fillStyle = spine;
    context.fillRect(WIDTH / 2 - 60, 24, 120, HEIGHT - 48);
    if (source !== undefined) {
      const video = videoId === undefined ? undefined : source.videos.find((entry) => entry.id === videoId);
      if (video === undefined) drawContents(source);
      else drawVideo(source, video);
    }
    button("✕ Close", 1810, 40, 190, 68, false, () => ({ kind: "close" }));
    texture.needsUpdate = true;
  }

  return {
    mesh,
    show(next) {
      source = next;
      videoId = undefined;
      contentsPage = 0;
      draw();
    },
    select(uv) {
      const x = uv.x * WIDTH;
      const y = (1 - uv.y) * HEIGHT;
      // Last drawn wins: Close sits over the page.
      for (let index = regions.length - 1; index >= 0; index -= 1) {
        const region = regions[index];
        if (x >= region.x && x <= region.x + region.w && y >= region.y && y <= region.y + region.h) return region.action();
      }
      return { kind: "none" };
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}
