import { describe, expect, it } from "vitest";
import {
  clearTaxonomyComboGroupIcon,
  comboPickerNeedsGroupStep,
  deleteTaxonomyComboGroup,
  getTaxonomyComboGroupByName,
  groupTaxonomyCombos,
  listTaxonomyComboGroups,
  saveTaxonomyComboGroup,
  setTaxonomyComboGroupIcon,
} from "./taxonomy-combo-groups";
import { searchTaxonomyCombos } from "./taxonomy-combos";
import type { JournalRepository } from "./ports";
import type { TaxonomyComboGroupWriteData } from "./schema";
import type { DecodedImage } from "@/lib/shared/image-upload";
import type {
  JournalTaxonomyCombo,
  JournalTaxonomyComboGroup,
  JournalTaxonomyComboGroupRef,
} from "./types";

const NOW = "2026-12-06T00:00:00.000Z";

// In-memory fake of the group slice of the port, plus the combo list that a group
// delete has to un-assign. Anything else throws — the same shape the combo tests use.
function fakeRepo(seedCombos: JournalTaxonomyCombo[] = []) {
  let groups: JournalTaxonomyComboGroup[] = [];
  let combos = [...seedCombos];
  const icons = new Map<number, DecodedImage>();
  let nextId = 1;

  const repo = {
    listTaxonomyComboGroups: () => [...groups].sort((a, b) => a.name.localeCompare(b.name)),
    getTaxonomyComboGroupById: (id: number) => groups.find((group) => group.id === id),
    getTaxonomyComboGroupByName: (name: string) =>
      groups.find((group) => group.name.toLowerCase() === name.toLowerCase()),
    saveTaxonomyComboGroup(input: TaxonomyComboGroupWriteData) {
      const existing = groups.find((group) => group.id === input.id);
      const row: JournalTaxonomyComboGroup = {
        id: input.id ?? nextId++,
        name: input.name,
        description: input.description,
        iconMimeType: existing?.iconMimeType,
        createdAt: NOW,
        updatedAt: NOW,
      };
      groups = [...groups.filter((group) => group.id !== row.id), row];
      return row;
    },
    deleteTaxonomyComboGroup(id: number) {
      combos = combos.map((combo) => (combo.group?.id === id ? { ...combo, group: null } : combo));
      groups = groups.filter((group) => group.id !== id);
    },
    listTaxonomyCombos: () => [...combos],
    setTaxonomyComboGroupIcon(id: number, icon: DecodedImage | undefined) {
      if (icon) icons.set(id, icon);
      else icons.delete(id);
      groups = groups.map((group) =>
        group.id === id ? { ...group, iconMimeType: icon?.mimeType } : group,
      );
    },
  };

  return new Proxy(repo, {
    get(target, property, receiver) {
      if (property in target) return Reflect.get(target, property, receiver);
      return () => {
        throw new Error(`fakeRepo: ${String(property)} is not implemented for group tests`);
      };
    },
  }) as unknown as JournalRepository;
}

function ref(id: number, name: string): JournalTaxonomyComboGroupRef {
  return { id, name, updatedAt: NOW };
}

function combo(id: number, name: string, group: JournalTaxonomyComboGroupRef | null): JournalTaxonomyCombo {
  return { id, name, description: "", categories: [], tags: [], group, createdAt: NOW, updatedAt: NOW };
}

// A 1x1 PNG's magic bytes are enough for decodeImageUpload's sniffing.
const PNG_BASE64 = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01]).toString(
  "base64",
);

describe("groupTaxonomyCombos", () => {
  const medical = ref(1, "Medical");
  const sport = ref(2, "sport");

  it("sections combos by group, by name ignoring case, Ungrouped last", () => {
    const sections = groupTaxonomyCombos([
      combo(1, "Gym", sport),
      combo(2, "Loose", null),
      combo(3, "Dentist", medical),
      combo(4, "Doctor", medical),
    ]);
    expect(sections.map((section) => section.group?.name ?? "(none)")).toEqual([
      "Medical",
      "sport",
      "(none)",
    ]);
    expect(sections[0].combos.map((item) => item.name)).toEqual(["Dentist", "Doctor"]);
  });

  it("omits Ungrouped when every combo has a group", () => {
    const sections = groupTaxonomyCombos([combo(1, "Dentist", medical)]);
    expect(sections).toHaveLength(1);
  });

  it("lists an empty group only when the full group list is passed", () => {
    expect(groupTaxonomyCombos([], [medical])).toEqual([{ group: medical, combos: [] }]);
    expect(groupTaxonomyCombos([])).toEqual([]);
  });
});

describe("comboPickerNeedsGroupStep", () => {
  it("skips the group step when nothing is grouped", () => {
    expect(comboPickerNeedsGroupStep(groupTaxonomyCombos([combo(1, "Gym", null)]))).toBe(false);
    expect(comboPickerNeedsGroupStep([])).toBe(false);
  });

  it("shows it once any combo has a group", () => {
    const sections = groupTaxonomyCombos([combo(1, "Gym", null), combo(2, "Dentist", ref(1, "Medical"))]);
    expect(comboPickerNeedsGroupStep(sections)).toBe(true);
  });
});

describe("searchTaxonomyCombos and groups", () => {
  it("matches a combo by its group's name", () => {
    const found = searchTaxonomyCombos(
      [combo(1, "Dentist", ref(1, "Medical")), combo(2, "Gym", null)],
      "medic",
    );
    expect(found.map((item) => item.name)).toEqual(["Dentist"]);
  });
});

describe("saveTaxonomyComboGroup", () => {
  it("creates, then finds by name case-insensitively", () => {
    const repo = fakeRepo();
    const saved = saveTaxonomyComboGroup(repo, { name: "  Medical  ", description: "Doctors" });
    expect(saved.name).toBe("Medical");
    expect(getTaxonomyComboGroupByName(repo, " medical ")?.id).toBe(saved.id);
    expect(listTaxonomyComboGroups(repo)).toHaveLength(1);
  });

  it("refuses a name another group holds", () => {
    const repo = fakeRepo();
    saveTaxonomyComboGroup(repo, { name: "Medical" });
    expect(() => saveTaxonomyComboGroup(repo, { name: "MEDICAL" })).toThrow(/already exists/);
  });

  it("lets a group keep its own name on an edit", () => {
    const repo = fakeRepo();
    const saved = saveTaxonomyComboGroup(repo, { name: "Medical" });
    expect(() =>
      saveTaxonomyComboGroup(repo, { id: saved.id, name: "Medical", description: "x" }),
    ).not.toThrow();
  });

  it("refuses a blank name and a vanished id", () => {
    const repo = fakeRepo();
    expect(() => saveTaxonomyComboGroup(repo, { name: "  " })).toThrow();
    expect(() => saveTaxonomyComboGroup(repo, { id: 42, name: "Medical" })).toThrow(/no longer exists/);
  });
});

describe("deleteTaxonomyComboGroup", () => {
  it("moves the group's combos to Ungrouped and reports how many", () => {
    const repo = fakeRepo([combo(1, "Dentist", ref(1, "Medical")), combo(2, "Gym", null)]);
    saveTaxonomyComboGroup(repo, { name: "Medical" }); // id 1
    expect(deleteTaxonomyComboGroup(repo, 1)).toBe(1);
    expect(repo.listTaxonomyCombos().every((item) => item.group === null)).toBe(true);
    expect(listTaxonomyComboGroups(repo)).toEqual([]);
  });

  it("refuses a non-positive id", () => {
    expect(() => deleteTaxonomyComboGroup(fakeRepo(), 0)).toThrow(/positive integer/);
  });
});

describe("group icons", () => {
  it("stores and clears an icon", () => {
    const repo = fakeRepo();
    const saved = saveTaxonomyComboGroup(repo, { name: "Medical" });
    setTaxonomyComboGroupIcon(repo, saved.id, { mimeType: "image/png", base64Data: PNG_BASE64 });
    expect(getTaxonomyComboGroupByName(repo, "Medical")?.iconMimeType).toBe("image/png");
    clearTaxonomyComboGroupIcon(repo, saved.id);
    expect(getTaxonomyComboGroupByName(repo, "Medical")?.iconMimeType).toBeUndefined();
  });

  it("refuses an icon for a group that doesn't exist", () => {
    expect(() =>
      setTaxonomyComboGroupIcon(fakeRepo(), 9, { mimeType: "image/png", base64Data: PNG_BASE64 }),
    ).toThrow(/no longer exists/);
  });

  it("refuses a file that isn't an allowed image", () => {
    const repo = fakeRepo();
    const saved = saveTaxonomyComboGroup(repo, { name: "Medical" });
    expect(() =>
      setTaxonomyComboGroupIcon(repo, saved.id, {
        mimeType: "image/svg+xml",
        base64Data: Buffer.from("<svg/>").toString("base64"),
      } as never),
    ).toThrow();
  });
});
