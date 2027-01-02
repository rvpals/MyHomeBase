// Video Library → Library View's movie projector (Min, 2027-01-01, migration 0228): in
// a room with "A movie projector" on, a screen on the reading corner's side wall and a
// projector hanging from the ceiling. Projecting a file plays it on that screen, with
// sound, through one shared <video> element; a faint beam runs from the lens to the
// screen while it plays. The room's lights are the walk-through's to dim (`Library
// walk`), not this file's.
//
// It DECIDES nothing: where the screen, projector and seat go is
// `@/lib/video-library/library-floor-plan`'s `ProjectorPlan`. This file builds meshes
// from it and drives the video element.
//
// One <video> serves every room: only one film plays at a time. A part that ends moves
// on to the next; after the last, `onEnded` fires.

import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SRGBColorSpace,
  VideoTexture,
} from "three";
import type { Walkthrough, WalkPick } from "@/components/walkthrough-engine";
import type { RoomBuilder } from "@/components/walkthrough-room";
import type { ProjectorPlan } from "@/lib/video-library/library-floor-plan";

/** The projector's body: width (across the beam), height, length (along the beam). */
const BODY = { width: 0.36, height: 0.14, length: 0.42 };
/** The beam's brightness, added over the room: faint, so it reads as haze in a dark room. */
const BEAM_OPACITY = 0.07;

export interface LibraryProjectors {
  /** The <video> playing, for the controls to read and drive. */
  video: HTMLVideoElement;
  /**
   * Starts projecting `urls` from part `startIndex` in room `roomIndex`. Must be called
   * inside the click that asked for it: playing with sound needs the user's gesture.
   * Resolves false when the browser refused to play.
   */
  project: (roomIndex: number, urls: readonly string[], startIndex: number) => Promise<boolean>;
  /** Stops, and puts the screen back to blank. */
  stop: () => void;
  /** The room projecting, or undefined. */
  roomIndex: () => number | undefined;
}

/**
 * Builds a screen and projector in every room that has one (`plans[i]` undefined: none),
 * `centerZ[i]` being each room's centre. `onEnded` fires after the last part.
 */
export function createLibraryProjectors<P extends { kind: string }>(
  walk: Walkthrough<P>,
  builder: RoomBuilder<P>,
  plans: readonly (ProjectorPlan | undefined)[],
  centerZ: readonly number[],
  onEnded: () => void,
): LibraryProjectors {
  const { scene, track } = walk;
  const video = document.createElement("video");
  video.playsInline = true;
  video.preload = "auto";
  const texture = track(new VideoTexture(video));
  texture.colorSpace = SRGBColorSpace;

  // A blank screen is matte and lit by the room; a playing one shows the film, self-lit.
  const blankMaterial = track(new MeshStandardMaterial({ color: new Color(0.93, 0.93, 0.92), roughness: 0.95 }));
  const filmMaterial = track(new MeshBasicMaterial({ map: texture, toneMapped: false }));
  const frameMaterial = track(new MeshStandardMaterial({ color: new Color(0.06, 0.06, 0.07), roughness: 0.7 }));
  const bodyMaterial = track(new MeshStandardMaterial({ color: new Color(0.16, 0.16, 0.18), metalness: 0.3, roughness: 0.5 }));
  const lensMaterial = track(new MeshBasicMaterial({ color: new Color(0.75, 0.82, 1), toneMapped: false }));
  const beamMaterial = track(
    new MeshBasicMaterial({
      color: new Color(1, 0.97, 0.9),
      transparent: true,
      opacity: BEAM_OPACITY,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
      toneMapped: false,
    }),
  );
  walk.dimMaterial(lensMaterial);
  const wall: WalkPick = { kind: "wall" };

  const rooms = plans.map((plan, index) => {
    if (plan === undefined) return undefined;
    const z0 = centerZ[index] ?? 0;
    const { screen, projector } = plan;
    const side = Math.sign(screen.x) || 1;

    // The screen, and a black border behind it on the wall.
    const mount = new Group();
    mount.position.set(screen.x, screen.y, z0 + screen.z);
    mount.rotation.y = screen.rotationY;
    builder.addBox(mount, [screen.width + 0.12, screen.height + 0.12, 0.02], frameMaterial, [0, 0, -0.01], wall);
    const surface = builder.addPlane(mount, screen.width, screen.height, blankMaterial, 0, 0, wall);
    surface.position.z = 0.002;
    scene.add(mount);

    // The projector: a rod from the ceiling, the body, its lens toward the screen.
    const body = new Group();
    body.position.set(projector.x, projector.y, z0 + projector.z);
    // Turned a quarter, so its own z (its length) runs along x; the lens on the screen's side.
    body.rotation.y = Math.PI / 2;
    builder.addBox(body, [0.03, 0.4, 0.03], bodyMaterial, [0, 0.27, 0]);
    builder.addBox(body, [BODY.width, BODY.height, BODY.length], bodyMaterial, [0, 0, 0]);
    builder.addBox(body, [0.08, 0.08, 0.01], lensMaterial, [0, 0, side * (BODY.length / 2 + 0.005)]);
    scene.add(body);

    // The beam: a four-sided pyramid from the lens to the screen's corners, in world space.
    const lens = { x: projector.x + side * (BODY.length / 2), y: projector.y, z: z0 + projector.z };
    const face = screen.x - side * 0.01;
    const top = screen.y + screen.height / 2;
    const bottom = screen.y - screen.height / 2;
    const north = z0 + screen.z - screen.width / 2;
    const south = z0 + screen.z + screen.width / 2;
    const corners = [
      [face, top, north],
      [face, top, south],
      [face, bottom, south],
      [face, bottom, north],
    ];
    const positions: number[] = [];
    for (let corner = 0; corner < 4; corner += 1) {
      positions.push(lens.x, lens.y, lens.z, ...corners[corner], ...corners[(corner + 1) % 4]);
    }
    const geometry = track(new BufferGeometry());
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    const beam = new Mesh(geometry, beamMaterial);
    beam.visible = false;
    // Drawn after the room, so the haze adds over what is behind it.
    beam.renderOrder = 5;
    scene.add(beam);

    return { surface, beam };
  });

  let playing: number | undefined;
  let queue: readonly string[] = [];
  let part = 0;

  const show = (roomIndex: number | undefined) => {
    rooms.forEach((room, index) => {
      if (room === undefined) return;
      const isOn = index === roomIndex;
      room.surface.material = isOn ? filmMaterial : blankMaterial;
      room.beam.visible = isOn;
    });
  };

  const stop = () => {
    playing = undefined;
    queue = [];
    video.pause();
    video.removeAttribute("src");
    video.load();
    show(undefined);
  };

  video.addEventListener("ended", () => {
    if (playing === undefined) return;
    part += 1;
    const next = queue[part];
    if (next === undefined) {
      stop();
      onEnded();
      return;
    }
    video.src = next;
    // A later part has no click of its own; the browser allows it, the page having played.
    void video.play().catch(() => undefined);
  });

  track({ dispose: stop });

  return {
    video,
    project: async (roomIndex, urls, startIndex) => {
      if (rooms[roomIndex] === undefined || urls[startIndex] === undefined) return false;
      queue = urls;
      part = startIndex;
      playing = roomIndex;
      video.src = urls[startIndex];
      show(roomIndex);
      try {
        await video.play();
        return true;
      } catch {
        stop();
        return false;
      }
    },
    stop,
    roomIndex: () => playing,
  };
}
