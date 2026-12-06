import type { TLBinding, TLRecord, TLShape } from "@tldraw/tlschema";

type Meta = { kind?: string; regionId?: string };

const metaOf = (shape: TLShape) => shape.meta as Meta;
const isShape = (record: TLRecord): record is TLShape => record.typeName === "shape";
const isBinding = (record: TLRecord): record is TLBinding => record.typeName === "binding";

/**
 * Everything Delete removes with a selection: children, a mark's box when its last mark
 * goes, and link arrows that lose an end. User-drawn arrows stay, with their binding gone.
 */
export function deletionPlan(
  records: TLRecord[],
  selectedIds: string[],
): { shapes: TLShape["id"][]; bindings: TLBinding["id"][] } {
  const shapes = records.filter(isShape);
  const bindings = records.filter(isBinding);
  const byId = new Map<string, TLShape>(shapes.map((shape) => [shape.id, shape]));
  const doomed = new Set<string>(selectedIds);
  const addChildren = (id: string) => {
    for (const shape of shapes) {
      if (shape.parentId !== id || doomed.has(shape.id)) continue;
      doomed.add(shape.id);
      addChildren(shape.id);
    }
  };
  for (const id of [...doomed]) addChildren(id);

  const regions = new Set<string>();
  for (const id of doomed) {
    const meta = byId.has(id) ? metaOf(byId.get(id)!) : undefined;
    if (meta?.kind === "mark" && meta.regionId) regions.add(meta.regionId);
  }
  const used = new Set(
    shapes
      .filter((shape) => metaOf(shape).kind === "mark" && !doomed.has(shape.id))
      .map((shape) => metaOf(shape).regionId)
      .filter((id): id is string => Boolean(id)),
  );
  for (const id of regions) {
    if (used.has(id) || !byId.has(id)) continue;
    doomed.add(id);
    addChildren(id);
  }

  for (const binding of bindings) {
    if (!doomed.has(binding.fromId) && !doomed.has(binding.toId)) continue;
    const arrow = byId.get(binding.fromId);
    if (!arrow || metaOf(arrow).kind !== "link" || doomed.has(arrow.id)) continue;
    doomed.add(arrow.id);
    addChildren(arrow.id);
  }

  return {
    shapes: [...doomed].filter((id) => byId.has(id)) as TLShape["id"][],
    bindings: bindings
      .filter((binding) => doomed.has(binding.fromId) || doomed.has(binding.toId))
      .map((binding) => binding.id),
  };
}
