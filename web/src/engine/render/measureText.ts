let context: CanvasRenderingContext2D | null = null;

function measuringContext(): CanvasRenderingContext2D | null {
  if (typeof document === "undefined") return null;
  context ??= document.createElement("canvas").getContext("2d");
  return context;
}

// Browser text measurement for auto-grown text shapes and culling. The CSS
// still performs the final layout; this is only the model-side height.
export function measureTextHeight({
  text,
  width,
  fontSize,
  fontFamily,
  lineHeight,
}: {
  text: string;
  width: number;
  fontSize: number;
  fontFamily: string;
  lineHeight: number;
}): number {
  if (width <= 0) return lineHeight;
  const context = measuringContext();
  if (!context) {
    const perLine = Math.max(1, Math.floor(width / (fontSize * 0.55)));
    return (
      text
        .split("\n")
        .reduce((count, line) => count + Math.max(1, Math.ceil(line.length / perLine)), 0) *
      lineHeight
    );
  }
  context.font = `${fontSize}px ${fontFamily}`;
  const lines = text.split("\n").reduce((count, paragraph) => {
    const measured = context.measureText(paragraph).width;
    return count + Math.max(1, Math.ceil(measured / width));
  }, 0);
  return lines * lineHeight;
}

/** Width of one line in the same font the canvas renders with. */
export function measureTextWidth({
  text,
  fontSize,
  fontFamily,
  fontWeight = 400,
}: {
  text: string;
  fontSize: number;
  fontFamily: string;
  fontWeight?: number;
}): number {
  const context = measuringContext();
  if (!context) return text.length * fontSize * 0.55;
  context.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
  return context.measureText(text).width;
}
