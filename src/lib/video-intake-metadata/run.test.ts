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
import { intakeWorkRoot, openIntakeWorkFolder, recoverIntakeWork, sweepIntakeWorkRun, workSlotName } from "./work-folder";

const ROOT = path.resolve("/share");
const INPUT = path.join(ROOT, "in");
const WORK = path.join(intakeWorkRoot(INPUT), "run-1");
const IMAGE: ImageUploadInput = { mimeType: "image/jpeg", base64Data: "AAAA" };

function setup() {
  const files = new FakeVideoPrepFileStore([ROOT, INPUT]);
  files.addFile(path.join(INPUT, "ABC-123 (my note).mp4"));
  files.addFile(path.join(INPUT, "ZZZ-999.mp4"));
  files.folders.add(path.join(INPUT, "DEVR-066"));
  files.addFile(path.join(INPUT, "DEVR-066", "part2.mp4"));
  files.addFile(path.join(INPUT, "DEVR-066", "part1.mp4"));
  const source = fakeSource({ "ABC-123": fakeMovie("ABC-123"), "DEVR-066": fakeMovie("DEVR-066") });
  return { files, prep: { files, source, covers: fakeCovers() } };
}

/**
 * The Intake's steps, faked: prefill reads the prepared folder's file names; filing takes
 * the videos out of it (as the real filing moves them into the library) unless `failFiling`.
 */
function fakeBase(files: FakeVideoPrepFileStore, failFiling: boolean) {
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
        tags: ["Parsed", "Solo"],
        sourceFolder: folder,
        thumbnail: IMAGE,
        screenshots: [IMAGE, IMAGE],
      };
      return prefill;
    },
    file: async (prefill, fields) => {
      if (failFiling) throw new Error(`${fields.videoCode} is already in the library`);
      done.push(`file ${fields.videoCode} [${fields.categories.join(",")}] ${prefill.parts.map((part) => part.fileName).join("+")}`);
      if (fields.tags.length > 0) done.push(`tags ${fields.tags.join(",")}`);
      for (const part of prefill.parts) await files.deleteFile(path.join(prefill.sourceFolder ?? "", part.fileName));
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

async function run(
  items: IntakeMetadataItem[],
  {
    cleanUpInput = true,
    failFiling = false,
    tags = [] as string[],
    inLibrary = {} as Record<string, string>,
  } = {},
) {
  const { files, prep } = setup();
  const { steps: base, done } = fakeBase(files, failFiling);
  const queue = queueItemsFor(items, WORK);
  const registry = new VideoAutopilotJobRegistry();
  const { reporter } = registry.create(queue, "min", false)!;
  await openIntakeWorkFolder(files, INPUT, WORK, items);
  const steps = intakeWithMetadataSteps(base, {
    inputPath: INPUT,
    workFolder: WORK,
    items,
    cleanUpInput,
    downloadScreenshots: true,
    prep,
    reporter,
    findExisting: (videoCode) =>
      inLibrary[videoCode] === undefined ? undefined : { id: 7, videoCode, title: inLibrary[videoCode] },
  });
  const outcome = await runIntakeAutopilot(
    queue,
    steps,
    { shouldErase: () => false, categories: ["JAV", "VR"], tags },
    reporter,
  );
  const log = () => registry.snapshot()!.log.map((line) => line.text);
  const sweep = () => sweepIntakeWorkRun(files, INPUT, WORK, (tone, text) => reporter.log(tone, text));
  return { files, done, outcome, log, sweep };
}

const slotOf = (item: IntakeMetadataItem) => path.join(WORK, workSlotName(item));

describe("queueItemsFor", () => {
  it("points each item at <work>/<slot>/<ID>, labelled by its input name", () => {
    const items: IntakeMetadataItem[] = [
      { kind: "file", name: "ABC-123 (my note).mp4" },
      { kind: "folder", name: "DEVR-066 (vr)" },
      { kind: "file", name: "no id here.mp4" },
    ];
    expect(queueItemsFor(items, WORK)).toEqual([
      { kind: "folder", folder: path.join(WORK, "file-ABC-123 (my note).mp4", "ABC-123"), label: "ABC-123 (my note).mp4" },
      { kind: "folder", folder: path.join(WORK, "folder-DEVR-066 (vr)", "DEVR-066"), label: "DEVR-066 (vr)" },
      { kind: "folder", folder: path.join(WORK, "file-no id here.mp4", "no id here.mp4"), label: "no id here.mp4" },
    ]);
  });
});

describe("intakeWithMetadataSteps", () => {
  const abc: IntakeMetadataItem = { kind: "file", name: "ABC-123 (my note).mp4" };

  it("prepares <slot>/<ID> inside the input (video moved in, nfo, fanart), then files it", async () => {
    const { files, done, outcome, log } = await run([abc]);

    expect(outcome).toEqual({ filed: 1, skipped: 0, stopped: false });
    const folder = path.join(slotOf(abc), "ABC-123");
    expect(files.read(path.join(folder, "fanart.jpg"))).toBeDefined();
    expect(String(files.read(path.join(folder, "ABC-123.nfo")))).toContain("<personal_note>my note</personal_note>");
    // Moved, not copied: the input is cleaned up.
    expect(files.read(path.join(INPUT, "ABC-123 (my note).mp4"))).toBeUndefined();
    // The Intake's steps, in order, on the prepared folder; its own screenshots, no frames grabbed, no per-video erase.
    expect(done).toEqual([
      "prefill ABC-123",
      "file ABC-123 [JAV,VR] ABC-123.mp4",
      "tags Parsed,Solo",
      "thumbnail",
      "screenshot",
      "screenshot",
    ]);
    expect(log().some((line) => line.startsWith("ABC-123 (my note).mp4: Found on r18dev"))).toBe(true);
  });

  it("removes the working folder, and .intake-work, once the run is swept", async () => {
    const { files, sweep } = await run([abc]);
    await sweep();
    expect(await files.isFolder(WORK)).toBe(false);
    expect(await files.isFolder(intakeWorkRoot(INPUT))).toBe(false);
  });

  it("puts a video that could not be filed back in the input under its own name", async () => {
    const { files, outcome, log, sweep } = await run([abc], { failFiling: true });
    expect(outcome.skipped).toBe(1);
    await sweep();
    expect(files.read(path.join(INPUT, "ABC-123 (my note).mp4"))).toBeDefined();
    expect(await files.isFolder(intakeWorkRoot(INPUT))).toBe(false);
    expect(log()).toContain("Put ABC-123 (my note).mp4 back in the input folder.");
  });

  it("copies instead of moving when clean-up is off; an unfiled copy is dropped, the original kept", async () => {
    const { files, outcome, sweep } = await run([abc], { cleanUpInput: false, failFiling: true });
    expect(outcome.skipped).toBe(1);
    expect(files.copies).toHaveLength(1);
    await sweep();
    expect(files.read(path.join(INPUT, "ABC-123 (my note).mp4"))).toBeDefined();
    expect(files.moves.some((move) => move.endsWith(path.join(INPUT, "ABC-123 (my note).mp4")))).toBe(false);
    expect(await files.isFolder(intakeWorkRoot(INPUT))).toBe(false);
  });

  it("does nothing for a video no source knows: input left, nothing built, nothing filed", async () => {
    const zzz: IntakeMetadataItem = { kind: "file", name: "ZZZ-999.mp4" };
    const { files, done, outcome, log } = await run([zzz]);

    expect(outcome).toEqual({ filed: 0, skipped: 1, stopped: false });
    expect(done).toEqual([]);
    expect(await files.exists(path.join(slotOf(zzz), "ZZZ-999"))).toBe(false);
    expect(files.read(path.join(INPUT, "ZZZ-999.mp4"))).toBeDefined();
    expect(log().some((line) => line.includes("Skipped ZZZ-999.mp4: nothing was done for this video"))).toBe(true);
  });

  it("takes a folder as one video: parts kept by name; unfiled, they go back into a re-made input folder", async () => {
    const devr: IntakeMetadataItem = { kind: "folder", name: "DEVR-066" };
    const { files, outcome, sweep } = await run([devr], { failFiling: true });

    expect(outcome.skipped).toBe(1);
    expect(files.read(path.join(slotOf(devr), "DEVR-066", "part1.mp4"))).toBeDefined();
    expect(await files.isFolder(path.join(INPUT, "DEVR-066"))).toBe(false);
    await sweep();
    expect(files.read(path.join(INPUT, "DEVR-066", "part1.mp4"))).toBeDefined();
    expect(files.read(path.join(INPUT, "DEVR-066", "part2.mp4"))).toBeDefined();
    expect(await files.isFolder(WORK)).toBe(false);
  });

  it("files a folder's parts together", async () => {
    const { done, outcome } = await run([{ kind: "folder", name: "DEVR-066" }]);
    expect(outcome.filed).toBe(1);
    expect(done[1]).toBe("file DEVR-066 [JAV,VR] part1.mp4+part2.mp4");
  });

  it("adds the Autopilot tags after the parsed ones, a tag it already has kept once (2026-12-29)", async () => {
    const { done } = await run([abc], { tags: ["Favourite", "solo"] });
    expect(done).toContain("tags Parsed,Solo,Favourite");
  });

  it("does nothing for an ID already in the library: no lookup, input left, the holder named (2026-12-29)", async () => {
    const zzzInLibrary: IntakeMetadataItem = { kind: "file", name: "ZZZ-999.mp4" };
    const { files, done, outcome, log } = await run([abc, zzzInLibrary], { inLibrary: { "ABC-123": "Old title" } });

    // ABC-123 is filed already; ZZZ-999 is not (and no source knows it) — both skipped, nothing filed.
    expect(outcome).toEqual({ filed: 0, skipped: 2, stopped: false });
    expect(done).toEqual([]);
    expect(files.read(path.join(INPUT, "ABC-123 (my note).mp4"))).toBeDefined();
    expect(await files.exists(path.join(slotOf(abc), "ABC-123"))).toBe(false);
    expect(log()).toContain(
      "Skipped ABC-123 (my note).mp4: ABC-123 is already in the library as “Old title” — nothing was looked up or moved.",
    );
    expect(log().some((line) => line.startsWith("ABC-123 (my note).mp4: Found on"))).toBe(false);
  });

  it("skips a queued file that has left the input folder, and goes on to the next", async () => {
    const { outcome, log } = await run([{ kind: "file", name: "GONE-001.mp4" }, abc]);
    expect(outcome).toEqual({ filed: 1, skipped: 1, stopped: false });
    expect(log()).toContain("Skipped GONE-001.mp4: it is no longer in the input folder.");
  });
});

describe("sweepIntakeWorkRun and recoverIntakeWork", () => {
  const lines: string[] = [];
  const log = (_tone: string, text: string) => void lines.push(text);

  it("keeps a slot, never deleting the video, when a different file has taken its name in the input", async () => {
    const { files } = setup();
    const item: IntakeMetadataItem = { kind: "file", name: "ABC-123 (my note).mp4" }; // in the input: 1000 bytes
    await openIntakeWorkFolder(files, INPUT, WORK, [item]);
    files.folders.add(path.join(slotOf(item), "ABC-123"));
    files.addFile(path.join(slotOf(item), "ABC-123", "ABC-123.mp4"), new Uint8Array(5));

    await sweepIntakeWorkRun(files, INPUT, WORK, log);
    expect(files.read(path.join(slotOf(item), "ABC-123", "ABC-123.mp4"))).toBeDefined();
    expect(await files.isFolder(WORK)).toBe(true);
    expect(lines.some((line) => line.includes("differs from the one in"))).toBe(true);
  });

  it("puts back what an interrupted run left before a new one starts", async () => {
    const { files } = setup();
    const item: IntakeMetadataItem = { kind: "file", name: "LEFT-001 (x).mp4" };
    const old = path.join(intakeWorkRoot(INPUT), "run-0");
    await openIntakeWorkFolder(files, INPUT, old, [item]);
    files.folders.add(path.join(old, workSlotName(item), "LEFT-001"));
    files.addFile(path.join(old, workSlotName(item), "LEFT-001", "LEFT-001.mp4"));

    expect(await recoverIntakeWork(files, INPUT, log)).toBe(1);
    expect(files.read(path.join(INPUT, "LEFT-001 (x).mp4"))).toBeDefined();
    expect(await files.isFolder(intakeWorkRoot(INPUT))).toBe(false);
    expect(await recoverIntakeWork(files, INPUT, log)).toBe(0);
  });
});

describe("startIntakeWithMetadata", () => {
  const intakePorts = (libraryRoot = "/library") =>
    ({ files: { libraryRoot } }) as unknown as IntakeAutopilotPorts;
  const options = { startedBy: "min" };
  const request = {
    inputPath: INPUT,
    items: [{ kind: "file", name: "ABC-123 (my note).mp4" }],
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

  it("refuses a second run while one is going, and touches no folder", async () => {
    const { files, prep } = setup();
    const registry = new VideoAutopilotJobRegistry();
    registry.create([], "someone", false);
    const result = await startIntakeWithMetadata(request, { intake: intakePorts(), prep, root: ROOT }, registry, options);
    expect(result).toMatchObject({ ok: false, error: expect.stringMatching(/already running/) });
    expect(await files.isFolder(intakeWorkRoot(INPUT))).toBe(false);
  });
});
