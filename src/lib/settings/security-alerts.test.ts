import { describe, expect, it } from "vitest";
import {
  DEFAULT_SHOW_SECURITY_ALERTS,
  SECURITY_ALERTS_SETTING_KEY,
  resolveShowSecurityAlerts,
  securityAlertsValue,
} from "./security-alerts";

const rowsWith = (value: string) => [{ key: SECURITY_ALERTS_SETTING_KEY, value }];

describe("resolveShowSecurityAlerts", () => {
  it("shows the banners when the row is missing", () => {
    expect(DEFAULT_SHOW_SECURITY_ALERTS).toBe(true);
    expect(resolveShowSecurityAlerts([])).toBe(true);
  });

  it("hides them only for an explicit false, in any case or padding", () => {
    expect(resolveShowSecurityAlerts(rowsWith("false"))).toBe(false);
    expect(resolveShowSecurityAlerts(rowsWith("  FALSE "))).toBe(false);
  });

  it("fails towards showing on anything else", () => {
    for (const value of ["true", "", "0", "no", "flase"]) {
      expect(resolveShowSecurityAlerts(rowsWith(value))).toBe(true);
    }
  });

  it("ignores other settings rows", () => {
    expect(resolveShowSecurityAlerts([{ key: "allow_public_signup", value: "false" }])).toBe(
      true,
    );
  });
});

describe("securityAlertsValue", () => {
  it("round-trips through the resolver", () => {
    expect(resolveShowSecurityAlerts(rowsWith(securityAlertsValue(true)))).toBe(true);
    expect(resolveShowSecurityAlerts(rowsWith(securityAlertsValue(false)))).toBe(false);
  });
});
