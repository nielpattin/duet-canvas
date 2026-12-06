import { b64Vecs, createShapeId, type TLShape } from "@tldraw/tlschema";
import type { IndexKey } from "@tldraw/utils";
import type { Point } from "../model/geometry.ts";
import type { CanvasEditor, ToolStyle } from "../editor.ts";

export const DEFAULT_TOOL_STYLES: Record<string, ToolStyle> = {
  geo: { color: "blue", fill: "none", dash: "draw", size: "m", font: "draw" },
  line: { color: "black", dash: "draw", size: "m" },
  arrow: { color: "black", fill: "none", dash: "draw", size: "m", font: "draw", kind: "arc" },
  note: { color: "yellow", size: "m", font: "draw" },
  text: { color: "black", size: "m", font: "draw" },
  highlight: { color: "yellow", size: "m" },
  frame: { color: "black" },
  draw: { color: "black", fill: "none", dash: "draw", size: "m" },
};

export function toolStyle(editor: CanvasEditor, tool: string): ToolStyle {
  const kind = tool.startsWith("geo:") ? "geo" : tool;
  return { ...DEFAULT_TOOL_STYLES[kind], ...editor.stylePreferences.get()[kind] };
}

const pick = <T extends string>(
  style: ToolStyle | undefined,
  key: keyof ToolStyle,
  fallback: T,
): T => (style?.[key] as T | undefined) ?? fallback;

const base = (pageId: string, index: IndexKey) => ({
  id: createShapeId(),
  typeName: "shape",
  x: 0,
  y: 0,
  rotation: 0,
  index,
  parentId: pageId,
  isLocked: false,
  opacity: 1,
  meta: {},
});

export function createDrawShape(
  points: Point[],
  pageId: string,
  index: IndexKey,
  highlight = false,
  style?: ToolStyle,
): TLShape {
  const encoded = highlight
    ? b64Vecs.encodePoints2D(points.map((point) => ({ ...point, z: 0.5 })))
    : b64Vecs.encodePoints(points.map((point) => ({ ...point, z: 0.5 })));
  return {
    ...base(pageId, index),
    type: highlight ? "highlight" : "draw",
    props: highlight
      ? {
          color: pick(style, "color", "yellow"),
          size: pick(style, "size", "m"),
          segments: [{ type: "free", path: encoded, dim: 2 }],
          isComplete: true,
          isPen: false,
          scale: 1,
          scaleX: 1,
          scaleY: 1,
        }
      : {
          color: pick(style, "color", "black"),
          fill: pick(style, "fill", "none"),
          dash: pick(style, "dash", "draw"),
          size: pick(style, "size", "m"),
          segments: [{ type: "free", path: encoded }],
          isComplete: true,
          isClosed: false,
          isPen: false,
          scale: 1,
          scaleX: 1,
          scaleY: 1,
        },
  } as unknown as TLShape;
}

export function updateFreehand(shape: TLShape, points: Point[], highlight = false): TLShape {
  const encoded = highlight
    ? b64Vecs.encodePoints2D(points.map((point) => ({ ...point, z: 0.5 })))
    : b64Vecs.encodePoints(points.map((point) => ({ ...point, z: 0.5 })));
  const props = shape.props as Record<string, unknown>;
  return {
    ...shape,
    props: {
      ...props,
      segments: [{ ...(props.segments as Array<Record<string, unknown>>)[0], path: encoded }],
    },
  } as TLShape;
}

export function createLineShape(
  start: Point,
  end: Point,
  pageId: string,
  index: IndexKey,
  style?: ToolStyle,
): TLShape {
  return {
    ...base(pageId, index),
    type: "line",
    props: {
      color: pick(style, "color", "black"),
      dash: pick(style, "dash", "draw"),
      size: pick(style, "size", "m"),
      spline: "line",
      points: {
        start: { id: "start", index: "a1", ...start },
        end: { id: "end", index: "a2", ...end },
      },
      scale: 1,
    },
  } as unknown as TLShape;
}

export function updateLine(shape: TLShape, end: Point): TLShape {
  const props = shape.props as {
    points: Record<string, { id: string; index: string; x: number; y: number }>;
  };
  const points = { ...props.points };
  points.end = { ...points.end!, x: end.x, y: end.y };
  return { ...shape, props: { ...props, points } } as TLShape;
}

export function createFrameShape(
  point: Point,
  pageId: string,
  index: IndexKey,
  style?: ToolStyle,
): TLShape {
  return {
    ...base(pageId, index),
    type: "frame",
    x: point.x,
    y: point.y,
    props: { w: 1, h: 1, name: "Frame", color: pick(style, "color", "black") },
  } as unknown as TLShape;
}

const emptyRichText = { type: "doc", content: [{ type: "paragraph" }] };

export function createNoteShape(
  point: Point,
  pageId: string,
  index: IndexKey,
  style?: ToolStyle,
): TLShape {
  return {
    ...base(pageId, index),
    x: point.x - 100,
    y: point.y - 100,
    type: "note",
    props: {
      color: pick(style, "color", "yellow"),
      labelColor: "black",
      size: pick(style, "size", "m"),
      font: pick(style, "font", "draw"),
      fontSizeAdjustment: null,
      align: "middle",
      verticalAlign: "middle",
      growY: 0,
      url: "",
      richText: emptyRichText,
      scale: 1,
      textLastEditedBy: null,
    },
  } as unknown as TLShape;
}

export function createTextShape(
  point: Point,
  pageId: string,
  index: IndexKey,
  style?: ToolStyle,
): TLShape {
  return {
    ...base(pageId, index),
    x: point.x,
    y: point.y,
    type: "text",
    props: {
      color: pick(style, "color", "black"),
      size: pick(style, "size", "m"),
      font: pick(style, "font", "draw"),
      textAlign: "start",
      w: 40,
      richText: emptyRichText,
      scale: 1,
      autoSize: false,
    },
  } as unknown as TLShape;
}

export function createGeoShape(
  point: Point,
  pageId: string,
  index: IndexKey,
  geo: string,
  style?: ToolStyle,
): TLShape {
  return {
    ...base(pageId, index),
    x: point.x - 80,
    y: point.y - 50,
    type: "geo",
    props: {
      geo,
      dash: pick(style, "dash", "draw"),
      url: "",
      w: 160,
      h: 100,
      growY: 0,
      scale: 1,
      flipX: false,
      flipY: false,
      labelColor: "black",
      color: pick(style, "color", "blue"),
      fill: pick(style, "fill", "none"),
      size: pick(style, "size", "m"),
      font: pick(style, "font", "draw"),
      align: "middle",
      verticalAlign: "middle",
      richText: emptyRichText,
    },
  } as unknown as TLShape;
}
