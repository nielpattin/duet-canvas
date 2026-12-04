import { createBindingId, createShapeId, type TLBinding, type TLShape } from "@tldraw/tlschema";
import type { IndexKey } from "@tldraw/utils";
import type { Box } from "../model/geometry.ts";

const emptyRichText = { type: "doc", content: [{ type: "paragraph" }] };

export function createMarkRecords(
  targets: TLShape[],
  targetBox: Box,
  pageId: string,
  indices: IndexKey[],
): { note: TLShape; region: TLShape; arrow: TLShape; bindings: TLBinding[] } {
  const noteSize = 200;
  const pad = 12;
  const region = {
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
