import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-serif/400.css";
import "@fontsource/ibm-plex-serif/500.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import { createRoot } from "react-dom/client";
import {
  createBindingId,
  createShapeId,
  type TLPageId,
  type TLRecord,
  type TLShape,
} from "@tldraw/tlschema";
import fixture from "../spike/fixture.json";
import { CanvasEditor } from "../editor.ts";
import { createCanvasStore } from "../model/store.ts";
import { InteractiveCanvas } from "../interaction/InteractiveCanvas.tsx";

const store = createCanvasStore();
store.put(fixture as unknown as TLRecord[]);

if (new URLSearchParams(location.search).has("arrows")) {
  // A bound arc below the captured crop, mirroring the reference curve route.
  const records = fixture as unknown as TLRecord[];
  const rectangle = records.find(
    (record) =>
      record.typeName === "shape" &&
      record.type === "geo" &&
      ((record as TLShape).props as { geo?: string }).geo === "rectangle",
  ) as TLShape;
  const ellipse = records.find(
    (record) =>
      record.typeName === "shape" &&
      record.type === "geo" &&
      ((record as TLShape).props as { geo?: string }).geo === "ellipse",
  ) as TLShape;
  const curveSource = { ...rectangle, id: createShapeId(), x: 800, y: 700, index: "a8" } as TLShape;
  const curveTarget = { ...ellipse, id: createShapeId(), x: 1100, y: 700, index: "a9" } as TLShape;
  const curveArrow = {
    id: createShapeId(),
    typeName: "shape",
    type: "arrow",
    x: 0,
    y: 0,
    rotation: 0,
    index: "aa",
    parentId: "page:page",
    isLocked: false,
    opacity: 1,
    meta: {},
    props: {
      kind: "arc",
      labelColor: "black",
      color: "black",
      fill: "none",
      dash: "draw",
      size: "m",
      arrowheadStart: "none",
      arrowheadEnd: "arrow",
      font: "draw",
      start: { x: 920, y: 775 },
      end: { x: 1220, y: 775 },
      bend: 68,
      richText: {
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text: "curve" }] }],
      },
      labelPosition: 0.5,
      scale: 1,
      elbowMidPoint: 0.5,
    },
  } as unknown as TLShape;
  const curveBindings = [
    {
      id: createBindingId(),
      typeName: "binding",
      type: "arrow",
      fromId: curveArrow.id,
      toId: curveSource.id,
      props: {
        terminal: "start",
        normalizedAnchor: { x: 0.5, y: 0.5 },
        isExact: false,
        isPrecise: false,
        snap: "none",
      },
      meta: {},
    },
    {
      id: createBindingId(),
      typeName: "binding",
      type: "arrow",
      fromId: curveArrow.id,
      toId: curveTarget.id,
      props: {
        terminal: "end",
        normalizedAnchor: { x: 0.5, y: 0.5 },
        isExact: false,
        isPrecise: false,
        snap: "none",
      },
      meta: {},
    },
  ] as unknown as TLRecord[];
  store.put([curveSource, curveTarget, curveArrow, ...curveBindings]);

  // A small head/route matrix on the right, outside the regression crop.
  const matrix = [
    {
      start: { x: 1200, y: 110 },
      end: { x: 1400, y: 110 },
      startHead: "triangle",
      endHead: "triangle",
      bend: 0,
    },
    {
      start: { x: 1200, y: 150 },
      end: { x: 1400, y: 150 },
      startHead: "square",
      endHead: "arrow",
      bend: 22,
    },
    {
      start: { x: 1200, y: 190 },
      end: { x: 1400, y: 190 },
      startHead: "dot",
      endHead: "dot",
      bend: -22,
    },
    {
      start: { x: 1200, y: 230 },
      end: { x: 1400, y: 230 },
      startHead: "pipe",
      endHead: "diamond",
      bend: 0,
    },
    {
      start: { x: 1200, y: 270 },
      end: { x: 1400, y: 270 },
      startHead: "inverted",
      endHead: "bar",
      bend: 0,
    },
    {
      start: { x: 1200, y: 310 },
      end: { x: 1400, y: 310 },
      startHead: "none",
      endHead: "arrow",
      bend: 0,
      kind: "elbow",
    },
  ].map(
    (spec, i) =>
      ({
        id: createShapeId(),
        typeName: "shape",
        type: "arrow",
        x: 0,
        y: 0,
        rotation: 0,
        index: `a${i + 1}`,
        parentId: "page:page",
        isLocked: false,
        opacity: 1,
        meta: {},
        props: {
          kind: spec.kind ?? "arc",
          labelColor: "black",
          color: "black",
          fill: "none",
          dash: "draw",
          size: "m",
          arrowheadStart: spec.startHead,
          arrowheadEnd: spec.endHead,
          font: "draw",
          start: spec.start,
          end: spec.end,
          bend: spec.bend,
          richText: { type: "doc", content: [{ type: "paragraph" }] },
          labelPosition: 0.5,
          scale: 1,
          elbowMidPoint: 0.5,
        },
      }) as unknown as TLRecord,
  );
  store.put(matrix);
}
const editor = new CanvasEditor(store);
editor.currentPageId.set("page:page" as TLPageId);
editor.camera.set({ x: 0, y: 0, z: 1 });

createRoot(document.getElementById("root")!).render(
  <InteractiveCanvas editor={editor} width={1700} height={900} />,
);
