import type { TLAsset, TLBinding, TLShape } from "@tldraw/tlschema";
import type { RenderContext } from "./shapeUtils.tsx";

export interface Scene {
  pageId: string;
  shapes: TLShape[];
  ordered: TLShape[];
  byId: Map<string, TLShape>;
  bindings: TLBinding[];
  assets: Map<string, TLAsset>;
}

const isShape = (record: { typeName: string }): record is TLShape => record.typeName === "shape";
const isBinding = (record: { typeName: string }): record is TLBinding =>
  record.typeName === "binding";
const isAsset = (record: { typeName: string }): record is TLAsset => record.typeName === "asset";

export function pageOf(shape: TLShape, byId: Map<string, TLShape>): string | null {
  let parent: string = shape.parentId;
  for (let depth = 0; depth < 50; depth++) {
    if (parent.startsWith("page:")) return parent;
    const next = byId.get(parent);
    if (!next) return null;
    parent = next.parentId;
  }
  return null;
}

export function buildScene(records: Array<{ typeName: string }>, pageId: string): Scene {
  const shapes = records.filter(isShape);
  const byId = new Map(shapes.map((shape) => [shape.id, shape]));
  const pageShapes = shapes.filter((shape) => pageOf(shape, byId) === pageId);
  const children = new Map<string, TLShape[]>();
  for (const shape of pageShapes) {
    const list = children.get(shape.parentId) ?? [];
    list.push(shape);
    children.set(shape.parentId, list);
  }
  for (const list of children.values()) list.sort((a, b) => (a.index < b.index ? -1 : 1));

  const ordered: TLShape[] = [];
  const visit = (shape: TLShape) => {
    ordered.push(shape);
    for (const child of children.get(shape.id) ?? []) visit(child);
  };
  for (const shape of children.get(pageId) ?? []) visit(shape);

  return {
    pageId,
    shapes: pageShapes,
    ordered,
    byId,
    bindings: records.filter(isBinding),
    assets: new Map(records.filter(isAsset).map((asset) => [asset.id, asset])),
  };
}

export function sceneContext(scene: Scene, theme: "light" | "dark" = "light"): RenderContext {
  return { byId: scene.byId, bindings: scene.bindings, assets: scene.assets, theme };
}
