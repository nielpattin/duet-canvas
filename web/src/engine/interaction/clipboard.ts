import { createShapeId, type TLShape } from "@tldraw/tlschema";

export function cloneShapes(shapes: TLShape[], offset = 20): TLShape[] {
  const ids = new Map<string, string>();
  for (const shape of shapes) ids.set(shape.id, createShapeId());
  return shapes.map((shape) => {
    const parentId = ids.get(shape.parentId) ?? shape.parentId;
    return {
      ...structuredClone(shape),
      id: ids.get(shape.id)!,
      parentId,
      x: shape.x + offset,
      y: shape.y + offset,
    } as TLShape;
  });
}
