import type { Box, Point } from "../model/geometry.ts";

// Arrow label metrics taken from the reference: the label wraps at 64 page
// units, sits on the arrow's path and is drawn over a matching gap in the
// arrow body.
export const ARROW_LABEL_WIDTH = 64;
export const ARROW_LABEL_FONT_SIZE = 20;
export const ARROW_LABEL_LINE_HEIGHT = 27;
export const ARROW_LABEL_PADDING = 4.25;

export type MeasureText = (text: string) => number;

export interface ArrowLabelLayout {
  lines: string[];
  box: Box;
}

/** Greedy word wrap with the same 64-unit column the reference label uses. */
export function wrapArrowLabel(text: string, measure: MeasureText): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(" ")) {
      const candidate = line ? `${line} ${word}` : word;
      if (measure(candidate) <= ARROW_LABEL_WIDTH) {
        line = candidate;
        continue;
      }
      if (line) {
        lines.push(line);
        line = "";
      }
      if (measure(word) <= ARROW_LABEL_WIDTH) {
        line = word;
        continue;
      }
      // A single word wider than the column breaks between characters.
      let chunk = "";
      for (const character of word) {
        if (chunk && measure(chunk + character) > ARROW_LABEL_WIDTH) {
          lines.push(chunk);
          chunk = character;
        } else {
          chunk += character;
        }
      }
      line = chunk;
    }
    lines.push(line);
  }
  return lines;
}

/** The label box centred on `center`, including the reference's padding. */
export function layoutArrowLabel(
  text: string,
  center: Point,
  measure: MeasureText,
): ArrowLabelLayout {
  const trimmed = text.trim();
  const lines = trimmed ? wrapArrowLabel(trimmed, measure) : [];
  let contentWidth = 0;
  for (const line of lines) contentWidth = Math.max(contentWidth, measure(line));
  const width = Math.min(ARROW_LABEL_WIDTH, contentWidth) + ARROW_LABEL_PADDING * 2;
  const height = Math.max(1, lines.length) * ARROW_LABEL_LINE_HEIGHT + ARROW_LABEL_PADDING * 2;
  return {
    lines,
    box: {
      x: center.x - width / 2,
      y: center.y - height / 2,
      w: width,
      h: height,
    },
  };
}
