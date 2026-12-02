import { randomBytes } from "node:crypto";
import type { Module } from "@/lib/modules";
import { toSqliteTimestampUtc } from "@/lib/shared/date";
import { hashPassword, verifyPassword } from "@/lib/shared/password";
import { secureCompare } from "@/lib/shared/secret";
import type { NewUserRecord, UserRepository } from "./ports";
import type { SignupMode } from "./signup-settings";
import {
  createUserSchema,
  moduleAccessSchema,
  registerUserSchema,
  setAvatarSchema,
  setGoogleEmailSchema,
  setPasswordSchema,
  type CreateUserInput,
  type RegisterUserInput,
} from "./schema";
import type { User, UserAvatar, UserRole } from "./types";

export class DuplicateUsernameError extends Error {
  constructor(username: string) {
    super(`Username "${username}" is already taken.`);
  }
}

export class DuplicateGoogleEmailError extends Error {
  constructor(googleEmail: string) {
    super(`Google account "${googleEmail}" is already linked to another user.`);
  }
}

export class SelfLockoutError extends Error {
  constructor(action: string) {
    super(`You can't ${action} your own account.`);
  }
}

export class InvalidAdminSecretError extends Error {
  constructor() {
    super("Invalid admin secret key.");
  }
}

/** Public signup is switched off (`allow_public_signup`, see `./signup-settings.ts`). */
export class PublicSignupDisabledError extends Error {
  constructor() {
    super("Sign-up is closed.");
  }
}

export function listUsers(repo: UserRepository): User[] {
  return repo.listUsers();
}

/**
 * One user by id, or `undefined` if no such account exists.
 *
 * `undefined` rather than a throw, because every caller has to distinguish "no such
 * user" from a failure anyway: the admin preferences screen turns it into a 404, and
 * the actions behind that screen turn it into a refusal. A throw would make both of
 * those catch-and-rethrow.
 *
 * The port has had `getUserById` all along — `getCurrentUser` uses it to resolve a
 * session. This exposes it as a use-case so an admin screen can look up the account
 * it is editing without reaching past `index.ts` into the repository.
 */
export function getUserById(userId: number, repo: UserRepository): User | undefined {
  return repo.getUserById(userId);
}

export function createUser(input: CreateUserInput, repo: UserRepository): User {
  const parsed = createUserSchema.parse(input);
  if (repo.existsByUsername(parsed.username)) {
    throw new DuplicateUsernameError(parsed.username);
  }

  const record: NewUserRecord = {
    username: parsed.username,
    fullName: parsed.fullName,
    description: parsed.description,
    passwordHash: hashPassword(parsed.password),
    role: parsed.role,
  };
  return repo.createUser(record);
}

/**
 * Public self-signup. Always creates a `user`-role account with zero module
 * access (an admin grants modules later) — mirroring the Google auto-create
 * policy — UNLESS the caller supplies an `adminSecretKey` that matches the
 * configured `adminSignupSecret`, in which case the account is created as an
 * admin.
 *
 * A supplied key that doesn't match (or a key supplied when no secret is
 * configured at all) is a hard failure, not a silent downgrade: the visitor
 * asked for admin, so we don't quietly hand them a lesser account.
 *
 * `signupMode` (see `./signup-settings.ts`) gates everything:
 *
 * - `closed` is checked FIRST — before the input is parsed or the secret is
 *   compared — and closes the admin-secret path too, so a closed form can neither
 *   create an account nor be used to probe the secret.
 * - `admin_only` (the `.env` recovery override) accepts only a signup that carries
 *   an admin secret key; a plain one is refused as closed. The key must still match.
 * - `open` behaves as signup always did.
 *
 * It is a required field so a caller cannot open signup by forgetting it.
 */
export function registerUser(
  input: RegisterUserInput,
  repo: UserRepository,
  options: { signupMode: SignupMode; adminSignupSecret?: string },
): User {
  if (options.signupMode === "closed") throw new PublicSignupDisabledError();
  const { adminSignupSecret } = options;

  const parsed = registerUserSchema.parse(input);
  if (options.signupMode === "admin_only" && parsed.adminSecretKey === undefined) {
    throw new PublicSignupDisabledError();
  }

  let role: UserRole = "user";
  if (parsed.adminSecretKey !== undefined) {
    if (!adminSignupSecret || !secureCompare(parsed.adminSecretKey, adminSignupSecret)) {
      throw new InvalidAdminSecretError();
    }
    role = "admin";
  }

  return createUser(
    {
      username: parsed.username,
      fullName: parsed.fullName,
      password: parsed.password,
      role,
    },
    repo,
  );
}

/** Why a credential check failed. Never shown to the visitor — see `verifyCredentialsDetailed`. */
export type CredentialFailureReason = "unknown_user" | "bad_password" | "account_disabled";

export type CredentialCheck =
  | { ok: true; user: User }
  | { ok: false; reason: CredentialFailureReason; userId?: number };

/**
 * Verifies a login attempt and reports *why* it failed.
 *
 * The reason exists for the audit trail, not for the response: an operator reading
 * the log needs to tell a typo from a systematic guess against a real account, while
 * the browser must still learn nothing about which usernames exist. Callers are
 * therefore obliged to keep the reason server-side — `login` records it and returns
 * the same blind result it always did.
 *
 * `userId` is set on the failures where the account *was* found (wrong password, or
 * disabled), which is what makes "repeated attempts against this account" answerable.
 */
export function verifyCredentialsDetailed(
  input: { username: string; password: string },
  repo: UserRepository,
): CredentialCheck {
  const credentials = repo.findCredentialsByUsername(input.username);
  if (!credentials) return { ok: false, reason: "unknown_user" };
  if (credentials.isDisabled) {
    return { ok: false, reason: "account_disabled", userId: credentials.id };
  }
  if (!verifyPassword(input.password, credentials.passwordHash)) {
    return { ok: false, reason: "bad_password", userId: credentials.id };
  }

  const user = repo.getUserById(credentials.id);
  // The hash matched but the row vanished between the two reads. Treated as an
  // unknown user rather than crashing a login.
  if (!user) return { ok: false, reason: "unknown_user" };

  return { ok: true, user };
}

/**
 * Verifies a login attempt. Returns the public `User` only if the password
 * matches and the account isn't disabled — this is the only place outside
 * the repository that touches a password hash.
 *
 * The deliberately blind shape: any failure is one `undefined`. Kept as the default
 * so a caller that doesn't need to log can't leak a reason by accident.
 */
export function verifyCredentials(
  input: { username: string; password: string },
  repo: UserRepository,
): User | undefined {
  const check = verifyCredentialsDetailed(input, repo);
  return check.ok ? check.user : undefined;
}

/** Stamps the last successful sign-in. Denormalised onto the user — see migrations/0045. */
export function recordUserLogin(userId: number, repo: UserRepository, now: Date = new Date()): void {
  repo.setLastLoginAt(userId, toSqliteTimestampUtc(now));
}

export function setUserPassword(
  targetUserId: number,
  input: { password: string },
  repo: UserRepository,
): void {
  const parsed = setPasswordSchema.parse(input);
  repo.setPasswordHash(targetUserId, hashPassword(parsed.password));
}

export function setUserRole(
  actingUserId: number,
  targetUserId: number,
  role: UserRole,
  repo: UserRepository,
): void {
  if (actingUserId === targetUserId && role !== "admin") {
    throw new SelfLockoutError("demote");
  }
  repo.setRole(targetUserId, role);
}

export function setUserDisabled(
  actingUserId: number,
  targetUserId: number,
  isDisabled: boolean,
  repo: UserRepository,
): void {
  if (actingUserId === targetUserId && isDisabled) {
    throw new SelfLockoutError("disable");
  }
  repo.setDisabled(targetUserId, isDisabled);
}

export function deleteUser(actingUserId: number, targetUserId: number, repo: UserRepository): void {
  if (actingUserId === targetUserId) {
    throw new SelfLockoutError("delete");
  }
  repo.deleteUser(targetUserId);
}

export function getUserByGoogleEmail(googleEmail: string, repo: UserRepository): User | undefined {
  return repo.getUserByGoogleEmail(googleEmail);
}

/**
 * Auto-creates a `user`-role account for a first-time Google sign-in with no
 * existing link, per the "allow any Google account" policy. The account gets
 * a random, never-revealed password (password login stays possible but
 * unusable until an admin sets a real one) and zero module access until an
 * admin grants some.
 */
export function createUserFromGoogle(
  input: { googleEmail: string; fullName?: string },
  repo: UserRepository,
): User {
  const user = createUser(
    {
      username: input.googleEmail,
      fullName: input.fullName?.trim() || input.googleEmail,
      description: "Created automatically via Google sign-in.",
      password: randomBytes(32).toString("hex"),
      role: "user",
    },
    repo,
  );
  repo.setGoogleEmail(user.id, input.googleEmail);
  return { ...user, googleEmail: input.googleEmail };
}

/** Links (or, with `googleEmail: undefined`, unlinks) a Google account for sign-in. */
export function setUserGoogleEmail(
  userId: number,
  input: { googleEmail?: string },
  repo: UserRepository,
): void {
  const parsed = setGoogleEmailSchema.parse(input);
  repo.setGoogleEmail(userId, parsed.googleEmail);
}

export function isAdmin(user: User): boolean {
  return user.role === "admin";
}

/**
 * Admins get every module unchanged (including ones added after the admin
 * account was created — this is a role check, not a stored list). Regular
 * users get only the modules explicitly granted to them.
 */
export function getAccessibleModules(user: User, allModules: Module[], repo: UserRepository): Module[] {
  if (isAdmin(user)) return allModules;

  const accessibleIds = new Set(repo.getAccessibleModuleIds(user.id));
  return allModules.filter((module) => accessibleIds.has(module.id));
}

export function userHasModuleAccess(user: User, moduleId: number, repo: UserRepository): boolean {
  if (isAdmin(user)) return true;
  return repo.getAccessibleModuleIds(user.id).includes(moduleId);
}

/**
 * Whether the user holds AT LEAST ONE of the given modules. Admins always pass.
 *
 * For a resource two modules share — the photo archive is served to both the Journal
 * and the Picture Gallery, so a reader holding either must get the bytes. An empty
 * list is `false` for a non-admin: "no module named" must never mean "anyone".
 */
export function userHasAnyModuleAccess(
  user: User,
  moduleIds: number[],
  repo: UserRepository,
): boolean {
  if (isAdmin(user)) return true;
  const granted = new Set(repo.getAccessibleModuleIds(user.id));
  return moduleIds.some((moduleId) => granted.has(moduleId));
}

/** The raw grant list for a user, independent of the admin-bypass rule — used to edit grants in the admin UI. */
export function getUserModuleAccess(userId: number, repo: UserRepository): number[] {
  return repo.getAccessibleModuleIds(userId);
}

export function setUserModuleAccess(userId: number, moduleIds: number[], repo: UserRepository): void {
  const parsed = moduleAccessSchema.parse({ moduleIds });
  repo.setAccessibleModuleIds(userId, parsed.moduleIds);
}

/** Used only by the avatar-serving route — never by anything that renders a user list. */
export function getUserAvatar(userId: number, repo: UserRepository): UserAvatar | undefined {
  return repo.getAvatar(userId);
}

export function setUserAvatar(userId: number, input: UserAvatar, repo: UserRepository): void {
  const parsed = setAvatarSchema.parse(input);
  repo.setAvatar(userId, parsed);
}

export function clearUserAvatar(userId: number, repo: UserRepository): void {
  repo.setAvatar(userId, undefined);
}
