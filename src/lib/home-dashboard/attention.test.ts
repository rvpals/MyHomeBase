import { describe, expect, it } from "vitest";
import { buildAttentionItems } from "./attention";

describe("buildAttentionItems", () => {
  it("is empty on a quiet day", () => {
    expect(buildAttentionItems({ failedSignIns: 0, suspiciousVisits: 0 })).toEqual([]);
  });

  it("lists failed sign-ins before suspicious visits, with the banners' links", () => {
    const items = buildAttentionItems({ failedSignIns: 2, suspiciousVisits: 1 });
    expect(items.map((item) => item.id)).toEqual(["failed-sign-ins", "suspicious-visits"]);
    expect(items[0]).toMatchObject({
      tone: "danger",
      text: "2 failed sign-ins not yet reviewed",
      href: "/admin/system-messages?tab=security",
    });
    expect(items[1]).toMatchObject({
      tone: "warning",
      text: "1 suspicious visit not yet reviewed",
      href: "/admin/system-messages?tab=security&sub=visit",
    });
  });

  it("draws only the sources that have something", () => {
    expect(buildAttentionItems({ failedSignIns: 0, suspiciousVisits: 3 }).map((item) => item.id)).toEqual([
      "suspicious-visits",
    ]);
  });

  it("refuses a negative or fractional count", () => {
    expect(() => buildAttentionItems({ failedSignIns: -1, suspiciousVisits: 0 })).toThrow();
    expect(() => buildAttentionItems({ failedSignIns: 0, suspiciousVisits: 1.5 })).toThrow();
  });
});
