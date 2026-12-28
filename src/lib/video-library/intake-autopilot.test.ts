import { describe, expect, it } from "vitest";
import type { ImageUploadInput } from "@/lib/shared/image-upload";
import { VideoAutopilotJobRegistry, type AutopilotJobReporter } from "./autopilot-job-registry";
import { runIntakeAutopilot, serverAutopilotInputSchema, type AutopilotSteps } from "./intake-autopilot";
import type { IntakeQueueItem } from "./intake-queue";
import type { IntakePrefill } from "./types";

const folder = (path: string): IntakeQueueItem => ({ kind: "folder", folder: path, label: path.slice(1) });
const picked: IntakeQueueItem = { kind: "pick", pickFolder: "", fileNames: ["P-1.mp4"], label: "P-1.mp4" };
const IMAGE: ImageUploadInput = { mimeType: "image/jpeg", base64Data: "AAAA" };

function prefillOf(item: IntakeQueueItem, overrides: Partial<IntakePrefill> = {}): IntakePrefill {
  const code = item.label.toUpperCase();
  return {
    parts: [{ fileName: `${code}.mp4`, byteSize: 1, durationSeconds: 100, problems: [] }],
    durationSeconds: 100,
    videoCode: code,
    title: `Title ${code}`,
    description: "",
    isVr: false,
    actors: [],
    tags: [],
    sourceFolder: item.kind === "folder" ? item.folder : "/intake",
    pickFolder: item.kind === "pick" ? item.pickFolder : undefined,
    ...overrides,
  };
}

/** Fake steps that record what was done, with failures switchable per call. */
function fakeSteps(options: {
  prefill?: (item: IntakeQueueItem) => IntakePrefill;
  failFile?: boolean;
  failGrab?: boolean;
  failErase?: boolean;
} = {}) {
  const done: string[] = [];
  let nextId = 1;
  const steps: AutopilotSteps = {
    prefill: async (item) => {
      if (item.label === "broken") throw new Error("That folder could not be read");
      return options.prefill?.(item) ?? prefillOf(item);
    },
    file: async (prefill, fields) => {
      if (options.failFile) throw new Error("ABP is already in the library");
      done.push(`file ${fields.videoCode} [${fields.categories.join(",")}]`);
      return { videoId: nextId++, warnings: prefill.pickFolder !== undefined ? ["P-1.jpg could not be deleted"] : [] };
    },
    setThumbnail: async (videoId) => {
      done.push(`thumbnail #${videoId}`);
    },
    addScreenshot: async (videoId) => {
      done.push(`screenshot #${videoId}`);
    },
    eraseFolder: async (path) => {
      if (options.failErase) throw new Error("busy");
      done.push(`erase ${path}`);
      return path;
    },
    grabFrame: async (path, seconds) => {
      if (options.failGrab) throw new Error("ffmpeg could not be started");
      done.push(`grab ${path} @${seconds.toFixed(2)}`);
      return IMAGE;
    },
    partPath: (prefill, fileName) => `${prefill.sourceFolder}/${fileName}`,
  };
  return { steps, done };
}

function reporterFor(items: IntakeQueueItem[]) {
  const registry = new VideoAutopilotJobRegistry();
  const { id, reporter } = registry.create(items, "min", false)!;
  const texts = () => registry.snapshot()!.log.map((line) => line.text).slice(1);
  return { registry, id, reporter, texts };
}

describe("runIntakeAutopilot", () => {
  it("files each video with two sample screenshots and a 5th-frame thumbnail, then erases", async () => {
    const items = [folder("/abp-1")];
    const { steps, done } = fakeSteps();
    const { reporter, texts, registry } = reporterFor(items);
    const outcome = await runIntakeAutopilot(items, steps, { shouldErase: () => true, random: () => 0 }, reporter);

    expect(outcome).toEqual({ filed: 1, skipped: 0, stopped: false });
    expect(done).toEqual([
      "grab /abp-1/ABP-1.mp4 @15.00",
      "grab /abp-1/ABP-1.mp4 @50.00",
      "grab /abp-1/ABP-1.mp4 @0.15",
      "file ABP-1 [JAV]",
      "thumbnail #1",
      "screenshot #1",
      "screenshot #1",
      "erase /abp-1",
    ]);
    expect(texts()).toEqual([
      "abp-1: form filled from the parsed data.",
      "abp-1: 2 sample screenshots captured.",
      "abp-1: thumbnail taken from frame 5.",
      "ABP-1 - Title ABP-1 is saved.",
      "Erased /abp-1.",
    ]);
    expect(registry.snapshot()?.filed).toBe(1);
  });

  it("uses the folder's own <ID>_SS_## screenshots and grabs no frames (2026-12-27)", async () => {
    const items = [folder("/abp-2")];
    const { steps, done } = fakeSteps({
      prefill: (item) => prefillOf(item, { thumbnail: IMAGE, screenshots: [IMAGE, IMAGE] }),
    });
    const { reporter, texts } = reporterFor(items);
    await runIntakeAutopilot(items, steps, { shouldErase: () => false, random: () => 0 }, reporter);
    expect(done.filter((step) => step.startsWith("grab"))).toEqual([]);
    expect(done.filter((step) => step === "screenshot #1")).toHaveLength(2);
    expect(texts()).toContain("abp-2: 2 screenshots from the folder (no frames grabbed).");
  });

  it("keeps the parsed thumbnail, and never erases picked files", async () => {
    const { steps, done } = fakeSteps({ prefill: (item) => prefillOf(item, { thumbnail: IMAGE }) });
    const { reporter, texts } = reporterFor([picked]);
    await runIntakeAutopilot([picked], steps, { shouldErase: () => true, random: () => 0 }, reporter);
    expect(done.filter((step) => step.startsWith("grab"))).toHaveLength(2);
    expect(done).not.toContain("erase /intake");
    expect(texts()).toContain("P-1.jpg could not be deleted");
  });

  it("skips what can't be read or filed, and goes on", async () => {
    const items = [folder("/broken"), folder("/untitled"), folder("/abp-2")];
    const { steps } = fakeSteps({
      prefill: (item) => prefillOf(item, item.label === "untitled" ? { title: " " } : {}),
      failFile: true,
    });
    const { reporter, texts } = reporterFor(items);
    const outcome = await runIntakeAutopilot(items, steps, { shouldErase: () => false, random: () => 0 }, reporter);
    expect(outcome).toEqual({ filed: 0, skipped: 3, stopped: false });
    const log = texts();
    expect(log).toContain("Skipped broken: That folder could not be read.");
    expect(log).toContain("Skipped untitled: no title could be parsed.");
    expect(log).toContain("abp-2: ABP is already in the library.");
    expect(log).toContain("Skipped abp-2.");
  });

  it("files without pictures when ffmpeg fails, and says so", async () => {
    const { steps, done } = fakeSteps({ failGrab: true });
    const { reporter, texts } = reporterFor([folder("/abp-3")]);
    const outcome = await runIntakeAutopilot([folder("/abp-3")], steps, { shouldErase: () => false }, reporter);
    expect(outcome.filed).toBe(1);
    expect(done).toEqual(["file ABP-3 [JAV]"]);
    expect(texts()).toContain("abp-3: screenshots not taken — ffmpeg could not be started");
    expect(texts()).toContain("abp-3: no thumbnail — ffmpeg could not be started");
  });

  it("reports a refused erase as a warning; the video stays filed", async () => {
    const { steps } = fakeSteps({ failErase: true });
    const { reporter, texts } = reporterFor([folder("/abp-4")]);
    const outcome = await runIntakeAutopilot([folder("/abp-4")], steps, { shouldErase: () => true }, reporter);
    expect(outcome.filed).toBe(1);
    expect(texts().at(-1)).toBe("The folder was not erased: busy");
  });

  it("files every video under the Queue card's categories (2026-12-27)", async () => {
    const items = [folder("/abp-7"), folder("/abp-8")];
    const { steps, done } = fakeSteps();
    const { reporter } = reporterFor(items);
    await runIntakeAutopilot(items, steps, { shouldErase: () => false, categories: ["Drama", "JAV"] }, reporter);
    expect(done.filter((step) => step.startsWith("file"))).toEqual(["file ABP-7 [Drama,JAV]", "file ABP-8 [Drama,JAV]"]);
  });

  it("stops before the next video once Stop is pressed", async () => {
    const items = [folder("/abp-5"), folder("/abp-6")];
    const { steps, done } = fakeSteps();
    const { registry, id, reporter } = reporterFor(items);
    const stopping: AutopilotJobReporter = {
      ...reporter,
      itemDone: (outcome) => {
        reporter.itemDone(outcome);
        registry.stop(id);
      },
    };
    const outcome = await runIntakeAutopilot(items, steps, { shouldErase: () => false }, stopping);
    expect(outcome).toEqual({ filed: 1, skipped: 0, stopped: true });
    expect(done.some((step) => step.includes("ABP-6"))).toBe(false);
    expect(registry.snapshot()?.remaining.map((item) => item.label)).toEqual(["abp-6"]);
  });
});

describe("serverAutopilotInputSchema", () => {
  it("takes queued items and the erase answer, and refuses an empty queue", () => {
    expect(serverAutopilotInputSchema.safeParse({ items: [picked], eraseAfterFiling: false }).success).toBe(true);
    expect(serverAutopilotInputSchema.safeParse({ items: [], eraseAfterFiling: false }).success).toBe(false);
    expect(serverAutopilotInputSchema.safeParse({ items: [{ kind: "pick", pickFolder: "", fileNames: [] }], eraseAfterFiling: false }).success).toBe(false);
  });

  it("takes the category pick: JAV when absent or empty, refused when out of shape (2026-12-27)", () => {
    const parse = (categories?: unknown) =>
      serverAutopilotInputSchema.safeParse({ items: [picked], eraseAfterFiling: false, categories });
    expect(parse().data?.categories).toEqual(["JAV"]);
    expect(parse([]).data?.categories).toEqual(["JAV"]);
    expect(parse(["Drama", " drama ", "JAV"]).data?.categories).toEqual(["Drama", "JAV"]);
    expect(parse(["x".repeat(61)]).success).toBe(false);
  });
});
