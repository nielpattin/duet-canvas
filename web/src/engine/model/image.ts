/** Pixel art is small by nature; a photo this small is rare. */
const PIXEL_ART_MAX_SOURCE = 256;

/**
 * Whether an image should keep hard pixel edges instead of being smoothed.
 *
 * Small source images are usually sprites or icons. Smoothing them turns crisp
 * pixels into mush, so they get nearest-neighbour scaling while they are shown
 * at or above their natural size. Downscaling always uses the smooth filter.
 */
export function isPixelArt(
  source: { w: number; h: number },
  display: { w: number; h: number },
): boolean {
  const longest = Math.max(source.w, source.h);
  if (longest <= 0 || longest > PIXEL_ART_MAX_SOURCE) return false;
  return display.w >= source.w && display.h >= source.h;
}

/** Keep uploads small enough to move over the local server without stalling it. */
export const MAX_IMAGE_BYTES = 25 * 1024 * 1024;

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);

/** Why this file cannot be added as an image, or null when it can. */
export function imageUploadProblem(file: { type: string; size: number }): string | null {
  if (!IMAGE_TYPES.has(file.type)) return "Only PNG, JPEG, GIF and WebP images can be added.";
  if (file.size > MAX_IMAGE_BYTES)
    return `That image is ${(file.size / 1024 / 1024).toFixed(1)} MB. The limit is 25 MB.`;
  return null;
}

export type Pixelation = "force" | "auto" | "smooth";

/**
 * How an image should be scaled: an explicit per-image choice, or the small
 * source heuristic when the shape has no preference.
 */
export function pixelationFor(
  meta: { pixelated?: boolean },
  source: { w: number; h: number },
  display: { w: number; h: number },
): Pixelation {
  if (meta.pixelated === true) return "force";
  if (meta.pixelated === false) return "smooth";
  return isPixelArt(source, display) ? "auto" : "smooth";
}
