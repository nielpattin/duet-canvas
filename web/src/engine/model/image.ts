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
