import { z } from "zod";
import { IMAGE_UPLOAD_MIME_TYPES } from "@/lib/shared/image-upload";

export const userRoleSchema = z.enum(["admin", "user"]);

export const userSchema = z.object({
  id: z.number().int().positive(),
  username: z.string().min(1),
  fullName: z.string().min(1),
  description: z.string().min(1).optional(),
  role: userRoleSchema,
  isDisabled: z.boolean(),
  googleEmail: z.string().email().optional(),
  avatarMimeType: z.string().optional(),
  lastLoginAt: z.string().min(1).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const createUserSchema = z.object({
  username: z.string().min(1),
  fullName: z.string().min(1),
  description: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.string().min(1).optional(),
  ),
  password: z.string().min(8),
  role: userRoleSchema,
});

export type CreateUserInput = z.infer<typeof createUserSchema>;

// Public self-signup. Deliberately has NO `role` field — the role is decided
// server-side by `registerUser` (never trusted from the form), so a visitor
// can't self-elevate to admin by posting `role: "admin"`. An optional
// `adminSecretKey`, if it matches the configured secret, is what grants admin.
export const registerUserSchema = z.object({
  username: z.string().min(1),
  fullName: z.string().min(1),
  password: z.string().min(8),
  adminSecretKey: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.string().min(1).optional(),
  ),
});

export type RegisterUserInput = z.infer<typeof registerUserSchema>;

export const setPasswordSchema = z.object({
  password: z.string().min(8),
});

export type SetPasswordInput = z.infer<typeof setPasswordSchema>;

export const moduleAccessSchema = z.object({
  moduleIds: z.array(z.number().int().positive()),
});

export type ModuleAccessInput = z.infer<typeof moduleAccessSchema>;

export const setGoogleEmailSchema = z.object({
  googleEmail: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.string().email().optional(),
  ),
});

export type SetGoogleEmailInput = z.infer<typeof setGoogleEmailSchema>;

/** The avatar types: the app-wide raster upload set (PNG, JPEG, WebP, GIF). */
export const ALLOWED_AVATAR_MIME_TYPES = IMAGE_UPLOAD_MIME_TYPES;
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

export const setAvatarSchema = z.object({
  data: z.instanceof(Buffer).refine((data) => data.byteLength > 0 && data.byteLength <= MAX_AVATAR_BYTES, {
    message: `Image must be between 1 byte and ${MAX_AVATAR_BYTES / (1024 * 1024)} MB.`,
  }),
  mimeType: z.enum(ALLOWED_AVATAR_MIME_TYPES),
});

export type SetAvatarInput = z.infer<typeof setAvatarSchema>;
