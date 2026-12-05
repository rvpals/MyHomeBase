import { NextResponse } from "next/server";
import { routeAdminAccess } from "@/app/api/route-access";
import { resolveVrVideoStream, vrVideoPathSchema, vrVideoStoreFrom } from "@/lib/code-test";
import { deps } from "@/lib/wiring";

// Streams one .mp4 from the VR video folder for Admin -> Code Tester -> VR Video,
// honouring HTTP Range. `?path=/Trips/Alps.mp4`, "/"-rooted inside the folder set at
// Configuration -> Application; the lib refuses anything outside it, or not an .mp4, as 404.

function vrVideoStore() {
  return vrVideoStoreFrom({ settingsRepo: deps.settingsRepo, storeFor: deps.codeTestVrVideoStoreFor });
}
//
// Range is required, not optional: a multi-GB VR file cannot be fetched whole before it
// plays, seeking needs it, and iOS refuses a video whose server does not answer 206.
// HEAD is answered too, because media elements probe with it. Same shape as the music
// stream route.

export async function GET(request: Request) {
  return serve(request, "GET");
}

export async function HEAD(request: Request) {
  return serve(request, "HEAD");
}

async function serve(request: Request, method: "GET" | "HEAD"): Promise<Response> {
  const access = await routeAdminAccess();
  if (access instanceof NextResponse) return access;

  const parsed = vrVideoPathSchema.safeParse(new URL(request.url).searchParams.get("path") ?? "");
  if (!parsed.success) return new NextResponse(null, { status: 400 });

  const stream = await resolveVrVideoStream(vrVideoStore(), parsed.data, request.headers.get("range"));
  if (stream.kind === "missing") return new NextResponse(null, { status: 404 });

  const baseHeaders: Record<string, string> = {
    "Content-Type": "video/mp4",
    "Accept-Ranges": "bytes",
    // Behind an admin session; a test file may be replaced between runs, so no long cache.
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
