import { spawn } from "node:child_process";
import { access } from "node:fs/promises";
import type { VideoFrameGrabber } from "./ports";

// The ffmpeg adapter for `VideoFrameGrabber` (Min, 2026-12-22): "Autopilot on server"
// grabs its screenshots and thumbnail with it, since the server has no browser to draw a
// `<video>` onto a canvas.
//
// Which ffmpeg: Configuration → Intake → "ffmpeg path" when set; otherwise the first of
// FFMPEG_CANDIDATES that exists — the SynoCommunity packages' paths first (ffmpeg 8, then
// 7), then the usual Linux spots — and last a bare `ffmpeg` on the PATH (the dev box).
//
// Not re-exported from the barrel: `wiring.ts` imports it from here, like the sharp
// adapter, so no client bundle can reach `child_process`.

/** Where ffmpeg is looked for when no path is configured, in order. */
export const FFMPEG_CANDIDATES = [
  "/var/packages/ffmpeg8/target/bin/ffmpeg",
  "/var/packages/ffmpeg7/target/bin/ffmpeg",
  "/var/packages/ffmpeg/target/bin/ffmpeg",
  "/usr/local/bin/ffmpeg",
  "/usr/bin/ffmpeg",
];

/** How long one frame may take. An 8K frame on the NAS's ARM cores is slow, not this slow. */
const GRAB_TIMEOUT_MS = 120_000;
const VERSION_TIMEOUT_MS = 15_000;

/** The last of ffmpeg's error output kept for a message. */
const STDERR_TAIL = 400;

export class FfmpegFrameGrabber implements VideoFrameGrabber {
  /** @param configuredPath Configuration's "ffmpeg path"; `""` = find it. */
  constructor(private readonly configuredPath: string) {}

  private async executable(): Promise<string> {
    if (this.configuredPath.trim() !== "") return this.configuredPath.trim();
    for (const candidate of FFMPEG_CANDIDATES) {
      try {
        await access(candidate);
        return candidate;
      } catch {
        // Not there; try the next.
      }
    }
    return "ffmpeg";
  }

  async grabFrame(absolutePath: string, seconds: number, maxEdge: number): Promise<Buffer> {
    const executable = await this.executable();
    const args = [
      "-hide_banner",
      "-loglevel",
      "error",
      // Before -i: seek on the input, so only the stretch from the last keyframe is decoded.
      "-ss",
      Math.max(0, seconds).toFixed(3),
      "-i",
      absolutePath,
      "-frames:v",
      "1",
      // Fit inside maxEdge × maxEdge, keeping the shape; the even sizes keep the encoder happy.
      "-vf",
      `scale=w=${maxEdge}:h=${maxEdge}:force_original_aspect_ratio=decrease:force_divisible_by=2`,
      // Two threads: the NAS has four cores and the app has other work.
      "-threads",
      "2",
      "-f",
      "image2",
      "-c:v",
      "mjpeg",
      "-q:v",
      "3",
      "pipe:1",
    ];
    const { stdout } = await run(executable, args, GRAB_TIMEOUT_MS);
    if (stdout.length === 0) throw new Error(`ffmpeg returned no frame at ${seconds.toFixed(1)} s.`);
    return stdout;
  }

  async version(): Promise<string> {
    const executable = await this.executable();
    const { stdout } = await run(executable, ["-hide_banner", "-version"], VERSION_TIMEOUT_MS);
    const first = stdout.toString("utf8").split(/\r?\n/)[0] ?? "";
    return `${first.trim() || "ffmpeg answered"} (${executable})`;
  }
}

/** Runs a program to the end, its output collected; refuses on a bad exit, a spawn error or the timeout. */
function run(executable: string, args: string[], timeoutMs: number): Promise<{ stdout: Buffer }> {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(executable, args, { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    } catch (error) {
      reject(new Error(`ffmpeg could not be started (${executable}): ${error instanceof Error ? error.message : String(error)}`));
      return;
    }
    const out: Buffer[] = [];
    let err = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error(`ffmpeg took longer than ${Math.round(timeoutMs / 1000)} s and was stopped.`));
    }, timeoutMs);
    child.stdout.on("data", (chunk: Buffer) => out.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => {
      err = (err + chunk.toString("utf8")).slice(-STDERR_TAIL);
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(
        new Error(
          `ffmpeg could not be started (${executable}) — set its path in Configuration → Intake. ${error.message}`,
        ),
      );
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve({ stdout: Buffer.concat(out) });
      else reject(new Error(`ffmpeg failed (exit ${code ?? "killed"}): ${err.trim() || "no message"}`));
    });
  });
}
