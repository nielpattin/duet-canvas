import assert from "node:assert/strict";
import { test } from "node:test";
import { CanvasEditor } from "../../src/engine/editor.ts";
import { StateNode } from "../../src/engine/tools/StateNode.ts";

const events: string[] = [];

class Idle extends StateNode {
  static override id = "idle";
  override onEnter() {
    events.push("enter:idle");
  }
  override onExit() {
    events.push("exit:idle");
  }
  override onPointerDown() {
    events.push("pointer:idle");
  }
}

class Drawing extends StateNode {
  static override id = "drawing";
  override onEnter() {
    events.push("enter:drawing");
  }
}

class Root extends StateNode {
  static override id = "root";
  static override initial = "idle";
  static override children = () => [Idle, Drawing];
}

test("states enter their initial child and transition with exit/enter", () => {
  const editor = new CanvasEditor();
  const root = new Root(editor);
  root.start();
  assert.deepEqual(events, ["enter:idle"]);
  assert.equal(root.getCurrentChild()?.id, "idle");
  root.getCurrentChild()?.onPointerDown();
  assert.deepEqual(events, ["enter:idle", "pointer:idle"]);
  root.transition("drawing");
  assert.deepEqual(events, ["enter:idle", "pointer:idle", "exit:idle", "enter:drawing"]);
  assert.equal(root.getCurrentChild()?.id, "drawing");
  editor.store.dispose();
});

test("cursor and current tool are editor atoms", () => {
  events.length = 0;
  const editor = new CanvasEditor();
  editor.setCursor({ type: "cross", rotation: 0 });
  editor.setCurrentTool("mark");
  assert.deepEqual(editor.cursor.get(), { type: "cross", rotation: 0 });
  assert.equal(editor.currentToolId.get(), "mark");
  editor.store.dispose();
});
