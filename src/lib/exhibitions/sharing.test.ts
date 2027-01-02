// Sharing an exhibition (migrations/0229), against the real repository on an in-memory
// SQLite, so the unique token index and the column defaults are covered with the rules.
import path from "node:path";
import { readFileSync } from "node:fs";
import Database from "better-sqlite3";
import { beforeEach, describe, expect, it } from "vitest";
import type { DashboardTextureItem } from "@/lib/dashboard-texture";
import { addPicturesToRoom, createExhibition, updateRoomSettings } from "./exhibitions";
import { SqliteExhibitionRepository } from "./repository";
import {
  canEnterSharedExhibition,
  describeSharing,
  generateSharePassword,
  generateShareToken,
  getSharedExhibitionPlan,
  isSharedTexture,
  LINK_GONE,
  regenerateShareLink,
  resolveSharedExhibition,
  shareAccessProof,
  ShareAttemptLimiter,
  shareCookieName,
  sharedPicturePath,
  TOO_MANY_TRIES,
  unlockSharedExhibition,
  updateExhibitionSharing,
  WRONG_PASSWORD,
  type ShareGenerators,
} from "./sharing";

const MIGRATIONS = [
  "0223_create_exhibitions.sql",
  "0224_add_exhibition_room_settings.sql",
  "0226_add_exhibition_library_textures.sql",
  "0229_add_exhibition_sharing.sql",
];

const TOKEN_A = "A".repeat(43);
const TOKEN_B = "B".repeat(43);

/** Generators that hand out fixed values in order, so tests can name them. */
function fixedGenerators(tokens: string[] = [TOKEN_A, TOKEN_B], passwords: string[] = ["generated1"]): ShareGenerators {
  return { token: () => tokens.shift() ?? "", password: () => passwords.shift() ?? "" };
}

function must<T>(result: { ok: true; value: T } | { ok: false; error: string }): T {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

const LIBRARY: DashboardTextureItem[] = [
  { id: 1, name: "Kilim", kind: "carpet", hasImage: true, opacity: 1, mode: "tile", blur: 0, updatedAt: "2027-01-01 10:00:00" },
];

let repo: SqliteExhibitionRepository;
let exhibitionId: number;
let otherId: number;

beforeEach(() => {
  const db = new Database(":memory:");
  for (const migration of MIGRATIONS) {
    db.exec(readFileSync(path.join(process.cwd(), "migrations", migration), "utf8"));
  }
  repo = new SqliteExhibitionRepository(db);
  exhibitionId = must(createExhibition(repo, { name: "Croatia" })).id;
  otherId = must(createExhibition(repo, { name: "Japan" })).id;
});

const roomOf = (id: number) => repo.listRooms(id)[0].id;

describe("generators", () => {
  it("makes 43-character url-safe tokens, different every time", () => {
    const token = generateShareToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(generateShareToken()).not.toBe(token);
  });

  it("makes 10-character passwords without look-alike characters", () => {
    const password = generateSharePassword();
    expect(password).toHaveLength(10);
    expect(password).not.toMatch(/[01lIoO]/);
  });
});

describe("updateExhibitionSharing", () => {
  it("starts private with no link", () => {
    expect(repo.get(exhibitionId)?.sharing).toEqual({ mode: "private", token: null, password: "" });
  });

  it("gives a link the first time it goes public, and keeps it through private and back", () => {
    const generate = fixedGenerators();
    expect(must(updateExhibitionSharing(repo, { exhibitionId, mode: "public" }, generate)).token).toBe(TOKEN_A);
    expect(must(updateExhibitionSharing(repo, { exhibitionId, mode: "private" }, generate)).token).toBe(TOKEN_A);
    expect(must(updateExhibitionSharing(repo, { exhibitionId, mode: "public" }, generate)).token).toBe(TOKEN_A);
  });

  it("generates a password in password mode when none is typed or stored", () => {
    const sharing = must(updateExhibitionSharing(repo, { exhibitionId, mode: "password" }, fixedGenerators()));
    expect(sharing).toEqual({ mode: "password", token: TOKEN_A, password: "generated1" });
  });

  it("stores a typed password, trimmed, and keeps it when the mode changes", () => {
    must(updateExhibitionSharing(repo, { exhibitionId, mode: "password", password: "  sunflower " }, fixedGenerators()));
    expect(repo.get(exhibitionId)?.sharing.password).toBe("sunflower");
    must(updateExhibitionSharing(repo, { exhibitionId, mode: "public" }, fixedGenerators()));
    const back = must(updateExhibitionSharing(repo, { exhibitionId, mode: "password" }, fixedGenerators()));
    expect(back.password).toBe("sunflower");
  });

  it("refuses a too-short password as a result, writing nothing", () => {
    const result = updateExhibitionSharing(repo, { exhibitionId, mode: "password", password: "abc" }, fixedGenerators());
    expect(result).toEqual({ ok: false, error: "A share password is at least 4 characters." });
    expect(repo.get(exhibitionId)?.sharing.mode).toBe("private");
  });

  it("reports a deleted exhibition, and throws on a malformed mode", () => {
    expect(updateExhibitionSharing(repo, { exhibitionId: 999, mode: "public" })).toEqual({
      ok: false,
      error: "That exhibition no longer exists.",
    });
    expect(() => updateExhibitionSharing(repo, { exhibitionId, mode: "everyone" })).toThrow();
  });
});

describe("regenerateShareLink", () => {
  it("replaces the token, so the old link stops resolving", () => {
    must(updateExhibitionSharing(repo, { exhibitionId, mode: "public" }, fixedGenerators()));
    expect(resolveSharedExhibition(repo, TOKEN_A)?.id).toBe(exhibitionId);
    must(regenerateShareLink(repo, exhibitionId, fixedGenerators([TOKEN_B])));
    expect(resolveSharedExhibition(repo, TOKEN_A)).toBeUndefined();
    expect(resolveSharedExhibition(repo, TOKEN_B)?.id).toBe(exhibitionId);
  });

  it("reports a deleted exhibition", () => {
    expect(regenerateShareLink(repo, 999).ok).toBe(false);
  });
});

describe("describeSharing", () => {
  it("builds the link on the HOME URL", () => {
    expect(describeSharing({ mode: "public", token: TOKEN_A, password: "" }, "https://home.example.com")).toEqual({
      mode: "public",
      password: "",
      path: `/share/exhibition/${TOKEN_A}`,
      url: `https://home.example.com/share/exhibition/${TOKEN_A}`,
    });
  });

  it("has a path but no url while the HOME URL is unset, and neither before first share", () => {
    expect(describeSharing({ mode: "public", token: TOKEN_A, password: "" }, "").url).toBeUndefined();
    expect(describeSharing({ mode: "private", token: null, password: "" }, "https://h.com")).toEqual({
      mode: "private",
      password: "",
    });
  });
});

describe("resolveSharedExhibition", () => {
  it("opens nothing for a private exhibition, even with its old token", () => {
    must(updateExhibitionSharing(repo, { exhibitionId, mode: "public" }, fixedGenerators()));
    must(updateExhibitionSharing(repo, { exhibitionId, mode: "private" }, fixedGenerators()));
    expect(resolveSharedExhibition(repo, TOKEN_A)).toBeUndefined();
  });

  it("opens nothing for a malformed or unknown token", () => {
    expect(resolveSharedExhibition(repo, "short")).toBeUndefined();
    expect(resolveSharedExhibition(repo, undefined)).toBeUndefined();
    expect(resolveSharedExhibition(repo, TOKEN_B)).toBeUndefined();
  });
});

describe("entering a password-protected link", () => {
  beforeEach(() => {
    must(updateExhibitionSharing(repo, { exhibitionId, mode: "password", password: "sunflower" }, fixedGenerators()));
  });

  it("lets a public link in without a cookie", () => {
    must(updateExhibitionSharing(repo, { exhibitionId, mode: "public" }, fixedGenerators()));
    const exhibition = resolveSharedExhibition(repo, TOKEN_A);
    expect(exhibition && canEnterSharedExhibition(exhibition, undefined)).toBe(true);
  });

  it("keeps a visitor out until the right password, then lets the cookie in", () => {
    const limiter = new ShareAttemptLimiter();
    const exhibition = resolveSharedExhibition(repo, TOKEN_A);
    if (exhibition === undefined) throw new Error("link should resolve");
    expect(canEnterSharedExhibition(exhibition, undefined)).toBe(false);
    expect(canEnterSharedExhibition(exhibition, "forged")).toBe(false);

    expect(unlockSharedExhibition(repo, limiter, { token: TOKEN_A, password: "wrong" }, 0)).toEqual({
      ok: false,
      error: WRONG_PASSWORD,
    });
    const unlocked = must(unlockSharedExhibition(repo, limiter, { token: TOKEN_A, password: " sunflower " }, 0));
    expect(unlocked.cookieName).toBe(shareCookieName(TOKEN_A));
    expect(canEnterSharedExhibition(exhibition, unlocked.proof)).toBe(true);
  });

  it("invalidates the cookie when the password changes", () => {
    const before = shareAccessProof(repo.get(exhibitionId)!.sharing);
    must(updateExhibitionSharing(repo, { exhibitionId, mode: "password", password: "daffodil" }));
    const exhibition = resolveSharedExhibition(repo, TOKEN_A)!;
    expect(canEnterSharedExhibition(exhibition, before)).toBe(false);
  });

  it("blocks a link after 10 wrong passwords in a minute, even the right one, then lets it go", () => {
    const limiter = new ShareAttemptLimiter(10, 60_000);
    for (let attempt = 0; attempt < 10; attempt += 1) {
      unlockSharedExhibition(repo, limiter, { token: TOKEN_A, password: "wrong" }, 1_000);
    }
    expect(unlockSharedExhibition(repo, limiter, { token: TOKEN_A, password: "sunflower" }, 2_000)).toEqual({
      ok: false,
      error: TOO_MANY_TRIES,
    });
    expect(unlockSharedExhibition(repo, limiter, { token: TOKEN_A, password: "sunflower" }, 61_001).ok).toBe(true);
  });

  it("refuses an unknown or private link without counting it", () => {
    expect(unlockSharedExhibition(repo, new ShareAttemptLimiter(), { token: TOKEN_B, password: "x" }, 0)).toEqual({
      ok: false,
      error: LINK_GONE,
    });
  });
});

describe("what a visitor can fetch", () => {
  beforeEach(() => {
    must(addPicturesToRoom(repo, { roomId: roomOf(exhibitionId), relativePaths: ["2019/Split/IMG_1.jpg"] }));
    must(addPicturesToRoom(repo, { roomId: roomOf(otherId), relativePaths: ["2020/Kyoto/IMG_9.jpg"] }));
    must(updateExhibitionSharing(repo, { exhibitionId, mode: "public" }, fixedGenerators()));
  });

  it("serves a picture of this exhibition by id, and nothing from another", () => {
    const exhibition = resolveSharedExhibition(repo, TOKEN_A)!;
    const mine = repo.listPictures(roomOf(exhibitionId))[0].id;
    const theirs = repo.listPictures(roomOf(otherId))[0].id;
    expect(sharedPicturePath(repo, exhibition, String(mine))).toBe("2019/Split/IMG_1.jpg");
    expect(sharedPicturePath(repo, exhibition, theirs)).toBeUndefined();
    expect(sharedPicturePath(repo, exhibition, "../etc/passwd")).toBeUndefined();
    expect(sharedPicturePath(repo, exhibition, 99_999)).toBeUndefined();
  });

  it("gives the visitor a plan with no file names, and texture URLs on the share route", () => {
    must(updateRoomSettings(repo, { getTextureById: (id) => LIBRARY.find((p) => p.id === id) }, {
      roomId: roomOf(exhibitionId),
      settings: { floor: "carpet", carpetTextureId: 1 },
    }));
    const exhibition = resolveSharedExhibition(repo, TOKEN_A)!;
    const plan = getSharedExhibitionPlan(repo, exhibition, LIBRARY)!;
    expect(plan.name).toBe("Croatia");
    const room = plan.layout.rooms[0].layout;
    expect(room.placements[0].relativePath).toBe(String(room.placements[0].pictureId));
    expect(JSON.stringify(plan)).not.toContain("IMG_1");
    expect(room.carpetPictureUrl).toBe(
      `/api/share/exhibition/${TOKEN_A}/texture?id=1&v=${encodeURIComponent("2027-01-01 10:00:00")}`,
    );
    expect(isSharedTexture(repo, exhibition, "1")).toBe(true);
    expect(isSharedTexture(repo, exhibition, 2)).toBe(false);
  });
});
