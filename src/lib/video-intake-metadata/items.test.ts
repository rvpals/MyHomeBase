import path from "node:path";
import { describe, expect, it } from "vitest";
import { FakeVideoPrepFileStore } from "@/lib/video-prep/fakes";
import { addToIntakeMetadataQueue, intakeMetadataItemSchema, itemsFromRemaining, type IntakeMetadataCandidate } from "./items";
import { listIntakeMetadataInput } from "./listing";
import { resolveIntakeMetadataSettings, setIntakeMetadataSettings } from "./settings";

const candidate = (name: string, overrides: Partial<IntakeMetadataCandidate> = {}): IntakeMetadataCandidate => ({
  kind: "file",
  name,
  videoCode: name.slice(0, 7),
  personalNote: "",
  partCount: 1,
  ...overrides,
});

describe("intakeMetadataItemSchema", () => {
  it("takes a plain name and refuses a path or a dot name", () => {
    expect(intakeMetadataItemSchema.parse({ kind: "file", name: " ABC-123.mp4 " })).toEqual({ kind: "file", name: "ABC-123.mp4" });
    expect(intakeMetadataItemSchema.safeParse({ kind: "file", name: "sub/ABC-123.mp4" }).success).toBe(false);
    expect(intakeMetadataItemSchema.safeParse({ kind: "folder", name: ".." }).success).toBe(false);
    expect(intakeMetadataItemSchema.safeParse({ kind: "disk", name: "x" }).success).toBe(false);
  });
});

describe("addToIntakeMetadataQueue", () => {
  it("adds the usable ones once, up to the limit", () => {
    const result = addToIntakeMetadataQueue(
      [{ kind: "file", name: "ABC-123.mp4" }],
      [
        candidate("ABC-123.mp4"),
        candidate("no id.mp4", { videoCode: "", skipReason: "no video ID in the file name" }),
        candidate("DEF-456.mp4"),
        candidate("GHI-789.mp4"),
      ],
      2,
    );
    expect(result).toEqual({
      items: [
        { kind: "file", name: "ABC-123.mp4" },
        { kind: "file", name: "DEF-456.mp4" },
      ],
      added: 1,
      alreadyQueued: 1,
      overLimit: 1,
      unusable: 1,
    });
  });
});

describe("itemsFromRemaining", () => {
  it("reads a .mp4 label as a file and anything else as a folder", () => {
    expect(itemsFromRemaining([{ label: "ABC-123 (x).MP4" }, { label: "DEVR-066" }])).toEqual([
      { kind: "file", name: "ABC-123 (x).MP4" },
      { kind: "folder", name: "DEVR-066" },
    ]);
  });
});

describe("listIntakeMetadataInput", () => {
  const ROOT = path.resolve("/share");
  const INPUT = path.join(ROOT, "in");

  it("lists .mp4 files then folders, marking what can't be queued", async () => {
    const files = new FakeVideoPrepFileStore([ROOT, INPUT, path.join(INPUT, "DEVR-066 (vr)"), path.join(INPUT, "ABC-123 again"), path.join(INPUT, "@eaDir")]);
    files.addFile(path.join(INPUT, "ABC-123 (note).mp4"));
    files.addFile(path.join(INPUT, "holiday.mp4"));
    files.addFile(path.join(INPUT, "readme.txt"));
    files.addFile(path.join(INPUT, "DEVR-066 (vr)", "a.mp4"));
    files.addFile(path.join(INPUT, "ABC-123 again", "b.mp4"));

    const listing = await listIntakeMetadataInput(ROOT, INPUT, files);

    expect(listing.inputPath).toBe(INPUT);
    expect(listing.otherFiles).toBe(1);
    expect(listing.candidates.map((item) => [item.kind, item.name, item.videoCode, item.skipReason])).toEqual([
      ["file", "ABC-123 (note).mp4", "ABC-123", undefined],
      ["file", "holiday.mp4", "", "no video ID in the file name"],
      ["folder", "ABC-123 again", "ABC-123", "same video ID (ABC-123) as ABC-123 (note).mp4"],
      ["folder", "DEVR-066 (vr)", "DEVR-066", undefined],
    ]);
    expect(listing.candidates[0]?.personalNote).toBe("note");
  });

  it("refuses a folder outside the root", async () => {
    const files = new FakeVideoPrepFileStore([ROOT]);
    await expect(listIntakeMetadataInput(ROOT, path.resolve("/elsewhere"), files)).rejects.toThrow(/has to be inside/);
  });
});

describe("resolveIntakeMetadataSettings", () => {
  it("defaults to the default queue limit", () => {
    expect(resolveIntakeMetadataSettings([])).toEqual({ queueLimit: 50 });
  });

  it("reads its own row and ignores the Intake's and the retired erase rows", () => {
    expect(
      resolveIntakeMetadataSettings([
        { key: "intake_queue_limit", value: "7" },
        { key: "intake_metadata_auto_erase_source_folder", value: "on" },
        { key: "intake_metadata_queue_limit", value: "12" },
      ]),
    ).toEqual({ queueLimit: 12 });
    expect(resolveIntakeMetadataSettings([{ key: "intake_metadata_queue_limit", value: "0" }]).queueLimit).toBe(50);
  });

  it("refuses a change it does not know, the retired erase switches included", () => {
    expect(() => setIntakeMetadataSettings({} as never, {} as never, { bogus: true })).toThrow();
    expect(() => setIntakeMetadataSettings({} as never, {} as never, { autoEraseSourceFolder: true })).toThrow();
  });
});
