import { useId } from "react";
import { useValue } from "@tldraw/state-react";
import type { CanvasEditor } from "../editor.ts";
import { boxIntersects, expandBox, uniteBoxes, type Box, type Point } from "../model/geometry.ts";
import { selectionCorners } from "../model/handles.ts";
import { buildScene, sceneContext } from "./scene.ts";
import { absolutePosition, arrowGeometry, getShapeUtil, shapeBounds } from "./shapeUtils.tsx";
import { markHasText } from "../interaction/marks.ts";
import { chat, useChat } from "../../chat/store.ts";
import "./engine.css";

// Shapes being erased stay visible as ghosts until the eraser gesture ends.
const ERASED_OPACITY = 0.3;

const GRID_STEPS = [
  { min: -1, mid: 0.15, step: 64 },
  { min: 0.05, mid: 0.375, step: 16 },
  { min: 0.15, mid: 1, step: 4 },
  { min: 0.7, mid: 2.5, step: 1 },
];

function modulate(
  value: number,
  [fromLow, fromHigh]: [number, number],
  [toLow, toHigh]: [number, number],
) {
  const result = toLow + ((value - fromLow) / (fromHigh - fromLow)) * (toHigh - toLow);
  return Math.max(0, Math.min(1, result));
}

function guidePath(points: Point[]): string {
  return points.length > 1 ? `M ${points.map((point) => `${point.x} ${point.y}`).join(" L ")}` : "";
}

export function EngineCanvas({
  editor,
  width,
  height,
  marquee,
  editingId = null,
  laser,
  arrowPreview,
  erasingIds,
}: {
  editor: CanvasEditor;
  width: number;
  height: number;
  marquee?: Box | null;
  editingId?: string | null;
  laser?: Point[];
  arrowPreview?: { start: Point; end: Point } | null;
  erasingIds?: ReadonlySet<string>;
}) {
  const pageId = useValue(editor.currentPageId);
  const currentTool = useValue(editor.currentToolId);
  const camera = useValue(editor.camera);
  const selectedIds = useValue(editor.selection.selectedIds);
  const records = useValue("canvas-records", () => editor.store.allRecords(), [
    editor.store,
    editor,
  ]);
  const colorScheme = useValue(editor.colorScheme);
  const chatReady = useChat((s) => s.availability.kind === "ready" && s.connected);
  const chatRunning = useChat((s) => s.running);
  const scene = buildScene(records, pageId);
  const resolvedTheme =
    colorScheme === "system"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light"
      : colorScheme;
  const ctx = sceneContext(scene, resolvedTheme);
  const gridId = useId().replace(/:/g, "");
  const gridDots = GRID_STEPS.map(({ min, mid, step }) => {
    const size = step * 10 * camera.z;
    const x = 0.5 - camera.x * camera.z;
    const y = 0.5 - camera.y * camera.z;
    return {
      step,
      size,
      x: x > 0 ? x % size : size + (x % size),
      y: y > 0 ? y % size : size + (y % size),
      opacity: camera.z < mid ? modulate(camera.z, [min, mid], [0, 1]) : 1,
    };
  });
  const view = { x: camera.x, y: camera.y, w: width / camera.z, h: height / camera.z };
  const margin = 200 / camera.z;
  const visible = scene.ordered.filter((shape) => {
    if (!getShapeUtil(shape)) return false;
    return boxIntersects(expandBox(shapeBounds(shape, ctx), margin), view);
  });

  const singleSelected =
    selectedIds.length === 1 && !erasingIds?.has(selectedIds[0]!)
      ? scene.byId.get(selectedIds[0]!)
      : undefined;
  const singleArrow = singleSelected?.type === "arrow" ? singleSelected : undefined;
  let selectionBox: Box | null = null;
  let selectedRotation: number | null = null;
  for (const shape of scene.ordered) {
    if (!selectedIds.includes(shape.id)) continue;
    // Like the reference, the shape being edited shows no selection box.
    if (shape.id === editingId) continue;
    // Erased shapes are ghosts on their way out; leave their handles out of it.
    if (erasingIds?.has(shape.id)) continue;
    if (selectedIds.length === 1) selectedRotation = shape.rotation;
    if (singleArrow) continue;
    const bounds = shapeBounds(shape, ctx);
    selectionBox = selectionBox ? uniteBoxes(selectionBox, bounds) : bounds;
  }
  const transform = `translate(${-camera.x * camera.z}px, ${-camera.y * camera.z}px) scale(${camera.z})`;
  const svgTransform = `translate(${-camera.x * camera.z} ${-camera.y * camera.z}) scale(${camera.z})`;
  const selectionStroke = 1.5 / camera.z;
  const handleSize = 8 / camera.z;
  const openMarks = scene.ordered.filter(
    (shape) =>
      (shape.meta as { kind?: string; status?: string }).kind === "mark" &&
      (shape.meta as { status?: string }).status === "open" &&
      !erasingIds?.has(shape.id),
  );
  const askMarks = openMarks.filter(markHasText);
  const badgeShapes = visible.filter(
    (shape) => (shape.meta as { kind?: string }).kind === "answered-badge",
  );
  const contentShapes = visible.filter(
    (shape) => (shape.meta as { kind?: string }).kind !== "answered-badge",
  );
  const markOutlines: Box[] = [];
  for (const mark of openMarks) {
    const targets = ((mark.meta as { targetIds?: string[] }).targetIds ?? []).flatMap(
      (id) => scene.byId.get(id) ?? [],
    );
    let box: Box | null = null;
    for (const target of targets) {
      const targetBox = shapeBounds(target, ctx);
      box = box ? uniteBoxes(box, targetBox) : targetBox;
    }
    if (box) markOutlines.push({ x: box.x - 12, y: box.y - 12, w: box.w + 24, h: box.h + 24 });
  }
  const agentShapes = visible.filter((shape) => {
    const meta = shape.meta as { author?: string; kind?: string };
    return (
      meta.author === "agent" &&
      (meta.kind === "agent-note" || meta.kind === "agent-reply") &&
      !erasingIds?.has(shape.id)
    );
  });
  const selectedShape = selectedIds.length === 1 ? scene.byId.get(selectedIds[0]!) : undefined;
  const selectedMeta = selectedShape?.meta as
    | { kind?: string; regionId?: string; replyTo?: string }
    | undefined;
  const pairMark =
    selectedMeta?.kind === "mark"
      ? selectedShape
      : selectedMeta?.kind === "agent-reply" && selectedMeta.replyTo
        ? scene.byId.get(selectedMeta.replyTo)
        : undefined;
  const pairIds = pairMark
    ? ([
        pairMark.id,
        (pairMark.meta as { regionId?: string }).regionId,
        ...scene.ordered
          .filter((shape) => (shape.meta as { replyTo?: string }).replyTo === pairMark.id)
          .map((shape) => shape.id),
      ].filter(Boolean) as string[])
    : [];
  const pairBoxes = pairIds.flatMap((id) => {
    const target = scene.byId.get(id);
    if (!target) return [];
    const bounds = shapeBounds(target, ctx);
    return [
      {
        x: (bounds.x - camera.x) * camera.z,
        y: (bounds.y - camera.y) * camera.z,
        w: bounds.w * camera.z,
        h: bounds.h * camera.z,
      },
    ];
  });
  const agentBadges = agentShapes.map((shape) => {
    const bounds = shapeBounds(shape, ctx);
    return {
      id: shape.id,
      x: (bounds.x + bounds.w - camera.x) * camera.z - 26 * camera.z,
      y: (bounds.y - camera.y) * camera.z + 6 * camera.z,
    };
  });
  const selectedArrow = singleArrow;
  const arrow = selectedArrow?.type === "arrow" ? arrowGeometry(selectedArrow, ctx) : null;
  const previewAngle = arrowPreview
    ? Math.atan2(
        arrowPreview.end.y - arrowPreview.start.y,
        arrowPreview.end.x - arrowPreview.start.x,
      )
    : 0;
  const previewHead = 12 / camera.z;
  const previewColor = resolvedTheme === "dark" ? "#f1f3f5" : "#1d1d1d";
  const previewTip = arrowPreview
    ? [
        {
          x: arrowPreview.end.x - Math.cos(previewAngle - 0.45) * previewHead,
          y: arrowPreview.end.y - Math.sin(previewAngle - 0.45) * previewHead,
        },
        {
          x: arrowPreview.end.x - Math.cos(previewAngle + 0.45) * previewHead,
          y: arrowPreview.end.y - Math.sin(previewAngle + 0.45) * previewHead,
        },
      ]
    : null;

  return (
    <div
      className="engine-canvas"
      data-theme={resolvedTheme}
      data-current-tool={currentTool}
      data-selected-ids={selectedIds.join(",")}
      data-selected-types={selectedIds.map((id) => scene.byId.get(id)?.type ?? "").join(",")}
      data-camera-z={camera.z}
      data-zoomed-out={camera.z < 1 ? "true" : undefined}
      data-selected-rotation={selectedRotation ?? 0}
      data-camera-x={camera.x}
      data-camera-y={camera.y}
      data-editing-id={editingId ?? ""}
      style={{ width, height }}
    >
      <svg className="engine-grid" width={width} height={height} aria-hidden="true">
        <defs>
          {gridDots.map(({ step, size, x, y, opacity }) => (
            <pattern
              key={step}
              id={`${gridId}-${step}`}
              width={size}
              height={size}
              patternUnits="userSpaceOnUse"
            >
              <circle className="engine-grid-dot" cx={x} cy={y} r={1} opacity={opacity} />
            </pattern>
          ))}
        </defs>
        {gridDots.map(({ step }) => (
          <rect key={step} width="100%" height="100%" fill={`url(#${gridId}-${step})`} />
        ))}
      </svg>
      <svg className="engine-svg" width={width} height={height}>
        <g transform={svgTransform}>
          {contentShapes.map((shape) => {
            const util = getShapeUtil(shape);
            const svg = util?.renderSvg?.(shape, ctx);
            return svg ? (
              <g
                key={`svg:${shape.id}`}
                opacity={erasingIds?.has(shape.id) ? shape.opacity * ERASED_OPACITY : shape.opacity}
              >
                {svg}
              </g>
            ) : null;
          })}
        </g>
      </svg>
      <div className="engine-overlay" style={{ transform, transformOrigin: "0 0" }}>
        {contentShapes.map((shape) => {
          if (
            shape.id === editingId &&
            (shape.type === "text" || shape.type === "note" || shape.type === "arrow")
          )
            return null;
          const util = getShapeUtil(shape);
          const html = util?.renderHtml?.(shape, ctx);
          return html ? (
            <div
              key={`html:${shape.id}`}
              style={{
                opacity: erasingIds?.has(shape.id) ? shape.opacity * ERASED_OPACITY : shape.opacity,
              }}
            >
              {html}
            </div>
          ) : null;
        })}
        {visible
          .filter((shape) => askMarks.some((mark) => mark.id === shape.id))
          .map((shape) => {
            const abs = absolutePosition(shape, ctx.byId);
            return (
              <button
                key={`ask:${shape.id}`}
                data-ask-badge={shape.id}
                onPointerDown={(event) => event.stopPropagation()}
                disabled={chatRunning}
                title={
                  chatRunning
                    ? "The agent is running"
                    : chatReady
                      ? "Ask the agent to answer this mark"
                      : "Select this mark"
                }
                onClick={() => {
                  editor.selection.select([shape.id]);
                  if (!chatReady) return;
                  chat.openPanel();
                  chat.prompt(
                    `Answer only the open mark ${shape.id}; leave the other marks alone.`,
                  );
                }}
                style={{
                  position: "absolute",
                  left: abs.x + 164,
                  top: abs.y + 8,
                  width: 28,
                  height: 28,
                  borderRadius: "50%",
                  border: "2px solid #ffffff",
                  background: "#e0457b",
                  color: "#ffffff",
                  font: "600 15px IBM Plex Sans, sans-serif",
                  cursor: chatRunning ? "default" : "pointer",
                  opacity: chatRunning ? 0.6 : 1,
                  pointerEvents: "all",
                  boxShadow: "0 2px 6px rgba(15,23,31,0.2)",
                }}
              >
                ?
              </button>
            );
          })}
      </div>
      <svg
        className="engine-svg"
        width={width}
        height={height}
        style={{ pointerEvents: "none" }}
        aria-hidden="true"
      >
        <g transform={svgTransform}>
          {badgeShapes.map((shape) => {
            const util = getShapeUtil(shape);
            const svg = util?.renderSvg?.(shape, ctx);
            return svg ? <g key={`badge:${shape.id}`}>{svg}</g> : null;
          })}
        </g>
      </svg>
      <div
        className="engine-decorations"
        style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
      >
        {pairBoxes.map((box, index) => (
          <div
            key={`pair:${index}`}
            data-pair-outline
            style={{
              position: "absolute",
              left: box.x - 4,
              top: box.y - 4,
              width: box.w + 8,
              height: box.h + 8,
              border: "2px solid #6d4aff",
              borderRadius: 8,
              boxShadow: "0 0 0 3px rgba(109,74,255,.22)",
            }}
          />
        ))}
        {agentBadges.map((badge) => (
          <div
            key={`agent:${badge.id}`}
            data-agent-badge={badge.id}
            title="Written by the agent"
            style={{
              position: "absolute",
              left: badge.x,
              top: badge.y,
              width: 20 * camera.z,
              height: 20 * camera.z,
              borderRadius: "50%",
              background: "#6d4aff",
              color: "white",
              display: "grid",
              placeItems: "center",
              fontSize: 12 * camera.z,
              boxShadow: "0 1px 3px rgba(0,0,0,.35)",
            }}
          >
            ✦
          </div>
        ))}
      </div>
      <svg className="engine-svg engine-selection" width={width} height={height}>
        <g transform={svgTransform}>
          {selectionBox && (
            <g>
              <rect
                x={selectionBox.x}
                y={selectionBox.y}
                width={selectionBox.w}
                height={selectionBox.h}
                fill="none"
                stroke="#4263eb"
                strokeWidth={selectionStroke}
              />
              {selectionCorners(selectionBox).map(([handle, at]) => (
                <rect
                  key={handle}
                  x={at.x - handleSize / 2}
                  y={at.y - handleSize / 2}
                  width={handleSize}
                  height={handleSize}
                  fill="#ffffff"
                  stroke="#4263eb"
                  strokeWidth={selectionStroke}
                />
              ))}
            </g>
          )}
          {marquee && marquee.w > 0 && marquee.h > 0 && (
            <rect
              x={marquee.x}
              y={marquee.y}
              width={marquee.w}
              height={marquee.h}
              fill="#4263eb"
              fillOpacity={0.08}
              stroke="#4263eb"
              strokeWidth={selectionStroke}
            />
          )}
          {markOutlines.map((box, index) => (
            <rect
              key={`mark:${index}`}
              x={box.x}
              y={box.y}
              width={box.w}
              height={box.h}
              fill="none"
              stroke="#e0457b"
              strokeWidth={2 / camera.z}
              strokeDasharray={`${8 / camera.z} ${6 / camera.z}`}
            />
          ))}
          {arrow && (
            <g>
              {arrow.startGuide.length > 1 && (
                <path
                  data-arrow-guide-start
                  d={guidePath(arrow.startGuide)}
                  fill="none"
                  stroke={resolvedTheme === "dark" ? "#868e96" : "#adb5bd"}
                  strokeWidth={selectionStroke}
                  strokeDasharray={`${5 / camera.z} ${5 / camera.z}`}
                  strokeLinecap="round"
                />
              )}
              {arrow.endGuide.length > 1 && (
                <path
                  data-arrow-guide-end
                  d={guidePath(arrow.endGuide)}
                  fill="none"
                  stroke={resolvedTheme === "dark" ? "#868e96" : "#adb5bd"}
                  strokeWidth={selectionStroke}
                  strokeDasharray={`${5 / camera.z} ${5 / camera.z}`}
                  strokeLinecap="round"
                />
              )}
              <circle
                data-arrow-start
                cx={arrow.startHandle.x}
                cy={arrow.startHandle.y}
                r={6 / camera.z}
                fill="#ffffff"
                stroke="#4263eb"
                strokeWidth={selectionStroke}
              />
              <circle
                data-arrow-end
                cx={arrow.endHandle.x}
                cy={arrow.endHandle.y}
                r={6 / camera.z}
                fill="#ffffff"
                stroke="#4263eb"
                strokeWidth={selectionStroke}
              />
              {!arrow.elbow && (
                <circle
                  data-arrow-middle
                  cx={arrow.middle.x}
                  cy={arrow.middle.y}
                  r={5 / camera.z}
                  fill="#ffffff"
                  stroke="#4263eb"
                  strokeWidth={selectionStroke}
                />
              )}
            </g>
          )}
          {arrowPreview && previewTip && (
            <g data-arrow-preview>
              <line
                x1={arrowPreview.start.x}
                y1={arrowPreview.start.y}
                x2={arrowPreview.end.x}
                y2={arrowPreview.end.y}
                stroke={previewColor}
                strokeWidth={2 / camera.z}
                strokeLinecap="round"
                opacity={0.85}
              />
              <path
                d={`M ${previewTip[0]!.x} ${previewTip[0]!.y} L ${arrowPreview.end.x} ${arrowPreview.end.y} L ${previewTip[1]!.x} ${previewTip[1]!.y}`}
                fill="none"
                stroke={previewColor}
                strokeWidth={2 / camera.z}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.85}
              />
            </g>
          )}
        </g>
        {laser && laser.length > 1 && (
          <path
            d={`M ${laser.map((point) => `${point.x} ${point.y}`).join(" L ")}`}
            fill="none"
            stroke="#e03131"
            strokeWidth={3 / camera.z}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={0.8}
          />
        )}
      </svg>
    </div>
  );
}
