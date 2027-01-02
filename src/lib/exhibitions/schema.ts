import { z } from "zod";
import { photoRelativePathSchema } from "@/lib/journal-photos";
import { carpetColorSchema, carpetPatternSchema, floorKindSchema, wallTextureSchema } from "@/lib/room-dressing";
import {
  FRAME_STYLE_NAMES,
  MAX_SHARE_PASSWORD_LENGTH,
  MIN_SHARE_PASSWORD_LENGTH,
  ROOM_SIZES,
  SHARING_MODES,
  WALL_MODES,
} from "./types";

// The boundary schemas for exhibitions. Every adapter (server action, CLI command)
// hands its raw input to a use-case, which parses it through these first.

/** The most rooms one exhibition may have. A limit on what the 3D scene can draw well. */
export const MAX_EXHIBITION_ROOMS = 20;

/**
 * The most pictures one room may hold.
 *
 * Not a storage limit. Each picture is a texture in the scene, and a phone has to hold
 * the current room's textures in memory; 60 at the card thumbnail size is about what
 * stays smooth. It also keeps the room size sane (60 pictures is a 34m room).
 */
export const MAX_ROOM_PICTURES = 60;

/** Coerced, so a CLI argument ("3") parses the same as a number from a form. */
export const exhibitionIdSchema = z.coerce.number().int().positive();

/** Same rules as an album name: trimmed, never blank, title-length. */
export const exhibitionNameSchema = z.string().trim().min(1).max(120);

export const exhibitionDescriptionSchema = z.string().trim().max(2000).default("");

/** Shown above a doorway, so shorter than an exhibition name. */
export const roomNameSchema = z.string().trim().min(1).max(80);

export const exhibitionNoteSchema = z.string().trim().max(2000);

export const wallSchema = z.enum(["n", "e", "s", "w"]);

export const exhibitionCreateSchema = z.object({
  name: exhibitionNameSchema,
  description: exhibitionDescriptionSchema,
});

export const exhibitionUpdateSchema = z.object({
  id: exhibitionIdSchema,
  name: exhibitionNameSchema,
  description: exhibitionDescriptionSchema,
});

export const roomCreateSchema = z.object({
  exhibitionId: exhibitionIdSchema,
  name: roomNameSchema,
});

export const roomRenameSchema = z.object({
  roomId: exhibitionIdSchema,
  name: roomNameSchema,
});

/** The exhibition's full set of rooms in their new order. */
export const roomOrderSchema = z.object({
  exhibitionId: exhibitionIdSchema,
  roomIds: z.array(exhibitionIdSchema).max(MAX_EXHIBITION_ROOMS),
});

export const roomPicturesAddSchema = z.object({
  roomId: exhibitionIdSchema,
  relativePaths: z.array(photoRelativePathSchema).min(1).max(MAX_ROOM_PICTURES),
});

export const roomAlbumAddSchema = z.object({
  roomId: exhibitionIdSchema,
  albumId: exhibitionIdSchema,
});

export const roomFolderAddSchema = z.object({
  roomId: exhibitionIdSchema,
  relativePath: photoRelativePathSchema,
});

export const roomPicturesRemoveSchema = z.object({
  roomId: exhibitionIdSchema,
  pictureIds: z.array(exhibitionIdSchema).min(1).max(MAX_ROOM_PICTURES),
});

/** The room's full set of pictures in their new order. */
export const roomPictureOrderSchema = z.object({
  roomId: exhibitionIdSchema,
  pictureIds: z.array(exhibitionIdSchema).max(MAX_ROOM_PICTURES),
});

export const pictureNoteSchema = z.object({
  pictureId: exhibitionIdSchema,
  note: exhibitionNoteSchema,
});

export const picturePinSchema = z.object({
  pictureId: exhibitionIdSchema,
  wall: wallSchema,
  slot: z.coerce.number().int().min(0).max(MAX_ROOM_PICTURES),
});

/** `#rrggbb` (stored lower-case), or `""` for the theme's own wall colour. */
export const wallColorSchema = z
  .string()
  .trim()
  .regex(/^(#[0-9a-fA-F]{6})?$/, "A wall colour is #rrggbb, or blank for the theme's.")
  .transform((value) => value.toLowerCase());

/** A frame chosen for a picture, or `""` for the automatic mix. */
export const frameStyleSchema = z.union([z.enum(FRAME_STYLE_NAMES), z.literal("")]);

/**
 * Room settings, every field optional: a write changes only what it names and keeps
 * the rest, so the CLI can set one option and the screen can send the whole form.
 */
export const roomSettingsPatchSchema = z
  .object({
    floor: floorKindSchema,
    carpetPattern: carpetPatternSchema,
    // A named colour, or "" for the theme's own carpet colour.
    carpetColor: z.union([carpetColorSchema, z.literal("")]),
    size: z.enum(ROOM_SIZES),
    wallMode: z.enum(WALL_MODES),
    wallColor: wallColorSchema,
    wallTexture: wallTextureSchema,
    furniture: z.boolean(),
    plants: z.boolean(),
    // A texture library picture's id, or null for none. Whether it exists and is the
    // right kind is a question about stored state, checked by the use-case.
    carpetTextureId: z.coerce.number().int().positive().nullable(),
    wallTextureId: z.coerce.number().int().positive().nullable(),
  })
  .partial()
  .strict();

export const roomSettingsUpdateSchema = z.object({
  roomId: exhibitionIdSchema,
  settings: roomSettingsPatchSchema,
});

export const exhibitionDefaultsUpdateSchema = z.object({
  exhibitionId: exhibitionIdSchema,
  settings: roomSettingsPatchSchema,
});

export const pictureFrameSchema = z.object({
  pictureId: exhibitionIdSchema,
  frameStyle: frameStyleSchema,
});

// ---- Sharing (migrations/0229) -------------------------------------------------------

export const sharingModeSchema = z.enum(SHARING_MODES);

/** A share password as typed: trimmed, so a stray space doesn't lock a visitor out. */
export const sharePasswordSchema = z
  .string()
  .trim()
  .min(MIN_SHARE_PASSWORD_LENGTH, `A share password is at least ${MIN_SHARE_PASSWORD_LENGTH} characters.`)
  .max(MAX_SHARE_PASSWORD_LENGTH, `A share password is at most ${MAX_SHARE_PASSWORD_LENGTH} characters.`);

/**
 * A sharing change. `password` is read only in `password` mode: omitted, the stored one
 * is kept (or one is generated when none is stored). It is checked by the use-case, so a
 * too-short password comes back as a result the screen can print, not a throw.
 */
export const exhibitionSharingUpdateSchema = z.object({
  exhibitionId: exhibitionIdSchema,
  mode: sharingModeSchema,
  password: z.string().optional(),
});

/** 32 random bytes, base64url: exactly 43 characters of A–Z a–z 0–9 _ -. */
export const shareTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

export type RoomSettingsPatch = z.infer<typeof roomSettingsPatchSchema>;
export type ExhibitionCreateInput = z.infer<typeof exhibitionCreateSchema>;
export type ExhibitionUpdateInput = z.infer<typeof exhibitionUpdateSchema>;
export type PicturePinInput = z.infer<typeof picturePinSchema>;
