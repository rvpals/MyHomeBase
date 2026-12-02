import { describe, expect, it } from "vitest";
import type { Module } from "@/lib/modules";
import { hashPassword } from "@/lib/shared/password";
import type { NewUserRecord, UserRepository } from "./ports";
import type { User, UserAvatar, UserCredentials, UserRole } from "./types";
import {
  DuplicateGoogleEmailError,
  DuplicateUsernameError,
  InvalidAdminSecretError,
  PublicSignupDisabledError,
  SelfLockoutError,
  clearUserAvatar,
  createUser,
  createUserFromGoogle,
  registerUser,
  deleteUser,
  getAccessibleModules,
  getUserAvatar,
  getUserByGoogleEmail,
  getUserById,
  isAdmin,
  setUserAvatar,
  setUserDisabled,
  setUserGoogleEmail,
  setUserModuleAccess,
  setUserPassword,
  setUserRole,
  userHasAnyModuleAccess,
  userHasModuleAccess,
  verifyCredentials,
} from "./user";
import {
  parseAdminOnlySignupOverride,
  resolveAllowPublicSignup,
  resolveSignupMode,
} from "./signup-settings";

/** Signup switched on, as every pre-0190 `registerUser` test assumed. */
const OPEN = { signupMode: "open" } as const;

class FakeUserRepository implements UserRepository {
  private users: (User & { passwordHash: string })[] = [];
  private accessByUserId = new Map<number, Set<number>>();
  private avatarsByUserId = new Map<number, UserAvatar>();
  private nextId = 1;

  seed(user: Omit<User, "id" | "createdAt" | "updatedAt">, passwordHash: string): User {
    const created: User & { passwordHash: string } = {
      ...user,
      id: this.nextId++,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      passwordHash,
    };
    this.users.push(created);
    return created;
  }

  listUsers(): User[] {
    return this.users.map(({ passwordHash: _unused, ...user }) => user);
  }

  getUserById(id: number): User | undefined {
    const found = this.users.find((user) => user.id === id);
    if (!found) return undefined;
    const { passwordHash: _unused, ...user } = found;
    return user;
  }

  getUserByUsername(username: string): User | undefined {
    const found = this.users.find((user) => user.username === username);
    if (!found) return undefined;
    const { passwordHash: _unused, ...user } = found;
    return user;
  }

  getUserByGoogleEmail(googleEmail: string): User | undefined {
    const found = this.users.find((user) => user.googleEmail === googleEmail);
    if (!found) return undefined;
    const { passwordHash: _unused, ...user } = found;
    return user;
  }

  existsByUsername(username: string): boolean {
    return this.users.some((user) => user.username === username);
  }

  findCredentialsByUsername(username: string): UserCredentials | undefined {
    const found = this.users.find((user) => user.username === username);
    if (!found) return undefined;
    return {
      id: found.id,
      username: found.username,
      passwordHash: found.passwordHash,
      role: found.role,
      isDisabled: found.isDisabled,
    };
  }

  createUser(record: NewUserRecord): User {
    return this.seed(
      {
        username: record.username,
        fullName: record.fullName,
        description: record.description,
        role: record.role,
        isDisabled: false,
      },
      record.passwordHash,
    );
  }

  setPasswordHash(id: number, passwordHash: string): void {
    const found = this.users.find((user) => user.id === id);
    if (found) found.passwordHash = passwordHash;
  }

  setRole(id: number, role: UserRole): void {
    const found = this.users.find((user) => user.id === id);
    if (found) found.role = role;
  }

  setDisabled(id: number, isDisabled: boolean): void {
    const found = this.users.find((user) => user.id === id);
    if (found) found.isDisabled = isDisabled;
  }

  setGoogleEmail(id: number, googleEmail: string | undefined): void {
    if (googleEmail && this.users.some((user) => user.id !== id && user.googleEmail === googleEmail)) {
      throw new DuplicateGoogleEmailError(googleEmail);
    }
    const found = this.users.find((user) => user.id === id);
    if (found) found.googleEmail = googleEmail;
  }

  deleteUser(id: number): void {
    this.users = this.users.filter((user) => user.id !== id);
    this.accessByUserId.delete(id);
  }

  getAccessibleModuleIds(userId: number): number[] {
    return Array.from(this.accessByUserId.get(userId) ?? []);
  }

  setAccessibleModuleIds(userId: number, moduleIds: number[]): void {
    this.accessByUserId.set(userId, new Set(moduleIds));
  }

  getAvatar(userId: number): UserAvatar | undefined {
    return this.avatarsByUserId.get(userId);
  }

  setAvatar(userId: number, avatar: UserAvatar | undefined): void {
    if (avatar) this.avatarsByUserId.set(userId, avatar);
    else this.avatarsByUserId.delete(userId);
  }

  setLastLoginAt(id: number, timestamp: string): void {
    const user = this.users.find((candidate) => candidate.id === id);
    if (user) user.lastLoginAt = timestamp;
  }
}

function makeModule(id: number, slug: string): Module {
  return {
    id,
    slug,
    shortName: slug,
    longName: slug,
    sequence: id,
    isVisible: true,
    icon: "home",
    hasCarouselImage: false,
    hasCustomIcon: false,
  };
}

describe("getUserById", () => {
  it("returns the user with that id", () => {
    const repo = new FakeUserRepository();
    const created = createUser(
      { username: "alice", fullName: "Alice Admin", password: "supersecret", role: "admin" },
      repo,
    );

    const found = getUserById(created.id, repo);
    expect(found?.username).toBe("alice");
  });

  it("returns undefined for an id that does not exist", () => {
    const repo = new FakeUserRepository();
    createUser({ username: "alice", fullName: "Alice", password: "supersecret", role: "user" }, repo);

    // The failure path the admin preferences screen depends on: a stale or hand-typed
    // id must read as "no such user" rather than throwing or resolving to somebody else.
    expect(getUserById(999, repo)).toBeUndefined();
  });

  it("does not leak the password hash", () => {
    const repo = new FakeUserRepository();
    const created = createUser(
      { username: "alice", fullName: "Alice", password: "supersecret", role: "user" },
      repo,
    );

    expect(getUserById(created.id, repo)).not.toHaveProperty("passwordHash");
  });
});

describe("createUser", () => {
  it("creates a user with a hashed password", () => {
    const repo = new FakeUserRepository();
    const user = createUser(
      { username: "alice", fullName: "Alice Admin", password: "supersecret", role: "admin" },
      repo,
    );
    expect(user.username).toBe("alice");
    expect(repo.findCredentialsByUsername("alice")?.passwordHash).not.toBe("supersecret");
  });

  it("rejects a duplicate username", () => {
    const repo = new FakeUserRepository();
    createUser({ username: "alice", fullName: "Alice", password: "supersecret", role: "user" }, repo);
    expect(() =>
      createUser({ username: "alice", fullName: "Alice 2", password: "supersecret", role: "user" }, repo),
    ).toThrow(DuplicateUsernameError);
  });
});

describe("registerUser", () => {
  it("creates a plain user with no admin secret", () => {
    const repo = new FakeUserRepository();
    const user = registerUser(
      { username: "carol", fullName: "Carol", password: "supersecret" },
      repo,
      { ...OPEN, adminSignupSecret: "the-secret" },
    );
    expect(user.role).toBe("user");
    expect(repo.getAccessibleModuleIds(user.id)).toEqual([]);
  });

  it("creates an admin when the admin secret key matches", () => {
    const repo = new FakeUserRepository();
    const user = registerUser(
      { username: "dave", fullName: "Dave", password: "supersecret", adminSecretKey: "the-secret" },
      repo,
      { ...OPEN, adminSignupSecret: "the-secret" },
    );
    expect(user.role).toBe("admin");
  });

  it("rejects a wrong admin secret key instead of downgrading to a user", () => {
    const repo = new FakeUserRepository();
    expect(() =>
      registerUser(
        { username: "eve", fullName: "Eve", password: "supersecret", adminSecretKey: "wrong" },
        repo,
        { ...OPEN, adminSignupSecret: "the-secret" },
      ),
    ).toThrow(InvalidAdminSecretError);
    expect(repo.getUserByUsername("eve")).toBeUndefined();
  });

  it("rejects any admin secret key when none is configured", () => {
    const repo = new FakeUserRepository();
    expect(() =>
      registerUser(
        { username: "frank", fullName: "Frank", password: "supersecret", adminSecretKey: "anything" },
        repo,
        OPEN,
      ),
    ).toThrow(InvalidAdminSecretError);
  });

  it("rejects a duplicate username", () => {
    const repo = new FakeUserRepository();
    registerUser({ username: "grace", fullName: "Grace", password: "supersecret" }, repo, OPEN);
    expect(() =>
      registerUser({ username: "grace", fullName: "Grace 2", password: "supersecret" }, repo, OPEN),
    ).toThrow(DuplicateUsernameError);
  });

  it("rejects a password shorter than 8 characters", () => {
    const repo = new FakeUserRepository();
    expect(() =>
      registerUser({ username: "heidi", fullName: "Heidi", password: "short" }, repo, OPEN),
    ).toThrow();
  });

  it("refuses every signup when signup is closed, creating nothing", () => {
    const repo = new FakeUserRepository();
    expect(() =>
      registerUser({ username: "ivan", fullName: "Ivan", password: "supersecret" }, repo, {
        signupMode: "closed",
      }),
    ).toThrow(PublicSignupDisabledError);
    expect(repo.getUserByUsername("ivan")).toBeUndefined();
  });

  it("closes the admin-secret path too when signup is closed, even with the right secret", () => {
    const repo = new FakeUserRepository();
    expect(() =>
      registerUser(
        { username: "judy", fullName: "Judy", password: "supersecret", adminSecretKey: "the-secret" },
        repo,
        { signupMode: "closed", adminSignupSecret: "the-secret" },
      ),
    ).toThrow(PublicSignupDisabledError);
    expect(repo.getUserByUsername("judy")).toBeUndefined();
  });

  it("checks a closed mode before validating input, so a closed form reveals nothing", () => {
    const repo = new FakeUserRepository();
    // A blank username would fail the schema — but the closed mode must answer first.
    expect(() =>
      registerUser({ username: "", fullName: "", password: "" }, repo, { signupMode: "closed" }),
    ).toThrow(PublicSignupDisabledError);
  });

  it("admin_only creates an admin when the secret matches", () => {
    const repo = new FakeUserRepository();
    const user = registerUser(
      { username: "kate", fullName: "Kate", password: "supersecret", adminSecretKey: "the-secret" },
      repo,
      { signupMode: "admin_only", adminSignupSecret: "the-secret" },
    );
    expect(user.role).toBe("admin");
  });

  it("admin_only refuses a plain signup with no secret, creating nothing", () => {
    const repo = new FakeUserRepository();
    expect(() =>
      registerUser({ username: "leo", fullName: "Leo", password: "supersecret" }, repo, {
        signupMode: "admin_only",
        adminSignupSecret: "the-secret",
      }),
    ).toThrow(PublicSignupDisabledError);
    expect(repo.getUserByUsername("leo")).toBeUndefined();
  });

  it("admin_only still rejects a wrong secret", () => {
    const repo = new FakeUserRepository();
    expect(() =>
      registerUser(
        { username: "mia", fullName: "Mia", password: "supersecret", adminSecretKey: "wrong" },
        repo,
        { signupMode: "admin_only", adminSignupSecret: "the-secret" },
      ),
    ).toThrow(InvalidAdminSecretError);
    expect(repo.getUserByUsername("mia")).toBeUndefined();
  });

  it("admin_only rejects any secret when ADMIN_SIGNUP_SECRET is not configured", () => {
    const repo = new FakeUserRepository();
    expect(() =>
      registerUser(
        { username: "ned", fullName: "Ned", password: "supersecret", adminSecretKey: "anything" },
        repo,
        { signupMode: "admin_only" },
      ),
    ).toThrow(InvalidAdminSecretError);
  });
});

describe("resolveSignupMode / parseAdminOnlySignupOverride", () => {
  const on = [{ key: "allow_public_signup", value: "true" }];
  const off = [{ key: "allow_public_signup", value: "false" }];

  it("is open whenever the setting is on, override or not", () => {
    expect(resolveSignupMode(on, false)).toBe("open");
    expect(resolveSignupMode(on, true)).toBe("open");
  });

  it("is admin_only when the setting is off and the override is on", () => {
    expect(resolveSignupMode(off, true)).toBe("admin_only");
    expect(resolveSignupMode([], true)).toBe("admin_only");
  });

  it("is closed when both are off", () => {
    expect(resolveSignupMode(off, false)).toBe("closed");
  });

  it("reads the override as on only for `true`, any case", () => {
    expect(parseAdminOnlySignupOverride("TRUE")).toBe(true);
    expect(parseAdminOnlySignupOverride(" true ")).toBe(true);
    for (const raw of [undefined, "", "false", "1", "yes"]) {
      expect(parseAdminOnlySignupOverride(raw)).toBe(false);
    }
  });
});

describe("resolveAllowPublicSignup", () => {
  const row = (value: string) => [{ key: "allow_public_signup", value }];

  it("is off when the row is missing", () => {
    expect(resolveAllowPublicSignup([])).toBe(false);
  });

  it("is on only for `true`, in any case and with surrounding space", () => {
    expect(resolveAllowPublicSignup(row("true"))).toBe(true);
    expect(resolveAllowPublicSignup(row("  TRUE "))).toBe(true);
  });

  it("fails closed on `false`, a blank, `1` or garbage", () => {
    for (const value of ["false", "", "1", "yes", "ture"]) {
      expect(resolveAllowPublicSignup(row(value))).toBe(false);
    }
  });
});

describe("verifyCredentials", () => {
  it("returns the user when the password matches", () => {
    const repo = new FakeUserRepository();
    repo.seed(
      { username: "bob", fullName: "Bob", role: "user", isDisabled: false },
      hashPassword("correct-password"),
    );
    const result = verifyCredentials({ username: "bob", password: "correct-password" }, repo);
    expect(result?.username).toBe("bob");
  });

  it("returns undefined for a wrong password", () => {
    const repo = new FakeUserRepository();
    repo.seed(
      { username: "bob", fullName: "Bob", role: "user", isDisabled: false },
      hashPassword("correct-password"),
    );
    expect(verifyCredentials({ username: "bob", password: "wrong" }, repo)).toBeUndefined();
  });

  it("returns undefined for a disabled account even with the correct password", () => {
    const repo = new FakeUserRepository();
    repo.seed(
      { username: "bob", fullName: "Bob", role: "user", isDisabled: true },
      hashPassword("correct-password"),
    );
    expect(verifyCredentials({ username: "bob", password: "correct-password" }, repo)).toBeUndefined();
  });
});

describe("self-lockout guards", () => {
  it("prevents an admin from demoting themselves", () => {
    const repo = new FakeUserRepository();
    const admin = repo.seed(
      { username: "admin", fullName: "Admin", role: "admin", isDisabled: false },
      hashPassword("x"),
    );
    expect(() => setUserRole(admin.id, admin.id, "user", repo)).toThrow(SelfLockoutError);
  });

  it("prevents an admin from disabling themselves", () => {
    const repo = new FakeUserRepository();
    const admin = repo.seed(
      { username: "admin", fullName: "Admin", role: "admin", isDisabled: false },
      hashPassword("x"),
    );
    expect(() => setUserDisabled(admin.id, admin.id, true, repo)).toThrow(SelfLockoutError);
  });

  it("prevents an admin from deleting themselves", () => {
    const repo = new FakeUserRepository();
    const admin = repo.seed(
      { username: "admin", fullName: "Admin", role: "admin", isDisabled: false },
      hashPassword("x"),
    );
    expect(() => deleteUser(admin.id, admin.id, repo)).toThrow(SelfLockoutError);
  });

  it("allows an admin to change their own password", () => {
    const repo = new FakeUserRepository();
    const admin = repo.seed(
      { username: "admin", fullName: "Admin", role: "admin", isDisabled: false },
      hashPassword("x"),
    );
    expect(() => setUserPassword(admin.id, { password: "new-password" }, repo)).not.toThrow();
  });
});

describe("getAccessibleModules / userHasModuleAccess", () => {
  const modules = [makeModule(1, "real-estate"), makeModule(2, "investments")];

  it("gives an admin every module, granted or not", () => {
    const repo = new FakeUserRepository();
    const admin = repo.seed(
      { username: "admin", fullName: "Admin", role: "admin", isDisabled: false },
      hashPassword("x"),
    );
    expect(isAdmin(admin)).toBe(true);
    expect(getAccessibleModules(admin, modules, repo)).toHaveLength(2);
    expect(userHasModuleAccess(admin, 999, repo)).toBe(true);
  });

  it("gives a regular user only their granted modules", () => {
    const repo = new FakeUserRepository();
    const user = repo.seed(
      { username: "bob", fullName: "Bob", role: "user", isDisabled: false },
      hashPassword("x"),
    );
    expect(getAccessibleModules(user, modules, repo)).toHaveLength(0);

    setUserModuleAccess(user.id, [1], repo);
    const accessible = getAccessibleModules(user, modules, repo);
    expect(accessible.map((module) => module.slug)).toEqual(["real-estate"]);
    expect(userHasModuleAccess(user, 1, repo)).toBe(true);
    expect(userHasModuleAccess(user, 2, repo)).toBe(false);
  });
});

describe("userHasAnyModuleAccess", () => {
  it("passes a user holding any one of the modules", () => {
    const repo = new FakeUserRepository();
    const user = repo.seed(
      { username: "gail", fullName: "Gail", role: "user", isDisabled: false },
      hashPassword("x"),
    );
    setUserModuleAccess(user.id, [2], repo);
    expect(userHasAnyModuleAccess(user, [1, 2], repo)).toBe(true);
  });

  it("refuses a user holding none of them, including a zero-grant account", () => {
    const repo = new FakeUserRepository();
    const user = repo.seed(
      { username: "hank", fullName: "Hank", role: "user", isDisabled: false },
      hashPassword("x"),
    );
    expect(userHasAnyModuleAccess(user, [1, 2], repo)).toBe(false);
    setUserModuleAccess(user.id, [3], repo);
    expect(userHasAnyModuleAccess(user, [1, 2], repo)).toBe(false);
  });

  it("refuses a non-admin when no module is named", () => {
    const repo = new FakeUserRepository();
    const user = repo.seed(
      { username: "iris", fullName: "Iris", role: "user", isDisabled: false },
      hashPassword("x"),
    );
    setUserModuleAccess(user.id, [1], repo);
    expect(userHasAnyModuleAccess(user, [], repo)).toBe(false);
  });

  it("passes an admin with no grants at all", () => {
    const repo = new FakeUserRepository();
    const admin = repo.seed(
      { username: "root", fullName: "Root", role: "admin", isDisabled: false },
      hashPassword("x"),
    );
    expect(userHasAnyModuleAccess(admin, [1], repo)).toBe(true);
  });
});

describe("setUserGoogleEmail / getUserByGoogleEmail", () => {
  it("links a Google email that can then be looked up", () => {
    const repo = new FakeUserRepository();
    const user = repo.seed(
      { username: "bob", fullName: "Bob", role: "user", isDisabled: false },
      hashPassword("x"),
    );
    setUserGoogleEmail(user.id, { googleEmail: "bob@example.com" }, repo);
    expect(getUserByGoogleEmail("bob@example.com", repo)?.id).toBe(user.id);
  });

  it("rejects linking the same Google email to a second user", () => {
    const repo = new FakeUserRepository();
    const bob = repo.seed(
      { username: "bob", fullName: "Bob", role: "user", isDisabled: false },
      hashPassword("x"),
    );
    const alice = repo.seed(
      { username: "alice", fullName: "Alice", role: "user", isDisabled: false },
      hashPassword("x"),
    );
    setUserGoogleEmail(bob.id, { googleEmail: "shared@example.com" }, repo);
    expect(() =>
      setUserGoogleEmail(alice.id, { googleEmail: "shared@example.com" }, repo),
    ).toThrow(DuplicateGoogleEmailError);
  });

  it("unlinks a Google email when given undefined", () => {
    const repo = new FakeUserRepository();
    const user = repo.seed(
      { username: "bob", fullName: "Bob", role: "user", isDisabled: false },
      hashPassword("x"),
    );
    setUserGoogleEmail(user.id, { googleEmail: "bob@example.com" }, repo);
    setUserGoogleEmail(user.id, {}, repo);
    expect(getUserByGoogleEmail("bob@example.com", repo)).toBeUndefined();
  });
});

describe("createUserFromGoogle", () => {
  it("creates a user-role account already linked to the given Google email", () => {
    const repo = new FakeUserRepository();
    const user = createUserFromGoogle({ googleEmail: "new@example.com", fullName: "New Person" }, repo);

    expect(user.role).toBe("user");
    expect(user.isDisabled).toBe(false);
    expect(user.fullName).toBe("New Person");
    expect(user.googleEmail).toBe("new@example.com");
    expect(getUserByGoogleEmail("new@example.com", repo)?.id).toBe(user.id);
  });

  it("falls back to the email as the full name when Google doesn't return one", () => {
    const repo = new FakeUserRepository();
    const user = createUserFromGoogle({ googleEmail: "new@example.com" }, repo);
    expect(user.fullName).toBe("new@example.com");
  });

  it("gives the new account a password nobody knows, so password login stays a no-op until an admin sets one", () => {
    const repo = new FakeUserRepository();
    const user = createUserFromGoogle({ googleEmail: "new@example.com" }, repo);
    expect(repo.findCredentialsByUsername(user.username)?.passwordHash).toBeTruthy();
  });
});

describe("setUserAvatar / getUserAvatar / clearUserAvatar", () => {
  it("round-trips an avatar's bytes and mime type", () => {
    const repo = new FakeUserRepository();
    const user = repo.seed(
      { username: "bob", fullName: "Bob", role: "user", isDisabled: false },
      hashPassword("x"),
    );
    setUserAvatar(user.id, { data: Buffer.from([1, 2, 3]), mimeType: "image/png" }, repo);

    const avatar = getUserAvatar(user.id, repo);
    expect(avatar?.mimeType).toBe("image/png");
    expect(avatar?.data).toEqual(Buffer.from([1, 2, 3]));
  });

  it("rejects a disallowed mime type", () => {
    const repo = new FakeUserRepository();
    const user = repo.seed(
      { username: "bob", fullName: "Bob", role: "user", isDisabled: false },
      hashPassword("x"),
    );
    expect(() =>
      setUserAvatar(user.id, { data: Buffer.from([1]), mimeType: "image/svg+xml" }, repo),
    ).toThrow();
  });

  it("rejects an oversized image", () => {
    const repo = new FakeUserRepository();
    const user = repo.seed(
      { username: "bob", fullName: "Bob", role: "user", isDisabled: false },
      hashPassword("x"),
    );
    const tooLarge = Buffer.alloc(2 * 1024 * 1024 + 1);
    expect(() => setUserAvatar(user.id, { data: tooLarge, mimeType: "image/png" }, repo)).toThrow();
  });

  it("clears an avatar", () => {
    const repo = new FakeUserRepository();
    const user = repo.seed(
      { username: "bob", fullName: "Bob", role: "user", isDisabled: false },
      hashPassword("x"),
    );
    setUserAvatar(user.id, { data: Buffer.from([1, 2, 3]), mimeType: "image/png" }, repo);
    clearUserAvatar(user.id, repo);
    expect(getUserAvatar(user.id, repo)).toBeUndefined();
  });
});
