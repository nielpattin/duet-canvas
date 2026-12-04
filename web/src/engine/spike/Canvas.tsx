import fixture from "./fixture.json";

type Point = { x: number; y: number };

interface ShapeProps {
  w?: number;
  h?: number;
  geo?: string;
  color?: string;
  fill?: string;
  kind?: string;
  start?: Point;
  end?: Point;
  richText?: unknown;
}

interface Shape {
  id: string;
  typeName: "shape";
  type: string;
  x: number;
  y: number;
  rotation: number;
  parentId: string;
  meta?: { kind?: string };
  props: ShapeProps;
}

interface Binding {
  id: string;
  typeName: "binding";
  fromId: string;
  toId: string;
  props: { terminal: "start" | "end" };
}

type FixtureRecord = Shape | Binding | { typeName: string };

const records = fixture as unknown as FixtureRecord[];
const shapes = records.filter((record): record is Shape => record.typeName === "shape");
const bindings = records.filter((record): record is Binding => record.typeName === "binding");
const shapesById = new Map(shapes.map((shape) => [shape.id, shape]));

const STROKE: Record<string, string> = {
  black: "#1d1d1d",
  blue: "#4465e9",
  green: "#099268",
  red: "#e03131",
  orange: "#e8590c",
  yellow: "#f5d90a",
  violet: "#7048e8",
  "light-blue": "#4dabf7",
  "light-green": "#40c057",
  "light-red": "#ff8787",
  "light-violet": "#b197fc",
  grey: "#868e96",
  white: "#ffffff",
};

const NOTE_FILL: Record<string, string> = {
  yellow: "#fed49a",
  orange: "#ffc078",
  green: "#b2f2bb",
  blue: "#a5d8ff",
  red: "#ffc9c9",
  violet: "#d0bfff",
  grey: "#dee2e6",
  white: "#ffffff",
};

function textOf(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  if ("text" in node && typeof node.text === "string") return node.text;
  if ("content" in node && Array.isArray(node.content)) return node.content.map(textOf).join("");
  return "";
}

function center(shape: Shape): Point {
  return { x: shape.x + (shape.props.w ?? 0) / 2, y: shape.y + (shape.props.h ?? 0) / 2 };
}

function edgePoint(shape: Shape, toward: Point): Point {
  const props = shape.props;
  const w = props.w ?? 0;
  const h = props.h ?? 0;
  const middle = center(shape);
  const dx = toward.x - middle.x;
  const dy = toward.y - middle.y;
  if (dx === 0 && dy === 0) return middle;
  if (props.geo === "ellipse") {
    const angle = Math.atan2(dy, dx);
    return { x: middle.x + (w / 2) * Math.cos(angle), y: middle.y + (h / 2) * Math.sin(angle) };
  }
  const tx = dx === 0 ? Infinity : w / 2 / Math.abs(dx);
  const ty = dy === 0 ? Infinity : h / 2 / Math.abs(dy);
  const t = Math.min(tx, ty);
  return { x: middle.x + dx * t, y: middle.y + dy * t };
}

function Label({
  shape,
  size = 22,
  width = shape.props.w ?? 0,
  height = shape.props.h ?? 0,
}: {
  shape: Shape;
  size?: number;
  width?: number;
  height?: number;
}) {
  const text = textOf(shape.props.richText);
  if (!text) return null;
  return (
    <text
      x={width / 2}
      y={height / 2}
      fontSize={size}
      textAnchor="middle"
      dominantBaseline="central"
      fill="#1d1d1d"
      style={{ userSelect: "none" }}
    >
      {text}
    </text>
  );
}

function Geo({ shape }: { shape: Shape }) {
  const props = shape.props;
  const w = props.w ?? 0;
  const h = props.h ?? 0;
  const stroke = STROKE[props.color ?? "black"] ?? "#1d1d1d";
  const fill = props.fill === "none" ? "none" : stroke;
  const fillOpacity = props.fill === "solid" ? 0.18 : 0.06;
  const common = { fill, fillOpacity, stroke, strokeWidth: 2 };
  let geometry;
  if (props.geo === "ellipse") {
    geometry = <ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} {...common} />;
  } else if (props.geo === "diamond") {
    geometry = <polygon points={`${w / 2},0 ${w},${h / 2} ${w / 2},${h} 0,${h / 2}`} {...common} />;
  } else {
    geometry = <rect width={w} height={h} {...common} />;
  }
  return (
    <g transform={`translate(${shape.x} ${shape.y}) rotate(${shape.rotation} ${w / 2} ${h / 2})`}>
      {geometry}
      <Label shape={shape} />
    </g>
  );
}

function Note({ shape }: { shape: Shape }) {
  const props = shape.props;
  const w = 200;
  const h = 200;
  return (
    <g transform={`translate(${shape.x} ${shape.y}) rotate(${shape.rotation} ${w / 2} ${h / 2})`}>
      <rect
        width={w}
        height={h}
        fill={NOTE_FILL[props.color ?? "yellow"] ?? "#fed49a"}
        stroke="#f6ce96"
        strokeWidth={2}
        filter="drop-shadow(0 1px 2px rgba(0,0,0,0.18))"
      />
      <Label shape={shape} size={20} width={w} height={h} />
    </g>
  );
}

function Arrow({ shape }: { shape: Shape }) {
  const startBinding = bindings.find(
    (binding) => binding.fromId === shape.id && binding.props.terminal === "start",
  );
  const endBinding = bindings.find(
    (binding) => binding.fromId === shape.id && binding.props.terminal === "end",
  );
  const source = startBinding ? shapesById.get(startBinding.toId) : undefined;
  const target = endBinding ? shapesById.get(endBinding.toId) : undefined;
  const sourceCenter = source
    ? center(source)
    : { x: shape.x + (shape.props.start?.x ?? 0), y: shape.y + (shape.props.start?.y ?? 0) };
  const targetCenter = target
    ? center(target)
    : { x: shape.x + (shape.props.end?.x ?? 0), y: shape.y + (shape.props.end?.y ?? 0) };
  const start = source ? edgePoint(source, targetCenter) : sourceCenter;
  const end = target ? edgePoint(target, sourceCenter) : targetCenter;
  const label = textOf(shape.props.richText);
  const mid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
  const elbow = shape.props.kind === "elbow" && Math.abs(end.y - start.y) > 1;
  const path = elbow
    ? `M ${start.x} ${start.y} L ${mid.x} ${start.y} L ${mid.x} ${end.y} L ${end.x} ${end.y}`
    : `M ${start.x} ${start.y} L ${end.x} ${end.y}`;
  const previous = elbow ? { x: mid.x, y: end.y } : start;
  const angle = Math.atan2(end.y - previous.y, end.x - previous.x);
  const head = [
    `${end.x},${end.y}`,
    `${end.x - 10 * Math.cos(angle - 0.45)},${end.y - 10 * Math.sin(angle - 0.45)}`,
    `${end.x - 10 * Math.cos(angle + 0.45)},${end.y - 10 * Math.sin(angle + 0.45)}`,
  ].join(" ");
  return (
    <g>
      <path d={path} fill="none" stroke="#9aa0a6" strokeWidth={2} />
      <polygon points={head} fill="#1d1d1d" />
      {label && (
        <text
          x={mid.x}
          y={mid.y - 8}
          fontSize={18}
          textAnchor="middle"
          dominantBaseline="central"
          fill="#1d1d1d"
          stroke="#f9fafb"
          strokeWidth={4}
          paintOrder="stroke"
        >
          {label}
        </text>
      )}
    </g>
  );
}

export function SpikeCanvas() {
  const pageTypes: Record<string, true> = { geo: true, note: true, arrow: true };
  const pageShapes = shapes.filter(
    (shape) => shape.parentId === "page:page" && pageTypes[shape.type] && !shape.meta?.kind,
  );
  const arrows = pageShapes.filter((shape) => shape.type === "arrow");
  const notes = pageShapes.filter((shape) => shape.type === "note");
  const others = pageShapes.filter((shape) => shape.type !== "arrow" && shape.type !== "note");
  return (
    <div className="spike">
      <svg viewBox="0 0 1700 900" width="100%" height="100%" preserveAspectRatio="xMinYMin meet">
        {arrows.map((shape) => (
          <Arrow key={shape.id} shape={shape} />
        ))}
        {notes.map((shape) => (
          <Note key={shape.id} shape={shape} />
        ))}
        {others.map((shape) => (
          <Geo key={shape.id} shape={shape} />
        ))}
      </svg>
    </div>
  );
}
