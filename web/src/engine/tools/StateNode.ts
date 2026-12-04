import type { CanvasEditor } from "../editor.ts";

// A small port of the tldraw state-machine shape the custom tools use:
// static id/initial/children plus editor and lifecycle hooks.
export class StateNode {
  static id = "";
  static initial: string | undefined;
  static children: (() => (typeof StateNode)[]) | undefined;

  readonly id: string;
  readonly editor: CanvasEditor;
  readonly parent: StateNode | undefined;
  private childStates = new Map<string, StateNode>();
  private currentChildState: StateNode | null = null;

  constructor(editor: CanvasEditor, parent?: StateNode) {
    this.editor = editor;
    this.parent = parent;
    this.id = (this.constructor as typeof StateNode).id;
  }

  onEnter(): void {}
  onExit(): void {}
  onPointerDown(): void {}
  onPointerMove(): void {}
  onPointerUp(): void {}
  onKeyDown(): void {}

  start() {
    this.onEnter();
    const initial = (this.constructor as typeof StateNode).initial;
    if (initial) this.transition(initial);
  }

  getCurrentChild(): StateNode | null {
    return this.currentChildState;
  }

  getChild(id: string): StateNode | undefined {
    const definition = (this.constructor as typeof StateNode).children;
    if (!definition) return undefined;
    let child = this.childStates.get(id);
    if (!child) {
      const Class = definition().find((candidate) => candidate.id === id);
      if (!Class) return undefined;
      child = new Class(this.editor, this);
      this.childStates.set(id, child);
    }
    return child;
  }

  transition(id: string) {
    const next = this.getChild(id);
    if (!next) throw new Error(`Unknown state: ${id}`);
    this.currentChildState?.onExit();
    this.currentChildState = next;
    next.start();
  }
}
