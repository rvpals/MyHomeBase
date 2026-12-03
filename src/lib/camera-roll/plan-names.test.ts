import { describe, expect, it } from "vitest";
import { claimUniqueName, planRenames } from "./plan-names";

describe("claimUniqueName", () => {
  it("returns the plain name when free, then counts up from _2", () => {
    const taken = new Set<string>();
    expect(claimUniqueName("a", "jpg", taken)).toBe("a.jpg");
    expect(claimUniqueName("a", "jpg", taken)).toBe("a_2.jpg");
    expect(claimUniqueName("a", "jpg", taken)).toBe("a_3.jpg");
  });

  it("compares case-insensitively, as an SMB share does", () => {
    expect(claimUniqueName("a", "JPG", new Set(["a.jpg"]))).toBe("a_2.JPG");
  });

  it("handles a name with no extension", () => {
    expect(claimUniqueName("README", "", new Set(["readme"]))).toBe("README_2");
  });
});

describe("planRenames", () => {
  it("gives same-second photos _2, _3 in a stable order", () => {
    const plan = planRenames(
      [
        { currentName: "IMG_3.jpg", stem: "20261006_135030", extension: "jpg" },
        { currentName: "IMG_1.jpg", stem: "20261006_135030", extension: "jpg" },
        { currentName: "IMG_2.jpg", stem: "20261006_135030", extension: "jpg" },
      ],
      ["IMG_1.jpg", "IMG_2.jpg", "IMG_3.jpg"],
    );
    expect(plan).toEqual([
      { currentName: "IMG_1.jpg", newName: "20261006_135030.jpg" },
      { currentName: "IMG_2.jpg", newName: "20261006_135030_2.jpg" },
      { currentName: "IMG_3.jpg", newName: "20261006_135030_3.jpg" },
    ]);
  });

  it("never plans a name another file in the folder already has", () => {
    const plan = planRenames(
      [{ currentName: "IMG_1.jpg", stem: "20261006_135030", extension: "jpg" }],
      ["IMG_1.jpg", "20261006_135030.jpg"],
    );
    expect(plan).toEqual([{ currentName: "IMG_1.jpg", newName: "20261006_135030_2.jpg" }]);
  });

  it("leaves a file that already has its name out of the plan", () => {
    expect(
      planRenames([{ currentName: "20261006_135030.jpg", stem: "20261006_135030", extension: "jpg" }], [
        "20261006_135030.jpg",
      ]),
    ).toEqual([]);
  });

  it("keeps a moving file's old name reserved, so no rename can land on it early", () => {
    const plan = planRenames(
      [
        { currentName: "20261006_135030.jpg", stem: "20270101_000000", extension: "jpg" },
        { currentName: "IMG_9.jpg", stem: "20261006_135030", extension: "jpg" },
      ],
      ["20261006_135030.jpg", "IMG_9.jpg"],
    );
    const newNames = plan.map((entry) => entry.newName);
    expect(newNames).toContain("20261006_135030_2.jpg");
    expect(newNames).not.toContain("20261006_135030.jpg");
  });
});
