// Sharing an exhibition outside the app (migrations/0229): the owner's side (choose a
// mode, a link, a password) and the visitor's side (open a link, unlock it, fetch only
// this exhibition's pictures).
//
// This is the app's first surface reachable WITHOUT a session, so every visitor-side
// function here answers one question: is this request allowed to see THIS exhibition,
// and only it? The public routes and page are thin adapters over these.
//
// Server-only: `node:crypto`. Reach it through the module's index, like the use-cases.

import { createHmac, randomBytes, randomInt } from "node:crypto";
import type { DashboardTextureItem } from "@/lib/dashboard-texture";
import { buildHomeUrl } from "@/lib/settings";
import { secureCompare } from "@/lib/shared/secret";
import { getExhibitionPlan, type ExhibitionResult } from "./exhibitions";
import type { ExhibitionRepository } from "./ports";
import {
  exhibitionIdSchema,
  exhibitionSharingUpdateSchema,
  sharePasswordSchema,
  shareTokenSchema,
} from "./schema";
import type { Exhibition, ExhibitionLayout, ExhibitionSharing, SharingMode } from "./types";

const GONE_EXHIBITION = "That exhibition no longer exists.";

// ---- Generating --------------------------------------------------------------------

/** A new link token: 32 random bytes, base64url (43 characters). Unguessable. */
export function generateShareToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Letters and digits a person can read aloud without confusing (no 0/O, 1/l/I). */
const PASSWORD_ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const GENERATED_SHARE_PASSWORD_LENGTH = 10;

/** A new share password, easy to read out and type on a phone. */
export function generateSharePassword(): string {
  let password = "";
  for (let index = 0; index < GENERATED_SHARE_PASSWORD_LENGTH; index += 1) {
    password += PASSWORD_ALPHABET[randomInt(PASSWORD_ALPHABET.length)];
  }
  return password;
}

/** The generators, passed in so tests can pin them. */
export interface ShareGenerators {
  token: () => string;
  password: () => string;
}

const REAL_GENERATORS: ShareGenerators = { token: generateShareToken, password: generateSharePassword };

// ---- The owner's side --------------------------------------------------------------

/** The link's path, appended to the HOME URL. */
export function shareLinkPath(token: string): string {
  return `/share/exhibition/${token}`;
}

/** What the sharing form shows: the stored choice plus the link built on the HOME URL. */
export interface SharingView {
  mode: SharingMode;
  password: string;
  /** `/share/exhibition/<token>`, or `undefined` until the exhibition is first shared. */
  path?: string;
  /** The full link, or `undefined` when there is no token or no HOME URL is set. */
  url?: string;
}

export function describeSharing(sharing: ExhibitionSharing, homeUrl: string): SharingView {
  const path = sharing.token === null ? undefined : shareLinkPath(sharing.token);
  const url = path === undefined ? undefined : buildHomeUrl(homeUrl, path);
  return {
    mode: sharing.mode,
    password: sharing.password,
    ...(path === undefined ? {} : { path }),
    ...(url === undefined ? {} : { url }),
  };
}

/**
 * Sets who can walk an exhibition.
 *
 * The first time it leaves private it gets a token, which it then keeps (going back to
 * private and sharing again brings back the same link; "New link" replaces it). In
 * password mode a typed password is checked and stored; none typed keeps the stored
 * one, or generates one when none is stored. Other modes keep the stored password, so
 * switching back to password mode restores it.
 */
export function updateExhibitionSharing(
  repo: ExhibitionRepository,
  input: unknown,
  generate: ShareGenerators = REAL_GENERATORS,
): ExhibitionResult<ExhibitionSharing> {
  const { exhibitionId, mode, password } = exhibitionSharingUpdateSchema.parse(input);
  const exhibition = repo.get(exhibitionId);
  if (exhibition === undefined) return { ok: false, error: GONE_EXHIBITION };

  const current = exhibition.sharing;
  let nextPassword = current.password;
  if (mode === "password") {
    if (password !== undefined) {
      const parsed = sharePasswordSchema.safeParse(password);
      if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "That password can't be used." };
      nextPassword = parsed.data;
    } else if (nextPassword === "") {
      nextPassword = generate.password();
    }
  }

  const sharing: ExhibitionSharing = {
    mode,
    token: current.token ?? (mode === "private" ? null : generate.token()),
    password: nextPassword,
  };
  repo.setSharing(exhibitionId, sharing);
  return { ok: true, value: repo.get(exhibitionId)?.sharing ?? sharing };
}

/** Replaces the link's token. The old link stops working at once. */
export function regenerateShareLink(
  repo: ExhibitionRepository,
  rawExhibitionId: unknown,
  generate: ShareGenerators = REAL_GENERATORS,
): ExhibitionResult<ExhibitionSharing> {
  const exhibitionId = exhibitionIdSchema.parse(rawExhibitionId);
  const exhibition = repo.get(exhibitionId);
  if (exhibition === undefined) return { ok: false, error: GONE_EXHIBITION };
  const sharing: ExhibitionSharing = { ...exhibition.sharing, token: generate.token() };
  repo.setSharing(exhibitionId, sharing);
  return { ok: true, value: sharing };
}

// ---- The visitor's side ------------------------------------------------------------

/**
 * The exhibition a link opens, or `undefined` when the token is malformed, unknown, or
 * the exhibition is private. All three are the same "no such link" to a visitor.
 */
export function resolveSharedExhibition(repo: ExhibitionRepository, rawToken: unknown): Exhibition | undefined {
  const token = shareTokenSchema.safeParse(rawToken);
  if (!token.success) return undefined;
  const exhibition = repo.getByShareToken(token.data);
  if (exhibition === undefined || exhibition.sharing.mode === "private") return undefined;
  return exhibition;
}

/** The cookie that remembers a visitor unlocked one link. One per link. */
export function shareCookieName(token: string): string {
  return `mhb_share_${token.slice(0, 16)}`;
}

/**
 * What the unlock cookie holds: an HMAC of the token keyed by the password. It proves
 * the visitor knew the password without storing it in the browser, and it goes stale
 * by itself when the password or the link changes.
 */
export function shareAccessProof(sharing: ExhibitionSharing): string {
  return createHmac("sha256", sharing.password)
    .update(`exhibition-share:${sharing.token ?? ""}`)
    .digest("base64url");
}

/** Whether a visitor holding `cookieProof` may walk this (already resolved) exhibition. */
export function canEnterSharedExhibition(exhibition: Exhibition, cookieProof: string | undefined): boolean {
  const { sharing } = exhibition;
  if (sharing.mode === "public") return true;
  if (sharing.mode !== "password" || sharing.password === "") return false;
  return cookieProof !== undefined && secureCompare(cookieProof, shareAccessProof(sharing));
}

/**
 * Counts wrong passwords per link: at most `maxFailures` in `windowMs`. In memory, so a
 * restart clears it (Min, 2027-01-01). Keys are only ever real tokens (the link is
 * resolved before a try is counted), so the map can't be filled with junk.
 */
export class ShareAttemptLimiter {
  private failures = new Map<string, number[]>();

  constructor(
    private readonly maxFailures = 10,
    private readonly windowMs = 60_000,
  ) {}

  isBlocked(key: string, nowMs: number): boolean {
    return this.recent(key, nowMs).length >= this.maxFailures;
  }

  recordFailure(key: string, nowMs: number): void {
    this.failures.set(key, [...this.recent(key, nowMs), nowMs]);
  }

  private recent(key: string, nowMs: number): number[] {
    const kept = (this.failures.get(key) ?? []).filter((at) => nowMs - at < this.windowMs);
    if (kept.length === 0) this.failures.delete(key);
    else this.failures.set(key, kept);
    return kept;
  }
}

export const LINK_GONE = "This link doesn't open an exhibition any more.";
export const TOO_MANY_TRIES = "Too many wrong passwords. Wait a minute and try again.";
export const WRONG_PASSWORD = "That password isn't right.";

/**
 * Checks a visitor's password. On success returns the proof the unlock cookie holds.
 * Wrong passwords count against the link's limit; a blocked link refuses even the right
 * one until the window passes, so the limit can't be probed around.
 */
export function unlockSharedExhibition(
  repo: ExhibitionRepository,
  limiter: ShareAttemptLimiter,
  input: { token: unknown; password: unknown },
  nowMs: number,
): ExhibitionResult<{ cookieName: string; proof: string }> {
  const exhibition = resolveSharedExhibition(repo, input.token);
  if (exhibition === undefined || exhibition.sharing.token === null) return { ok: false, error: LINK_GONE };
  const { sharing } = exhibition;
  const cookieName = shareCookieName(sharing.token as string);
  if (sharing.mode === "public") return { ok: true, value: { cookieName, proof: "" } };

  const key = sharing.token as string;
  if (limiter.isBlocked(key, nowMs)) return { ok: false, error: TOO_MANY_TRIES };
  const typed = typeof input.password === "string" ? input.password.trim() : "";
  if (sharing.password === "" || !secureCompare(typed, sharing.password)) {
    limiter.recordFailure(key, nowMs);
    return { ok: false, error: WRONG_PASSWORD };
  }
  return { ok: true, value: { cookieName, proof: shareAccessProof(sharing) } };
}

/** The texture route a visitor's browser can reach, scoped to the link. */
export function sharedTextureUrl(token: string, picture: DashboardTextureItem): string {
  return `/api/share/exhibition/${token}/texture?id=${picture.id}&v=${encodeURIComponent(picture.updatedAt)}`;
}

/** What a visitor's page is given: nothing that names a file or folder. */
export interface SharedExhibitionPlan {
  name: string;
  description: string;
  layout: ExhibitionLayout;
}

/**
 * The floor plan a visitor walks. Every picture's `relativePath` is replaced with its
 * picture id (as text), so no file or folder name reaches the browser; the public image
 * routes take that id and look the path up server-side.
 */
export function getSharedExhibitionPlan(
  repo: ExhibitionRepository,
  exhibition: Exhibition,
  libraryPictures: readonly DashboardTextureItem[],
): SharedExhibitionPlan | undefined {
  const token = exhibition.sharing.token;
  if (token === null) return undefined;
  const plan = getExhibitionPlan(repo, exhibition.id, libraryPictures, (picture) => sharedTextureUrl(token, picture));
  if (plan === undefined) return undefined;
  const layout: ExhibitionLayout = {
    ...plan.layout,
    rooms: plan.layout.rooms.map((room) => ({
      ...room,
      layout: {
        ...room.layout,
        placements: room.layout.placements.map((placement) => ({
          ...placement,
          relativePath: String(placement.pictureId),
        })),
      },
    })),
  };
  return { name: plan.exhibition.name, description: plan.exhibition.description, layout };
}

/**
 * The archive path of one picture, if it hangs in THIS exhibition; otherwise
 * `undefined`. The only way a public route turns a request into a file read.
 */
export function sharedPicturePath(
  repo: ExhibitionRepository,
  exhibition: Exhibition,
  rawPictureId: unknown,
): string | undefined {
  const pictureId = exhibitionIdSchema.safeParse(rawPictureId);
  if (!pictureId.success) return undefined;
  const picture = repo.getPicture(pictureId.data);
  if (picture === undefined) return undefined;
  const room = repo.getRoom(picture.roomId);
  return room?.exhibitionId === exhibition.id ? picture.relativePath : undefined;
}

/** Whether a texture library picture dresses a room of THIS exhibition. */
export function isSharedTexture(repo: ExhibitionRepository, exhibition: Exhibition, rawTextureId: unknown): boolean {
  const textureId = exhibitionIdSchema.safeParse(rawTextureId);
  if (!textureId.success) return false;
  return repo
    .listRooms(exhibition.id)
    .some((room) => room.settings.carpetTextureId === textureId.data || room.settings.wallTextureId === textureId.data);
}
