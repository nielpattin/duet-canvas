import { createBindingId, createShapeId, type TLBinding, type TLShape } from "@tldraw/tlschema";
import type { IndexKey } from "@tldraw/utils";
import type { Point } from "../model/geometry.ts";
import type { ToolStyle } from "../editor.ts";

export interface CreatedArrow {
  shape: TLShape;
  bindings: TLBinding[];
}

export function createArrow(
  start: Point,
  end: Point,
  sourceId: string | undefined,
  targetId: string | undefined,
  pageId: string,
  index: IndexKey,
  style?: ToolStyle,
): CreatedArrow {
  const shape = {
    id: createShapeId(),
    typeName: "shape",
    type: "arrow",
    x: 0,
    y: 0,
    rotation: 0,
    index,
    parentId: pageId,
    isLocked: false,
    opacity: 1,
    meta: {},
    props: {
      kind: style?.kind ?? "arc",
      labelColor: "black",
      color: style?.color ?? "black",
      fill: style?.fill ?? "none",
      dash: style?.dash ?? "draw",
      size: style?.size ?? "m",
      arrowheadStart: "none",
      arrowheadEnd: "arrow",
      font: style?.font ?? "draw",
      start,
      end,
      bend: 0,
      richText: { type: "doc", content: [{ type: "paragraph" }] },
      labelPosition: 0.5,
      scale: 1,
      elbowMidPoint: 0.5,
    },
  } as unknown as TLShape;
  const bindings: TLBinding[] = [];
  for (const [terminal, toId] of [
    ["start", sourceId],
    ["end", targetId],
  ] as const) {
    if (!toId || toId === shape.id) continue;
    bindings.push({
      id: createBindingId(),
      typeName: "binding",
      type: "arrow",
      fromId: shape.id,
      toId: toId as TLBinding["toId"],
      props: {
        terminal,
        normalizedAnchor: { x: 0.5, y: 0.5 },
        isExact: false,
        isPrecise: false,
        snap: "none",
      },
      meta: {},
    } as TLBinding);
  }
  return { shape, bindings };
}
