import { useRef } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import Underline from "@tiptap/extension-underline";
import type { TLBinding, TLShape } from "@tldraw/tlschema";
import type { CanvasEditor } from "../editor.ts";
import { useValue } from "@tldraw/state-react";
import { absolutePosition, editableBoxStyle, textOf } from "../render/shapeUtils.tsx";
import { reopenAnsweredMark } from "./marks.ts";

export function CaptionEditorOverlay({
  shape,
  editor,
  camera,
  onDone,
}: {
  shape: TLShape;
  editor: CanvasEditor;
  camera: { x: number; y: number; z: number };
  onDone: () => void;
}) {
  const saved = useRef(false);
  const byId = new Map<string, TLShape>();
  for (const record of editor.store.allRecords()) {
    if (record.typeName === "shape") byId.set(record.id, record as TLShape);
  }
  const position = absolutePosition(shape, byId);
  const props = shape.props as Record<string, unknown>;
  const width = Number(props.w ?? 0);
  const height = Number(props.h ?? 0);
  const save = (value: string) => {
    if (saved.current) return;
    saved.current = true;
    const current = editor.store.get(shape.id) as TLShape | undefined;
    if (current && String((current.props as Record<string, unknown>).caption ?? "") !== value) {
      editor.run(() => {
        editor.store.put([
          { ...current, props: { ...(current.props as object), caption: value } } as TLShape,
        ]);
      });
    }
    onDone();
  };
  return (
    <input
      data-caption-editor={shape.id}
      autoFocus
      defaultValue={String(props.caption ?? "")}
      onPointerDown={(event) => event.stopPropagation()}
      onPointerUp={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onBlur={(event) => save(event.currentTarget.value)}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          save(event.currentTarget.value);
        }
      }}
      style={{
        position: "absolute",
        left: (position.x - camera.x) * camera.z,
        top: (position.y + height - camera.y) * camera.z,
        width: width * camera.z,
        height: 26 * camera.z,
        boxSizing: "border-box",
        border: "none",
        outline: "none",
        background: "#f9fafb",
        padding: `0 ${6 * camera.z}px`,
        font: `${15 * camera.z}px 'IBM Plex Sans', sans-serif`,
        color: "#1d1d1d",
        transform: `rotate(${position.rotation}rad)`,
        transformOrigin: "0 0",
        zIndex: 3,
      }}
    />
  );
}

export function TextEditorOverlay({
  shape,
  editor,
  camera,
  grow,
  onDone,
}: {
  shape: TLShape;
  editor: CanvasEditor;
  camera: { x: number; y: number; z: number };
  /** A text shape just placed by the user: it hugs its text instead of wrapping. */
  grow: boolean;
  onDone: () => void;
}) {
  const saved = useRef(false);
  const box = useRef<HTMLDivElement | null>(null);
  const scheme = useValue(editor.colorScheme);
  const theme =
    scheme === "dark" || (scheme === "system" && matchMedia("(prefers-color-scheme: dark)").matches)
      ? "dark"
      : "light";
  const byId = new Map<string, TLShape>();
  const bindings: TLBinding[] = [];
  for (const record of editor.store.allRecords()) {
    if (record.typeName === "shape") byId.set(record.id, record as TLShape);
    else if (record.typeName === "binding") bindings.push(record as TLBinding);
  }
  // The same box, font and colour the shape renders with, so the text does
  // not change when editing ends.
  const style = editableBoxStyle(shape, { byId, bindings, assets: new Map(), theme });
  const editingArrowLabel = shape.type === "arrow";
  const growing = grow && shape.type === "text";

  const tiptap = useEditor({
    extensions: [StarterKit, Underline, Link.configure({ openOnClick: false })],
    content: (shape.props as Record<string, unknown>).richText as object,
    autofocus: "end",
    onBlur: () => save(),
  });

  const save = () => {
    if (saved.current) return;
    saved.current = true;
    const content = tiptap?.getJSON();
    const current = editor.store.get(shape.id) as TLShape | undefined;
    if (!content || !current) {
      onDone();
      return;
    }
    if (current.type === "text" && !textOf(content).trim()) {
      // An empty text shape is removed, as in the reference.
      const bindingIds = editor.store
        .allRecords()
        .filter(
          (record) =>
            record.typeName === "binding" &&
            ((record as { toId?: string }).toId === current.id ||
              (record as { fromId?: string }).fromId === current.id),
        )
        .map((record) => record.id);
      editor.run(() => editor.store.remove([current.id, ...bindingIds] as TLShape["id"][]));
      editor.selection.clear();
      onDone();
      return;
    }
    const textProps: Record<string, unknown> = { richText: content };
    if (growing && box.current) textProps.w = Math.ceil(box.current.offsetWidth) + 2;
    const changed = textOf((current.props as { richText?: unknown }).richText) !== textOf(content);
    const reopened = changed ? reopenAnsweredMark(current, editor.store.allRecords()) : undefined;
    editor.run(() => {
      if (!reopened) {
        editor.store.put([
          { ...current, props: { ...(current.props as object), ...textProps } } as TLShape,
        ]);
        return;
      }
      editor.store.put(
        reopened.shapes.map((shape) =>
          shape.id === current.id
            ? ({ ...shape, props: { ...(shape.props as object), ...textProps } } as TLShape)
            : shape,
        ),
      );
      editor.store.remove(reopened.remove);
    });
    onDone();
  };

  return (
    <div
      data-editor-overlay={shape.id}
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        transform: `translate(${-camera.x * camera.z}px, ${-camera.y * camera.z}px) scale(${camera.z})`,
        transformOrigin: "0 0",
        zIndex: 3,
        pointerEvents: "none",
      }}
    >
      <div
        ref={box}
        className="engine-text-editor"
        onPointerDown={(event) => event.stopPropagation()}
        onPointerUp={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            save();
          }
        }}
        style={{
          ...style,
          pointerEvents: "all",
          cursor: "text",
          ...(growing ? { width: "max-content", minWidth: 40, whiteSpace: "pre" } : {}),
          ...(editingArrowLabel
            ? {
                background: theme === "dark" ? "#101011" : "#f9fafb",
                borderRadius: 3.5,
                boxShadow: `0 0 0 ${1.5 / camera.z}px #4263eb`,
              }
            : {}),
        }}
      >
        <EditorContent editor={tiptap} />
      </div>
    </div>
  );
}
