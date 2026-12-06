import assert from "node:assert/strict";
import { test } from "node:test";
import type { TLBinding, TLRecord, TLShape } from "@tldraw/tlschema";
import { deletionPlan } from "../../src/engine/interaction/delete.ts";

const shape = (
  id: string,
  kind: string | undefined,
  extra: Record<string, unknown> = {},
): TLShape => {
  const { meta, ...rest } = extra as { meta?: object; [key: string]: unknown };
  return {
    id: `shape:${id}`,
    typeName: "shape",
    type: "geo",
    x: 0,
    y: 0,
    rotation: 0,
    index: "a1",
    parentId: "page:p",
    isLocked: false,
    opacity: 1,
    props: {},
    ...rest,
    meta: { kind, ...meta },
  } as unknown as TLShape;
};

const binding = (id: string, fromId: string, toId: string): TLBinding =>
  ({ id: `binding:${id}`, typeName: "binding", fromId, toId, props: {} }) as unknown as TLBinding;

test("deleting a mark removes its box, badge, link arrow and bindings", () => {
  const target = shape("target", undefined);
  const mark = shape("mark", "mark", { meta: { regionId: "shape:region" } });
  const region = shape("region", "region");
  const badge = shape("badge", "answered-badge", { parentId: mark.id });
  const tick = shape("tick", "answered-badge", { parentId: badge.id });
  const link = shape("link", "link", { type: "arrow" });
  const other = shape("other", "link", { type: "arrow" });
  const records = [
    target,
    mark,
    region,
    badge,
    tick,
    link,
    other,
    binding("link1", link.id, mark.id),
    binding("link2", link.id, region.id),
    binding("other1", other.id, target.id),
  ] as TLRecord[];
  const plan = deletionPlan(records, [mark.id]);
  assert.deepEqual(
    plan.shapes.slice().sort(),
    [mark, region, badge, tick, link].map((s) => s.id).sort(),
  );
  assert.deepEqual(plan.bindings.slice().sort(), ["binding:link1", "binding:link2"].sort());
});

test("deleting an agent reply removes its quote label and link arrow only", () => {
  const mark = shape("mark", "mark", { meta: { regionId: "shape:region" } });
  const region = shape("region", "region");
  const reply = shape("reply", "agent-reply", { meta: { replyTo: mark.id } });
  const quote = shape("quote", "reply-label", { parentId: reply.id });
  const link = shape("link", "link", { type: "arrow" });
  const records = [
    mark,
    region,
    reply,
    quote,
    link,
    binding("link1", link.id, reply.id),
    binding("link2", link.id, mark.id),
  ] as TLRecord[];
  const plan = deletionPlan(records, [reply.id]);
  assert.deepEqual(plan.shapes.slice().sort(), [reply, quote, link].map((s) => s.id).sort());
  assert.deepEqual(plan.bindings.slice().sort(), ["binding:link1", "binding:link2"].sort());
});

test("a shared mark box survives deleting one of its marks", () => {
  const first = shape("first", "mark", { meta: { regionId: "shape:region" } });
  const second = shape("second", "mark", { meta: { regionId: "shape:region" } });
  const region = shape("region", "region");
  const link = shape("link", "link", { type: "arrow" });
  const records = [
    first,
    second,
    region,
    link,
    binding("link1", link.id, first.id),
    binding("link2", link.id, region.id),
  ] as TLRecord[];
  const plan = deletionPlan(records, [first.id]);
  assert.deepEqual(plan.shapes.slice().sort(), [first, link].map((s) => s.id).sort());
  assert.deepEqual(plan.bindings.slice().sort(), ["binding:link1", "binding:link2"].sort());
});

test("deleting a shape leaves a user-drawn arrow in place", () => {
  const a = shape("a", undefined);
  const b = shape("b", undefined);
  const arrow = shape("arrow", undefined, { type: "arrow" });
  const records = [
    a,
    b,
    arrow,
    binding("a", arrow.id, a.id),
    binding("b", arrow.id, b.id),
  ] as TLRecord[];
  const plan = deletionPlan(records, [a.id]);
  assert.deepEqual(plan.shapes, [a.id]);
  assert.deepEqual(plan.bindings, ["binding:a"]);
});
