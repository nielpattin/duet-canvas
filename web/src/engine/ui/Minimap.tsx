import { useMemo, useRef } from "react";
import { useValue } from "@tldraw/state-react";
import type { CanvasEditor } from "../editor.ts";
import type { Box } from "../model/geometry.ts";
import { uniteBoxes } from "../model/geometry.ts";
import type { MinimapFit } from "../model/minimap.ts";
import { cameraCenteredOn, fitBounds } from "../model/camera.ts";
import { fitMinimap, minimapToPage, minimapWorld, pageToMinimap } from "../model/minimap.ts";
import { buildScene, sceneContext } from "../render/scene.ts";
import { getShapeUtil, shapeBounds } from "../render/shapeUtils.tsx";

const MAP_W = 200;
const MAP_H = 128;

/** The zoom bar sits at `bottom: 14` with a 42px pill, so the map rests 8px above it. */
const BOTTOM = 14 + 42 + 8;

export function Minimap({
  editor,
  width,
  height,
  dark,
}: {
  editor: CanvasEditor;
  width: number;
  height: number;
  dark: boolean;
}) {
  const camera = useValue(editor.camera);
  const pageId = useValue(editor.currentPageId);
  const records = useValue("minimap-records", () => editor.store.allRecords(), [
    editor.store,
    editor,
  ]);
  const dragFit = useRef<MinimapFit | null>(null);

  const scene = useMemo(() => buildScene(records, pageId), [records, pageId]);
  const theme = dark ? "dark" : "light";
  const ctx = useMemo(() => sceneContext(scene, theme), [scene, theme]);
  const content = useMemo(
    () =>
      scene.ordered.reduce<Box | null>((box, shape) => {
        if (!getShapeUtil(shape)) return box;
        const bounds = shapeBounds(shape, ctx);
        return box ? uniteBoxes(box, bounds) : bounds;
      }, null),
    [scene, ctx],
  );
  const svgShapes = useMemo(
    () =>
      scene.ordered.map((shape) => {
        const svg = getShapeUtil(shape)?.renderSvg?.(shape, ctx);
        return svg ? (
          <g key={`mini:${shape.id}`} opacity={shape.opacity}>
            {svg}
          </g>
        ) : null;
      }),
    [scene, ctx],
  );
  const htmlShapes = useMemo(
    () =>
      scene.ordered.map((shape) => {
        const html = getShapeUtil(shape)?.renderHtml?.(shape, ctx);
        return html ? (
          <div key={`mini-html:${shape.id}`} style={{ opacity: shape.opacity }}>
            {html}
          </div>
        ) : null;
      }),
    [scene, ctx],
  );
  const viewport = {
    x: camera.x,
    y: camera.y,
    w: Math.max(1, width) / camera.z,
    h: Math.max(1, height) / camera.z,
  };
  const fit = fitMinimap(minimapWorld(content, viewport), { w: MAP_W, h: MAP_H });
  const viewOrigin = pageToMinimap(fit, viewport);
  const accent = dark ? "#74c0fc" : "#1c7ed6";

  // Jumping re-centres the camera on the clicked page point. The fit is frozen
  // for a drag so the map does not shift under the pointer as the camera moves.
  const jump = (event: React.PointerEvent<HTMLDivElement>, active: MinimapFit) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const page = minimapToPage(active, {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    });
    const size = { w: Math.max(1, width), h: Math.max(1, height) };
    editor.camera.set(cameraCenteredOn(editor.camera.get(), page, size));
  };

  return (
    <div
      data-engine-minimap
      data-dark={dark}
      onPointerDown={(event) => event.stopPropagation()}
      style={{
        position: "absolute",
        left: 12,
        bottom: BOTTOM,
        padding: 4,
        background: "#ffffff",
        border: "1px solid #e5e7eb",
        borderRadius: 9,
        boxShadow: "0 2px 8px rgba(15,23,31,0.08)",
        zIndex: 7,
      }}
    >
      <div
        data-minimap
        role="group"
        aria-label="Minimap"
        title="Click or drag to move the canvas; double-click to fit content"
        onPointerDown={(event) => {
          event.stopPropagation();
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          dragFit.current = fit;
          jump(event, fit);
        }}
        onPointerMove={(event) => {
          if (!dragFit.current) return;
          event.stopPropagation();
          jump(event, dragFit.current);
        }}
        onPointerUp={(event) => {
          event.stopPropagation();
          dragFit.current = null;
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
        }}
        onPointerCancel={() => {
          dragFit.current = null;
        }}
        onDoubleClick={(event) => {
          event.stopPropagation();
          if (!content) return;
          editor.camera.set(
            fitBounds(content, { w: Math.max(1, width), h: Math.max(1, height) }, 48),
          );
        }}
        onLostPointerCapture={() => {
          dragFit.current = null;
        }}
        style={{
          position: "relative",
          width: MAP_W,
          height: MAP_H,
          overflow: "hidden",
          borderRadius: 6,
          background: dark ? "#141416" : "#f1f3f5",
          cursor: "pointer",
          touchAction: "none",
          userSelect: "none",
        }}
      >
        <svg
          className="engine-minimap-svg"
          width={MAP_W}
          height={MAP_H}
          aria-hidden="true"
          style={{ position: "absolute", inset: 0, display: "block" }}
        >
          <g transform={`translate(${fit.x} ${fit.y}) scale(${fit.scale})`}>{svgShapes}</g>
        </svg>
        <div
          className="engine-minimap-html"
          aria-hidden="true"
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            transform: `translate(${fit.x}px, ${fit.y}px) scale(${fit.scale})`,
            transformOrigin: "0 0",
            pointerEvents: "none",
          }}
        >
          {htmlShapes}
        </div>
        <div
          data-minimap-viewport
          aria-hidden="true"
          style={{
            position: "absolute",
            left: viewOrigin.x,
            top: viewOrigin.y,
            width: viewport.w * fit.scale,
            height: viewport.h * fit.scale,
            boxSizing: "border-box",
            border: `1.5px solid ${accent}`,
            borderRadius: 2,
            background: dark ? "rgba(116,192,252,0.14)" : "rgba(28,126,214,0.1)",
            pointerEvents: "none",
          }}
        />
      </div>
    </div>
  );
}
