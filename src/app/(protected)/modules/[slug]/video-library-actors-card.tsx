"use client";

// Video Library → Meta Data → Performers tab → the Actors card (migrations 0205, 0206).
//
// One row per actor: every name on a video plus every saved profile. A row shows the
// headshot (or initials), the name, the description and how many videos name them.
//   - Clicking the name opens the works dialog: the profile and every video naming them,
//     with a link to the Home list filtered to that actor.
//   - Edit: the description and the headshot (shrunk to 400px on the server).
//   - The heart marks a household favourite (migration 0209). It's separate from the
//     profile, so Delete profile keeps it. The list stays A–Z.
//   - Rename: renames on every video; onto an existing actor, the two merge.
//   - Delete profile: removes the description and headshot ONLY (Min, 2026-12-09) —
//     every video keeps the name, so the actor stays listed while one names them.
//
// Narrow: each row's buttons wrap under the name, and the dialogs are the shared
// `Modal`, which goes full-width below 1024px.

import { useEffect, useMemo, useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/button";
import { FileDropzone } from "@/components/file-dropzone";
import { Modal } from "@/components/modal";
import { PersonHeadshot } from "@/components/person-headshot";
import { readFileAsBase64 } from "@/components/read-file";
import { notifyResult } from "@/components/toast-notify";
import { TreeIcon } from "@/components/tree-icons";
import { IMAGE_UPLOAD_MIME_TYPES } from "@/lib/shared/image-upload";
import { VIDEO_ACTOR_DESCRIPTION_MAX } from "@/lib/video-library/schema";
import type { Video, VideoActor } from "@/lib/video-library/types";
import { VideoThumbnail } from "./video-library-card";
import {
  actorWorksAction,
  clearActorHeadshotAction,
  deleteActorProfileAction,
  renameActorAction,
  saveActorAction,
  saveActorHeadshotAction,
  setActorFavoriteAction,
} from "./video-library-actions";
import { videoLibraryEditHref, videoLibraryEntriesForName } from "./video-library-sections";

const INPUT_CLASS =
  "w-full rounded-md border border-line bg-paper px-3 py-1.5 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass";

/** The headshot route, with the profile's `updatedAt` as the cache-buster; none without a picture. */
export function headshotUrl(actor: VideoActor): string | undefined {
  if (!actor.hasHeadshot) return undefined;
  return `/api/video-library/actors/${encodeURIComponent(actor.name)}/headshot?v=${encodeURIComponent(actor.updatedAt)}`;
}

/** The Home list filtered to one actor (the `?actor=` filter from migration 0205). */
function homeListHref(name: string): string {
  return `/modules/video-library?actor=${encodeURIComponent(name)}`;
}

function videoCountText(count: number): string {
  return count === 1 ? "1 video" : `${count} videos`;
}

/**
 * The heart (migration 0209), on this card's rows and on the Performers cover flow.
 * Outline vs filled carries the state, as on the video editor's Add to Favorites. A
 * state glyph, so a bare `TreeIcon`, not an icon slot. The new state shows at once and
 * snaps back if the save fails.
 */
export function ActorFavoriteButton({ actor }: { actor: VideoActor }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  // Shows the new state while the save runs; afterwards it is the saved `actor.isFavorite`
  // again: the refreshed one on success, the old one on a failure.
  const [isFavorite, setOptimisticFavorite] = useOptimistic(actor.isFavorite);
  const label = isFavorite ? `Remove ${actor.name} from favourites` : `Mark ${actor.name} as a favourite`;

  function toggle() {
    const next = !isFavorite;
    startTransition(async () => {
      setOptimisticFavorite(next);
      const result = await setActorFavoriteAction(actor.name, next);
      if (!result.ok) {
        notifyResult(result, "", "change the favourite");
        return;
      }
      router.refresh();
    });
  }

  return (
    <Button size="sm" variant="secondary" onClick={toggle} disabled={isPending} title={label} ariaLabel={label}>
      <TreeIcon name={isFavorite ? "heart-filled" : "heart"} className={`h-4 w-4 ${isFavorite ? "text-brass-dark" : ""}`} />
    </Button>
  );
}

export function VideoLibraryActorsCard({ actors }: { actors: VideoActor[] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [filter, setFilter] = useState("");
  const [editing, setEditing] = useState<VideoActor>();
  const [renaming, setRenaming] = useState<VideoActor>();
  const [viewing, setViewing] = useState<VideoActor>();

  const shown = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    if (needle === "") return actors;
    return actors.filter(
      (actor) => actor.name.toLowerCase().includes(needle) || actor.description.toLowerCase().includes(needle),
    );
  }, [actors, filter]);

  function add() {
    startTransition(async () => {
      const result = await saveActorAction(newName, newDescription);
      notifyResult(result, "Actor added", "add the actor");
      if (!result.ok) return;
      setNewName("");
      setNewDescription("");
      router.refresh();
    });
  }

  function deleteProfile(actor: VideoActor) {
    const keeps =
      actor.videoCount > 0
        ? ` ${actor.name} stays on ${videoCountText(actor.videoCount)}, without a photo or description.`
        : ` No video names ${actor.name}, so they leave the list.`;
    if (!window.confirm(`Delete ${actor.name}'s profile — the description and headshot?${keeps}`)) return;
    startTransition(async () => {
      const result = await deleteActorProfileAction(actor.name);
      notifyResult(result, "Profile deleted", "delete the profile");
      if (result.ok) router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-48 flex-1 flex-col gap-1">
          <span className="text-xs font-medium uppercase tracking-wide text-muted">New actor</span>
          <input
            className={INPUT_CLASS}
            value={newName}
            placeholder="Name"
            onChange={(event) => setNewName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && newName.trim() !== "") add();
            }}
          />
        </label>
        <label className="flex min-w-48 flex-[2] flex-col gap-1">
          <span className="text-xs font-medium uppercase tracking-wide text-muted">Description</span>
          <input
            className={INPUT_CLASS}
            value={newDescription}
            placeholder="Optional"
            maxLength={VIDEO_ACTOR_DESCRIPTION_MAX}
            onChange={(event) => setNewDescription(event.target.value)}
          />
        </label>
        <Button onClick={add} disabled={isPending || newName.trim() === ""}>
          Add
        </Button>
      </div>

      {actors.length > 8 && (
        <input
          className={`${INPUT_CLASS} max-w-sm`}
          value={filter}
          placeholder={`Filter ${actors.length} actors…`}
          aria-label="Filter actors"
          onChange={(event) => setFilter(event.target.value)}
        />
      )}

      {actors.length === 0 ? (
        <p className="text-sm text-muted">
          No actors yet. Add one here, or name one on a video&apos;s Actors field.
        </p>
      ) : shown.length === 0 ? (
        <p className="text-sm text-muted">No actor matches “{filter.trim()}”.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-2 max-lg:grid-cols-1">
          {shown.map((actor) => (
            <li
              key={actor.name}
              className="flex items-start gap-3 rounded-lg border border-line bg-paper px-3 py-2 max-lg:flex-wrap"
            >
              <button
                type="button"
                className="flex min-w-0 flex-1 items-start gap-3 text-left"
                onClick={() => setViewing(actor)}
                title={`Show ${actor.name}'s videos`}
              >
                <PersonHeadshot src={headshotUrl(actor)} displayName={actor.name} size="md" />
                <span className="flex min-w-0 flex-col">
                  <span className="font-medium text-ink underline-offset-2 hover:underline">{actor.name}</span>
                  <span className="text-xs text-muted">
                    {videoCountText(actor.videoCount)}
                    {!actor.hasProfile && " · no profile"}
                  </span>
                  {actor.description !== "" && (
                    <span className="line-clamp-2 text-xs text-muted" title={actor.description}>
                      {actor.description}
                    </span>
                  )}
                </span>
              </button>
              {/* Beside the name, outside the button group, so it stays put when the
                  buttons wrap under the row on a phone. */}
              <ActorFavoriteButton actor={actor} />
              <div className="flex shrink-0 flex-wrap gap-1 max-lg:w-full max-lg:justify-end">
                {actor.videoCount > 0 && (
                  <Button
                    size="sm"
                    variant="secondary"
                    href={videoLibraryEntriesForName("actor", actor.name)}
                    title={`${actor.name}'s videos in Library Entries`}
                  >
                    Videos
                  </Button>
                )}
                <Button size="sm" variant="secondary" onClick={() => setEditing(actor)} disabled={isPending}>
                  Edit
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setRenaming(actor)} disabled={isPending}>
                  Rename
                </Button>
                {actor.hasProfile && (
                  <Button size="sm" variant="danger" onClick={() => deleteProfile(actor)} disabled={isPending}>
                    Delete profile
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {editing && <EditActorDialog actor={editing} onClose={() => setEditing(undefined)} />}
      {renaming && <RenameActorDialog actor={renaming} actors={actors} onClose={() => setRenaming(undefined)} />}
      {viewing && <ActorWorksDialog actor={viewing} onClose={() => setViewing(undefined)} />}
    </div>
  );
}

/**
 * The description and the headshot. A picture saves on its own, as soon as it is picked.
 * Also opened from the Performers cover flow's Edit button.
 */
export function EditActorDialog({ actor, onClose }: { actor: VideoActor; onClose: () => void }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [description, setDescription] = useState(actor.description);
  // The picture shown in the dialog: the saved one, then whatever was just uploaded.
  const [previewUrl, setPreviewUrl] = useState(headshotUrl(actor));

  function pickHeadshot(file: File) {
    if (!(IMAGE_UPLOAD_MIME_TYPES as readonly string[]).includes(file.type)) {
      notifyResult({ ok: false, error: "Pick a PNG, JPEG, WebP or GIF picture." }, "", "save the headshot");
      return;
    }
    startTransition(async () => {
      const base64Data = await readFileAsBase64(file);
      const result = await saveActorHeadshotAction(actor.name, file.type, base64Data);
      notifyResult(result, "Headshot saved", "save the headshot");
      if (!result.ok) return;
      setPreviewUrl(`data:${file.type};base64,${base64Data}`);
      router.refresh();
    });
  }

  function clearHeadshot() {
    startTransition(async () => {
      const result = await clearActorHeadshotAction(actor.name);
      notifyResult(result, "Headshot removed", "remove the headshot");
      if (!result.ok) return;
      setPreviewUrl(undefined);
      router.refresh();
    });
  }

  function save() {
    startTransition(async () => {
      const result = await saveActorAction(actor.name, description);
      notifyResult(result, "Actor saved", "save the actor");
      if (!result.ok) return;
      router.refresh();
      onClose();
    });
  }

  return (
    <Modal
      title={`Edit ${actor.name}`}
      onClose={onClose}
      isBusy={isPending}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button onClick={save} disabled={isPending}>
            Save
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-4 max-lg:flex-col">
          <PersonHeadshot src={previewUrl} displayName={actor.name} size="xl" />
          <div className="flex min-w-0 flex-1 flex-col gap-2 max-lg:w-full">
            <FileDropzone
              onFile={pickHeadshot}
              accept={IMAGE_UPLOAD_MIME_TYPES.join(",")}
              label="Drop a headshot here, or click to choose one"
              disabled={isPending}
            />
            <span className="text-xs text-muted">
              PNG, JPEG, WebP or GIF, up to 10 MB. It is shrunk to 400px and shown in a circle, so a
              face-centred, square-ish picture works best. It saves as soon as you pick it.
            </span>
            {previewUrl && (
              <Button size="sm" variant="secondary" onClick={clearHeadshot} disabled={isPending} className="self-start">
                Remove headshot
              </Button>
            )}
          </div>
        </div>
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium uppercase tracking-wide text-muted">Description</span>
          <textarea
            className={`${INPUT_CLASS} min-h-28`}
            value={description}
            maxLength={VIDEO_ACTOR_DESCRIPTION_MAX}
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>
      </div>
    </Modal>
  );
}

/** A new name on every video and the profile; onto an existing actor, the two merge. */
export function RenameActorDialog({
  actor,
  actors,
  onClose,
  onRenamed,
}: {
  actor: VideoActor;
  actors: VideoActor[];
  onClose: () => void;
  /** After a rename, with the name the actor now has (the merge target's, on a merge). */
  onRenamed?: (newName: string) => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState(actor.name);
  const trimmed = name.trim().replace(/\s+/g, " ");
  const mergeTarget = actors.find(
    (other) => other.name.toLowerCase() === trimmed.toLowerCase() && other.name.toLowerCase() !== actor.name.toLowerCase(),
  );

  function rename() {
    startTransition(async () => {
      const result = await renameActorAction(actor.name, trimmed);
      notifyResult(result, mergeTarget ? "Actors merged" : "Actor renamed", "rename the actor");
      if (!result.ok) return;
      if (onRenamed) onRenamed(mergeTarget?.name ?? trimmed);
      else router.refresh();
      onClose();
    });
  }

  return (
    <Modal
      title={`Rename ${actor.name}`}
      size="sm"
      onClose={onClose}
      isBusy={isPending}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button onClick={rename} disabled={isPending || trimmed === "" || trimmed === actor.name}>
            {mergeTarget ? "Merge" : "Rename"}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-2">
        <input
          className={INPUT_CLASS}
          value={name}
          aria-label="New name"
          autoFocus
          onChange={(event) => setName(event.target.value)}
        />
        <p className="text-xs text-muted">
          {mergeTarget
            ? `“${mergeTarget.name}” already exists. Merging moves ${actor.name}'s ${videoCountText(actor.videoCount)} to them. ${mergeTarget.name} keeps their own description and headshot, and takes ${actor.name}'s only where theirs is empty.`
            : `Renames ${actor.name} on ${videoCountText(actor.videoCount)} and on the profile.`}
        </p>
      </div>
    </Modal>
  );
}

/** The actor's profile and every video naming them, loaded when the dialog opens. */
function ActorWorksDialog({ actor, onClose }: { actor: VideoActor; onClose: () => void }) {
  const [videos, setVideos] = useState<Video[]>();
  const [error, setError] = useState<string>();

  // Loaded when the dialog opens. `isCurrent` drops a late answer after it closes.
  useEffect(() => {
    let isCurrent = true;
    void actorWorksAction(actor.name).then((result) => {
      if (!isCurrent) return;
      if (!result.ok) setError(result.error ?? "Could not load the videos.");
      else setVideos(result.videos ?? []);
    });
    return () => {
      isCurrent = false;
    };
  }, [actor.name]);

  return (
    <Modal
      title={actor.name}
      size="lg"
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          {actor.videoCount > 0 && (
            <Button variant="secondary" href={homeListHref(actor.name)}>
              Show on Home screen
            </Button>
          )}
          {actor.videoCount > 0 && (
            <Button variant="secondary" href={videoLibraryEntriesForName("actor", actor.name)}>
              Show in Library Entries
            </Button>
          )}
          <Button onClick={onClose}>Close</Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-4 max-lg:flex-col max-lg:items-center">
          <PersonHeadshot src={headshotUrl(actor)} displayName={actor.name} size="xl" />
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-sm text-muted">{videoCountText(actor.videoCount)}</span>
            {actor.description !== "" ? (
              <p className="whitespace-pre-wrap text-sm text-ink">{actor.description}</p>
            ) : (
              <p className="text-sm text-muted">No description yet — add one with Edit.</p>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <h3 className="font-display text-lg text-ink">Works</h3>
          {error ? (
            <p role="alert" className="text-sm text-ink">
              {error}
            </p>
          ) : videos === undefined ? (
            <p className="text-sm text-muted">Loading…</p>
          ) : videos.length === 0 ? (
            <p className="text-sm text-muted">No video names {actor.name} yet.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {videos.map((video) => (
                <li key={video.id}>
                  <Link
                    href={videoLibraryEditHref(video.id)}
                    className="flex items-center gap-3 py-2 hover:bg-brass-soft/40"
                    title={`Edit “${video.title}”`}
                  >
                    <VideoThumbnail video={video} className="h-12 w-20 shrink-0" />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-sm text-ink">{video.title}</span>
                      <span className="text-xs text-muted">
                        {[video.videoCode, video.isVr ? "VR" : "", video.categories.join(", ")]
                          .filter((part) => part !== "")
                          .join(" · ")}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  );
}
