import type { CSSProperties, ReactNode } from "react";
import { b64Vecs, type TLAsset, type TLBinding, type TLShape } from "@tldraw/tlschema";
import {
  ARROW_TERMINAL_GAP,
  arrowheadPath,
  circleArc,
  circleThrough,
  terminalPoint,
} from "../geometry/arrow.ts";
import type { Box, Point } from "../model/geometry.ts";
import { CAPTION_H } from "../model/mediaCard.ts";
import { RichText } from "./RichText.tsx";
import {
  ARROW_LABEL_FONT_SIZE,
  ARROW_LABEL_LINE_HEIGHT,
  ARROW_LABEL_PADDING,
  ARROW_LABEL_WIDTH,
  layoutArrowLabel,
  type ArrowLabelLayout,
} from "./arrowLabel.ts";
import { measureTextHeight, measureTextWidth } from "./measureText.ts";
import { fontFamily } from "./fonts.ts";
import { inkyEllipsePaths, inkyPathPaths, inkyPolygonPaths } from "./inky.ts";
import { pixelationFor } from "../model/image.ts";

type Props = Record<string, unknown>;

export interface RenderContext {
  byId: Map<string, TLShape>;
  bindings: TLBinding[];
  assets: Map<string, TLAsset>;
  theme?: "light" | "dark";
  /** The minimap repeats every shape, so it skips canvas-only helpers like masks. */
  surface?: "canvas" | "minimap";
}

export const COLORS: Record<string, string> = {
  black: "#1d1d1d",
  grey: "#868e96",
  "light-violet": "#e085f4",
  violet: "#7048e8",
  blue: "#4465e9",
  "light-blue": "#4dabf7",
  yellow: "#f5d90a",
  orange: "#e16919",
  green: "#099268",
  "light-green": "#40c057",
  "light-red": "#ff8787",
  red: "#e03131",
  white: "#ffffff",
};

const NOTE_FILL: Record<string, string> = {
  yellow: "#fed49a",
  orange: "#ffc078",
  green: "#b2f2bb",
  blue: "#a5d8ff",
  red: "#ffc9c9",
  "light-red": "#ffc9c9",
  "light-violet": "#e5dbff",
  "light-blue": "#d0ebff",
  "light-green": "#d3f9d8",
  violet: "#d0bfff",
  grey: "#c0cad3",
  white: "#ffffff",
};

const GEO_SIZE = { s: 18, m: 22, l: 26, xl: 30 } as const;
const GEO_STROKE = { s: 2, m: 3.5, l: 5, xl: 7 } as const;
const GEO_LINE = { s: 24, m: 30, l: 36, xl: 42 } as const;
const TEXT_SIZE = { s: 16, m: 18, l: 22, xl: 26 } as const;
const NOTE_FONT_SIZE = { s: 18, m: 22, l: 26, xl: 30 } as const;
const NOTE_LINE_HEIGHT = { s: 24, m: 30, l: 36, xl: 42 } as const;
const DRAW_STROKE = { s: 2, m: 3, l: 4, xl: 5 } as const;
const LINE_STROKE = { s: 1.5, m: 2, l: 3.5, xl: 6 } as const;
const HIGHLIGHT_STROKE = { s: 14, m: 18, l: 22, xl: 26 } as const;

function dashArrayFor(value: unknown): string | undefined {
  if (value === "dashed") return "6 6";
  if (value === "dotted") return "2 4";
  return undefined;
}

const SOLID_FILL: Record<string, string> = {
  black: "#f1f3f5",
  grey: "#f1f3f5",
  "light-violet": "#f5eafa",
  violet: "#f3f0ff",
  blue: "#e7f5ff",
  "light-blue": "#e7f5ff",
  yellow: "#fff9db",
  orange: "#fff4e6",
  green: "#ebfbee",
  "light-green": "#ebfbee",
  "light-red": "#fff5f5",
  red: "#fff5f5",
  white: "#ffffff",
};
const SEMI_FILL = "#fcfffe";
const DARK_NOTE_FILL: Record<string, string> = {
  yellow: "#8a5e1c",
  orange: "#5a3714",
  green: "#224a2c",
  blue: "#1d3a4d",
  red: "#4a2626",
  "light-red": "#3d3d3d",
  violet: "#392a55",
  "light-violet": "#383442",
  grey: "#56595f",
  white: "#2a2a2a",
};
function inkColor(ctx: RenderContext, name: string): string {
  if (ctx.theme === "dark" && (name === "black" || name === "grey")) return "#f1f3f5";
  return COLORS[name] ?? "#1d1d1d";
}
function strokeColor(ctx: RenderContext, name: string): string {
  if (ctx.theme === "dark" && (name === "black" || name === "grey")) return "#adb5bd";
  return COLORS[name] ?? "#1d1d1d";
}
function noteFillColor(ctx: RenderContext, name: string): string {
  return (
    (ctx.theme === "dark" ? DARK_NOTE_FILL[name] : NOTE_FILL[name]) ??
    (ctx.theme === "dark" ? "#3d3d3d" : "#fed49a")
  );
}
const NOTE_SIZE = 200;

export function textOf(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  const rich = node as { type?: string; text?: string; content?: unknown[] };
  if (rich.text !== undefined) return rich.text;
  const inner = Array.isArray(rich.content)
    ? rich.content.map((child) => textOf(child)).join("")
    : "";
  if (
    rich.type === "paragraph" ||
    rich.type === "heading" ||
    rich.type === "listItem" ||
    rich.type === "blockquote"
  )
    return `${inner}\n`;
  if (rich.type === "hardBreak") return "\n";
  return inner;
}

export function absolutePosition(
  shape: TLShape,
  byId: Map<string, TLShape>,
): { x: number; y: number; rotation: number } {
  let x = 0;
  let y = 0;
  let rotation = 0;
  let current: TLShape | undefined = shape;
  for (let depth = 0; current && depth < 50; depth++) {
    x += current.x;
    y += current.y;
    rotation += current.rotation;
    current = byId.get(current.parentId);
  }
  return { x, y, rotation };
}

const propsOf = (shape: TLShape) => shape.props as Props;
const geoSizeOf = (props: Props) =>
  GEO_SIZE[(props.size as keyof typeof GEO_SIZE) ?? "m"] ?? GEO_SIZE.m;
const textSizeOf = (props: Props) =>
  TEXT_SIZE[(props.size as keyof typeof TEXT_SIZE) ?? "m"] ?? TEXT_SIZE.m;
const fontOf = (props: Props) => fontFamily(props.font);

function shapeHeight(shape: TLShape): number {
  const props = propsOf(shape);
  if (shape.type === "note") return NOTE_SIZE + Number(props.growY ?? 0);
  if (shape.type === "text") {
    const width = Number(props.w ?? 328) - 32;
    const size = textSizeOf(props);
    const lineHeight = Math.round(size * (4 / 3));
    return (
      measureTextHeight({
        text: textOf(props.richText).trimEnd(),
        width,
        fontSize: size,
        fontFamily: fontOf(props),
        lineHeight,
      }) + 32
    );
  }
  if (shape.type === "media-card") return Number(props.h ?? 0) + CAPTION_H;
  return Number(props.h ?? 0);
}

export function shapeBounds(shape: TLShape, ctx: RenderContext): Box {
  const util = getShapeUtil(shape);
  return util ? util.getBounds(shape, ctx) : { x: shape.x, y: shape.y, w: 0, h: 0 };
}

export abstract class ShapeUtil<T extends TLShape = TLShape> {
  abstract readonly type: string;
  abstract getBounds(shape: T, ctx: RenderContext): Box;
  renderSvg?(shape: T, ctx: RenderContext): ReactNode;
  renderHtml?(shape: T, ctx: RenderContext): ReactNode;
  hitTest(shape: T, point: Point, ctx: RenderContext, tolerance = 8): boolean {
    const box = this.getBounds(shape, ctx);
    return (
      point.x >= box.x - tolerance &&
      point.x <= box.x + box.w + tolerance &&
      point.y >= box.y - tolerance &&
      point.y <= box.y + box.h + tolerance
    );
  }
}

function distanceToSegment(point: Point, start: Point, end: Point): number {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return Math.hypot(point.x - start.x, point.y - start.y);
  const t = Math.max(
    0,
    Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared),
  );
  return Math.hypot(point.x - (start.x + t * dx), point.y - (start.y + t * dy));
}

class GeoUtil extends ShapeUtil {
  readonly type = "geo";

  getBounds(shape: TLShape, ctx: RenderContext): Box {
    const props = propsOf(shape);
    const abs = absolutePosition(shape, ctx.byId);
    return {
      x: abs.x,
      y: abs.y,
      w: Number(props.w ?? 0),
      h: Number(props.h ?? 0),
    };
  }

  hitTest(shape: TLShape, point: Point, ctx: RenderContext, tolerance = 8): boolean {
    const box = this.getBounds(shape, ctx);
    const props = propsOf(shape);
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    const dx = point.x - cx;
    const dy = point.y - cy;
    if (props.geo === "ellipse")
      return (dx * dx) / (box.w / 2) ** 2 + (dy * dy) / (box.h / 2) ** 2 <= 1;
    if (props.geo === "diamond")
      return Math.abs(dx) / (box.w / 2) + Math.abs(dy) / (box.h / 2) <= 1;
    return super.hitTest(shape, point, ctx, tolerance);
  }

  renderSvg(shape: TLShape, ctx: RenderContext): ReactNode {
    const props = propsOf(shape);
    const abs = absolutePosition(shape, ctx.byId);
    const w = Number(props.w ?? 0);
    const h = Number(props.h ?? 0);
    const colorName = String(props.color ?? "black");
    const color = strokeColor(ctx, colorName);
    const fillMode = String(props.fill ?? "none");
    const fill =
      fillMode === "none"
        ? "none"
        : ctx.theme === "dark"
          ? fillMode === "solid"
            ? colorName === "light-violet"
              ? "#383442"
              : colorName === "violet"
                ? "#392a55"
                : "#141414"
            : "#010403"
          : fillMode === "solid"
            ? (SOLID_FILL[colorName] ?? "#ffffff")
            : SEMI_FILL;
    const strokeWidth = GEO_STROKE[(props.size as keyof typeof GEO_STROKE) ?? "m"] ?? 3.5;
    const patternId = `engine-hatch-${shape.id.replace(/[^a-zA-Z0-9_-]/g, "")}`;
    const fillPaint = fillMode === "pattern" ? `url(#${patternId})` : fill;
    const stroke = {
      fill: "none",
      stroke: color,
      strokeWidth,
      strokeDasharray: dashArrayFor(props.dash),
      strokeLinecap: "round" as const,
      strokeLinejoin: "round" as const,
    };
    const common = { ...stroke, fill: fillPaint };
    const geo = String(props.geo ?? "rectangle");
    const drawn = props.dash === "draw";
    const vertices = geoVertices(geo, w, h);
    const sketch = (paths: string[]) =>
      paths.map((d, index) => <path key={index} d={d} {...stroke} strokeDasharray={undefined} />);
    let outline: ReactNode;
    if (!vertices) {
      outline = drawn ? (
        <>
          {fillPaint !== "none" && (
            <ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} fill={fillPaint} stroke="none" />
          )}
          {sketch(inkyEllipsePaths(w, h, shape.id, strokeWidth))}
        </>
      ) : (
        <ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} {...common} />
      );
    } else if (drawn) {
      const silhouette =
        geo === "rectangle" || geo === "x-box" || geo === "check-box" ? (
          <rect width={w} height={h} fill={fillPaint} stroke="none" />
        ) : (
          <polygon
            points={vertices.map(({ x, y }) => `${x},${y}`).join(" ")}
            fill={fillPaint}
            stroke="none"
          />
        );
      outline = (
        <>
          {fillPaint !== "none" && silhouette}
          {sketch(inkyPolygonPaths(vertices, shape.id, strokeWidth))}
        </>
      );
    } else if (geo === "rectangle" || geo === "x-box" || geo === "check-box") {
      outline = <rect width={w} height={h} rx={7} ry={7} {...common} />;
    } else {
      outline = <polygon points={vertices.map(({ x, y }) => `${x},${y}`).join(" ")} {...common} />;
    }
    const mark =
      geo === "x-box"
        ? `M 0 0 L ${w} ${h} M ${w} 0 L 0 ${h}`
        : geo === "check-box"
          ? `M ${w * 0.2} ${h * 0.5} L ${w * 0.42} ${h * 0.72} L ${w * 0.8} ${h * 0.28}`
          : null;
    return (
      <g
        transform={`translate(${abs.x} ${abs.y}) rotate(${(abs.rotation * 180) / Math.PI} ${w / 2} ${h / 2})`}
      >
        {fillMode === "pattern" && (
          <defs>
            <pattern
              id={patternId}
              width={8}
              height={8}
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <rect width={8} height={8} fill={ctx.theme === "dark" ? "#101011" : "#f9fafb"} />
              <line
                x1={0}
                y1={0}
                x2={0}
                y2={8}
                stroke={color}
                strokeWidth={2.5}
                strokeOpacity={0.5}
              />
            </pattern>
          </defs>
        )}
        {outline}
        {mark && (
          <path
            d={mark}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth * 0.7}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </g>
    );
  }

  renderHtml(shape: TLShape, ctx: RenderContext): ReactNode {
    const props = propsOf(shape);
    const abs = absolutePosition(shape, ctx.byId);
    const w = Number(props.w ?? 0);
    const h = Number(props.h ?? 0);
    const text = textOf(props.richText);
    if (!text) return null;
    const size = geoSizeOf(props);
    const align = String(props.align ?? "middle");
    const verticalAlign = String(props.verticalAlign ?? "middle");
    const style: CSSProperties = {
      position: "absolute",
      left: abs.x,
      top: abs.y,
      width: w,
      height: h,
      padding: 16,
      boxSizing: "border-box",
      display: "flex",
      flexDirection: "column",
      justifyContent:
        verticalAlign === "start" ? "flex-start" : verticalAlign === "end" ? "flex-end" : "center",
      alignItems: align === "start" ? "flex-start" : align === "end" ? "flex-end" : "center",
      textAlign: align === "start" ? "start" : align === "end" ? "end" : "center",
      fontFamily: fontOf(props),
      fontSize: size,
      fontWeight: props.font === "sans" ? 500 : 400,
      lineHeight: `${GEO_LINE[(props.size as keyof typeof GEO_LINE) ?? "m"] ?? 30}px`,
      color: inkColor(ctx, String(props.labelColor ?? "black")),
      whiteSpace: "pre-wrap",
      overflowWrap: "break-word",
      transform: `rotate(${abs.rotation}rad)`,
      transformOrigin: `${w / 2}px ${h / 2}px`,
      pointerEvents: "none",
    };
    return (
      <div key={`${shape.id}:label`} style={style}>
        <RichText value={props.richText} />
      </div>
    );
  }
}

/** Outline corners of a geo shape in its own box, or null for an ellipse. */
function geoVertices(geo: string, w: number, h: number): Point[] | null {
  const scaled = (list: Array<[number, number]>) => list.map(([x, y]) => ({ x: x * w, y: y * h }));
  switch (geo) {
    case "ellipse":
    case "oval":
      return null;
    case "diamond":
    case "rhombus":
      return scaled([
        [0.5, 0],
        [1, 0.5],
        [0.5, 1],
        [0, 0.5],
      ]);
    case "triangle":
      return scaled([
        [0.5, 0],
        [1, 1],
        [0, 1],
      ]);
    case "trapezoid":
      return scaled([
        [0.25, 0],
        [0.75, 0],
        [1, 1],
        [0, 1],
      ]);
    case "hexagon":
      return scaled([
        [0.25, 0],
        [0.75, 0],
        [1, 0.5],
        [0.75, 1],
        [0.25, 1],
        [0, 0.5],
      ]);
    case "octagon":
      return scaled([
        [0.3, 0],
        [0.7, 0],
        [1, 0.3],
        [1, 0.7],
        [0.7, 1],
        [0.3, 1],
        [0, 0.7],
        [0, 0.3],
      ]);
    case "star":
      return scaled(
        Array.from({ length: 10 }, (_, i): [number, number] => {
          const angle = -Math.PI / 2 + (i * Math.PI) / 5;
          const radius = i % 2 === 0 ? 0.5 : 0.25;
          return [0.5 + Math.cos(angle) * radius, 0.5 + Math.sin(angle) * radius];
        }),
      );
    case "arrow-right":
    case "arrow-left":
    case "arrow-up":
    case "arrow-down": {
      const right: Array<[number, number]> = [
        [0, 0.25],
        [0.65, 0.25],
        [0.65, 0],
        [1, 0.5],
        [0.65, 1],
        [0.65, 0.75],
        [0, 0.75],
      ];
      const turn: Record<string, (p: [number, number]) => [number, number]> = {
        "arrow-right": (p) => p,
        "arrow-left": ([x, y]) => [1 - x, y],
        "arrow-up": ([x, y]) => [y, 1 - x],
        "arrow-down": ([x, y]) => [1 - y, x],
      };
      return scaled(right.map(turn[geo]!));
    }
    default:
      return scaled([
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ]);
  }
}

class NoteUtil extends ShapeUtil {
  readonly type = "note";

  getBounds(shape: TLShape, ctx: RenderContext): Box {
    const abs = absolutePosition(shape, ctx.byId);
    return { x: abs.x, y: abs.y, w: NOTE_SIZE, h: NOTE_SIZE + Number(propsOf(shape).growY ?? 0) };
  }

  renderHtml(shape: TLShape, ctx: RenderContext): ReactNode {
    const props = propsOf(shape);
    return (
      <div key={shape.id} style={noteBoxStyle(shape, ctx)}>
        <RichText value={props.richText} />
      </div>
    );
  }
}

function noteBoxStyle(shape: TLShape, ctx: RenderContext): CSSProperties {
  const props = propsOf(shape);
  const abs = absolutePosition(shape, ctx.byId);
  const height = NOTE_SIZE + Number(props.growY ?? 0);
  return {
    position: "absolute",
    left: abs.x,
    top: abs.y,
    width: NOTE_SIZE,
    height,
    padding: 16,
    boxSizing: "border-box",
    background: noteFillColor(ctx, String(props.color ?? "yellow")),
    boxShadow:
      "0 4.49273px 5px -5px rgba(15, 23, 31, 0.6), 0 7.55087px 9.55087px -7.0436px rgba(15, 23, 31, 0.35), inset 0 48px 10px -10px rgba(15, 23, 44, 0.03)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    textAlign: "center",
    fontFamily: fontOf(props),
    fontWeight: 400,
    fontSize:
      NOTE_FONT_SIZE[(props.size as keyof typeof NOTE_FONT_SIZE) ?? "m"] ?? NOTE_FONT_SIZE.m,
    lineHeight: `${NOTE_LINE_HEIGHT[(props.size as keyof typeof NOTE_LINE_HEIGHT) ?? "m"] ?? NOTE_LINE_HEIGHT.m}px`,
    color: inkColor(ctx, String(props.labelColor ?? "black")),
    whiteSpace: "pre-wrap",
    overflowWrap: "break-word",
    transform: `rotate(${abs.rotation}rad)`,
    transformOrigin: `${NOTE_SIZE / 2}px ${height / 2}px`,
    pointerEvents: "none",
  };
}

function textBoxStyle(shape: TLShape, ctx: RenderContext): CSSProperties {
  const props = propsOf(shape);
  const abs = absolutePosition(shape, ctx.byId);
  return {
    position: "absolute",
    left: abs.x,
    top: abs.y,
    width: Number(props.w ?? 328),
    minHeight: shapeHeight(shape),
    padding: 16,
    boxSizing: "border-box",
    fontFamily: fontOf(props),
    fontSize: textSizeOf(props),
    fontWeight: props.font === "sans" ? 500 : 400,
    lineHeight: `${Math.round(textSizeOf(props) * (4 / 3))}px`,
    color: inkColor(ctx, String(props.color ?? "black")),
    textAlign: (String(props.textAlign ?? "start") as CSSProperties["textAlign"]) ?? "start",
    whiteSpace: "pre-wrap",
    overflowWrap: "break-word",
    transform: `rotate(${abs.rotation}rad)`,
    transformOrigin: "0 0",
    pointerEvents: "none",
  };
}

/** The inline editor box for an arrow label, centred on the arrow's label point. */
function arrowLabelEditorStyle(shape: TLShape, ctx: RenderContext): CSSProperties {
  const props = propsOf(shape);
  const label = arrowLabelLayout(shape, ctx);
  return {
    position: "absolute",
    left: label.center.x,
    top: label.center.y,
    width: ARROW_LABEL_WIDTH + ARROW_LABEL_PADDING * 2,
    minHeight: label.box.h,
    padding: ARROW_LABEL_PADDING,
    boxSizing: "border-box",
    fontFamily: fontOf(props),
    fontSize: ARROW_LABEL_FONT_SIZE,
    fontWeight: props.font === "sans" ? 500 : 400,
    lineHeight: `${ARROW_LABEL_LINE_HEIGHT}px`,
    textAlign: "center",
    color: inkColor(ctx, String((props.labelColor as string | undefined) ?? "black")),
    whiteSpace: "pre-wrap",
    overflowWrap: "break-word",
    transform: "translate(-50%, -50%)",
  };
}

/** The page-space box a text or note shape renders its text in; the text editor reuses it. */
export function editableBoxStyle(shape: TLShape, ctx: RenderContext): CSSProperties {
  if (shape.type === "note") return noteBoxStyle(shape, ctx);
  if (shape.type === "arrow") return arrowLabelEditorStyle(shape, ctx);
  return textBoxStyle(shape, ctx);
}

/** Where a new text shape goes so that its caret lands on `point`. */
export function textOriginFor(point: Point, size: string): Point {
  const fontSize = TEXT_SIZE[size as keyof typeof TEXT_SIZE] ?? TEXT_SIZE.m;
  return { x: point.x - 16, y: point.y - 16 - Math.round(fontSize * (4 / 3)) / 2 };
}

class TextUtil extends ShapeUtil {
  readonly type = "text";

  getBounds(shape: TLShape, ctx: RenderContext): Box {
    const props = propsOf(shape);
    const abs = absolutePosition(shape, ctx.byId);
    return { x: abs.x, y: abs.y, w: Number(props.w ?? 328), h: shapeHeight(shape) };
  }

  renderHtml(shape: TLShape, ctx: RenderContext): ReactNode {
    const props = propsOf(shape);
    return (
      <div key={shape.id} style={textBoxStyle(shape, ctx)}>
        <RichText value={props.richText} />
      </div>
    );
  }
}

class MediaCardUtil extends ShapeUtil {
  readonly type = "media-card";

  getBounds(shape: TLShape, ctx: RenderContext): Box {
    const props = propsOf(shape);
    const abs = absolutePosition(shape, ctx.byId);
    return { x: abs.x, y: abs.y, w: Number(props.w ?? 0), h: Number(props.h ?? 0) + CAPTION_H };
  }

  renderHtml(shape: TLShape, ctx: RenderContext): ReactNode {
    const props = propsOf(shape);
    const abs = absolutePosition(shape, ctx.byId);
    const w = Number(props.w ?? 0);
    const h = Number(props.h ?? 0);
    const mediaStyle: CSSProperties = { display: "block", width: w, height: h, objectFit: "cover" };
    return (
      <div
        key={shape.id}
        style={{
          position: "absolute",
          left: abs.x,
          top: abs.y,
          width: w,
          transform: `rotate(${abs.rotation}rad)`,
          transformOrigin: "0 0",
          pointerEvents: "none",
        }}
      >
        {props.kind === "video" ? (
          <video src={String(props.src ?? "")} style={mediaStyle} muted />
        ) : (
          <img src={String(props.src ?? "")} alt={String(props.caption ?? "")} style={mediaStyle} />
        )}
        <div
          style={{
            height: CAPTION_H,
            display: "flex",
            alignItems: "center",
            gap: 6,
            fontFamily: "'IBM Plex Sans', sans-serif",
            fontSize: 15,
            color: ctx.theme === "dark" ? "#f1f3f5" : "#1d1d1d",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          <span style={{ color: "#7048e8", fontSize: 13 }}>✦</span>
          {String(props.caption ?? "")}
        </div>
      </div>
    );
  }
}

class DrawUtil extends ShapeUtil {
  readonly type = "draw";

  private points(shape: TLShape) {
    const props = propsOf(shape);
    const segments = Array.isArray(props.segments)
      ? (props.segments as Array<{ path?: string }>)
      : [];
    return segments.flatMap((segment) => {
      if (!segment.path) return [];
      try {
        return b64Vecs.decodePoints(segment.path);
      } catch {
        return [];
      }
    });
  }

  getBounds(shape: TLShape, ctx: RenderContext): Box {
    const abs = absolutePosition(shape, ctx.byId);
    const points = this.points(shape);
    if (points.length === 0) return { x: abs.x, y: abs.y, w: 0, h: 0 };
    const xs = points.map((point) => point.x);
    const ys = points.map((point) => point.y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    return {
      x: abs.x + minX,
      y: abs.y + minY,
      w: Math.max(1, Math.max(...xs) - minX),
      h: Math.max(1, Math.max(...ys) - minY),
    };
  }

  hitTest(shape: TLShape, point: Point, ctx: RenderContext, tolerance = 8): boolean {
    const abs = absolutePosition(shape, ctx.byId);
    const points = this.points(shape);
    for (let index = 1; index < points.length; index++) {
      const start = { x: points[index - 1]!.x + abs.x, y: points[index - 1]!.y + abs.y };
      const end = { x: points[index]!.x + abs.x, y: points[index]!.y + abs.y };
      if (distanceToSegment(point, start, end) <= tolerance) return true;
    }
    return false;
  }

  renderSvg(shape: TLShape, ctx: RenderContext): ReactNode {
    const props = propsOf(shape);
    const abs = absolutePosition(shape, ctx.byId);
    const points = this.points(shape);
    if (points.length < 2) return null;
    const d = points
      .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`)
      .join(" ");
    const color = COLORS[String(props.color ?? "black")] ?? COLORS.black;
    const width = DRAW_STROKE[(props.size as keyof typeof DRAW_STROKE) ?? "m"] ?? DRAW_STROKE.m;
    return (
      <g
        key={shape.id}
        transform={`translate(${abs.x} ${abs.y}) rotate(${(abs.rotation * 180) / Math.PI})`}
      >
        <path
          d={d}
          fill="none"
          stroke={color}
          strokeWidth={width}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    );
  }
}

class FrameUtil extends ShapeUtil {
  readonly type = "frame";

  getBounds(shape: TLShape, ctx: RenderContext): Box {
    const abs = absolutePosition(shape, ctx.byId);
    const props = propsOf(shape);
    return { x: abs.x, y: abs.y, w: Number(props.w ?? 0), h: Number(props.h ?? 0) };
  }

  renderSvg(shape: TLShape, ctx: RenderContext): ReactNode {
    const abs = absolutePosition(shape, ctx.byId);
    const props = propsOf(shape);
    const w = Number(props.w ?? 0);
    const h = Number(props.h ?? 0);
    const color = strokeColor(ctx, String(props.color ?? "black"));
    return (
      <g key={shape.id} transform={`translate(${abs.x} ${abs.y})`}>
        <rect width={w} height={h} rx={4} ry={4} fill="none" stroke={color} strokeWidth={1.5} />
      </g>
    );
  }

  renderHtml(shape: TLShape, ctx: RenderContext): ReactNode {
    const abs = absolutePosition(shape, ctx.byId);
    const props = propsOf(shape);
    return (
      <div
        key={`${shape.id}:name`}
        style={{
          position: "absolute",
          left: abs.x,
          top: abs.y - 24,
          fontFamily: "'IBM Plex Sans', sans-serif",
          fontSize: 12,
          lineHeight: "18px",
          color: COLORS[String(props.color ?? "black")] ?? COLORS.black,
          whiteSpace: "nowrap",
          pointerEvents: "none",
        }}
      >
        {String(props.name ?? "Frame")}
      </div>
    );
  }
}

class LineUtil extends ShapeUtil {
  readonly type = "line";

  private points(shape: TLShape): Point[] {
    const props = propsOf(shape);
    const record = (props.points ?? {}) as Record<string, { x: number; y: number; index: string }>;
    return Object.values(record)
      .sort((a, b) => (a.index < b.index ? -1 : 1))
      .map((point) => ({ x: point.x, y: point.y }));
  }

  getBounds(shape: TLShape, ctx: RenderContext): Box {
    const abs = absolutePosition(shape, ctx.byId);
    const points = this.points(shape);
    if (points.length === 0) return { x: abs.x, y: abs.y, w: 0, h: 0 };
    const xs = points.map((point) => point.x);
    const ys = points.map((point) => point.y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    return {
      x: abs.x + minX,
      y: abs.y + minY,
      w: Math.max(1, Math.max(...xs) - minX),
      h: Math.max(1, Math.max(...ys) - minY),
    };
  }

  hitTest(shape: TLShape, point: Point, ctx: RenderContext, tolerance = 8): boolean {
    const abs = absolutePosition(shape, ctx.byId);
    const points = this.points(shape);
    for (let index = 1; index < points.length; index++) {
      const start = { x: points[index - 1]!.x + abs.x, y: points[index - 1]!.y + abs.y };
      const end = { x: points[index]!.x + abs.x, y: points[index]!.y + abs.y };
      if (distanceToSegment(point, start, end) <= tolerance) return true;
    }
    return false;
  }

  renderSvg(shape: TLShape, ctx: RenderContext): ReactNode {
    const abs = absolutePosition(shape, ctx.byId);
    const props = propsOf(shape);
    const points = this.points(shape);
    if (points.length < 2) return null;
    const d = points
      .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`)
      .join(" ");
    const color = strokeColor(ctx, String(props.color ?? "black"));
    const width = LINE_STROKE[(props.size as keyof typeof LINE_STROKE) ?? "m"] ?? LINE_STROKE.m;
    return (
      <g
        key={shape.id}
        transform={`translate(${abs.x} ${abs.y}) rotate(${(abs.rotation * 180) / Math.PI})`}
      >
        {props.dash === "draw" ? (
          inkyPathPaths(d, `${shape.id}:line`, width).map((line, index) => (
            <path
              key={index}
              d={line}
              fill="none"
              stroke={color}
              strokeWidth={width}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))
        ) : (
          <path
            d={d}
            fill="none"
            stroke={color}
            strokeWidth={width}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={dashArrayFor(props.dash)}
          />
        )}
      </g>
    );
  }
}

class HighlightUtil extends ShapeUtil {
  readonly type = "highlight";

  private points(shape: TLShape): Point[] {
    const props = propsOf(shape);
    const segments = Array.isArray(props.segments)
      ? (props.segments as Array<{ path?: string; dim?: 2 | 3 }>)
      : [];
    return segments.flatMap((segment) => {
      if (!segment.path) return [];
      try {
        return segment.dim === 2
          ? b64Vecs.decodePoints2D(segment.path)
          : b64Vecs.decodePoints(segment.path);
      } catch {
        return [];
      }
    });
  }

  getBounds(shape: TLShape, ctx: RenderContext): Box {
    const abs = absolutePosition(shape, ctx.byId);
    const points = this.points(shape);
    if (points.length === 0) return { x: abs.x, y: abs.y, w: 0, h: 0 };
    const xs = points.map((point) => point.x);
    const ys = points.map((point) => point.y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    return {
      x: abs.x + minX,
      y: abs.y + minY,
      w: Math.max(1, Math.max(...xs) - minX),
      h: Math.max(1, Math.max(...ys) - minY),
    };
  }

  renderSvg(shape: TLShape, ctx: RenderContext): ReactNode {
    const abs = absolutePosition(shape, ctx.byId);
    const props = propsOf(shape);
    const points = this.points(shape);
    if (points.length < 2) return null;
    const d = points
      .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`)
      .join(" ");
    const color =
      ctx.theme === "dark" ? "#f5d90a" : (COLORS[String(props.color ?? "yellow")] ?? COLORS.yellow);
    const width =
      HIGHLIGHT_STROKE[(props.size as keyof typeof HIGHLIGHT_STROKE) ?? "m"] ?? HIGHLIGHT_STROKE.m;
    return (
      <g
        key={shape.id}
        transform={`translate(${abs.x} ${abs.y}) rotate(${(abs.rotation * 180) / Math.PI})`}
      >
        <path
          d={d}
          fill="none"
          stroke={color}
          strokeWidth={width}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={0.35}
        />
      </g>
    );
  }
}

class ImageUtil extends ShapeUtil {
  readonly type = "image";

  private src(shape: TLShape, ctx: RenderContext): string {
    const props = propsOf(shape);
    const asset = props.assetId ? ctx.assets.get(String(props.assetId)) : undefined;
    return String((asset?.props as { src?: string } | undefined)?.src ?? props.url ?? "");
  }

  private natural(shape: TLShape, ctx: RenderContext): { w: number; h: number } {
    const props = propsOf(shape);
    const asset = props.assetId ? ctx.assets.get(String(props.assetId)) : undefined;
    const assetProps = asset?.props as { w?: number; h?: number } | undefined;
    return { w: Number(assetProps?.w ?? 0), h: Number(assetProps?.h ?? 0) };
  }

  getBounds(shape: TLShape, ctx: RenderContext): Box {
    const abs = absolutePosition(shape, ctx.byId);
    const props = propsOf(shape);
    return { x: abs.x, y: abs.y, w: Number(props.w ?? 0), h: Number(props.h ?? 0) };
  }

  renderHtml(shape: TLShape, ctx: RenderContext): ReactNode {
    const abs = absolutePosition(shape, ctx.byId);
    const props = propsOf(shape);
    const w = Number(props.w ?? 0);
    const h = Number(props.h ?? 0);
    const pixelation = pixelationFor(
      shape.meta as { pixelated?: boolean },
      this.natural(shape, ctx),
      { w, h },
    );
    return (
      <img
        key={shape.id}
        src={this.src(shape, ctx)}
        alt={String(props.altText ?? "")}
        data-pixel-art={pixelation !== "smooth" ? "true" : undefined}
        data-pixel-force={pixelation === "force" ? "true" : undefined}
        style={{
          position: "absolute",
          left: abs.x,
          top: abs.y,
          width: w,
          height: h,
          objectFit: "cover",
          transform: `rotate(${abs.rotation}rad)`,
          transformOrigin: "0 0",
          pointerEvents: "none",
        }}
      />
    );
  }
}

class VideoUtil extends ShapeUtil {
  readonly type = "video";

  private src(shape: TLShape, ctx: RenderContext): string {
    const props = propsOf(shape);
    const asset = props.assetId ? ctx.assets.get(String(props.assetId)) : undefined;
    return String((asset?.props as { src?: string } | undefined)?.src ?? props.url ?? "");
  }

  getBounds(shape: TLShape, ctx: RenderContext): Box {
    const abs = absolutePosition(shape, ctx.byId);
    const props = propsOf(shape);
    return { x: abs.x, y: abs.y, w: Number(props.w ?? 0), h: Number(props.h ?? 0) };
  }

  renderHtml(shape: TLShape, ctx: RenderContext): ReactNode {
    const abs = absolutePosition(shape, ctx.byId);
    const props = propsOf(shape);
    return (
      <video
        key={shape.id}
        src={this.src(shape, ctx)}
        muted={!props.playing}
        style={{
          position: "absolute",
          left: abs.x,
          top: abs.y,
          width: Number(props.w ?? 0),
          height: Number(props.h ?? 0),
          objectFit: "cover",
          transform: `rotate(${abs.rotation}rad)`,
          transformOrigin: "0 0",
          pointerEvents: "none",
        }}
      />
    );
  }
}

class ExternalUtil extends ShapeUtil {
  readonly type: string = "embed";

  getBounds(shape: TLShape, ctx: RenderContext): Box {
    const abs = absolutePosition(shape, ctx.byId);
    const props = propsOf(shape);
    return { x: abs.x, y: abs.y, w: Number(props.w ?? 0), h: Number(props.h ?? 0) };
  }

  renderSvg(shape: TLShape, ctx: RenderContext): ReactNode {
    const abs = absolutePosition(shape, ctx.byId);
    const props = propsOf(shape);
    return (
      <g key={shape.id} transform={`translate(${abs.x} ${abs.y})`}>
        <rect
          width={Number(props.w ?? 0)}
          height={Number(props.h ?? 0)}
          rx={6}
          fill="#f8f9fa"
          stroke="#dee2e6"
        />
      </g>
    );
  }

  renderHtml(shape: TLShape, ctx: RenderContext): ReactNode {
    const abs = absolutePosition(shape, ctx.byId);
    const props = propsOf(shape);
    return (
      <div
        key={`${shape.id}:url`}
        style={{
          position: "absolute",
          left: abs.x + 12,
          top: abs.y + 12,
          fontFamily: "'IBM Plex Sans', sans-serif",
          fontSize: 13,
          color: "#868e96",
          pointerEvents: "none",
        }}
      >
        {String(props.url ?? "")}
      </div>
    );
  }
}

class BookmarkUtil extends ExternalUtil {
  readonly type = "bookmark";
}

const isArrowBinding = (binding: TLBinding) =>
  binding.type === "arrow" && typeof binding.props === "object" && binding.props !== null;

function bindingFor(
  shape: TLShape,
  terminal: "start" | "end",
  ctx: RenderContext,
): TLBinding | undefined {
  return ctx.bindings.find(
    (binding) =>
      isArrowBinding(binding) &&
      binding.fromId === shape.id &&
      (binding.props as { terminal?: string }).terminal === terminal,
  );
}

function centerOf(shape: TLShape, ctx: RenderContext): Point {
  const box = shapeBounds(shape, ctx);
  return { x: box.x + box.w / 2, y: box.y + box.h / 2 };
}

function edgePoint(shape: TLShape, toward: Point, ctx: RenderContext): Point {
  const box = shapeBounds(shape, ctx);
  const props = propsOf(shape);
  const middle = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
  const dx = toward.x - middle.x;
  const dy = toward.y - middle.y;
  if (dx === 0 && dy === 0) return middle;
  if (shape.type === "geo" && props.geo === "ellipse") {
    const angle = Math.atan2(dy, dx);
    return {
      x: middle.x + (box.w / 2) * Math.cos(angle),
      y: middle.y + (box.h / 2) * Math.sin(angle),
    };
  }
  const tx = dx === 0 ? Infinity : box.w / 2 / Math.abs(dx);
  const ty = dy === 0 ? Infinity : box.h / 2 / Math.abs(dy);
  const t = Math.min(tx, ty);
  return { x: middle.x + dx * t, y: middle.y + dy * t };
}

export interface ArrowGeometry {
  /** Visible body ends, after clipping to bound shapes and arrowhead gaps. */
  start: Point;
  end: Point;
  /** Terminal handles: the binding anchor inside a bound shape, else the free point. */
  startHandle: Point;
  endHandle: Point;
  /** The bend handle. */
  middle: Point;
  /** Parts of the handle path hidden inside the bound shapes, drawn dashed while selected. */
  startGuide: Point[];
  endGuide: Point[];
  elbow: boolean;
  points: Point[];
}

function bindingAnchor(
  shape: TLShape,
  binding: TLBinding,
  toward: Point,
  ctx: RenderContext,
): Point {
  const box = shapeBounds(shape, ctx);
  const props = binding.props as {
    normalizedAnchor?: { x: number; y: number };
    isPrecise?: boolean;
    isExact?: boolean;
  };
  if ((props.isPrecise || props.isExact) && props.normalizedAnchor) {
    return {
      x: box.x + props.normalizedAnchor.x * box.w,
      y: box.y + props.normalizedAnchor.y * box.h,
    };
  }
  return edgePoint(shape, toward, ctx);
}

function trimPolyline(points: Point[], startGap: number, endGap: number): Point[] {
  if (points.length < 2) return points;
  const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
  const interpolate = (a: Point, b: Point, gap: number): Point => {
    const length = distance(a, b) || 1;
    return { x: a.x + ((b.x - a.x) / length) * gap, y: a.y + ((b.y - a.y) / length) * gap };
  };
  const trimmed = [...points];
  if (startGap > 0) {
    let remaining = startGap;
    for (let i = 1; i < trimmed.length; i++) {
      const length = distance(trimmed[i - 1]!, trimmed[i]!);
      if (length >= remaining) {
        const point = interpolate(trimmed[i - 1]!, trimmed[i]!, remaining);
        trimmed.splice(0, i, point);
        break;
      }
      remaining -= length;
    }
  }
  if (endGap > 0 && trimmed.length > 1) {
    let remaining = endGap;
    for (let i = trimmed.length - 2; i >= 0; i--) {
      const length = distance(trimmed[i + 1]!, trimmed[i]!);
      if (length >= remaining) {
        const point = interpolate(trimmed[i + 1]!, trimmed[i]!, remaining);
        trimmed.splice(i + 1, trimmed.length, point);
        break;
      }
      remaining -= length;
    }
  }
  return trimmed;
}

/** Shortest visible body a bound arrow keeps before its arrowhead gaps shrink. */
const ARROW_MIN_LENGTH = 10;

function bindingHandle(binding: TLBinding | undefined, ctx: RenderContext): Point | null {
  if (!binding) return null;
  const target = ctx.byId.get(binding.toId);
  if (!target) return null;
  const box = shapeBounds(target, ctx);
  const props = binding.props as {
    normalizedAnchor?: Point;
    isPrecise?: boolean;
    isExact?: boolean;
  };
  const anchor =
    (props.isPrecise || props.isExact) && props.normalizedAnchor
      ? props.normalizedAnchor
      : { x: 0.5, y: 0.5 };
  return { x: box.x + anchor.x * box.w, y: box.y + anchor.y * box.h };
}

function containsPoint(shape: TLShape, point: Point, ctx: RenderContext): boolean {
  const box = shapeBounds(shape, ctx);
  const props = propsOf(shape);
  if (shape.type === "geo" && props.geo === "ellipse") {
    const rx = box.w / 2 || 1;
    const ry = box.h / 2 || 1;
    return ((point.x - box.x - rx) / rx) ** 2 + ((point.y - box.y - ry) / ry) ** 2 <= 1;
  }
  return (
    point.x >= box.x && point.x <= box.x + box.w && point.y >= box.y && point.y <= box.y + box.h
  );
}

function boundaryPoint(outside: Point, inside: Point, shape: TLShape, ctx: RenderContext): Point {
  let lo = 0;
  let hi = 1;
  for (let index = 0; index < 16; index++) {
    const mid = (lo + hi) / 2;
    if (
      containsPoint(
        shape,
        {
          x: outside.x + (inside.x - outside.x) * mid,
          y: outside.y + (inside.y - outside.y) * mid,
        },
        ctx,
      )
    )
      hi = mid;
    else lo = mid;
  }
  return { x: outside.x + (inside.x - outside.x) * hi, y: outside.y + (inside.y - outside.y) * hi };
}

/** Splits a path where it first leaves `shape`: [part inside, rest]. */
function splitAtExit(
  points: Point[],
  shape: TLShape | undefined,
  ctx: RenderContext,
): [Point[], Point[]] {
  if (!shape) return [[], points];
  let index = 0;
  while (index < points.length && containsPoint(shape, points[index]!, ctx)) index++;
  if (index === 0) return [[], points];
  if (index >= points.length) return [points, []];
  const cut = boundaryPoint(points[index]!, points[index - 1]!, shape, ctx);
  return [
    [...points.slice(0, index), cut],
    [cut, ...points.slice(index)],
  ];
}

/** Splits a path where it first enters `shape`: [rest, part inside]. */
function splitAtEntry(
  points: Point[],
  shape: TLShape | undefined,
  ctx: RenderContext,
): [Point[], Point[]] {
  if (!shape) return [points, []];
  let index = 0;
  while (index < points.length && !containsPoint(shape, points[index]!, ctx)) index++;
  if (index === 0 || index >= points.length) return [points, []];
  const cut = boundaryPoint(points[index - 1]!, points[index]!, shape, ctx);
  return [
    [...points.slice(0, index), cut],
    [cut, ...points.slice(index)],
  ];
}

function polylineLength(points: Point[]): number {
  let length = 0;
  for (let i = 1; i < points.length; i++)
    length += Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y);
  return length;
}

function freeTerminal(shape: TLShape, terminal: "start" | "end", ctx: RenderContext): Point {
  const abs = absolutePosition(shape, ctx.byId);
  const raw = propsOf(shape)[terminal] as Point | undefined;
  return { x: abs.x + (raw?.x ?? 0), y: abs.y + (raw?.y ?? 0) };
}

/**
 * Follows the reference: the handle path runs between the terminal handles
 * (through the bend point for arcs), and the visible body is the part between
 * leaving the start shape and entering the end shape. When the shapes overlap
 * so that no such part exists, the body is the whole handle path.
 */
export function arrowGeometry(shape: TLShape, ctx: RenderContext): ArrowGeometry {
  const props = propsOf(shape);
  const startBinding = bindingFor(shape, "start", ctx);
  const endBinding = bindingFor(shape, "end", ctx);
  const source = startBinding ? ctx.byId.get(startBinding.toId) : undefined;
  const target = endBinding ? ctx.byId.get(endBinding.toId) : undefined;
  const startHandle = bindingHandle(startBinding, ctx) ?? freeTerminal(shape, "start", ctx);
  const endHandle = bindingHandle(endBinding, ctx) ?? freeTerminal(shape, "end", ctx);
  const kind = String(props.kind ?? "arc");
  const headStart = String(props.arrowheadStart ?? "none");
  const headEnd = String(props.arrowheadEnd ?? "arrow");

  if (kind === "elbow") {
    const sourceEdge =
      source && startBinding ? bindingAnchor(source, startBinding, endHandle, ctx) : startHandle;
    const targetEdge =
      target && endBinding ? bindingAnchor(target, endBinding, startHandle, ctx) : endHandle;
    const start = startBinding
      ? terminalPoint(sourceEdge, endHandle, headStart !== "none")
      : sourceEdge;
    const end = endBinding
      ? terminalPoint(targetEdge, startHandle, headEnd !== "none")
      : targetEdge;
    const elbow = Math.abs(end.y - start.y) > 1;
    const fraction = Math.min(1, Math.max(0, Number(props.elbowMidPoint ?? 0.5)));
    const midX = sourceEdge.x + (targetEdge.x - sourceEdge.x) * fraction;
    const points = elbow
      ? [start, { x: midX, y: start.y }, { x: midX, y: end.y }, end]
      : [start, end];
    return {
      start,
      end,
      startHandle,
      endHandle,
      middle: pointAlongPolyline(points, 0.5),
      startGuide: [],
      endGuide: [],
      elbow,
      points,
    };
  }

  const dx = endHandle.x - startHandle.x;
  const dy = endHandle.y - startHandle.y;
  const length = Math.hypot(dx, dy) || 1;
  const bend = Number(props.bend ?? 0);
  const bendPoint = {
    x: (startHandle.x + endHandle.x) / 2 - (dy / length) * bend,
    y: (startHandle.y + endHandle.y) / 2 + (dx / length) * bend,
  };
  const circle =
    kind === "arc" && Math.abs(bend) > 0.01
      ? circleThrough(startHandle, endHandle, bendPoint)
      : null;
  const full = circle
    ? circleArc(circle, startHandle, endHandle, bendPoint, 64)
    : [startHandle, endHandle];

  const [startGuide, afterStart] = splitAtExit(full, source, ctx);
  const exit = afterStart[0] ?? startHandle;
  const [body, endGuide] = splitAtEntry(afterStart, target, ctx);
  const blocked =
    afterStart.length < 2 ||
    (!!target && containsPoint(target, exit, ctx)) ||
    polylineLength(body) < ARROW_MIN_LENGTH;
  if (blocked) {
    // The shapes touch or overlap, leaving no room between them. Like the
    // reference, draw a minimum-length stub where the path leaves the start shape.
    const along =
      polylineLength(afterStart) >= ARROW_MIN_LENGTH
        ? afterStart
        : [
            exit,
            {
              x: exit.x + (dx / length) * ARROW_MIN_LENGTH,
              y: exit.y + (dy / length) * ARROW_MIN_LENGTH,
            },
          ];
    const points = trimPolyline(along, 0, polylineLength(along) - ARROW_MIN_LENGTH);
    return {
      start: points[0] ?? exit,
      end: points[points.length - 1] ?? exit,
      startHandle,
      endHandle,
      middle: circle ? bendPoint : pointAlongPolyline(points, 0.5),
      startGuide,
      endGuide: [],
      elbow: false,
      points,
    };
  }

  const startGap = startBinding && headStart !== "none" ? ARROW_TERMINAL_GAP : 0;
  const endGap = endBinding && headEnd !== "none" ? ARROW_TERMINAL_GAP : 0;
  const gapScale =
    startGap + endGap > 0
      ? Math.min(1, Math.max(0, (polylineLength(body) - ARROW_MIN_LENGTH) / (startGap + endGap)))
      : 0;
  const points = trimPolyline(body, startGap * gapScale, endGap * gapScale);
  return {
    start: points[0] ?? exit,
    end: points[points.length - 1] ?? endHandle,
    startHandle,
    endHandle,
    middle: circle ? bendPoint : pointAlongPolyline(body, 0.5),
    startGuide,
    endGuide,
    elbow: false,
    points,
  };
}

function roundedPolyline(points: Point[], radius: number): string {
  if (points.length < 2) return "";
  let path = `M ${points[0]!.x} ${points[0]!.y}`;
  for (let i = 1; i < points.length - 1; i++) {
    const previous = points[i - 1]!;
    const current = points[i]!;
    const next = points[i + 1]!;
    const inLength = Math.hypot(current.x - previous.x, current.y - previous.y) || 1;
    const outLength = Math.hypot(next.x - current.x, next.y - current.y) || 1;
    const before = {
      x: current.x - ((current.x - previous.x) / inLength) * Math.min(radius, inLength / 2),
      y: current.y - ((current.y - previous.y) / inLength) * Math.min(radius, inLength / 2),
    };
    const after = {
      x: current.x + ((next.x - current.x) / outLength) * Math.min(radius, outLength / 2),
      y: current.y + ((next.y - current.y) / outLength) * Math.min(radius, outLength / 2),
    };
    path += ` L ${before.x} ${before.y} Q ${current.x} ${current.y} ${after.x} ${after.y}`;
  }
  const last = points[points.length - 1]!;
  return `${path} L ${last.x} ${last.y}`;
}

function arrowStrokeWidth(props: Props): number {
  if (props.size === "s") return 2.5;
  if (props.size === "l") return 5;
  if (props.size === "xl") return 7;
  return 3.5;
}

function arrowheadElement(
  type: string,
  tip: Point,
  from: Point,
  color: string,
  strokeWidth: number,
): ReactNode {
  if (type === "none") return null;
  const dx = tip.x - from.x;
  const dy = tip.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  const ux = dx / length;
  const uy = dy / length;
  const nx = uy;
  const ny = -ux;
  const base = { x: tip.x - ux * 9.0933, y: tip.y - uy * 9.0933 };
  const width = 5.25;
  const left = { x: base.x + nx * width, y: base.y + ny * width };
  const right = { x: base.x - nx * width, y: base.y - ny * width };
  switch (type) {
    case "triangle":
    case "inverted":
      return (
        <polygon
          points={`${tip.x},${tip.y} ${left.x},${left.y} ${right.x},${right.y}`}
          fill={color}
          stroke={color}
          strokeWidth={strokeWidth / 2}
          strokeLinejoin="round"
        />
      );
    case "square":
      return (
        <rect
          x={base.x - width}
          y={base.y - width}
          width={width * 2}
          height={width * 2}
          transform={`rotate(${(Math.atan2(uy, ux) * 180) / Math.PI} ${base.x} ${base.y})`}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
        />
      );
    case "dot":
      return (
        <circle
          cx={tip.x - ux * 4}
          cy={tip.y - uy * 4}
          r={4.5}
          fill={color}
          stroke={color}
          strokeWidth={strokeWidth / 2}
        />
      );
    case "diamond":
      return (
        <polygon
          points={`${tip.x},${tip.y} ${base.x + nx * 5},${base.y + ny * 5} ${base.x},${base.y} ${base.x - nx * 5},${base.y - ny * 5}`}
          fill={color}
          stroke={color}
          strokeWidth={strokeWidth / 2}
          strokeLinejoin="round"
        />
      );
    case "pipe":
    case "bar":
      return (
        <line
          x1={tip.x + nx * 5}
          y1={tip.y + ny * 5}
          x2={tip.x - nx * 5}
          y2={tip.y - ny * 5}
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />
      );
    default:
      return (
        <path
          d={arrowheadPath(tip, from)}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
  }
}

function pointAlongPolyline(points: Point[], t: number): Point {
  if (points.length < 2) return points[0] ?? { x: 0, y: 0 };
  const lengths: number[] = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const length = Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y);
    lengths.push(length);
    total += length;
  }
  let target = Math.max(0, Math.min(1, t)) * total;
  for (let i = 0; i < lengths.length; i++) {
    if (target <= lengths[i]!) {
      const ratio = lengths[i] === 0 ? 0 : target / lengths[i]!;
      return {
        x: points[i]!.x + (points[i + 1]!.x - points[i]!.x) * ratio,
        y: points[i]!.y + (points[i + 1]!.y - points[i]!.y) * ratio,
      };
    }
    target -= lengths[i]!;
  }
  return points[points.length - 1]!;
}

function measureArrowLabel(text: string, family: string, weight: number): number {
  return measureTextWidth({
    text,
    fontSize: ARROW_LABEL_FONT_SIZE,
    fontFamily: family,
    fontWeight: weight,
  });
}

/** The arrow's label text, its box and the point it is centred on. */
export function arrowLabelLayout(
  shape: TLShape,
  ctx: RenderContext,
): ArrowLabelLayout & { text: string; center: Point } {
  const props = propsOf(shape);
  const text = textOf(props.richText).trim();
  const geometry = arrowGeometry(shape, ctx);
  const t = Math.min(1, Math.max(0, Number(props.labelPosition ?? 0.5)));
  const center = pointAlongPolyline(geometry.points, t);
  const family = fontOf(props);
  const weight = props.font === "sans" ? 500 : 400;
  return {
    text,
    center,
    ...layoutArrowLabel(text, center, (line) => measureArrowLabel(line, family, weight)),
  };
}

class ArrowUtil extends ShapeUtil {
  readonly type = "arrow";

  getBounds(shape: TLShape, ctx: RenderContext): Box {
    const geometry = arrowGeometry(shape, ctx);
    const label = arrowLabelLayout(shape, ctx);
    const xs = geometry.points.map((point) => point.x);
    const ys = geometry.points.map((point) => point.y);
    if (label.text) {
      xs.push(label.box.x, label.box.x + label.box.w);
      ys.push(label.box.y, label.box.y + label.box.h);
    }
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    return {
      x: minX,
      y: minY,
      w: Math.max(1, Math.max(...xs) - minX),
      h: Math.max(1, Math.max(...ys) - minY),
    };
  }

  hitTest(shape: TLShape, point: Point, ctx: RenderContext, tolerance = 8): boolean {
    const geometry = arrowGeometry(shape, ctx);
    for (let i = 1; i < geometry.points.length; i++) {
      if (distanceToSegment(point, geometry.points[i - 1]!, geometry.points[i]!) <= tolerance)
        return true;
    }
    // The label is a filled area, so clicking the text picks the arrow too.
    const label = arrowLabelLayout(shape, ctx);
    if (label.text) {
      const box = label.box;
      if (
        point.x >= box.x - tolerance &&
        point.x <= box.x + box.w + tolerance &&
        point.y >= box.y - tolerance &&
        point.y <= box.y + box.h + tolerance
      )
        return true;
    }
    return false;
  }

  renderSvg(shape: TLShape, ctx: RenderContext): ReactNode {
    const props = propsOf(shape);
    const geometry = arrowGeometry(shape, ctx);
    const path = geometry.elbow
      ? roundedPolyline(geometry.points, 7)
      : geometry.points.length > 2
        ? `M ${geometry.points.map((point) => `${point.x} ${point.y}`).join(" L ")}`
        : `M ${geometry.start.x} ${geometry.start.y} L ${geometry.end.x} ${geometry.end.y}`;
    const color = strokeColor(ctx, String(props.color ?? "black"));
    const strokeWidth = arrowStrokeWidth(props);
    const dashArray = dashArrayFor(props.dash);
    const startFrom = geometry.points[1] ?? geometry.end;
    const endFrom = geometry.points[geometry.points.length - 2] ?? geometry.start;
    // The reference cuts the body out behind the label instead of painting a
    // background: the label sits in a gap, and the arrow still runs under it.
    const label = arrowLabelLayout(shape, ctx);
    const maskId = `engine-arrow-label-${shape.id.replace(/[^a-zA-Z0-9_-]/g, "")}`;
    let maskBox: Box | null = null;
    if (label.text && ctx.surface !== "minimap") {
      const xs = [
        ...geometry.points.map((point) => point.x),
        label.box.x,
        label.box.x + label.box.w,
      ];
      const ys = [
        ...geometry.points.map((point) => point.y),
        label.box.y,
        label.box.y + label.box.h,
      ];
      const pad = strokeWidth * 2 + 10;
      maskBox = {
        x: Math.min(...xs) - pad,
        y: Math.min(...ys) - pad,
        w: Math.max(...xs) - Math.min(...xs) + pad * 2,
        h: Math.max(...ys) - Math.min(...ys) + pad * 2,
      };
    }
    const mask = maskBox ? `url(#${maskId})` : undefined;
    const pathElement = (
      <path
        d={path}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={dashArray}
        mask={mask}
      />
    );
    return (
      <g key={shape.id} data-shape-id={shape.id}>
        {maskBox && (
          <defs>
            <mask
              id={maskId}
              maskUnits="userSpaceOnUse"
              x={maskBox.x}
              y={maskBox.y}
              width={maskBox.w}
              height={maskBox.h}
            >
              <rect
                x={maskBox.x}
                y={maskBox.y}
                width={maskBox.w}
                height={maskBox.h}
                fill="#ffffff"
              />
              <rect
                x={label.box.x}
                y={label.box.y}
                width={label.box.w}
                height={label.box.h}
                rx={3.5}
                ry={3.5}
                fill="#000000"
              />
            </mask>
          </defs>
        )}
        {pathElement}
        {arrowheadElement(
          String(props.arrowheadStart ?? "none"),
          geometry.start,
          startFrom,
          color,
          strokeWidth,
        )}
        {arrowheadElement(
          String(props.arrowheadEnd ?? "arrow"),
          geometry.end,
          endFrom,
          color,
          strokeWidth,
        )}
      </g>
    );
  }

  renderHtml(shape: TLShape, ctx: RenderContext): ReactNode {
    const props = propsOf(shape);
    const text = textOf(props.richText).trim();
    if (!text) return null;
    const label = arrowLabelLayout(shape, ctx);
    return (
      <div
        key={`${shape.id}:label`}
        style={{
          position: "absolute",
          left: label.center.x,
          top: label.center.y,
          width: ARROW_LABEL_WIDTH,
          transform: "translate(-50%, -50%)",
          fontFamily: fontOf(props),
          fontWeight: props.font === "sans" ? 500 : 400,
          fontSize: ARROW_LABEL_FONT_SIZE,
          lineHeight: `${ARROW_LABEL_LINE_HEIGHT}px`,
          textAlign: "center",
          color: inkColor(ctx, String(props.labelColor ?? "black")),
          whiteSpace: "normal",
          pointerEvents: "none",
        }}
      >
        {text.length > 6 ? (
          <>
            {text.slice(0, 6)}
            <wbr />
            {text.slice(6)}
          </>
        ) : (
          text
        )}
      </div>
    );
  }
}

const utils: ShapeUtil[] = [
  new GeoUtil(),
  new NoteUtil(),
  new TextUtil(),
  new MediaCardUtil(),
  new ArrowUtil(),
  new DrawUtil(),
  new FrameUtil(),
  new LineUtil(),
  new HighlightUtil(),
  new ImageUtil(),
  new VideoUtil(),
  new ExternalUtil(),
  new BookmarkUtil(),
];

export function getShapeUtil(shape: TLShape): ShapeUtil | undefined {
  return utils.find((util) => util.type === shape.type);
}
