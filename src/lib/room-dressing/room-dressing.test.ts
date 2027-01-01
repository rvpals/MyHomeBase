import { describe, expect, it } from "vitest";
import {
  CARPET_COLORS,
  CARPET_PATTERNS,
  carpetColorSchema,
  carpetPatternSchema,
  floorKindSchema,
  WALL_TEXTURES,
  wallTextureSchema,
} from "./index";

describe("room dressing schemas", () => {
  it("accept every listed option", () => {
    for (const pattern of CARPET_PATTERNS) expect(carpetPatternSchema.parse(pattern)).toBe(pattern);
    for (const color of CARPET_COLORS) expect(carpetColorSchema.parse(color)).toBe(color);
    for (const texture of WALL_TEXTURES) expect(wallTextureSchema.parse(texture)).toBe(texture);
    expect(floorKindSchema.parse("carpet")).toBe("carpet");
  });

  it("refuse anything else, naming the choices", () => {
    const pattern = carpetPatternSchema.safeParse("tartan");
    expect(pattern.success).toBe(false);
    expect(pattern.error?.issues[0].message).toContain("herringbone");

    expect(carpetColorSchema.safeParse("").success).toBe(false);
    expect(carpetColorSchema.safeParse("teal").success).toBe(false);
    expect(wallTextureSchema.safeParse("marble").success).toBe(false);
    expect(floorKindSchema.safeParse("tile").success).toBe(false);
  });
});
