export const FONT_NAMES = ["draw", "sans", "serif", "mono"] as const;
export type FontName = (typeof FONT_NAMES)[number];

export const FONT_FAMILY: Record<FontName, string> = {
  draw: "'Shantell Sans Informal', cursive",
  sans: "'IBM Plex Sans', sans-serif",
  serif: "'IBM Plex Serif', serif",
  mono: "'IBM Plex Mono', monospace",
};

/** The CSS stack for a stored shape font, defaulting to the reference's draw font. */
export function fontFamily(name: unknown): string {
  return FONT_FAMILY[name as FontName] ?? FONT_FAMILY.draw;
}
