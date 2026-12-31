import { z } from "zod";
import { photoRelativePathSchema } from "@/lib/journal-photos";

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

export type ExhibitionCreateInput = z.infer<typeof exhibitionCreateSchema>;
export type ExhibitionUpdateInput = z.infer<typeof exhibitionUpdateSchema>;
export type PicturePinInput = z.infer<typeof picturePinSchema>;
