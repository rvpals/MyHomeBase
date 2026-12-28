import path from "node:path";
import { describe, expect, it } from "vitest";
import type { ImageUploadInput } from "@/lib/shared/image-upload";
import {
  VideoAutopilotJobRegistry,
  runIntakeAutopilot,
  type AutopilotSteps,
  type IntakeAutopilotPorts,
  type IntakePrefill,
  type IntakeQueueItem,
} from "@/lib/video-library";
import { FakeVideoPrepFileStore, fakeCovers, fakeMovie, fakeSource } from "@/lib/video-prep/fakes";
import type { IntakeMetadataItem } from "./items";
import { intakeWithMetadataSteps, queueItemsFor, startIntakeWithMetadata } from "./run";

const ROOT = path.resolve("/share");
const INPUT = path.join(ROOT, "in");
const OUTPUT = path.join(ROOT, "out");
const IMAGE: ImageUploadInput = { mimeType: "image/jpeg", base64Data: "AAAA" };

function setup() {
  const files = new FakeVideoPrepFileStore([ROOT, INPUT, OUTPUT]);
  files.addFile(path.join(INPUT, "ABC-123 (my note).mp4"));
  files.addFile(path.join(INPUT, "ZZZ-999.mp4"));
  files.folders.add(path.join(INPUT, "DEVR-066"));
  files.addFile(path.join(INPUT, "DEVR-066", "part2.mp4"));
  files.addFile(path.join(INPUT, "DEVR-066", "part1.mp4"));
  const source = fakeSource({ "ABC-123": fakeMovie("ABC-123"), "DEVR-066": fakeMovie("DEVR-066") });
  return { files, prep: { files, source, covers: fakeCovers() } };
}

/** The Intake's steps, faked: prefill reads the prepared folder's file names from the fake store. */
function fakeBase(files: FakeVideoPrepFileStore) {
  const done: string[] = [];
  const steps: AutopilotSteps = {
    prefill: async (item) => {
      const folder = (item as Extract<IntakeQueueItem, { kind: "folder" }>).folder;
      done.push(`prefill ${path.basename(folder)}`);
      const names = (await files.listFiles(folder)).filter((name) => name.endsWith(".mp4")).sort();
      const prefill: IntakePrefill = {
        parts: names.map((fileName) => ({ fileName, byteSize: 1, durationSeconds: 100, problems: [] })),
        durationSeconds: 100,
        videoCode: path.basename(folder),
        title: `Title of ${path.basename(folder)}`,
        description: "",
        isVr: false,
        actors: [],
        tags: [],
        sourceFolder: folder,
        thumbnail: IMAGE,
        screenshots: [IMAGE, IMAGE],
      };
      return prefill;
    },
    file: async (prefill, fields) => {
      done.push(`file ${fields.videoCode} [${fields.categories.join(",")}] ${prefill.parts.map((part) => part.fileName).join("+")}`);
      return { videoId: 1, warnings: [] };
    },
    setThumbnail: async () => {
      done.push("thumbnail");
    },
    addScreenshot: async () => {
      done.push("screenshot");
    },
    eraseFolder: async (folder) => {
      done.push(`erase ${path.basename(folder)}`);
      return folder;
    },
    grabFrame: async () => {
      done.push("grab");
      return IMAGE;
    },
    partPath: (prefill, fileName) => path.join(prefill.sourceFolder ?? "", fileName),
  };
  return { steps, done };
}

async function run(items: IntakeMetadataItem[], cleanUpInput = true) {
  const { files, prep } = setup();
  const { steps: base, done } = fakeBase(files);
  const queue = queueItemsFor(items, OUTPUT);
  const registry = new VideoAutopilotJobRegistry();
  const { reporter } = registry.create(queue, "min", true)!;
  const steps = intakeWithMetadataSteps(base, {
    inputPath: INPUT,
    outputPath: OUTPUT,
    items,
    cleanUpInput,
    downloadScreenshots: true,
    prep,
    reporter,
  });
  const outcome = await runIntakeAutopilot(queue, steps, { shouldErase: () => true, categories: ["JAV", "VR"] }, reporter);
  const log = registry.snapshot()!.log.map((line) => line.text);
  return { files, done, outcome, log };
}

describe("queueItemsFor", () => {
  it("points each item at <output>/<ID>, labelled by its input name", () => {
    expect(
      queueItemsFor(
        [
          { kind: "file", name: "ABC-123 (my note).mp4" },
          { kind: "folder", name: "DEVR-066 (vr)" },
          { kind: "file", name: "no id here.mp4" },
        ],
        OUTPUT,
      ),
    ).toEqual([
      { kind: "folder", folder: path.join(OUTPUT, "ABC-123"), label: "ABC-123 (my note).mp4" },
      { kind: "folder", folder: path.join(OUTPUT, "DEVR-066"), label: "DEVR-066 (vr)" },
      { kind: "folder", folder: path.join(OUTPUT, "no id here.mp4"), label: "no id here.mp4" },
    ]);
  });
});

describe("intakeWithMetadataSteps", () => {
  it("prepares <output>/<ID> (video moved in, nfo, fanart), then files it and erases it", async () => {
    const { files, done, outcome, log } = await run([{ kind: "file", name: "ABC-123 (my note).mp4" }]);

    expect(outcome).toEqual({ filed: 1, skipped: 0, stopped: false });
    const folder = path.join(OUTPUT, "ABC-123");
    expect(files.read(path.join(folder, "ABC-123.mp4"))).toBeDefined();
    expect(files.read(path.join(folder, "fanart.jpg"))).toBeDefined();
    expect(String(files.read(path.join(folder, "ABC-123.nfo")))).toContain("<personal_note>my note</personal_note>");
    // Moved, not copied: the input is cleaned up.
    expect(files.read(path.join(INPUT, "ABC-123 (my note).mp4"))).toBeUndefined();
    // The Intake's steps, in order, on the prepared folder; its own screenshots, no frames grabbed.
    expect(done).toEqual(["prefill ABC-123", "file ABC-123 [JAV,VR] ABC-123.mp4", "thumbnail", "screenshot", "screenshot", "erase ABC-123"]);
    expect(log.some((line) => line.startsWith("ABC-123 (my note).mp4: Found on r18dev"))).toBe(true);
  });

  it("copies instead of moving when clean-up is off, leaving the input as it was", async () => {
    const { files, outcome } = await run([{ kind: "file", name: "ABC-123 (my note).mp4" }], false);
    expect(outcome.filed).toBe(1);
    expect(files.read(path.join(INPUT, "ABC-123 (my note).mp4"))).toBeDefined();
    expect(files.copies).toHaveLength(1);
  });

  it("does nothing for a video no source knows: input left, nothing built, nothing filed", async () => {
    const { files, done, outcome, log } = await run([{ kind: "file", name: "ZZZ-999.mp4" }]);

    expect(outcome).toEqual({ filed: 0, skipped: 1, stopped: false });
    expect(done).toEqual([]);
    expect(await files.exists(path.join(OUTPUT, "ZZZ-999"))).toBe(false);
    expect(files.read(path.join(INPUT, "ZZZ-999.mp4"))).toBeDefined();
    expect(log.some((line) => line.includes("Skipped ZZZ-999.mp4: nothing was done for this video"))).toBe(true);
  });

  it("takes a folder as one video: its .mp4 files are parts, kept by name, and the emptied folder goes", async () => {
    const { files, done, outcome } = await run([{ kind: "folder", name: "DEVR-066" }]);

    expect(outcome.filed).toBe(1);
    expect(files.read(path.join(OUTPUT, "DEVR-066", "part1.mp4"))).toBeDefined();
    expect(files.read(path.join(OUTPUT, "DEVR-066", "part2.mp4"))).toBeDefined();
    expect(await files.isFolder(path.join(INPUT, "DEVR-066"))).toBe(false);
    expect(done[1]).toBe("file DEVR-066 [JAV,VR] part1.mp4+part2.mp4");
  });

  it("skips a queued file that has left the input folder, and goes on to the next", async () => {
    const { outcome, log } = await run([
      { kind: "file", name: "GONE-001.mp4" },
      { kind: "file", name: "ABC-123 (my note).mp4" },
    ]);
    expect(outcome).toEqual({ filed: 1, skipped: 1, stopped: false });
    expect(log).toContain("Skipped GONE-001.mp4: it is no longer in the input folder.");
  });
});

describe("startIntakeWithMetadata", () => {
  const intakePorts = (libraryRoot = "/library") =>
    ({ files: { libraryRoot } }) as unknown as IntakeAutopilotPorts;
  const options = { startedBy: "min", readEraseSettings: () => ({ eraseSourceFolder: false, autoEraseSourceFolder: false }) };
  const request = {
    inputPath: INPUT,
    outputPath: OUTPUT,
    items: [{ kind: "file", name: "ABC-123 (my note).mp4" }],
    eraseAfterFiling: false,
    categories: [],
  };

  it("refuses an empty queue, a name with a path in it, no library folder and a folder outside the root", async () => {
    const { prep } = setup();
    const registry = new VideoAutopilotJobRegistry();
    const ports = { intake: intakePorts(), prep, root: ROOT };
    expect(await startIntakeWithMetadata({ ...request, items: [] }, ports, registry, options)).toEqual({
      ok: false,
      error: "The queue is empty.",
    });
    expect(
      (await startIntakeWithMetadata({ ...request, items: [{ kind: "file", name: "../x.mp4" }] }, ports, registry, options)).ok,
    ).toBe(false);
    expect(await startIntakeWithMetadata(request, { ...ports, intake: intakePorts("") }, registry, options)).toMatchObject({
      ok: false,
      error: expect.stringMatching(/No library folder/),
    });
    expect(await startIntakeWithMetadata({ ...request, inputPath: path.resolve("/elsewhere") }, ports, registry, options)).toMatchObject({
      ok: false,
      error: expect.stringMatching(/input folder has to be inside/),
    });
    expect(registry.snapshot()).toBeUndefined();
  });

  it("refuses a second run while one is going", async () => {
    const { prep } = setup();
    const registry = new VideoAutopilotJobRegistry();
    registry.create([], "someone", false);
    const result = await startIntakeWithMetadata(request, { intake: intakePorts(), prep, root: ROOT }, registry, options);
    expect(result).toMatchObject({ ok: false, error: expect.stringMatching(/already running/) });
  });
});
