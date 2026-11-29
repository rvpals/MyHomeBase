import { describe, expect, it } from "vitest";
import {
  MAX_LOCATION_ICON_BYTES,
  clearLocationTaxonomyIcon,
  countLocationsByCategory,
  createSavedLocation,
  deleteLocationTaxonomy,
  deleteSavedLocation,
  findLocationDuplicates,
  getLocationTaxonomyIcon,
  getSavedLocation,
  getSavedLocationsByIds,
  listSavedLocations,
  mergeSavedLocations,
  promoteToSavedLocation,
  saveLocationTaxonomy,
  searchSavedLocations,
  setLocationTaxonomyIcon,
  updateSavedLocation,
} from "./sys-locations";
import { FakeSavedLocationRepository } from "./fake-repository";

/** A repo with the two taxonomy lists the tests keep reaching for. */
function repoWithTaxonomy(): FakeSavedLocationRepository {
  const repo = new FakeSavedLocationRepository();
  repo.upsertCategory({ name: "Restaurant", description: "" });
  repo.upsertCategory({ name: "Trailhead", description: "" });
  repo.upsertTag({ name: "Family", description: "" });
  repo.upsertTag({ name: "Weekend", description: "" });
  return repo;
}

const PRINCETON = { latitude: 40.3399, longitude: -74.4619 };

describe("getSavedLocationsByIds", () => {
  it("returns each found place keyed by id, with its categories and tags", () => {
    const repo = repoWithTaxonomy();
    const a = createSavedLocation(repo, { ...PRINCETON, name: "A", categories: ["Restaurant"] });
    const b = createSavedLocation(repo, { ...PRINCETON, name: "B", tags: ["Family"] });

    const result = getSavedLocationsByIds(repo, [a.id, b.id]);

    expect(Object.keys(result)).toHaveLength(2);
    expect(result[a.id].categories).toEqual(["Restaurant"]);
    expect(result[b.id].tags).toEqual(["Family"]);
  });

  it("skips ids with no row and reads duplicates once", () => {
    const repo = repoWithTaxonomy();
    const a = createSavedLocation(repo, { ...PRINCETON, name: "A" });

    const result = getSavedLocationsByIds(repo, [a.id, a.id, 99999]);

    expect(Object.keys(result)).toEqual([String(a.id)]);
  });

  it("returns an empty map for no ids", () => {
    expect(getSavedLocationsByIds(repoWithTaxonomy(), [])).toEqual({});
  });

  it("rejects an id that is not a positive integer", () => {
    expect(() => getSavedLocationsByIds(repoWithTaxonomy(), [0])).toThrow();
    expect(() => getSavedLocationsByIds(repoWithTaxonomy(), [1.5])).toThrow();
  });
});

describe("createSavedLocation", () => {
  it("saves a place with its categories and tags", () => {
    const repo = repoWithTaxonomy();

    const created = createSavedLocation(repo, {
      name: "Small World Coffee",
      ...PRINCETON,
      description: "The one on Witherspoon",
      address: "14 Witherspoon St, Princeton, NJ",
      categories: ["Restaurant"],
      tags: ["Weekend"],
    });

    expect(created.id).toBeGreaterThan(0);
    expect(created.name).toBe("Small World Coffee");
    expect(created.categories).toEqual(["Restaurant"]);
    expect(created.tags).toEqual(["Weekend"]);
    expect(getSavedLocation(repo, created.id)?.address).toBe("14 Witherspoon St, Princeton, NJ");
  });

  it("fills the optional fields so a coordinate-only save works", () => {
    const repo = repoWithTaxonomy();

    const created = createSavedLocation(repo, PRINCETON);

    expect(created.name).toBe("");
    expect(created.description).toBe("");
    expect(created.address).toBe("");
    expect(created.categories).toEqual([]);
    expect(created.tags).toEqual([]);
  });

  it("trims, drops blanks and de-dupes the taxonomy names case-insensitively", () => {
    const repo = repoWithTaxonomy();

    const created = createSavedLocation(repo, {
      ...PRINCETON,
      categories: [" Restaurant ", "restaurant", "", "   "],
      tags: ["Family", "Family"],
    });

    expect(created.categories).toEqual(["Restaurant"]);
    expect(created.tags).toEqual(["Family"]);
  });

  it("rejects a category that is not a managed row", () => {
    const repo = repoWithTaxonomy();

    expect(() =>
      createSavedLocation(repo, { ...PRINCETON, categories: ["Speakeasy"] }),
    ).toThrow(/Unknown location category "Speakeasy"/);
  });

  it("rejects an unknown tag", () => {
    const repo = repoWithTaxonomy();

    expect(() => createSavedLocation(repo, { ...PRINCETON, tags: ["Nope"] })).toThrow(
      /Unknown location tag "Nope"/,
    );
  });

  it("writes nothing when one of several names is unknown", () => {
    const repo = repoWithTaxonomy();

    expect(() =>
      createSavedLocation(repo, { ...PRINCETON, categories: ["Restaurant", "Ghost"] }),
    ).toThrow(/Ghost/);
    expect(listSavedLocations(repo)).toHaveLength(0);
  });

  it("rejects an out-of-range latitude", () => {
    const repo = repoWithTaxonomy();

    expect(() => createSavedLocation(repo, { latitude: 91, longitude: 0 })).toThrow(
      /latitude must be between -90 and 90/,
    );
  });

  it("rejects an out-of-range longitude", () => {
    const repo = repoWithTaxonomy();

    expect(() => createSavedLocation(repo, { latitude: 0, longitude: -181 })).toThrow(
      /longitude must be between -180 and 180/,
    );
  });
});

describe("updateSavedLocation", () => {
  it("replaces the fields and the taxonomy lists wholesale", () => {
    const repo = repoWithTaxonomy();
    const created = createSavedLocation(repo, {
      name: "Old name",
      ...PRINCETON,
      categories: ["Restaurant"],
      tags: ["Family", "Weekend"],
    });

    const updated = updateSavedLocation(repo, {
      id: created.id,
      name: "New name",
      latitude: 41,
      longitude: -75,
      description: "moved",
      address: "",
      categories: ["Trailhead"],
      tags: [],
    });

    expect(updated.name).toBe("New name");
    expect(updated.latitude).toBe(41);
    expect(updated.categories).toEqual(["Trailhead"]);
    expect(updated.tags).toEqual([]);
  });

  it("throws for an id that does not exist", () => {
    const repo = repoWithTaxonomy();

    expect(() => updateSavedLocation(repo, { id: 404, ...PRINCETON })).toThrow(
      /No saved location with id 404/,
    );
  });
});

describe("deleteSavedLocation", () => {
  it("removes the place", () => {
    const repo = repoWithTaxonomy();
    const created = createSavedLocation(repo, { name: "Typo", ...PRINCETON });

    deleteSavedLocation(repo, created.id);

    expect(getSavedLocation(repo, created.id)).toBeUndefined();
  });

  it("is never blocked by usage", () => {
    // Nothing references sys_locations yet, so countUsage is a constant 0 and a
    // delete can never be refused for being "in use". See migration 0140.
    const repo = repoWithTaxonomy();
    const created = createSavedLocation(repo, { name: "Used", ...PRINCETON });
    expect(repo.countUsage(created.id)).toBe(0);

    deleteSavedLocation(repo, created.id);

    expect(getSavedLocation(repo, created.id)).toBeUndefined();
  });

  it("throws for an unknown id", () => {
    const repo = repoWithTaxonomy();

    expect(() => deleteSavedLocation(repo, 999)).toThrow(/No saved location with id 999/);
  });
});

describe("searchSavedLocations", () => {
  function seeded(): FakeSavedLocationRepository {
    const repo = repoWithTaxonomy();
    createSavedLocation(repo, {
      name: "Small World Coffee",
      ...PRINCETON,
      address: "14 Witherspoon St, Princeton, NJ",
      categories: ["Restaurant"],
      tags: ["Weekend"],
    });
    createSavedLocation(repo, {
      name: "Mountain Lakes",
      latitude: 40.36,
      longitude: -74.67,
      description: "The trail by the boardwalk",
      categories: ["Trailhead"],
      tags: ["Family", "Weekend"],
    });
    createSavedLocation(repo, {
      name: "",
      latitude: 41.1,
      longitude: -74.1,
      address: "Somewhere on Witherspoon",
    });
    return repo;
  }

  it("returns everything when nothing is asked for", () => {
    expect(searchSavedLocations(seeded(), {})).toHaveLength(3);
  });

  it("matches the name case-insensitively", () => {
    const found = searchSavedLocations(seeded(), { query: "small world" });

    expect(found.map((place) => place.name)).toEqual(["Small World Coffee"]);
  });

  it("matches the description", () => {
    const found = searchSavedLocations(seeded(), { query: "boardwalk" });

    expect(found.map((place) => place.name)).toEqual(["Mountain Lakes"]);
  });

  it("matches the address, including on a place with no name", () => {
    const found = searchSavedLocations(seeded(), { query: "witherspoon" });

    expect(found).toHaveLength(2);
  });

  it("AND-s several taxonomy filters together", () => {
    const both = searchSavedLocations(seeded(), { tags: ["Family", "Weekend"] });
    const either = searchSavedLocations(seeded(), { tags: ["Weekend"] });

    expect(both.map((place) => place.name)).toEqual(["Mountain Lakes"]);
    expect(either).toHaveLength(2);
  });

  it("combines text and taxonomy filters", () => {
    const found = searchSavedLocations(seeded(), {
      query: "witherspoon",
      categories: ["Restaurant"],
    });

    expect(found.map((place) => place.name)).toEqual(["Small World Coffee"]);
  });

  it("honours the limit", () => {
    expect(searchSavedLocations(seeded(), { limit: 2 })).toHaveLength(2);
  });

  it("rejects a limit that is not a positive integer", () => {
    expect(() => searchSavedLocations(seeded(), { limit: 0 })).toThrow();
  });
});

describe("promoteToSavedLocation", () => {
  it("creates the place, ignoring any entry location named", () => {
    // entryLocationId is accepted and dropped: no module references these
    // places yet, so there is nothing to point back at. See migration 0140.
    const repo = repoWithTaxonomy();

    const created = promoteToSavedLocation(repo, {
      name: "Grandma's",
      ...PRINCETON,
      entryLocationId: 42,
      categories: ["Restaurant"],
    });

    expect(created.name).toBe("Grandma's");
    expect(getSavedLocation(repo, created.id)?.categories).toEqual(["Restaurant"]);
  });

  it("creates the place when no entry location is named", () => {
    const repo = repoWithTaxonomy();

    const created = promoteToSavedLocation(repo, { name: "Bare", ...PRINCETON });

    expect(getSavedLocation(repo, created.id)?.name).toBe("Bare");
  });

  it("creates nothing when the place itself is rejected", () => {
    const repo = repoWithTaxonomy();

    expect(() =>
      promoteToSavedLocation(repo, { ...PRINCETON, entryLocationId: 9, tags: ["Unknown"] }),
    ).toThrow(/Unknown location tag/);
    expect(repo.listLocations()).toHaveLength(0);
  });
});

describe("location taxonomy", () => {
  it("creates and then updates a category's description", () => {
    const repo = new FakeSavedLocationRepository();

    saveLocationTaxonomy(repo, "category", { name: "Cafe", description: "Coffee" });
    const updated = saveLocationTaxonomy(repo, "category", {
      name: "Cafe",
      description: "Coffee and cake",
    });

    expect(updated.description).toBe("Coffee and cake");
    expect(repo.listCategories()).toHaveLength(1);
  });

  it("keeps categories and tags in separate lists", () => {
    const repo = new FakeSavedLocationRepository();

    saveLocationTaxonomy(repo, "category", { name: "Shared", description: "" });
    saveLocationTaxonomy(repo, "tag", { name: "Shared", description: "" });

    expect(repo.listCategories().map((row) => row.name)).toEqual(["Shared"]);
    expect(repo.listTags().map((row) => row.name)).toEqual(["Shared"]);
  });

  it("rejects a blank name", () => {
    const repo = new FakeSavedLocationRepository();

    expect(() => saveLocationTaxonomy(repo, "tag", { name: "   ", description: "" })).toThrow(
      /A name is required/,
    );
  });

  it("deletes a category and its pairings, keeping the places", () => {
    const repo = repoWithTaxonomy();
    const created = createSavedLocation(repo, {
      name: "Kept",
      ...PRINCETON,
      categories: ["Restaurant"],
      tags: ["Family"],
    });

    deleteLocationTaxonomy(repo, "category", "Restaurant");

    expect(getSavedLocation(repo, created.id)?.categories).toEqual([]);
    expect(getSavedLocation(repo, created.id)?.tags).toEqual(["Family"]);
  });

  it("throws when deleting a taxonomy row that does not exist", () => {
    const repo = repoWithTaxonomy();

    expect(() => deleteLocationTaxonomy(repo, "tag", "Ghost")).toThrow(
      /No location tag named "Ghost"/,
    );
  });
});

describe("countLocationsByCategory", () => {
  it("counts the places carrying each category, including the empty ones", () => {
    const repo = repoWithTaxonomy();
    createSavedLocation(repo, { ...PRINCETON, categories: ["Restaurant"] });
    createSavedLocation(repo, { ...PRINCETON, categories: ["Restaurant"] });

    expect(countLocationsByCategory(repo)).toEqual([
      { name: "Restaurant", count: 2 },
      { name: "Trailhead", count: 0 },
    ]);
  });
});

describe("findLocationDuplicates", () => {
  it("finds a near-duplicate pair in the library", () => {
    const repo = repoWithTaxonomy();
    createSavedLocation(repo, { ...PRINCETON, name: "Buck's Museum" });
    createSavedLocation(repo, { ...PRINCETON, name: "Bucks Museum" });

    const groups = findLocationDuplicates(repo);

    expect(groups).toHaveLength(1);
    expect(groups[0].locations).toHaveLength(2);
  });

  it("clamps a threshold outside the slider's range instead of throwing", () => {
    // The threshold arrives from a URL/form, so a nonsense value must degrade
    // to the nearest sane one rather than 500-ing the screen.
    const repo = repoWithTaxonomy();
    createSavedLocation(repo, { ...PRINCETON, name: "Blue Bottle" });
    createSavedLocation(repo, { ...PRINCETON, name: "Blue Bottle" });

    expect(findLocationDuplicates(repo, -5)).toHaveLength(1);
    expect(findLocationDuplicates(repo, 99)).toHaveLength(1);
  });

  it("clamps a distance outside the slider's range instead of throwing", () => {
    const repo = repoWithTaxonomy();
    createSavedLocation(repo, { ...PRINCETON, name: "Blue Bottle" });
    createSavedLocation(repo, { ...PRINCETON, name: "Blue Bottle" });

    expect(findLocationDuplicates(repo, undefined, -40)).toHaveLength(1);
    expect(findLocationDuplicates(repo, undefined, 10_000)).toHaveLength(1);
  });

  it("falls back to the default when the distance is not a number", () => {
    // `Number("2OO")` is NaN, and NaN survives Math.min/Math.max — so without
    // an explicit guard a mistyped CLI flag would scan at NaN metres and
    // silently find nothing, which is the failure this change exists to fix.
    const repo = repoWithTaxonomy();
    createSavedLocation(repo, { ...PRINCETON, name: "Blue Bottle" });
    createSavedLocation(repo, { ...PRINCETON, name: "Blue Bottle" });

    expect(findLocationDuplicates(repo, undefined, Number.NaN)).toHaveLength(1);
  });

  it("widens the search when given a larger radius", () => {
    // ~134m apart: missed by the default, found at 300m.
    const repo = repoWithTaxonomy();
    createSavedLocation(repo, { ...PRINCETON, name: "Blue Bottle" });
    createSavedLocation(repo, {
      ...PRINCETON,
      latitude: PRINCETON.latitude + 0.0012,
      name: "Blue Bottle",
    });

    expect(findLocationDuplicates(repo)).toEqual([]);
    expect(findLocationDuplicates(repo, undefined, 300)).toHaveLength(1);
  });

  it("finds nothing in an empty library", () => {
    expect(findLocationDuplicates(repoWithTaxonomy())).toEqual([]);
  });
});

describe("mergeSavedLocations", () => {
  it("removes the merged-away place and keeps the survivor", () => {
    // No repoint step, unlike the journal's copy: nothing references these
    // places, so movedCount is always 0. See migration 0140.
    const repo = repoWithTaxonomy();
    const keep = createSavedLocation(repo, { ...PRINCETON, name: "Bucks Museum" });
    const drop = createSavedLocation(repo, { ...PRINCETON, name: "Buck's Museum" });

    const result = mergeSavedLocations(repo, { keepId: keep.id, removeIds: [drop.id] });

    expect(result.movedCount).toBe(0);
    expect(result.removedCount).toBe(1);
    expect(getSavedLocation(repo, drop.id)).toBeUndefined();
    expect(getSavedLocation(repo, keep.id)).toBeDefined();
  });

  it("unions the merged-away place's categories and tags onto the survivor", () => {
    const repo = repoWithTaxonomy();
    const keep = createSavedLocation(repo, {
      ...PRINCETON,
      name: "Bucks Museum",
      categories: ["Restaurant"],
      tags: ["Family"],
    });
    const drop = createSavedLocation(repo, {
      ...PRINCETON,
      name: "Buck's Museum",
      categories: ["Trailhead"],
      tags: ["Family", "Weekend"],
    });

    mergeSavedLocations(repo, { keepId: keep.id, removeIds: [drop.id] });

    const survivor = getSavedLocation(repo, keep.id)!;
    expect([...survivor.categories].sort()).toEqual(["Restaurant", "Trailhead"]);
    // "Family" was on both and must not be duplicated.
    expect([...survivor.tags].sort()).toEqual(["Family", "Weekend"]);
  });

  it("merges several places at once", () => {
    const repo = repoWithTaxonomy();
    const keep = createSavedLocation(repo, { ...PRINCETON, name: "School" });
    const a = createSavedLocation(repo, { ...PRINCETON, name: "School" });
    const b = createSavedLocation(repo, { ...PRINCETON, name: "School" });

    const result = mergeSavedLocations(repo, { keepId: keep.id, removeIds: [a.id, b.id] });

    expect(result.removedCount).toBe(2);
    expect(listSavedLocations(repo)).toHaveLength(1);
  });

  it("rejects keeping and removing the same place", () => {
    const repo = repoWithTaxonomy();
    const keep = createSavedLocation(repo, { ...PRINCETON, name: "School" });

    expect(() => mergeSavedLocations(repo, { keepId: keep.id, removeIds: [keep.id] })).toThrow();
    expect(getSavedLocation(repo, keep.id)).toBeDefined();
  });

  it("rejects an empty removal list", () => {
    const repo = repoWithTaxonomy();
    const keep = createSavedLocation(repo, { ...PRINCETON, name: "School" });

    expect(() => mergeSavedLocations(repo, { keepId: keep.id, removeIds: [] })).toThrow();
  });

  it("reports an unknown survivor without deleting anything", () => {
    const repo = repoWithTaxonomy();
    const drop = createSavedLocation(repo, { ...PRINCETON, name: "School" });

    expect(() => mergeSavedLocations(repo, { keepId: 9999, removeIds: [drop.id] })).toThrow(
      /No saved location with id 9999/,
    );
    expect(getSavedLocation(repo, drop.id)).toBeDefined();
  });

  it("reports an unknown id to remove without half-applying the merge", () => {
    // The check runs over every id before the first write, so the good one
    // survives a batch naming one stale id.
    const repo = repoWithTaxonomy();
    const keep = createSavedLocation(repo, { ...PRINCETON, name: "School" });
    const drop = createSavedLocation(repo, { ...PRINCETON, name: "School" });

    expect(() =>
      mergeSavedLocations(repo, { keepId: keep.id, removeIds: [drop.id, 9999] }),
    ).toThrow(/No saved location with id 9999/);
    expect(listSavedLocations(repo)).toHaveLength(2);
  });

  it("counts a repeated id once", () => {
    const repo = repoWithTaxonomy();
    const keep = createSavedLocation(repo, { ...PRINCETON, name: "School" });
    const drop = createSavedLocation(repo, { ...PRINCETON, name: "School" });

    const result = mergeSavedLocations(repo, { keepId: keep.id, removeIds: [drop.id, drop.id] });

    expect(result.removedCount).toBe(1);
  });
});


describe("location taxonomy icons", () => {
  /** A one-pixel PNG, base64 — the smallest thing decodeImageUpload will accept. */
  const PNG_PIXEL =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  const upload = { mimeType: "image/png" as const, base64Data: PNG_PIXEL };

  it("stores an uploaded icon on a category and serves the bytes back", () => {
    const repo = repoWithTaxonomy();

    setLocationTaxonomyIcon(repo, "category", "Restaurant", upload);

    const icon = getLocationTaxonomyIcon(repo, "category", "Restaurant");
    expect(icon?.mimeType).toBe("image/png");
    expect(icon?.data.length).toBeGreaterThan(0);
    // The mime type rides along on the list read; the bytes deliberately do not.
    expect(repo.getCategoryByName("Restaurant")?.iconMimeType).toBe("image/png");
  });

  it("stores an uploaded icon on a tag", () => {
    const repo = repoWithTaxonomy();

    setLocationTaxonomyIcon(repo, "tag", "Family", upload);

    expect(getLocationTaxonomyIcon(repo, "tag", "Family")?.mimeType).toBe("image/png");
  });

  it("matches the name case-insensitively, as the NOCASE columns do", () => {
    const repo = repoWithTaxonomy();

    setLocationTaxonomyIcon(repo, "category", "restaurant", upload);

    expect(getLocationTaxonomyIcon(repo, "category", "Restaurant")).toBeDefined();
  });

  it("refuses an icon for a category that doesn't exist", () => {
    // Otherwise a typo in the name would quietly invent a category.
    const repo = repoWithTaxonomy();

    expect(() => setLocationTaxonomyIcon(repo, "category", "Nope", upload)).toThrow(
      /No location category named "Nope"/,
    );
  });

  it("refuses a non-image upload", () => {
    const repo = repoWithTaxonomy();

    expect(() =>
      setLocationTaxonomyIcon(repo, "category", "Restaurant", {
        mimeType: "image/svg+xml" as never,
        base64Data: PNG_PIXEL,
      }),
    ).toThrow(/PNG, JPEG, WebP or GIF/);
  });

  it("refuses an icon over the size cap", () => {
    const repo = repoWithTaxonomy();
    const tooBig = Buffer.alloc(MAX_LOCATION_ICON_BYTES + 1, 1).toString("base64");

    expect(() =>
      setLocationTaxonomyIcon(repo, "category", "Restaurant", {
        mimeType: "image/png",
        base64Data: tooBig,
      }),
    ).toThrow(/too large/);
  });

  it("clears an icon without removing the category", () => {
    const repo = repoWithTaxonomy();
    setLocationTaxonomyIcon(repo, "category", "Restaurant", upload);

    clearLocationTaxonomyIcon(repo, "category", "Restaurant");

    expect(getLocationTaxonomyIcon(repo, "category", "Restaurant")).toBeUndefined();
    expect(repo.getCategoryByName("Restaurant")).toBeDefined();
    expect(repo.getCategoryByName("Restaurant")?.iconMimeType).toBeUndefined();
  });

  it("refuses to clear an icon on a row that doesn't exist", () => {
    const repo = repoWithTaxonomy();

    expect(() => clearLocationTaxonomyIcon(repo, "tag", "Nope")).toThrow(
      /No location tag named "Nope"/,
    );
  });

  it("reports no icon for a row that never had one", () => {
    const repo = repoWithTaxonomy();

    expect(getLocationTaxonomyIcon(repo, "category", "Trailhead")).toBeUndefined();
  });
});
