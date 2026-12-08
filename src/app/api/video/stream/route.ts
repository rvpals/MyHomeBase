import { NextResponse } from "next/server";
import { routeAdminAccess, routeModuleAccess } from "@/app/api/route-access";
import {
  locateVideo,
  resolveVideoRoots,
  resolveVideoStream,
  videoContainerOf,
  videoFileSchema,
  type VideoRoot,
} from "@/lib/video";
import { getVideoLibrarySettings, type VideoLibrarySettings } from "@/lib/video-library";
import { deps } from "@/lib/wiring";

/** The Video Library's two folders, in the shape `resolveVideoRoots` takes. */
function videoLibraryFoldersOf(settings: VideoLibrarySettings) {
  return { libraryFolder: settings.libraryFolder, intakeFolder: settings.intakeFolder };
}

// Streams one .mp4 for the shared `VideoPlayer` component, honouring HTTP Range.
// `?file=<full server path>`.
//
// The path is the caller's, so it is trusted for nothing: it must sit inside one of the
// configured video roots (`resolveVideoRoots`), and the caller must pass THAT root's own
// access check -- admin for the Code Tester's folder, the module's grant for a module's
// -- before the file is even stat'ed. Anywhere else is a 404.
//
// Range is required (seeking, multi-GB files, iOS); HEAD too, because media elements
// probe with it. Same response shape as the music stream route.

export async function GET(request: Request) {
  return serve(request, "GET");
}

export async function HEAD(request: Request) {
  return serve(request, "HEAD");
}

async function authorise(root: VideoRoot): Promise<NextResponse | undefined> {
  const access = root.access.kind === "admin" ? await routeAdminAccess() : await routeModuleAccess(root.access.slug);
  return access instanceof NextResponse ? access : undefined;
}

async function serve(request: Request, method: "GET" | "HEAD"): Promise<Response> {
  const parsed = videoFileSchema.safeParse(new URL(request.url).searchParams.get("file") ?? "");
  if (!parsed.success) return new NextResponse(null, { status: 400 });

  const located = locateVideo(
    parsed.data,
    resolveVideoRoots(
      deps.settingsRepo.listSettings(),
      videoLibraryFoldersOf(getVideoLibrarySettings(deps.moduleRepo, deps.moduleSettingsRepo)),
    ),
  );
  if (located === undefined) return new NextResponse(null, { status: 404 });

  const denied = await authorise(located.root);
  if (denied !== undefined) return denied;

  const stream = await resolveVideoStream(
    deps.videoStoreFor(located.root.path),
    located.relative,
    request.headers.get("range"),
  );
  if (stream.kind === "missing") return new NextResponse(null, { status: 404 });

  const baseHeaders: Record<string, string> = {
    // By container (V19): `.mkv` / `.webm` are not MP4, and saying so lets a browser
    // that can't play them fail fast rather than mid-download.
    "Content-Type": videoContainerOf(located.relative)?.contentType ?? "video/mp4",
    "Accept-Ranges": "bytes",
    // Behind a session; a file may be replaced, so no long cache.
    "Cache-Control": "private, no-cache",
  };

  if (stream.kind === "unsatisfiable") {
    return new NextResponse(null, {
      status: 416,
      headers: { ...baseHeaders, "Content-Range": `bytes */${stream.fileSize}` },
    });
  }

  if (stream.kind === "full") {
    const headers = { ...baseHeaders, "Content-Length": String(stream.fileSize) };
    if (method === "HEAD") return new NextResponse(null, { status: 200, headers });
    return new NextResponse(await stream.open(), { status: 200, headers });
  }

  const headers = {
    ...baseHeaders,
    "Content-Length": String(stream.range.length),
    "Content-Range": stream.contentRange,
  };
  if (method === "HEAD") return new NextResponse(null, { status: 206, headers });
  return new NextResponse(await stream.open(), { status: 206, headers });
}
