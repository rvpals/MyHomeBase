import { describe, expect, it } from "vitest";
import { describeDocumentsGlance, getDocumentsGlance } from "./glance";
import type { DocumentsRepository } from "./ports";

function repoWith(tally: { count: number; newestCreatedAt?: string }) {
  return { getDocumentTally: () => tally } as Pick<DocumentsRepository, "getDocumentTally">;
}

/** A fixed UTC-5 clock, so the test doesn't depend on the machine's zone. */
const utcMinus5 = (date: Date) => new Date(date.getTime() - 5 * 3600 * 1000).toISOString().slice(0, 10);

describe("getDocumentsGlance", () => {
  it("counts documents and measures days since the newest was filed", () => {
    expect(getDocumentsGlance(repoWith({ count: 312, newestCreatedAt: "2026-12-23 15:00:00" }), "2026-12-26", utcMinus5)).toEqual({
      totalCount: 312,
      lastFiledDate: "2026-12-23",
      daysSinceLastFiled: 3,
    });
  });

  it("reads the filing date in local time, not UTC", () => {
    // 02:00 UTC on the 26th is 21:00 on the 25th at UTC-5: filed yesterday.
    const glance = getDocumentsGlance(repoWith({ count: 1, newestCreatedAt: "2026-12-26 02:00:00" }), "2026-12-26", utcMinus5);
    expect(glance.lastFiledDate).toBe("2026-12-25");
    expect(glance.daysSinceLastFiled).toBe(1);
  });

  it("has no date for an empty library or an unreadable stamp", () => {
    expect(getDocumentsGlance(repoWith({ count: 0 }), "2026-12-26")).toEqual({ totalCount: 0 });
    expect(getDocumentsGlance(repoWith({ count: 4, newestCreatedAt: "garbage" }), "2026-12-26")).toEqual({ totalCount: 4 });
  });
});

describe("describeDocumentsGlance", () => {
  it("says the count and how long since the last filing", () => {
    expect(describeDocumentsGlance({ totalCount: 312, lastFiledDate: "2026-12-23", daysSinceLastFiled: 3 })).toBe(
      "312 documents · last filed 3 days ago",
    );
    expect(describeDocumentsGlance({ totalCount: 1, lastFiledDate: "2026-12-26", daysSinceLastFiled: 0 })).toBe(
      "1 document · last filed today",
    );
  });

  it("drops the recency when the date is in the future or unknown", () => {
    expect(describeDocumentsGlance({ totalCount: 5, lastFiledDate: "2026-12-27", daysSinceLastFiled: -1 })).toBe("5 documents");
    expect(describeDocumentsGlance({ totalCount: 4 })).toBe("4 documents");
  });

  it("says so when the library is empty", () => {
    expect(describeDocumentsGlance({ totalCount: 0 })).toBe("No documents yet");
  });
});
