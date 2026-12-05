import type { DecodedImage } from "@/lib/shared/image-upload";
import type { VideoImageProcessor } from "./ports";

/**
 * The `sharp` adapter for a video's thumbnail and screenshots: fit inside a box,
 * re-encode as JPEG. No decisions beyond that.
 *
 * Imported lazily for the reason `lib/clips/image-processor.ts` records: this class is
 * reached through `wiring.ts`, which every page imports, and a NAS build missing
 * sharp's libvips once filled the log with `ERR_DLOPEN_FAILED` on ordinary page views.
 * Deferred, the same broken install costs one failed upload and a readable message.
 *
 * Not re-exported from the barrel: `wiring.ts` imports it from here.
 */
export class SharpVideoImageProcessor implements VideoImageProcessor {
  private sharpModule?: (typeof import("sharp"))["default"];

  private async lib(): Promise<(typeof import("sharp"))["default"]> {
    if (!this.sharpModule) {
      try {
        this.sharpModule = (await import("sharp")).default;
      } catch (error) {
        throw new Error(
          "Image processing is unavailable on this server — the sharp module failed to load. " +
            "The picture was not saved; reinstall or redeploy so sharp matches this platform. " +
            `(${error instanceof Error ? error.message.split("\n")[0] : String(error)})`,
        );
      }
    }
    return this.sharpModule;
  }

  async shrinkToJpeg(image: DecodedImage, maxEdge: number): Promise<{ data: Buffer; width: number; height: number }> {
    const sharp = await this.lib();
    // `rotate()` with no argument applies the EXIF orientation, so a phone photo taken
    // sideways is stored the way it was seen. `withoutEnlargement` so a small picture
    // is not padded out with invented pixels. A GIF contributes its first frame.
    const { data, info } = await sharp(image.data)
      .rotate()
      .resize({ width: maxEdge, height: maxEdge, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 80, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });
    return { data, width: info.width, height: info.height };
  }
}
