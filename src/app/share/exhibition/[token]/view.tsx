"use client";

// What a visitor sees on a shared exhibition link (migrations/0229): the exhibition's
// name and description, a "Walk through" button, and the same 3D walk-through and photo
// viewer Picture Gallery uses.
//
// Everything is addressed by PICTURE ID through the link's own routes
// (`/api/share/exhibition/<token>/…`): the plan the server sent has each picture's path
// replaced with its id, so no file or folder name reaches this page. No photo details
// (EXIF can carry GPS), no favourites, no albums, no downloads.
//
// A one-off island, like the Exhibitions view it borrows from.
//
// Narrow behaviour: the header wraps; the walk-through is the same component on a
// phone (drag to look, tap to walk).

import dynamic from "next/dynamic";
import { useCallback, useState } from "react";
import { Button } from "@/components/button";
import { PhotoViewer, type ViewerPhoto } from "@/components/photo-viewer";
import type { SharedExhibitionPlan } from "@/lib/exhibitions";
import type { WalkthroughQuality } from "@/lib/walkthrough-quality/types";

// Fetched only when "Walk through" is pressed, so three.js doesn't load with the page.
const ExhibitionWalk = dynamic(
  () => import("@/app/(protected)/modules/[slug]/gallery-exhibition-walk").then((module) => module.ExhibitionWalk),
  {
    ssr: false,
    loading: () => <p className="py-12 text-center text-sm text-muted">Opening the exhibition…</p>,
  },
);

export function SharedExhibitionView({
  token,
  plan,
  quality,
}: {
  token: string;
  plan: SharedExhibitionPlan;
  quality: WalkthroughQuality;
}) {
  const [isWalking, setIsWalking] = useState(false);
  const [viewing, setViewing] = useState<{ roomIndex: number; placementIndex: number } | undefined>();

  const base = `/api/share/exhibition/${encodeURIComponent(token)}`;
  // Stable per token, so the walk-through's scene isn't rebuilt on every render. The
  // "relativePath" these receive is the picture id (see the note at the top).
  const wallThumbUrl = useCallback((id: string) => `${base}/thumb?id=${encodeURIComponent(id)}&size=card`, [base]);
  const stripThumbUrl = useCallback((id: string) => `${base}/thumb?id=${encodeURIComponent(id)}`, [base]);
  const photoUrl = useCallback((id: string) => `${base}/photo?id=${encodeURIComponent(id)}`, [base]);

  const { layout } = plan;
  const pictureCount = layout.rooms.reduce((sum, room) => sum + room.layout.placements.length, 0);

  const viewerRoom = viewing === undefined ? undefined : layout.rooms[viewing.roomIndex];
  const viewerPhotos: ViewerPhoto[] =
    viewerRoom?.layout.placements.map((placement, index) => ({
      // A room and a number, never the file name.
      name: `${viewerRoom.name} · ${index + 1}`,
      relativePath: placement.relativePath,
      note: placement.note,
    })) ?? [];

  return (
    <main className="min-h-dvh bg-paper px-6 py-6 max-lg:px-3 max-lg:py-3">
      <div className="mx-auto max-w-6xl">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="mr-auto min-w-0">
            <p className="font-mono text-xs font-medium uppercase tracking-widest text-brass-dark">Exhibition</p>
            <h1 className="font-display text-2xl font-semibold text-ink">{plan.name}</h1>
            {plan.description !== "" && <p className="text-sm text-muted">{plan.description}</p>}
          </div>
          {!isWalking && (
            <Button onClick={() => setIsWalking(true)} disabled={pictureCount === 0}>
              Walk through
            </Button>
          )}
        </div>

        {isWalking ? (
          <ExhibitionWalk
            layout={layout}
            quality={quality}
            thumbUrl={wallThumbUrl}
            isPaused={viewing !== undefined}
            onExit={() => setIsWalking(false)}
            onOpenPicture={(roomIndex, placementIndex) => setViewing({ roomIndex, placementIndex })}
          />
        ) : (
          <p className="rounded-lg border border-dashed border-line p-8 text-center text-sm text-muted">
            {pictureCount === 0
              ? "This exhibition has no pictures yet."
              : `${layout.rooms.length} room${layout.rooms.length === 1 ? "" : "s"} · ${pictureCount} picture${
                  pictureCount === 1 ? "" : "s"
                }. Press Walk through to step inside.`}
          </p>
        )}
      </div>

      {viewing !== undefined && viewerPhotos.length > 0 && (
        <PhotoViewer
          key={`${viewing.roomIndex}-${viewing.placementIndex}`}
          photos={viewerPhotos}
          initialIndex={viewing.placementIndex}
          photoUrl={photoUrl}
          thumbUrl={stripThumbUrl}
          onClose={() => setViewing(undefined)}
        />
      )}
    </main>
  );
}
