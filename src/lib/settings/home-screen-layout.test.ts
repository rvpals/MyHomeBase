import { describe, expect, it } from "vitest";
import {
  DEFAULT_HOME_SCREEN_LAYOUT,
  HOME_SCREEN_LAYOUT_SETTING_KEY,
  homeScreenLayoutValue,
  resolveHomeScreenLayout,
} from "./home-screen-layout";

const rowsWith = (value: string) => [{ key: HOME_SCREEN_LAYOUT_SETTING_KEY, value }];

describe("resolveHomeScreenLayout", () => {
  it("is classic when the row is missing", () => {
    expect(DEFAULT_HOME_SCREEN_LAYOUT).toBe("classic");
    expect(resolveHomeScreenLayout([])).toBe("classic");
  });

  it("picks one-screen for the exact value, in any case or padding", () => {
    expect(resolveHomeScreenLayout(rowsWith("one-screen"))).toBe("one-screen");
    expect(resolveHomeScreenLayout(rowsWith("  ONE-SCREEN "))).toBe("one-screen");
  });

  it("fails towards classic on anything else", () => {
    for (const value of ["classic", "", "onescreen", "one screen", "new", "true"]) {
      expect(resolveHomeScreenLayout(rowsWith(value))).toBe("classic");
    }
  });

  it("ignores other settings rows", () => {
    expect(resolveHomeScreenLayout([{ key: "show_security_alerts", value: "one-screen" }])).toBe(
      "classic",
    );
  });
});

describe("homeScreenLayoutValue", () => {
  it("round-trips both layouts through the resolver", () => {
    expect(resolveHomeScreenLayout(rowsWith(homeScreenLayoutValue("one-screen")))).toBe("one-screen");
    expect(resolveHomeScreenLayout(rowsWith(homeScreenLayoutValue("classic")))).toBe("classic");
  });

  it("stores classic for anything that is not a layout", () => {
    for (const value of [undefined, null, 1, "ONE-SCREEN", "new", {}]) {
      expect(homeScreenLayoutValue(value)).toBe("classic");
    }
  });
});
