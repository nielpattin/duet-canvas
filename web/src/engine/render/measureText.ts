let context: CanvasRenderingContext2D | null = null;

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
  if (typeof document === "undefined") {
    const perLine = Math.max(1, Math.floor(width / (fontSize * 0.55)));
    return (
      text
        .split("\n")
        .reduce((count, line) => count + Math.max(1, Math.ceil(line.length / perLine)), 0) *
      lineHeight
    );
  }
  context ??= document.createElement("canvas").getContext("2d");
  if (!context) return lineHeight;
  context.font = `${fontSize}px ${fontFamily}`;
  const lines = text.split("\n").reduce((count, paragraph) => {
    const measured = context!.measureText(paragraph).width;
    return count + Math.max(1, Math.ceil(measured / width));
  }, 0);
  return lines * lineHeight;
}
