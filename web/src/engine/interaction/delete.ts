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
): { shapes: TLShape["id"][]; bindings: TLBinding["id"][]; updates: TLShape[] } {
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

  // Link arrows belong to their source: deleting the source removes the arrow, but
  // deleting its target only frees the far end so an answer keeps its line to a deleted mark.
  const updates: TLShape[] = [];
  const terminalOf = (binding: TLBinding) => (binding.props as { terminal?: string }).terminal;
  const centerOf = (shape: TLShape) => {
    const props = shape.props as { w?: number; h?: number };
    return {
      x: shape.x + Number(props.w ?? 0) / 2,
      y: shape.y + Number(props.h ?? 0) / 2,
    };
  };
  for (const arrow of shapes) {
    if (metaOf(arrow).kind !== "link" || doomed.has(arrow.id)) continue;
    const ends = bindings.filter((binding) => binding.fromId === arrow.id);
    const start = ends.find((binding) => terminalOf(binding) === "start");
    if (start && doomed.has(start.toId)) {
      doomed.add(arrow.id);
      addChildren(arrow.id);
      continue;
    }
    const end = ends.find((binding) => terminalOf(binding) === "end");
    if (!end || !doomed.has(end.toId)) continue;
    const target = byId.get(end.toId);
    if (!target) continue;
    updates.push({
      ...arrow,
      props: {
        ...(arrow.props as Record<string, unknown>),
        end: centerOf(target),
      },
    } as TLShape);
  }

  return {
    shapes: [...doomed].filter((id) => byId.has(id)) as TLShape["id"][],
    bindings: bindings
      .filter((binding) => doomed.has(binding.fromId) || doomed.has(binding.toId))
      .map((binding) => binding.id),
    updates,
  };
}
