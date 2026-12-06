import assert from "node:assert/strict";
import test from "node:test";
import {
  editCommandFor,
  zoomCommandFor,
  type KeyLike,
} from "../../src/engine/interaction/keyboard.ts";

const key = (pressed: string, extra: Partial<KeyLike> = {}): KeyLike => ({
  key: pressed,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  ...extra,
});

test("ctrl+a selects all", () => {
  assert.equal(editCommandFor(key("a", { ctrlKey: true })), "selectAll");
});

test("meta+a selects all on macOS", () => {
  assert.equal(editCommandFor(key("a", { metaKey: true })), "selectAll");
});

test("plain a is not an edit command", () => {
  assert.equal(editCommandFor(key("a")), null);
});

test("ctrl+z undoes and ctrl+shift+z redoes", () => {
  assert.equal(editCommandFor(key("z", { ctrlKey: true })), "undo");
  assert.equal(editCommandFor(key("z", { ctrlKey: true, shiftKey: true })), "redo");
});

test("delete and backspace remove the selection", () => {
  assert.equal(editCommandFor(key("Delete")), "delete");
  assert.equal(editCommandFor(key("Backspace")), "delete");
});

test("clipboard and duplicate shortcuts", () => {
  assert.equal(editCommandFor(key("c", { ctrlKey: true })), "copy");
  assert.equal(editCommandFor(key("x", { ctrlKey: true })), "cut");
  assert.equal(editCommandFor(key("v", { ctrlKey: true })), "paste");
  assert.equal(editCommandFor(key("d", { ctrlKey: true })), "duplicate");
});

test("ctrl+m marks the selection", () => {
  assert.equal(editCommandFor(key("m", { ctrlKey: true })), "mark");
});

test("shift+m jumps to the next open mark", () => {
  assert.equal(editCommandFor(key("M", { shiftKey: true })), "nextMark");
  assert.equal(editCommandFor(key("m", { shiftKey: true })), "nextMark");
});

test("other modified keys are left to the browser", () => {
  assert.equal(editCommandFor(key("r", { ctrlKey: true })), null);
});

test("shift+0 resets the zoom to 100%", () => {
  assert.equal(zoomCommandFor(key(")", { code: "Digit0", shiftKey: true })), "actual");
  assert.equal(zoomCommandFor(key("0", { code: "Digit0" })), "actual");
});

test("shift+1 fits the page and shift+2 fits the selection", () => {
  assert.equal(zoomCommandFor(key("!", { code: "Digit1", shiftKey: true })), "fit");
  assert.equal(zoomCommandFor(key("@", { code: "Digit2", shiftKey: true })), "fit-selection");
});

test("plain digits are not zoom shortcuts", () => {
  assert.equal(zoomCommandFor(key("1", { code: "Digit1" })), null);
  assert.equal(zoomCommandFor(key("2", { code: "Digit2" })), null);
});

test("ctrl+equals and ctrl+minus zoom in and out", () => {
  assert.equal(zoomCommandFor(key("=", { code: "Equal", ctrlKey: true })), "in");
  assert.equal(zoomCommandFor(key("-", { code: "Minus", ctrlKey: true })), "out");
});

test("plain equals and minus still zoom", () => {
  assert.equal(zoomCommandFor(key("=", { code: "Equal" })), "in");
  assert.equal(zoomCommandFor(key("-", { code: "Minus" })), "out");
});
