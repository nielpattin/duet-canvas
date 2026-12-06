import assert from "node:assert/strict";
import { test } from "node:test";
import type { TLBinding, TLRecord, TLShape } from "@tldraw/tlschema";
import type { IndexKey } from "@tldraw/utils";
import {
  answeredMarkCleanup,
  createMarkRecords,
  markHasText,
  markPlan,
  nextOpenMark,
  reopenAnsweredMark,
} from "../../src/engine/interaction/marks.ts";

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

const textProps = (text: string) => ({
  richText: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] },
});

test("a mark targets its shapes without targeting marks or arrows", () => {
  const a = shape("a", undefined);
  const b = shape("b", undefined);
  const arrow = shape("arrow", "link", { type: "arrow" });
  const note = shape("note", "mark");
  const byId = new Map([a, b, arrow, note].map((s) => [s.id, s]));
  const plan = markPlan([a, arrow, note], byId);
  assert.deepEqual(
    plan.targets.map((t) => t.id),
    [a.id],
  );
  assert.equal(plan.reuseRegion, undefined);
});

test("a selected region is reused so feedback stays on the same box", () => {
  const a = shape("a", undefined);
  const b = shape("b", undefined);
  const region = shape("region", "region", { meta: { targetIds: [a.id, b.id] } });
  const byId = new Map([a, b, region].map((s) => [s.id, s]));
  const plan = markPlan([region], byId);
  assert.deepEqual(
    plan.targets.map((t) => t.id),
    [a.id, b.id],
  );
  assert.equal(plan.reuseRegion?.id, region.id);
});

test("a region selected with other shapes contributes its targets to a new box", () => {
  const a = shape("a", undefined);
  const b = shape("b", undefined);
  const c = shape("c", undefined);
  const region = shape("region", "region", { meta: { targetIds: [a.id, b.id] } });
  const byId = new Map([a, b, c, region].map((s) => [s.id, s]));
  const plan = markPlan([region, c], byId);
  assert.deepEqual(
    plan.targets.map((t) => t.id),
    [a.id, b.id, c.id],
  );
  assert.equal(plan.reuseRegion, undefined);
});

test("next open mark follows reading order and skips answered or empty marks", () => {
  const empty = shape("empty", "mark", {
    props: { richText: { type: "doc", content: [{ type: "paragraph" }] } },
  });
  const first = shape("first", "mark", { x: 0, y: 0, props: textProps("first") });
  const answered = shape("answered", "mark", {
    x: 10,
    y: 0,
    props: textProps("answered"),
    meta: { status: "answered" },
  });
  const second = shape("second", "mark", { x: 0, y: 100, props: textProps("second") });
  const marks = [second, answered, empty, first];
  assert.equal(nextOpenMark(marks, [])?.id, first.id);
  assert.equal(nextOpenMark(marks, [first.id])?.id, second.id);
  assert.equal(nextOpenMark(marks, [second.id])?.id, first.id);
  assert.equal(nextOpenMark([empty, answered], [])?.id, undefined);
});

test("markHasText ignores empty notes", () => {
  assert.equal(
    markHasText(
      shape("empty", "mark", {
        props: { richText: { type: "doc", content: [{ type: "paragraph" }] } },
      }),
    ),
    false,
  );
  assert.equal(markHasText(shape("written", "mark", { props: textProps("hi") })), true);
});

test("createMarkRecords makes a pink region and binds the arrow to it", () => {
  const a = shape("a", undefined);
  const { note, region, arrow, bindings } = createMarkRecords(
    [a],
    { x: 0, y: 0, w: 100, h: 50 },
    "page:p",
    ["a1", "a2", "a3"] as IndexKey[],
  );
  assert.equal((region.props as { color: string }).color, "light-red");
  assert.equal((region.props as { dash: string }).dash, "dashed");
  assert.equal((note.meta as { regionId?: string }).regionId, region.id);
  assert.equal(bindings.find((b) => b.props.terminal === "end")?.toId, region.id);
  assert.equal(bindings.find((b) => b.props.terminal === "start")?.toId, note.id);
  assert.equal((arrow.props as { color: string }).color, "light-red");
});

test("createMarkRecords reuses a region and makes it pink again", () => {
  const a = shape("a", undefined);
  const region = shape("region", "region", {
    props: { color: "violet", dash: "solid" },
    meta: { targetIds: [a.id] },
  });
  const created = createMarkRecords(
    [a],
    { x: 0, y: 0, w: 100, h: 50 },
    "page:p",
    ["a1", "a2", "a3"] as IndexKey[],
    region,
  );
  assert.equal(created.region.id, region.id);
  assert.equal((created.region.props as { color: string }).color, "light-red");
  assert.equal((created.region.props as { dash: string }).dash, "dashed");
  assert.equal((created.note.meta as { regionId?: string }).regionId, region.id);
});

test("reopening an answered mark clears its grey colour, badge and violet box", () => {
  const note = shape("note", "mark", {
    props: { color: "grey", ...textProps("why?") },
    meta: { status: "answered", answeredBy: "shape:reply", regionId: "shape:region" },
  });
  const region = shape("region", "region", {
    props: { color: "violet", dash: "solid" },
    meta: { targetIds: [] },
  });
  const badge = shape("badge", "answered-badge", {
    parentId: note.id,
    props: { color: "green" },
  });
  const tick = shape("tick", "answered-badge", { parentId: badge.id });
  const result = reopenAnsweredMark(note, [note, region, badge, tick] as TLRecord[]);
  assert.ok(result);
  const reopenedNote = result.shapes.find((s) => s.id === note.id)!;
  assert.equal((reopenedNote.meta as { status?: string }).status, "open");
  assert.equal((reopenedNote.meta as { answeredBy?: string }).answeredBy, undefined);
  assert.equal((reopenedNote.props as { color: string }).color, "light-red");
  const reopenedRegion = result.shapes.find((s) => s.id === region.id)!;
  assert.equal((reopenedRegion.props as { color: string }).color, "light-red");
  assert.equal((reopenedRegion.props as { dash: string }).dash, "dashed");
  assert.deepEqual(result.remove.sort(), [badge.id, tick.id].sort());
});

test("reopening a mark that is not answered does nothing", () => {
  assert.equal(reopenAnsweredMark(shape("note", "mark"), []), undefined);
});

test("clearing answered marks removes their badges, boxes, replies and links only", () => {
  const answered = shape("answered", "mark", {
    props: textProps("why?"),
    meta: { status: "answered", answeredBy: "shape:reply", regionId: "shape:region" },
  });
  const region = shape("region", "region", { meta: { targetIds: ["shape:a"] } });
  const reply = shape("reply", "agent-reply", { meta: { replyTo: answered.id } });
  const quote = shape("quote", "reply-label", { parentId: reply.id });
  const badge = shape("badge", "answered-badge", { parentId: answered.id });
  const tick = shape("tick", "answered-badge", { parentId: badge.id });
  const markLink = shape("marklink", "link", { type: "arrow" });
  const replyLink = shape("replylink", "link", { type: "arrow" });
  const live = shape("live", undefined);
  const liveArrow = shape("livearrow", "link", { type: "arrow" });
  const binding = (id: string, fromId: string, toId: string): TLBinding =>
    ({ id: `binding:${id}`, typeName: "binding", fromId, toId, props: {} }) as unknown as TLBinding;
  const records = [
    answered,
    region,
    reply,
    quote,
    badge,
    tick,
    markLink,
    replyLink,
    live,
    liveArrow,
    binding("mark1", markLink.id, answered.id),
    binding("mark2", markLink.id, region.id),
    binding("reply1", replyLink.id, reply.id),
    binding("reply2", replyLink.id, region.id),
    binding("live", liveArrow.id, live.id),
  ] as TLRecord[];
  const cleaned = answeredMarkCleanup(records, "page:p");
  assert.deepEqual(
    cleaned.shapes.slice().sort(),
    [answered, region, reply, quote, badge, tick, markLink, replyLink].map((s) => s.id).sort(),
  );
  assert.deepEqual(
    cleaned.bindings.slice().sort(),
    ["binding:mark1", "binding:mark2", "binding:reply1", "binding:reply2"].sort(),
  );
});

test("clearing answered marks keeps a box that an open mark still uses", () => {
  const answered = shape("answered", "mark", {
    props: textProps("first"),
    meta: { status: "answered", regionId: "shape:region" },
  });
  const open = shape("open", "mark", {
    props: textProps("feedback"),
    meta: { status: "open", regionId: "shape:region" },
  });
  const region = shape("region", "region", {
    props: { color: "light-red", dash: "dashed" },
    meta: { targetIds: ["shape:a"] },
  });
  const cleaned = answeredMarkCleanup([answered, open, region] as TLRecord[], "page:p");
  assert.deepEqual(cleaned.shapes, [answered.id]);
});
