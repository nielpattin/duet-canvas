import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ARROW_LABEL_LINE_HEIGHT,
  ARROW_LABEL_PADDING,
  layoutArrowLabel,
  wrapArrowLabel,
} from "../../src/engine/render/arrowLabel.ts";

const measure = (text: string) => text.length * 10;

test("short labels stay on one line", () => {
  const label = layoutArrowLabel("start", { x: 400, y: 200 }, measure);
  assert.deepEqual(label.lines, ["start"]);
  assert.equal(label.box.w, 5 * 10 + ARROW_LABEL_PADDING * 2);
  assert.equal(label.box.h, ARROW_LABEL_LINE_HEIGHT + ARROW_LABEL_PADDING * 2);
  assert.equal(label.box.x + label.box.w / 2, 400);
  assert.equal(label.box.y + label.box.h / 2, 200);
});

test("labels wrap at the 64-unit column like the reference", () => {
  assert.deepEqual(wrapArrowLabel("asdasd asdasd", measure), ["asdasd", "asdasd"]);
  const label = layoutArrowLabel("asdasd asdasd", { x: 0, y: 0 }, measure);
  assert.equal(label.box.w, 6 * 10 + ARROW_LABEL_PADDING * 2);
  assert.equal(label.box.h, 2 * ARROW_LABEL_LINE_HEIGHT + ARROW_LABEL_PADDING * 2);
});

test("a word wider than the column breaks between characters", () => {
  assert.deepEqual(wrapArrowLabel("abcdefghijkl", measure), ["abcdef", "ghijkl"]);
});

test("an empty label has no lines but a usable box", () => {
  const label = layoutArrowLabel("", { x: 0, y: 0 }, measure);
  assert.deepEqual(label.lines, []);
  assert.equal(label.box.h, ARROW_LABEL_LINE_HEIGHT + ARROW_LABEL_PADDING * 2);
});
