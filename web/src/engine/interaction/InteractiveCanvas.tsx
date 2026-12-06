import { useRef, useState } from "react";
import { useValue } from "@tldraw/state-react";
import type { CanvasEditor } from "../editor.ts";
import {
  cameraCenteredOn,
  panByViewport,
  viewportToPage,
  zoomAtViewportPoint,
  type Camera,
} from "../model/camera.ts";
import { uniteBoxes, type Box, type Point } from "../model/geometry.ts";
import { createBindingId, createShapeId, type TLRecord, type TLShape } from "@tldraw/tlschema";
import { EngineCanvas } from "../render/EngineCanvas.tsx";
import { buildScene } from "../render/scene.ts";
import { useMountEffect } from "../react/useMountEffect.ts";
import { hitTest, hitTestAll, marqueeSelection } from "./hitTest.ts";
import { editCommandFor, zoomCommandFor, type ZoomCommand } from "./keyboard.ts";
import { applyZoom } from "./zoom.ts";
import { selectedShapes, selectionBounds } from "./selection.ts";
import { getSelectionHandle } from "../model/handles.ts";
import { ROTATE_CURSOR } from "../ui/cursors.ts";
import {
  resizeBox,
  resizeShapes,
  rotateShapes,
  snapOffset,
  type ResizeHandle,
} from "./transform.ts";
import { CaptionEditorOverlay, TextEditorOverlay } from "./TextEditorOverlay.tsx";
import { StylePanel } from "../ui/StylePanel.tsx";
import { EngineChrome } from "../ui/EngineChrome.tsx";
import { cloneShapes } from "./clipboard.ts";
import { createArrow } from "./arrow.ts";
import { deletionPlan } from "./delete.ts";
import { answeredMarkCleanup, createMarkRecords, markPlan, nextOpenMark } from "./marks.ts";
import { getIndexAbove } from "@tldraw/utils";
import {
  createDrawShape,
  createFrameShape,
  createGeoShape,
  createLineShape,
  createNoteShape,
  createTextShape,
  toolStyle,
  updateFreehand,
  updateLine,
} from "./tools.ts";
import { nextIndexAfter } from "../model/indexing.ts";
import { imageUploadProblem, pixelationFor } from "../model/image.ts";
import { MEDIA_CARD } from "../model/mediaCard.ts";
import { sceneContext } from "../render/scene.ts";
import { arrowGeometry, shapeBounds, textOriginFor } from "../render/shapeUtils.tsx";

function notify(message: string) {
  window.dispatchEvent(new CustomEvent("duet-toast", { detail: message }));
}

type Drag =
  | { mode: "pan"; startX: number; startY: number; camera: Camera; right?: boolean }
  | { mode: "marquee"; start: Point; base: string[] }
  | {
      mode: "move";
      start: Point;
      ids: string[];
      originals: Map<string, TLShape>;
      before: Map<string, TLShape>;
      startBox: Box;
      others: Box[];
      moved: boolean;
    }
  | {
      mode: "resize";
      handle: ResizeHandle;
      startBox: Box;
      originals: Array<{ shape: TLShape; bounds: Box }>;
      before: Map<string, TLShape>;
    }
  | {
      mode: "rotate";
      center: Point;
      startAngle: number;
      originals: TLShape[];
      before: Map<string, TLShape>;
    }
  | { mode: "arrow"; start: Point; sourceId?: string }
  | {
      mode: "arrow-terminal";
      shape: TLShape;
      terminal: "start" | "end";
      before: Map<string, TLRecord>;
    }
  | { mode: "arrow-bend"; shape: TLShape; before: Map<string, TLRecord> }
  | {
      mode: "freehand";
      shape: TLShape;
      points: Point[];
      highlight: boolean;
      before: Map<string, TLRecord>;
    }
  | { mode: "line"; shape: TLShape; start: Point; before: Map<string, TLRecord> }
  | { mode: "frame"; shape: TLShape; start: Point; before: Map<string, TLRecord> }
  | { mode: "geo"; shape: TLShape; start: Point; before: Map<string, TLRecord>; moved: boolean }
  | { mode: "erase"; before: Map<string, TLRecord>; last: Point }
  | { mode: "laser" };

function normalizedBox(a: Point, b: Point): Box {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(b.x - a.x),
    h: Math.abs(b.y - a.y),
  };
}

export function InteractiveCanvas({
  editor,
  width,
  height,
}: {
  editor: CanvasEditor;
  width: number;
  height: number;
}) {
  const container = useRef<HTMLDivElement | null>(null);
  const drag = useRef<Drag | null>(null);
  const [marquee, setMarquee] = useState<Box | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  // Whether the edited text shape was just placed, so it hugs what is typed.
  const [editingGrows, setEditingGrows] = useState(false);
  const startEditing = (id: string, grows = false) => {
    setEditingGrows(grows);
    setEditingId(id);
  };
  const placeText = (point: Point) => {
    const index = nextIndexAfter(
      scene.shapes.filter((shape) => shape.parentId === pageId).map((shape) => shape.index),
    );
    const style = toolStyle(editor, "text");
    const created = withOpacity(
      createTextShape(textOriginFor(point, String(style.size ?? "m")), pageId, index, style),
    );
    editor.run(() => editor.store.put([created]));
    editor.selection.select([created.id]);
    startEditing(created.id, true);
  };
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const [laser, setLaser] = useState<Point[] | null>(null);
  const [arrowPreview, setArrowPreview] = useState<{ start: Point; end: Point } | null>(null);
  // Shapes the eraser has touched fade to a ghost and are removed on release.
  const erasingIdsRef = useRef<Set<string>>(new Set());
  const [erasingIds, setErasingIds] = useState<ReadonlySet<string>>(() => new Set());
  const addErasing = (ids: string[]) => {
    let changed = false;
    for (const id of ids) {
      if (erasingIdsRef.current.has(id)) continue;
      erasingIdsRef.current.add(id);
      changed = true;
    }
    if (changed) setErasingIds(new Set(erasingIdsRef.current));
  };
  const resetErasing = () => {
    if (erasingIdsRef.current.size === 0) return;
    erasingIdsRef.current = new Set();
    setErasingIds(new Set());
  };
  const clipboard = useRef<TLShape[]>([]);
  const spaceTool = useRef<string | null>(null);
  const rightDragMoved = useRef(false);
  // Handlers registered once must read the current size, not the initial zero.
  const viewport = useRef({ width, height });
  viewport.current = { width, height };
  const camera = useValue(editor.camera);
  const pageId = useValue(editor.currentPageId);
  const tool = useValue(editor.currentToolId);
  const cursor = useValue(editor.cursor);
  const records = useValue("interactive-records", () => editor.store.allRecords(), [
    editor.store,
    editor,
  ]);
  const scene = buildScene(records, pageId);
  // Frames are containers: deleting one would orphan its children, so the
  // eraser leaves them to selection + delete.
  const eraseIdsAt = (point: Point) =>
    hitTestAll(scene, point, 8 / camera.z)
      .filter((shape) => shape.type !== "frame")
      .map((shape) => shape.id);

  const viewportPoint = (event: { clientX: number; clientY: number }): Point => {
    const rect = container.current?.getBoundingClientRect();
    return {
      x: event.clientX - (rect?.left ?? 0),
      y: event.clientY - (rect?.top ?? 0),
    };
  };

  const pagePoint = (event: { clientX: number; clientY: number }): Point =>
    viewportToPage(camera, viewportPoint(event));

  const withOpacity = <T extends TLShape>(shape: T): T => ({
    ...shape,
    opacity: editor.styleOpacity.get(),
  });

  const setCursor = (next: string) => {
    if (editor.cursor.get() !== next) editor.setCursor(next);
  };

  const cursorForHandle = (handle: ReturnType<typeof getSelectionHandle>) => {
    if (handle === "rotate") return ROTATE_CURSOR;
    if (handle === "nw" || handle === "se") return "nwse-resize";
    if (handle === "ne" || handle === "sw") return "nesw-resize";
    if (handle === "n" || handle === "s") return "ns-resize";
    if (handle === "e" || handle === "w") return "ew-resize";
    return "default";
  };

  const cursorForTool = (id: string) =>
    id === "hand" ? "grab" : id === "select" ? "default" : "crosshair";

  const updateHoverCursor = (event: { clientX: number; clientY: number }) => {
    if (drag.current || tool !== "select") return;
    const point = pagePoint(event);
    const ids = editor.selection.selectedIds.get();
    const single = ids.length === 1 ? scene.byId.get(ids[0]!) : undefined;
    const selectedArrow = single?.type === "arrow" ? single : undefined;
    const box = selectionBounds(scene, ids);
    const handle = !selectedArrow && box ? getSelectionHandle(box, point, camera.z) : null;
    if (handle) {
      setCursor(cursorForHandle(handle));
      return;
    }
    if (selectedArrow?.type === "arrow") {
      const ctx = sceneContext(scene);
      const geometry = arrowGeometry(selectedArrow, ctx);
      const tolerance = 10 / camera.z;
      const { middle, startHandle, endHandle } = geometry;
      if (
        Math.hypot(point.x - startHandle.x, point.y - startHandle.y) <= tolerance ||
        Math.hypot(point.x - endHandle.x, point.y - endHandle.y) <= tolerance
      ) {
        setCursor("crosshair");
        return;
      }
      if (!geometry.elbow && Math.hypot(point.x - middle.x, point.y - middle.y) <= tolerance) {
        setCursor("grab");
        return;
      }
      setCursor(hitTest(scene, point, 8 / camera.z)?.id === selectedArrow.id ? "move" : "default");
      return;
    }
    const inside =
      box &&
      point.x >= box.x &&
      point.x <= box.x + box.w &&
      point.y >= box.y &&
      point.y <= box.y + box.h;
    setCursor(inside ? "move" : "default");
  };

  const moveTargets = (ids: string[], sourceScene: ReturnType<typeof buildScene>): string[] => {
    const frameIds = new Set(ids.filter((id) => sourceScene.byId.get(id)?.type === "frame"));
    if (frameIds.size === 0) return ids;
    const targets = new Set(ids);
    const ancestorIn = (shape: TLShape, set: Set<string>) => {
      let parent = sourceScene.byId.get(shape.parentId);
      for (let depth = 0; parent && depth < 50; depth++) {
        if (set.has(parent.id)) return true;
        parent = sourceScene.byId.get(parent.parentId);
      }
      return false;
    };
    for (const id of [...targets]) {
      const shape = sourceScene.byId.get(id);
      if (shape && ancestorIn(shape, frameIds)) targets.delete(id);
    }
    const ctx = sceneContext(sourceScene);
    for (const frameId of frameIds) {
      const frame = sourceScene.byId.get(frameId);
      if (!frame) continue;
      const frameBox = shapeBounds(frame, ctx);
      if (frameBox.w <= 0 || frameBox.h <= 0) continue;
      for (const shape of sourceScene.ordered) {
        if (targets.has(shape.id) || shape.id === frameId) continue;
        if (ancestorIn(shape, targets)) continue;
        const bounds = shapeBounds(shape, ctx);
        if (
          bounds.x >= frameBox.x &&
          bounds.y >= frameBox.y &&
          bounds.x + bounds.w <= frameBox.x + frameBox.w &&
          bounds.y + bounds.h <= frameBox.y + frameBox.h
        ) {
          targets.add(shape.id);
        }
      }
    }
    return [...targets];
  };

  const onDoubleClick = (event: React.MouseEvent) => {
    if (event.button !== 0) return;
    const point = pagePoint(event);
    const hit = hitTest(scene, point, 8 / camera.z);
    if (
      hit &&
      (hit.type === "text" ||
        hit.type === "note" ||
        hit.type === "media-card" ||
        hit.type === "arrow")
    ) {
      editor.selection.select([hit.id]);
      startEditing(hit.id);
      return;
    }
    // Double-clicking empty canvas with the select tool starts a text, as in the reference.
    if (!hit && tool === "select") placeText(point);
  };

  const capture = (event: React.PointerEvent) => {
    container.current?.setPointerCapture(event.pointerId);
  };

  const release = (event: React.PointerEvent) => {
    container.current?.releasePointerCapture(event.pointerId);
  };

  const snapshotStore = (): Map<string, TLRecord> =>
    new Map(editor.store.allRecords().map((record): [string, TLRecord] => [record.id, record]));

  const recordAllChanges = (before: Map<string, TLRecord>) => {
    const after = snapshotStore();
    const added: Record<string, TLRecord> = {};
    const updated: Record<string, [TLRecord, TLRecord]> = {};
    const removed: Record<string, TLRecord> = {};
    for (const [id, record] of after) {
      const previous = before.get(id);
      if (!previous) added[id] = record;
      else if (JSON.stringify(record) !== JSON.stringify(previous))
        updated[id] = [previous, record];
    }
    for (const [id, record] of before) if (!after.has(id)) removed[id] = record;
    if (Object.keys(added).length + Object.keys(updated).length + Object.keys(removed).length > 0) {
      editor.history.record({ added, updated, removed });
    }
  };

  const recordTransform = (before: Map<string, TLShape>) => {
    const updated: Record<string, [TLShape, TLShape]> = {};
    for (const [id, previous] of before) {
      const after = editor.store.get(id as TLShape["id"]) as TLShape | undefined;
      if (after && JSON.stringify(after) !== JSON.stringify(previous)) {
        updated[id] = [previous, after];
      }
    }
    if (Object.keys(updated).length > 0) editor.history.record({ added: {}, updated, removed: {} });
  };

  const selected = () =>
    editor.selection.selectedIds
      .get()
      .map((id) => scene.byId.get(id))
      .filter(Boolean) as TLShape[];

  const copy = () => {
    clipboard.current = selected().map((shape) => structuredClone(shape));
  };

  const deleteSelection = () => {
    const ids = editor.selection.selectedIds.get();
    if (ids.length === 0) return;
    const plan = deletionPlan(editor.store.allRecords(), ids);
    if (plan.shapes.length === 0) return;
    editor.run(() => {
      if (plan.updates.length > 0) editor.store.put(plan.updates);
      editor.store.remove([...plan.shapes, ...plan.bindings] as TLRecord["id"][]);
    });
    editor.selection.clear();
  };

  const paste = (offset = 20) => {
    if (clipboard.current.length === 0) return;
    const clones = cloneShapes(clipboard.current, offset);
    editor.run(() => editor.store.put(clones));
    editor.selection.select(clones.map((shape) => shape.id));
  };

  const duplicate = () => {
    const shapes = selected();
    if (shapes.length === 0) return;
    const clones = cloneShapes(shapes);
    editor.run(() => editor.store.put(clones));
    editor.selection.select(clones.map((shape) => shape.id));
  };

  const convertImageToMediaCard = () => {
    const images = selected().filter((shape) => shape.type === "image");
    if (images.length === 0) return;
    const index = nextIndexAfter(
      scene.shapes.filter((shape) => shape.parentId === pageId).map((shape) => shape.index),
    );
    const cards = images.map((image, offset) => {
      const props = image.props as { assetId?: string; w?: number; h?: number; altText?: string };
      const asset = props.assetId ? scene.assets.get(props.assetId) : undefined;
      const assetProps = asset?.props as
        | { src?: string; mimeType?: string; name?: string }
        | undefined;
      return {
        ...image,
        id: createShapeId(),
        type: "media-card",
        index: getIndexAbove(index),
        props: {
          w: Number(props.w ?? 300),
          h: Number(props.h ?? 200),
          kind: "image",
          src: String(assetProps?.src ?? ""),
          mimeType: String(assetProps?.mimeType ?? "image/png"),
          name: String(assetProps?.name ?? props.altText ?? "image"),
          caption: String(props.altText ?? assetProps?.name ?? "Image"),
        },
      };
    });
    editor.run(() => {
      editor.store.remove(images.map((image) => image.id));
      editor.store.put(cards as TLShape[]);
    });
    editor.selection.select(cards.map((card) => card.id));
  };

  const pixelationOf = (shape: TLShape) => {
    const props = shape.props as { assetId?: string; w?: number; h?: number };
    const asset = props.assetId ? scene.assets.get(props.assetId) : undefined;
    const assetProps = asset?.props as { w?: number; h?: number } | undefined;
    return pixelationFor(
      shape.meta as { pixelated?: boolean },
      { w: Number(assetProps?.w ?? 0), h: Number(assetProps?.h ?? 0) },
      { w: Number(props.w ?? 0), h: Number(props.h ?? 0) },
    );
  };

  const selectedImages = () => selected().filter((shape) => shape.type === "image");

  const togglePixelated = () => {
    const images = selectedImages();
    if (images.length === 0) return;
    const next = pixelationOf(images[0]!) === "smooth";
    editor.run(() =>
      editor.store.put(
        images.map((shape) => ({
          ...shape,
          meta: { ...(shape.meta as object), pixelated: next },
        })) as TLShape[],
      ),
    );
  };

  const refitRegions = () => {
    const currentScene = buildScene(editor.store.allRecords(), pageId);
    const ctx = sceneContext(currentScene);
    const updates: TLShape[] = [];
    for (const shape of currentScene.ordered) {
      const meta = shape.meta as { kind?: string; targetIds?: string[] };
      if (meta.kind !== "region" || !meta.targetIds?.length) continue;
      const targets = meta.targetIds
        .map((id) => currentScene.byId.get(id))
        .filter((target): target is TLShape => !!target);
      if (targets.length === 0) continue;
      let box: Box | null = null;
      for (const target of targets)
        box = box ? uniteBoxes(box, shapeBounds(target, ctx)) : shapeBounds(target, ctx);
      if (!box) continue;
      const next = { x: box.x - 12, y: box.y - 12, w: box.w + 24, h: box.h + 24 };
      const props = shape.props as { w?: number; h?: number };
      if (shape.x !== next.x || shape.y !== next.y || props.w !== next.w || props.h !== next.h) {
        updates.push({
          ...shape,
          x: next.x,
          y: next.y,
          props: { ...(shape.props as object), w: next.w, h: next.h },
        } as TLShape);
      }
    }
    if (updates.length > 0) editor.run(() => editor.store.put(updates));
  };

  const markSelection = () => {
    const plan = markPlan(selected(), scene.byId);
    if (plan.targets.length === 0) return;
    const ctx = sceneContext(scene);
    const boxes = plan.targets.map((shape) => shapeBounds(shape, ctx));
    const minX = Math.min(...boxes.map((box) => box.x));
    const minY = Math.min(...boxes.map((box) => box.y));
    const maxX = Math.max(...boxes.map((box) => box.x + box.w));
    const maxY = Math.max(...boxes.map((box) => box.y + box.h));
    const targetBox = { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
    const first = nextIndexAfter(
      scene.shapes.filter((shape) => shape.parentId === pageId).map((shape) => shape.index),
    );
    const second = getIndexAbove(first);
    const third = getIndexAbove(second);
    const created = createMarkRecords(
      plan.targets,
      targetBox,
      pageId,
      [first, second, third],
      plan.reuseRegion,
    );
    editor.run(() =>
      editor.store.put([created.region, created.arrow, created.note, ...created.bindings]),
    );
    editor.selection.select([created.note.id]);
    setEditingId(created.note.id);
  };

  const jumpToNextOpenMark = () => {
    const mark = nextOpenMark(scene.ordered, editor.selection.selectedIds.get());
    if (!mark) return;
    const box = shapeBounds(mark, sceneContext(scene));
    editor.selection.select([mark.id]);
    editor.camera.set(
      cameraCenteredOn(
        editor.camera.get(),
        { x: box.x + box.w / 2, y: box.y + box.h / 2 },
        { w: viewport.current.width, h: viewport.current.height },
      ),
    );
  };

  const clearAnsweredMarks = () => {
    const cleanup = answeredMarkCleanup(editor.store.allRecords(), pageId);
    if (cleanup.shapes.length === 0) return;
    editor.run(() =>
      editor.store.remove([...cleanup.shapes, ...cleanup.bindings] as TLRecord["id"][]),
    );
    editor.selection.clear();
  };

  const endTool = () => {
    if (editor.isToolLocked.get()) return;
    editor.setCurrentTool("select");
    editor.setCursor("default");
  };

  const addImageFile = async (file: File, point: Point) => {
    const problem = imageUploadProblem(file);
    if (problem) {
      notify(problem);
      return;
    }
    const uploadId = `${crypto.randomUUID()}.${(file.type.split("/")[1] ?? "png").replace(/[^a-z0-9]/gi, "")}`;
    let response: Response;
    try {
      response = await fetch(`/uploads/${uploadId}`, { method: "PUT", body: file });
    } catch {
      notify("Image upload failed. Is the server running?");
      return;
    }
    if (!response.ok) {
      notify(`Image upload failed (${response.status}).`);
      return;
    }
    let naturalW = 300;
    let naturalH = 200;
    try {
      const bitmap = await createImageBitmap(file);
      naturalW = bitmap.width;
      naturalH = bitmap.height;
      bitmap.close();
    } catch {
      // Keep the fallback dimensions for formats the browser cannot decode.
    }
    const scale = Math.min(1, 500 / Math.max(naturalW, naturalH));
    const w = Math.max(1, naturalW * scale);
    const h = Math.max(1, naturalH * scale);
    const index = nextIndexAfter(
      scene.shapes.filter((shape) => shape.parentId === pageId).map((shape) => shape.index),
    );
    const shape = {
      id: createShapeId(),
      typeName: "shape",
      type: MEDIA_CARD,
      x: point.x - w / 2,
      y: point.y - h / 2,
      rotation: 0,
      index,
      parentId: pageId,
      isLocked: false,
      opacity: 1,
      meta: {},
      props: {
        w,
        h,
        kind: "image",
        src: `/uploads/${uploadId}`,
        mimeType: file.type || "image/png",
        name: file.name,
        caption: "",
      },
    };
    editor.run(() => editor.store.put([shape] as TLRecord[]));
    editor.selection.select([shape.id as TLShape["id"]]);
  };

  const onPointerDown = (event: React.PointerEvent) => {
    setContextMenu(null);
    // The pointerdown default is prevented below, so the editor would keep
    // focus; clicking the canvas ends editing like in the reference.
    if (editingId && document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (event.button === 2) {
      event.preventDefault();
      rightDragMoved.current = false;
      drag.current = {
        mode: "pan",
        startX: event.clientX,
        startY: event.clientY,
        camera,
        right: true,
      };
      editor.setCursor("grabbing");
      capture(event);
      return;
    }
    if (event.button !== 0 && event.button !== 1) return;
    event.preventDefault();
    if (event.button === 1 || tool === "hand") {
      drag.current = { mode: "pan", startX: event.clientX, startY: event.clientY, camera };
      editor.setCursor("grabbing");
      capture(event);
      return;
    }
    const point = pagePoint(event);
    if (tool === "text") {
      const hit = hitTest(scene, point, 8 / camera.z);
      if (hit?.type === "text") {
        editor.selection.select([hit.id]);
        startEditing(hit.id);
      } else {
        placeText(point);
      }
      endTool();
      return;
    }
    if (tool === "note" || tool.startsWith("geo:")) {
      const index = nextIndexAfter(
        scene.shapes.filter((shape) => shape.parentId === pageId).map((shape) => shape.index),
      );
      const style = toolStyle(editor, tool);
      const created = withOpacity(
        tool === "note"
          ? createNoteShape(point, pageId, index, style)
          : createGeoShape(point, pageId, index, tool.slice(4), style),
      );
      if (tool.startsWith("geo:")) {
        drag.current = {
          mode: "geo",
          shape: created,
          start: point,
          before: snapshotStore(),
          moved: false,
        };
        editor.store.put([created]);
        editor.selection.select([created.id]);
        capture(event);
        return;
      }
      editor.run(() => editor.store.put([created]));
      editor.selection.select([created.id]);
      setEditingId(created.id);
      endTool();
      return;
    }
    if (
      tool === "draw" ||
      tool === "highlight" ||
      tool === "line" ||
      tool === "frame" ||
      tool === "eraser" ||
      tool === "laser"
    ) {
      const before = snapshotStore();
      if (tool === "eraser") {
        resetErasing();
        addErasing(eraseIdsAt(point));
        drag.current = { mode: "erase", before, last: point };
      } else if (tool === "laser") {
        setLaser([point]);
        drag.current = { mode: "laser" };
      } else if (tool === "frame") {
        const index = nextIndexAfter(
          scene.shapes.filter((shape) => shape.parentId === pageId).map((shape) => shape.index),
        );
        const created = withOpacity(
          createFrameShape(point, pageId, index, toolStyle(editor, tool)),
        );
        editor.store.put([created]);
        drag.current = { mode: "frame", shape: created, start: point, before };
      } else if (tool === "line") {
        const index = nextIndexAfter(
          scene.shapes.filter((shape) => shape.parentId === pageId).map((shape) => shape.index),
        );
        const created = withOpacity(
          createLineShape(point, point, pageId, index, toolStyle(editor, tool)),
        );
        editor.store.put([created]);
        drag.current = { mode: "line", shape: created, start: point, before };
      } else {
        const index = nextIndexAfter(
          scene.shapes.filter((shape) => shape.parentId === pageId).map((shape) => shape.index),
        );
        editor.selection.clear();
        const created = withOpacity(
          createDrawShape([point], pageId, index, tool === "highlight", toolStyle(editor, tool)),
        );
        editor.store.put([created]);
        drag.current = {
          mode: "freehand",
          shape: created,
          points: [point],
          highlight: tool === "highlight",
          before,
        };
      }
      capture(event);
      return;
    }
    if (tool === "arrow") {
      const source = hitTest(scene, point, 8 / camera.z);
      drag.current = {
        mode: "arrow",
        start: point,
        sourceId: source?.type !== "arrow" ? source?.id : undefined,
      };
      setArrowPreview({ start: point, end: point });
      capture(event);
      return;
    }
    const selectedIds = editor.selection.selectedIds.get();
    const selectedArrow = selectedIds.length === 1 ? scene.byId.get(selectedIds[0]!) : undefined;
    if (selectedArrow?.type === "arrow") {
      const ctx = sceneContext(scene);
      const geometry = arrowGeometry(selectedArrow, ctx);
      const tolerance = 10 / camera.z;
      const middle = geometry.middle;
      for (const terminal of ["start", "end"] as const) {
        const pointAt = terminal === "start" ? geometry.startHandle : geometry.endHandle;
        if (Math.hypot(point.x - pointAt.x, point.y - pointAt.y) <= tolerance) {
          drag.current = {
            mode: "arrow-terminal",
            shape: selectedArrow,
            terminal,
            before: snapshotStore(),
          };
          capture(event);
          return;
        }
      }
      if (
        !geometry.elbow &&
        (selectedArrow.props as { kind?: string }).kind !== "elbow" &&
        Math.hypot(point.x - middle.x, point.y - middle.y) <= tolerance
      ) {
        drag.current = { mode: "arrow-bend", shape: selectedArrow, before: snapshotStore() };
        capture(event);
        return;
      }
    }
    const box = selectionBounds(scene, selectedIds);
    const handle =
      selectedArrow?.type === "arrow"
        ? null
        : box
          ? getSelectionHandle(box, point, camera.z)
          : null;
    if (box && handle) {
      const ctx = sceneContext(scene);
      const before = new Map<string, TLShape>();
      for (const shape of selectedShapes(scene, selectedIds)) before.set(shape.id, shape);
      if (handle === "rotate") {
        const center = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
        drag.current = {
          mode: "rotate",
          center,
          startAngle: Math.atan2(point.y - center.y, point.x - center.x),
          originals: [...before.values()],
          before,
        };
      } else {
        drag.current = {
          mode: "resize",
          handle,
          startBox: box,
          originals: [...before.values()].map((shape) => ({
            shape,
            bounds: shapeBounds(shape, ctx),
          })),
          before,
        };
      }
      capture(event);
      return;
    }
    const hit = hitTest(scene, point, 8 / camera.z);
    if (hit) {
      const current = editor.selection.selectedIds.get();
      const next = event.shiftKey
        ? current.includes(hit.id)
          ? current.filter((id) => id !== hit.id)
          : [...current, hit.id]
        : [hit.id];
      editor.selection.select(next);
      const ids = moveTargets(next, scene);
      const originals = new Map<string, TLShape>();
      for (const id of ids) {
        const shape = scene.byId.get(id);
        if (shape) originals.set(id, shape);
      }
      if (next.includes(hit.id)) {
        const ctx = sceneContext(scene);
        const startBox = selectionBounds(scene, ids) ?? { x: point.x, y: point.y, w: 0, h: 0 };
        const others: Box[] = [];
        for (const shape of scene.ordered) {
          if (ids.includes(shape.id)) continue;
          others.push(shapeBounds(shape, ctx));
        }
        drag.current = {
          mode: "move",
          start: point,
          ids,
          originals,
          before: new Map(originals),
          startBox,
          others,
          moved: false,
        };
        capture(event);
      }
      return;
    }
    // Shift extends whatever was selected before the drag started.
    const base = event.shiftKey ? editor.selection.selectedIds.get() : [];
    if (!event.shiftKey) editor.selection.clear();
    drag.current = { mode: "marquee", start: point, base };
    setMarquee({ x: point.x, y: point.y, w: 0, h: 0 });
    capture(event);
  };

  const onPointerMove = (event: React.PointerEvent) => {
    const current = drag.current;
    if (!current) {
      updateHoverCursor(event);
      return;
    }
    if (current.mode === "pan") {
      if (
        current.right &&
        Math.hypot(event.clientX - current.startX, event.clientY - current.startY) > 3
      ) {
        rightDragMoved.current = true;
        setContextMenu(null);
      }
      editor.camera.set(
        panByViewport(current.camera, {
          x: event.clientX - current.startX,
          y: event.clientY - current.startY,
        }),
      );
      return;
    }
    if (current.mode === "move") {
      setCursor("grabbing");
      const point = pagePoint(event);
      const rawDx = point.x - current.start.x;
      const rawDy = point.y - current.start.y;
      if (!current.moved && Math.hypot(rawDx, rawDy) < 3) return;
      current.moved = true;
      const snapped = snapOffset(current.startBox, current.others, rawDx, rawDy, 6 / camera.z);
      const next: TLShape[] = [];
      for (const original of current.originals.values()) {
        next.push({ ...original, x: original.x + snapped.dx, y: original.y + snapped.dy });
      }
      editor.store.put(next);
      return;
    }
    if (current.mode === "resize") {
      setCursor(cursorForHandle(current.handle));
      const nextBox = resizeBox(current.startBox, current.handle, pagePoint(event));
      editor.store.put(resizeShapes(current.originals, current.startBox, nextBox));
      return;
    }
    if (current.mode === "rotate") {
      setCursor(ROTATE_CURSOR);
      const point = pagePoint(event);
      const angle = Math.atan2(point.y - current.center.y, point.x - current.center.x);
      editor.store.put(rotateShapes(current.originals, angle - current.startAngle));
      return;
    }
    if (current.mode === "arrow") {
      setArrowPreview({ start: current.start, end: pagePoint(event) });
      return;
    }
    if (current.mode === "freehand") {
      const point = pagePoint(event);
      const last = current.points[current.points.length - 1]!;
      if (Math.hypot(point.x - last.x, point.y - last.y) < 1) return;
      current.points.push(point);
      const latest = editor.store.get(current.shape.id) as TLShape | undefined;
      if (latest) editor.store.put([updateFreehand(latest, current.points, current.highlight)]);
      return;
    }
    if (current.mode === "frame") {
      const point = pagePoint(event);
      const latest = editor.store.get(current.shape.id) as TLShape | undefined;
      if (latest) {
        const x = Math.min(current.start.x, point.x);
        const y = Math.min(current.start.y, point.y);
        editor.store.put([
          {
            ...latest,
            x,
            y,
            props: {
              ...(latest.props as object),
              w: Math.abs(point.x - current.start.x),
              h: Math.abs(point.y - current.start.y),
            },
          } as TLShape,
        ]);
      }
      return;
    }
    if (current.mode === "geo") {
      const point = pagePoint(event);
      if (!current.moved && Math.hypot(point.x - current.start.x, point.y - current.start.y) < 3)
        return;
      current.moved = true;
      const latest = editor.store.get(current.shape.id) as TLShape | undefined;
      if (latest) {
        const x = Math.min(current.start.x, point.x);
        const y = Math.min(current.start.y, point.y);
        editor.store.put([
          {
            ...latest,
            x,
            y,
            props: {
              ...(latest.props as object),
              w: Math.max(1, Math.abs(point.x - current.start.x)),
              h: Math.max(1, Math.abs(point.y - current.start.y)),
            },
          } as TLShape,
        ]);
      }
      return;
    }
    if (current.mode === "line") {
      const latest = editor.store.get(current.shape.id) as TLShape | undefined;
      if (latest) editor.store.put([updateLine(latest, pagePoint(event))]);
      return;
    }
    if (current.mode === "erase") {
      const point = pagePoint(event);
      const from = current.last;
      const distance = Math.hypot(point.x - from.x, point.y - from.y);
      // Pointer moves can skip shapes on a fast drag, so sample along the path.
      const samples = Math.max(1, Math.min(48, Math.ceil(distance / (6 / camera.z))));
      const ids: string[] = [];
      for (let index = 1; index <= samples; index++) {
        const sample = {
          x: from.x + ((point.x - from.x) * index) / samples,
          y: from.y + ((point.y - from.y) * index) / samples,
        };
        for (const id of eraseIdsAt(sample)) ids.push(id);
      }
      addErasing(ids);
      current.last = point;
      return;
    }
    if (current.mode === "laser") {
      setLaser((points) => [...(points ?? []), pagePoint(event)]);
      return;
    }
    if (current.mode === "arrow-terminal") {
      setCursor("grabbing");
      const point = pagePoint(event);
      const currentScene = buildScene(editor.store.allRecords(), pageId);
      const ctx = sceneContext(currentScene);
      const shape = editor.store.get(current.shape.id) as TLShape | undefined;
      if (!shape) return;
      const hit = hitTest(currentScene, point, 8 / camera.z);
      const target = hit && hit.id !== shape.id && hit.type !== "arrow" ? hit : undefined;
      const props = { ...(shape.props as Record<string, unknown>) };
      const existing = currentScene.bindings.find(
        (binding) =>
          binding.fromId === shape.id &&
          (binding.props as { terminal?: string }).terminal === current.terminal,
      );
      if (target) {
        const targetBox = shapeBounds(target, ctx);
        const center = { x: targetBox.x + targetBox.w / 2, y: targetBox.y + targetBox.h / 2 };
        // The terminal stays where the pointer is inside the shape, and
        // snaps to the centre near it, as in the reference.
        const isPrecise = Math.hypot(point.x - center.x, point.y - center.y) > 16 / camera.z;
        const normalizedAnchor = isPrecise
          ? {
              x: Math.min(1, Math.max(0, (point.x - targetBox.x) / (targetBox.w || 1))),
              y: Math.min(1, Math.max(0, (point.y - targetBox.y) / (targetBox.h || 1))),
            }
          : { x: 0.5, y: 0.5 };
        props[current.terminal] = isPrecise ? point : center;
        const bindingProps = {
          terminal: current.terminal,
          normalizedAnchor,
          isExact: false,
          isPrecise,
          snap: "none",
        };
        if (existing) {
          editor.store.put([
            {
              ...existing,
              toId: target.id,
              props: { ...(existing.props as object), ...bindingProps },
            } as TLRecord,
          ]);
        } else {
          editor.store.put([
            {
              id: createBindingId(),
              typeName: "binding",
              type: "arrow",
              fromId: shape.id,
              toId: target.id,
              props: bindingProps,
              meta: {},
            } as TLRecord,
          ]);
        }
      } else {
        props[current.terminal] = point;
        if (existing) editor.store.remove([existing.id]);
      }
      editor.store.put([{ ...shape, x: 0, y: 0, props } as TLShape]);
      return;
    }
    if (current.mode === "arrow-bend") {
      setCursor("grabbing");
      const point = pagePoint(event);
      const currentScene = buildScene(editor.store.allRecords(), pageId);
      const shape = editor.store.get(current.shape.id) as TLShape | undefined;
      if (!shape) return;
      const ctx = sceneContext(currentScene);
      const { startHandle, endHandle } = arrowGeometry(shape, ctx);
      const dx = endHandle.x - startHandle.x;
      const dy = endHandle.y - startHandle.y;
      const length = Math.hypot(dx, dy) || 1;
      const middle = { x: (startHandle.x + endHandle.x) / 2, y: (startHandle.y + endHandle.y) / 2 };
      const rawBend = (point.x - middle.x) * (-dy / length) + (point.y - middle.y) * (dx / length);
      // Snap to a straight arrow when the handle is dragged close to the chord.
      const bend = Math.abs(rawBend) < 10 / camera.z ? 0 : rawBend;
      editor.store.put([
        { ...shape, x: 0, y: 0, props: { ...(shape.props as object), bend } } as TLShape,
      ]);
      return;
    }
    // The marquee selects as it grows, so what you see is what you get before
    // the button is released.
    const box = normalizedBox(current.start, pagePoint(event));
    setMarquee(box);
    const next = marqueeSelection(scene, box, current.base);
    const selected = editor.selection.selectedIds.get();
    if (next.length !== selected.length || next.some((id, index) => id !== selected[index])) {
      editor.selection.select(next);
    }
  };

  const onPointerUp = (event: React.PointerEvent) => {
    const current = drag.current;
    drag.current = null;
    updateHoverCursor(event);
    if (current?.mode === "move") {
      if (current.moved) {
        recordTransform(current.before);
        refitRegions();
      }
      release(event);
      return;
    }
    if (current?.mode === "resize" || current?.mode === "rotate") {
      recordTransform(current.before);
      refitRegions();
      release(event);
      return;
    }
    if (current?.mode === "freehand") {
      if (current.points.length < 2) editor.store.remove([current.shape.id]);
      else recordAllChanges(current.before);
      release(event);
      return;
    }
    if (current?.mode === "geo") {
      const latest = editor.store.get(current.shape.id) as TLShape | undefined;
      if (latest && current.moved) {
        const point = pagePoint(event);
        const x = Math.min(current.start.x, point.x);
        const y = Math.min(current.start.y, point.y);
        editor.store.put([
          {
            ...latest,
            x,
            y,
            props: {
              ...(latest.props as object),
              w: Math.max(1, Math.abs(point.x - current.start.x)),
              h: Math.max(1, Math.abs(point.y - current.start.y)),
            },
          } as TLShape,
        ]);
      }
      recordAllChanges(current.before);
      editor.selection.select([current.shape.id]);
      endTool();
      release(event);
      return;
    }
    if (current?.mode === "frame") {
      const latest = editor.store.get(current.shape.id) as TLShape | undefined;
      const point = pagePoint(event);
      if (
        !latest ||
        Math.abs(point.x - current.start.x) < 4 ||
        Math.abs(point.y - current.start.y) < 4
      ) {
        editor.store.remove([current.shape.id]);
      } else {
        recordAllChanges(current.before);
        editor.selection.select([current.shape.id]);
      }
      endTool();
      release(event);
      return;
    }
    if (current?.mode === "line") {
      const latest = editor.store.get(current.shape.id) as TLShape | undefined;
      const end = pagePoint(event);
      if (latest && Math.hypot(end.x - current.start.x, end.y - current.start.y) < 4) {
        editor.store.remove([current.shape.id]);
      } else {
        if (latest) editor.store.put([updateLine(latest, end)]);
        recordAllChanges(current.before);
        editor.selection.select([current.shape.id]);
      }
      endTool();
      release(event);
      return;
    }
    if (current?.mode === "erase") {
      const ids = [...erasingIdsRef.current];
      if (ids.length > 0) {
        const plan = deletionPlan(editor.store.allRecords(), ids);
        if (plan.updates.length > 0) editor.store.put(plan.updates);
        editor.store.remove([...plan.shapes, ...plan.bindings] as TLRecord["id"][]);
      }
      resetErasing();
      recordAllChanges(current.before);
      release(event);
      return;
    }
    if (current?.mode === "laser") {
      setLaser(null);
      release(event);
      return;
    }
    if (current?.mode === "arrow-terminal" || current?.mode === "arrow-bend") {
      recordAllChanges(current.before);
      release(event);
      return;
    }
    if (current?.mode === "arrow") {
      setArrowPreview(null);
      const end = pagePoint(event);
      if (Math.hypot(end.x - current.start.x, end.y - current.start.y) < 4) {
        release(event);
        return;
      }
      const target = hitTest(scene, end, 8 / camera.z);
      const records = nextIndexAfter(
        scene.shapes.filter((shape) => shape.parentId === pageId).map((shape) => shape.index),
      );
      const created = createArrow(
        current.start,
        end,
        current.sourceId,
        target?.type !== "arrow" ? target?.id : undefined,
        pageId,
        records,
        toolStyle(editor, "arrow"),
      );
      const arrowShape = withOpacity(created.shape);
      editor.run(() => editor.store.put([arrowShape, ...created.bindings]));
      editor.selection.select([arrowShape.id]);
      endTool();
      release(event);
      return;
    }
    if (current?.mode === "pan") {
      editor.setCursor(cursorForTool(tool));
      release(event);
      return;
    }
    if (current?.mode === "marquee") {
      const box = normalizedBox(current.start, pagePoint(event));
      editor.selection.select(marqueeSelection(scene, box, current.base));
      setMarquee(null);
      release(event);
    }
  };

  const onPointerCancel = () => {
    drag.current = null;
    resetErasing();
    setMarquee(null);
    setLaser(null);
    setArrowPreview(null);
  };

  const onDrop = (event: React.DragEvent) => {
    event.preventDefault();
    const file = [...event.dataTransfer.files].find((candidate) =>
      candidate.type.startsWith("image/"),
    );
    if (file) void addImageFile(file, pagePoint(event));
  };

  const onDragOver = (event: React.DragEvent) => {
    event.preventDefault();
  };

  const onContextMenu = (event: React.MouseEvent) => {
    event.preventDefault();
    if (rightDragMoved.current) return;
    const hit = hitTest(scene, pagePoint(event), 8 / camera.z);
    if (!hit) return;
    if (hit && !editor.selection.selectedIds.get().includes(hit.id))
      editor.selection.select([hit.id]);
    setContextMenu({ x: event.clientX, y: event.clientY });
    setEditingId(null);
  };

  const selectAll = () => {
    editor.selection.select(
      scene.ordered.filter((shape) => !shape.isLocked).map((shape) => shape.id),
    );
  };

  const editCommands = () => ({
    undo: () => editor.undo(),
    redo: () => editor.redo(),
    delete: deleteSelection,
    copy,
    cut: () => {
      copy();
      deleteSelection();
    },
    paste,
    duplicate,
    selectAll,
    mark: markSelection,
    nextMark: jumpToNextOpenMark,
  });
  // The keydown listener is installed once, so it reads the commands from the
  // latest render rather than closing over the scene that existed at mount.
  const commands = useRef(editCommands());
  commands.current = editCommands();
  // The keydown listener is installed once, so it must zoom the scene on screen now.
  const zoom = useRef<(command: ZoomCommand) => void>(() => {});
  zoom.current = (command) =>
    applyZoom(editor, { w: viewport.current.width, h: viewport.current.height }, command, scene);
  const addImage = useRef(addImageFile);
  addImage.current = addImageFile;

  useMountEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, [contenteditable="true"]')) return;
      if (event.code === "Space" && !spaceTool.current) {
        event.preventDefault();
        spaceTool.current = editor.currentToolId.get();
        editor.setCurrentTool("hand");
        editor.setCursor("grab");
        return;
      }
      const command = editCommandFor(event);
      if (command) {
        event.preventDefault();
        commands.current[command]();
        return;
      }
      const zoomCommand = zoomCommandFor(event);
      if (zoomCommand) {
        if (event.ctrlKey || event.metaKey) event.preventDefault();
        zoom.current(zoomCommand);
        return;
      }
      if (!event.ctrlKey && !event.metaKey && event.key === "v") {
        editor.setCurrentTool("select");
        editor.setCursor("default");
      } else if (!event.ctrlKey && !event.metaKey && event.key === "h") {
        editor.setCurrentTool("hand");
        editor.setCursor("grab");
      } else if (!event.ctrlKey && !event.metaKey && event.key === "a" && !event.shiftKey) {
        editor.setCurrentTool("arrow");
        editor.setCursor("crosshair");
      } else if (!event.ctrlKey && !event.metaKey && event.key === "t") {
        editor.setCurrentTool("text");
        editor.setCursor("crosshair");
      } else if (!event.ctrlKey && !event.metaKey && event.key === "n") {
        editor.setCurrentTool("note");
        editor.setCursor("crosshair");
      } else if (!event.ctrlKey && !event.metaKey && event.key === "g") {
        editor.setCurrentTool("highlight");
        editor.setCursor("crosshair");
      } else if (!event.ctrlKey && !event.metaKey && event.key === "f") {
        editor.setCurrentTool("frame");
        editor.setCursor("crosshair");
      } else if (!event.ctrlKey && !event.metaKey && event.key === "l") {
        editor.setCurrentTool("line");
        editor.setCursor("crosshair");
      } else if (!event.ctrlKey && !event.metaKey && event.key === "e") {
        editor.setCurrentTool("eraser");
        editor.setCursor("crosshair");
      } else if (!event.ctrlKey && !event.metaKey && event.key === "k") {
        editor.setCurrentTool("laser");
        editor.setCursor("crosshair");
      } else if (!event.ctrlKey && !event.metaKey && event.key === "r") {
        editor.setCurrentTool("geo:rectangle");
        editor.setCursor("crosshair");
      } else if (!event.ctrlKey && !event.metaKey && event.key === "o") {
        editor.setCurrentTool("geo:ellipse");
        editor.setCursor("crosshair");
      } else if (!event.ctrlKey && !event.metaKey && event.key === "i") {
        window.dispatchEvent(new CustomEvent("duet-pick-image"));
      } else if (
        !event.ctrlKey &&
        !event.metaKey &&
        event.shiftKey &&
        event.key.toLowerCase() === "l"
      ) {
        event.preventDefault();
        editor.isToolLocked.set(!editor.isToolLocked.get());
      } else if (event.key === "Escape") {
        editor.setCurrentTool("select");
        editor.setCursor("default");
        editor.selection.clear();
        setMarquee(null);
        setContextMenu(null);
      } else if (event.key.startsWith("Arrow")) {
        const ids = editor.selection.selectedIds.get();
        if (ids.length === 0) return;
        event.preventDefault();
        const step = event.shiftKey ? 10 : 1;
        const dx = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
        const dy = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
        editor.run(() => {
          for (const id of ids) {
            const shape = editor.store.get(id as TLShape["id"]) as TLShape | undefined;
            if (shape) editor.store.put([{ ...shape, x: shape.x + dx, y: shape.y + dy }]);
          }
        });
      }
    };
    const endSpacePan = () => {
      const previous = spaceTool.current;
      if (!previous) return;
      spaceTool.current = null;
      editor.setCurrentTool(previous);
      editor.setCursor(
        previous === "select" ? "default" : previous === "hand" ? "grab" : "crosshair",
      );
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === "Space") {
        event.preventDefault();
        endSpacePan();
      }
    };
    const onBlur = () => endSpacePan();
    const onPaste = (event: ClipboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, [contenteditable="true"]')) return;
      const file = [...(event.clipboardData?.files ?? [])].find((candidate) =>
        candidate.type.startsWith("image/"),
      );
      if (!file) return;
      event.preventDefault();
      const camera = editor.camera.get();
      void addImage.current(
        file,
        viewportToPage(camera, {
          x: viewport.current.width / 2,
          y: viewport.current.height / 2,
        }),
      );
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const current = editor.camera.get();
      if (event.ctrlKey || event.metaKey) {
        const rect = container.current?.getBoundingClientRect();
        const anchor = {
          x: event.clientX - (rect?.left ?? 0),
          y: event.clientY - (rect?.top ?? 0),
        };
        const factor = Math.exp(-event.deltaY * 0.0015);
        editor.camera.set(zoomAtViewportPoint(current, anchor, current.z * factor));
      } else {
        editor.camera.set(panByViewport(current, { x: -event.deltaX, y: -event.deltaY }));
      }
    };
    container.current?.addEventListener("wheel", onWheel, { passive: false });
    const onAddImage = (event: Event) => {
      const file = (event as CustomEvent<File>).detail;
      const camera = editor.camera.get();
      if (file)
        void addImage.current(
          file,
          viewportToPage(camera, {
            x: viewport.current.width / 2,
            y: viewport.current.height / 2,
          }),
        );
    };
    window.addEventListener("duet-add-image", onAddImage);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      container.current?.removeEventListener("wheel", onWheel);
      window.removeEventListener("paste", onPaste);
      window.removeEventListener("duet-add-image", onAddImage);
    };
  });

  const cursorStyle = typeof cursor === "string" ? cursor : "default";
  const answeredCount = scene.ordered.filter(
    (shape) =>
      (shape.meta as { kind?: string; status?: string }).kind === "mark" &&
      (shape.meta as { status?: string }).status === "answered",
  ).length;
  const imagesInSelection = selectedImages();
  const pixelatedSelection =
    imagesInSelection.length > 0 && pixelationOf(imagesInSelection[0]!) !== "smooth";
  return (
    <div
      ref={container}
      className="engine-interaction"
      style={{ position: "absolute", inset: 0, cursor: cursorStyle, touchAction: "none" }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onDoubleClick={onDoubleClick}
      onContextMenu={onContextMenu}
      onDrop={onDrop}
      onDragOver={onDragOver}
    >
      <EngineCanvas
        editor={editor}
        width={width}
        height={height}
        marquee={marquee}
        editingId={editingId}
        laser={laser ?? undefined}
        arrowPreview={arrowPreview}
        erasingIds={erasingIds}
      />
      <StylePanel editor={editor} />
      <EngineChrome editor={editor} width={width} height={height} />
      {editingId && scene.byId.get(editingId)?.type === "media-card" && (
        <CaptionEditorOverlay
          shape={scene.byId.get(editingId)!}
          editor={editor}
          camera={camera}
          onDone={() => setEditingId(null)}
        />
      )}
      {editingId &&
        scene.byId.get(editingId) &&
        scene.byId.get(editingId)!.type !== "media-card" && (
          <TextEditorOverlay
            key={editingId}
            shape={scene.byId.get(editingId)!}
            editor={editor}
            camera={camera}
            grow={editingGrows}
            onDone={() => setEditingId(null)}
          />
        )}
      {contextMenu && (
        <div
          data-context-menu
          onPointerDown={(event) => event.stopPropagation()}
          onContextMenu={(event) => event.preventDefault()}
          style={{
            position: "fixed",
            left: contextMenu.x,
            top: contextMenu.y,
            zIndex: 10,
            background: "#ffffff",
            border: "1px solid #e5e7eb",
            borderRadius: 8,
            boxShadow: "0 8px 24px rgba(15,23,31,0.12)",
            padding: 4,
            minWidth: 150,
            font: "13px IBM Plex Sans, sans-serif",
          }}
        >
          {[
            ["Duplicate", () => duplicate()],
            ["Copy", () => copy()],
            [
              "Cut",
              () => {
                copy();
                deleteSelection();
              },
            ],
            ...(selected().some((shape) => shape.type === "image")
              ? [
                  ["Convert to media card", () => convertImageToMediaCard()] as [
                    string,
                    () => void,
                  ],
                  [`${pixelatedSelection ? "✓ " : ""}Pixelated`, () => togglePixelated()] as [
                    string,
                    () => void,
                  ],
                ]
              : []),
            ["Mark selection", () => markSelection()],
            ...(answeredCount > 0
              ? [
                  [`Clear answered marks (${answeredCount})`, () => clearAnsweredMarks()] as [
                    string,
                    () => void,
                  ],
                ]
              : []),
            ["Delete", () => deleteSelection()],
          ].map(([label, action]) => (
            <button
              key={label as string}
              onClick={() => {
                (action as () => void)();
                setContextMenu(null);
              }}
              style={{
                display: "block",
                width: "100%",
                border: "none",
                background: "transparent",
                textAlign: "left",
                padding: "6px 8px",
                borderRadius: 4,
                cursor: "pointer",
                font: "inherit",
              }}
            >
              {label as string}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
