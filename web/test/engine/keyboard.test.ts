import assert from "node:assert/strict";
import test from "node:test";
import { editCommandFor, type KeyLike } from "../../src/engine/interaction/keyboard.ts";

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

test("other modified keys are left to the browser", () => {
  assert.equal(editCommandFor(key("r", { ctrlKey: true })), null);
});
