import {
  createBindingId,
  createShapeId,
  type TLBinding,
  type TLRecord,
  type TLShape,
} from "@tldraw/tlschema";
import type { IndexKey } from "@tldraw/utils";
import type { Box } from "../model/geometry.ts";

const emptyRichText = { type: "doc", content: [{ type: "paragraph" }] };

type MarkMeta = {
  kind?: string;
  status?: string;
  targetIds?: string[];
  regionId?: string;
  answeredBy?: string;
  replyTo?: string;
};

const metaOf = (shape: TLShape) => shape.meta as MarkMeta;
const isShape = (record: TLRecord): record is TLShape => record.typeName === "shape";
const isBinding = (record: TLRecord): record is TLBinding => record.typeName === "binding";

export const canTarget = (shape: TLShape) =>
  shape.type !== "arrow" && metaOf(shape).kind !== "mark" && metaOf(shape).kind !== "region";

/** A mark with something written in it: the ones the agent can answer and the pill counts. */
export const markHasText = (shape: TLShape) =>
  JSON.stringify((shape.props as { richText?: unknown }).richText ?? "").includes('"text":"');

/** What Mark selection should target, and whether an existing box should be reused. */
export function markPlan(
  selected: TLShape[],
  byId: Map<string, TLShape>,
): { targets: TLShape[]; reuseRegion?: TLShape } {
  const only = selected.length === 1 ? selected[0] : undefined;
  const onlyRegion = only && metaOf(only).kind === "region" ? only : undefined;
  const targets = new Map<string, TLShape>();
  const addRegionTargets = (region: TLShape) => {
    for (const id of metaOf(region).targetIds ?? []) {
      const target = byId.get(id);
      if (target && canTarget(target)) targets.set(target.id, target);
    }
  };
  if (onlyRegion) {
    addRegionTargets(onlyRegion);
    return targets.size
      ? { targets: [...targets.values()], reuseRegion: onlyRegion }
      : { targets: [] };
  }
  for (const shape of selected) {
    if (metaOf(shape).kind === "region") addRegionTargets(shape);
    else if (canTarget(shape)) targets.set(shape.id, shape);
  }
  return { targets: [...targets.values()] };
}

/** The open mark after the selected one (or the first), in reading order. */
export function nextOpenMark(marks: TLShape[], selectedIds: string[]): TLShape | undefined {
  const open = marks
    .filter(
      (mark) =>
        metaOf(mark).kind === "mark" &&
        (metaOf(mark).status ?? "open") === "open" &&
        markHasText(mark),
    )
    .sort((a, b) => a.y - b.y || a.x - b.x);
  if (open.length === 0) return undefined;
  const index = open.findIndex((mark) => selectedIds.includes(mark.id));
  return open[(index + 1) % open.length];
}

export function createMarkRecords(
  targets: TLShape[],
  targetBox: Box,
  pageId: string,
  indices: IndexKey[],
  reuseRegion?: TLShape,
): { note: TLShape; region: TLShape; arrow: TLShape; bindings: TLBinding[] } {
  const noteSize = 200;
  const pad = 12;
  const freshRegion = {
    id: createShapeId(),
    typeName: "shape",
    type: "geo",
    x: targetBox.x - pad,
    y: targetBox.y - pad,
    rotation: 0,
    index: indices[0]!,
    parentId: pageId,
    isLocked: false,
    opacity: 1,
    meta: { author: "user", kind: "region", targetIds: targets.map((target) => target.id) },
    props: {
      geo: "rectangle",
      dash: "dashed",
      url: "",
      w: targetBox.w + pad * 2,
      h: targetBox.h + pad * 2,
      growY: 0,
      scale: 1,
      flipX: false,
      flipY: false,
      labelColor: "black",
      color: "light-red",
      fill: "none",
      size: "m",
      font: "draw",
      align: "middle",
      verticalAlign: "middle",
      richText: emptyRichText,
    },
  } as unknown as TLShape;
  const region = reuseRegion
    ? ({
        ...reuseRegion,
        props: {
          ...(reuseRegion.props as Record<string, unknown>),
          color: "light-red",
          dash: "dashed",
        },
      } as TLShape)
    : freshRegion;
  const note = {
    id: createShapeId(),
    typeName: "shape",
    type: "note",
    x: targetBox.x + targetBox.w + 40,
    y: targetBox.y,
    rotation: 0,
    index: indices[1]!,
    parentId: pageId,
    isLocked: false,
    opacity: 1,
    meta: {
      author: "user",
      kind: "mark",
      status: "open",
      targetIds: targets.map((target) => target.id),
      regionId: region.id,
    },
    props: {
      color: "light-red",
      labelColor: "black",
      size: "m",
      font: "draw",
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
  const arrow = {
    id: createShapeId(),
    typeName: "shape",
    type: "arrow",
    x: 0,
    y: 0,
    rotation: 0,
    index: indices[2]!,
    parentId: pageId,
    isLocked: false,
    opacity: 1,
    meta: { author: "user", kind: "link" },
    props: {
      kind: "arc",
      labelColor: "black",
      color: "light-red",
      fill: "none",
      dash: "dashed",
      size: "s",
      arrowheadStart: "none",
      arrowheadEnd: "arrow",
      font: "draw",
      start: { x: targetBox.x + targetBox.w + 40 + noteSize / 2, y: targetBox.y + noteSize / 2 },
      end: { x: targetBox.x + targetBox.w / 2, y: targetBox.y + targetBox.h / 2 },
      bend: 30,
      richText: emptyRichText,
      labelPosition: 0.5,
      scale: 1,
      elbowMidPoint: 0.5,
    },
  } as unknown as TLShape;
  const bindings: TLBinding[] = [
    {
      id: createBindingId(),
      typeName: "binding",
      type: "arrow",
      fromId: arrow.id,
      toId: note.id,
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
      fromId: arrow.id,
      toId: region.id,
      props: {
        terminal: "end",
        normalizedAnchor: { x: 0.5, y: 0.5 },
        isExact: false,
        isPrecise: false,
        snap: "none",
      },
      meta: {},
    },
  ];
  return { note, region, arrow, bindings };
}

/** The note, box and badge edits that reopen an answered mark. */
export function reopenAnsweredMark(
  current: TLShape,
  records: TLRecord[],
): { shapes: TLShape[]; remove: TLShape["id"][] } | undefined {
  if (metaOf(current).kind !== "mark" || metaOf(current).status !== "answered") return undefined;
  const shapes = records.filter(isShape);
  const byId = new Map<string, TLShape>(shapes.map((shape) => [shape.id, shape]));
  const remove: TLShape["id"][] = [];
  const collectBadges = (parentId: string) => {
    for (const shape of shapes) {
      if (shape.parentId !== parentId || metaOf(shape).kind !== "answered-badge") continue;
      remove.push(shape.id);
      collectBadges(shape.id);
    }
  };
  collectBadges(current.id);
  const nextMeta: Record<string, unknown> = {
    ...(current.meta as Record<string, unknown>),
    status: "open",
  };
  delete nextMeta.answeredBy;
  const next: TLShape[] = [
    {
      ...current,
      props: { ...(current.props as Record<string, unknown>), color: "light-red" },
      meta: nextMeta,
    } as TLShape,
  ];
  const regionId = metaOf(current).regionId;
  const region = regionId ? byId.get(regionId) : undefined;
  if (region) {
    next.push({
      ...region,
      props: {
        ...(region.props as Record<string, unknown>),
        color: "light-red",
        dash: "dashed",
      },
    } as TLShape);
  }
  return { shapes: next, remove };
}

/** Shapes and bindings Clear answered marks removes on one page. */
export function answeredMarkCleanup(
  records: TLRecord[],
  pageId: string,
): { shapes: TLShape["id"][]; bindings: TLBinding["id"][] } {
  const shapes = records.filter(isShape);
  const bindings = records.filter(isBinding);
  const pageShapes = shapes.filter((shape) => shape.parentId === pageId);
  const answered = pageShapes.filter(
    (shape) => metaOf(shape).kind === "mark" && (metaOf(shape).status ?? "open") === "answered",
  );
  const doomed = new Set<string>();
  const addTree = (id: string) => {
    if (doomed.has(id)) return;
    doomed.add(id);
    for (const shape of shapes) if (shape.parentId === id) addTree(shape.id);
  };
  const regions = new Set<string>();
  for (const mark of answered) {
    addTree(mark.id);
    const meta = metaOf(mark);
    if (meta.regionId) {
      regions.add(meta.regionId);
      addTree(meta.regionId);
    }
    if (meta.answeredBy) addTree(meta.answeredBy);
    for (const shape of pageShapes)
      if (metaOf(shape).kind === "agent-reply" && metaOf(shape).replyTo === mark.id)
        addTree(shape.id);
  }
  // A box shared with an open feedback mark stays; its arrow would otherwise point at nothing.
  const stillUsed = new Set(
    shapes
      .filter((shape) => metaOf(shape).kind === "mark" && !doomed.has(shape.id))
      .map((shape) => metaOf(shape).regionId)
      .filter((id): id is string => Boolean(id)),
  );
  for (const id of regions) if (stillUsed.has(id)) doomed.delete(id);
  for (const binding of bindings)
    if (doomed.has(binding.toId) || doomed.has(binding.fromId)) doomed.add(binding.fromId);
  const existing = new Set(shapes.map((shape) => shape.id as string));
  return {
    shapes: [...doomed].filter((id) => existing.has(id)) as TLShape["id"][],
    bindings: bindings
      .filter((binding) => doomed.has(binding.fromId) || doomed.has(binding.toId))
      .map((binding) => binding.id),
  };
}
