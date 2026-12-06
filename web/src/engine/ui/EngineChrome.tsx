import { useMemo, useRef, useState } from "react";
import { useValue } from "@tldraw/state-react";
import type { TLShape } from "@tldraw/tlschema";
import type { CanvasEditor } from "../editor.ts";
import { cameraCenteredOn } from "../model/camera.ts";
import { createPage, sortedPages } from "../model/page.ts";
import { cloneShapes } from "../interaction/clipboard.ts";
import { applyZoom } from "../interaction/zoom.ts";
import type { ZoomCommand } from "../interaction/keyboard.ts";
import { markHasText, nextOpenMark } from "../interaction/marks.ts";
import { buildScene } from "../render/scene.ts";
import { ChatToggle } from "../../chat/ChatPanel.tsx";
import { setDarkMode } from "../../chat/theme.ts";
import { Minimap } from "./Minimap.tsx";
import { useMountEffect } from "../react/useMountEffect.ts";

const TOOLS: Array<[string, string]> = [
  ["select", "Select"],
  ["hand", "Hand"],
  ["eraser", "Eraser"],
  ["arrow", "Arrow"],
  ["text", "Text"],
  ["note", "Note"],
  ["image", "Image"],
];

const MORE_TOOLS: Array<[string, string]> = [
  ["line", "Line"],
  ["highlight", "Highlight"],
  ["frame", "Frame"],
  ["laser", "Laser"],
  ["geo:rectangle", "Rectangle"],
  ["geo:ellipse", "Ellipse"],
  ["geo:diamond", "Diamond"],
];

const PRIMARY_TOOLS = new Set(["select", "hand", "draw", "eraser"]);

function ToolIcon({ id, size = 18 }: { id: string; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 20 20",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.5,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  if (id === "select") {
    return (
      <svg {...common}>
        <path d="M5 3.5 15.8 10.7 10.9 11.7 8.9 16.3Z" fill="currentColor" />
      </svg>
    );
  }
  if (id === "hand") {
    return (
      <svg {...common}>
        <path d="M7.3 10.6V5.7a1.1 1.1 0 012.2 0v3.6M9.5 9.3V4.7a1.1 1.1 0 012.2 0v4.5M11.7 9.2V5.8a1.1 1.1 0 012.2 0v4.2M13.9 9.6V7.2a1.1 1.1 0 012.2 0v4.7c0 3-2.1 5.2-5.1 5.2h-1.1c-1.5 0-2.7-.6-3.7-1.8l-2-2.6a1.25 1.25 0 012-1.5l1.1 1.4" />
      </svg>
    );
  }
  if (id === "eraser") {
    return (
      <svg {...common}>
        <path d="M4.6 12.9 10.9 6.6l4.5 4.5-6.3 6.3H6.5z" fill="currentColor" fillOpacity=".12" />
        <path d="M4.5 18h15M9.2 8.3l4.5 4.5" />
      </svg>
    );
  }
  if (id === "arrow") {
    return (
      <svg {...common}>
        <path d="M4 16 16 4M9.2 4H16v6.8" />
      </svg>
    );
  }
  if (id === "text") {
    return (
      <svg {...common}>
        <path d="M4 5h12M10 5v11M6.8 16h6.4" />
      </svg>
    );
  }
  if (id === "note") {
    return (
      <svg {...common}>
        <path d="M5 4h8l3 3v9H5z" fill="currentColor" fillOpacity=".12" />
        <path d="M13 4v3h3" />
      </svg>
    );
  }
  if (id === "image") {
    return (
      <svg {...common}>
        <rect x="4" y="5" width="12" height="10" rx="1" />
        <path d="M4 12l3-3 3 3 2-2 4 5M13 8a1 1 0 100-2 1 1 0 000 2" />
      </svg>
    );
  }
  if (id === "line") {
    return (
      <svg {...common}>
        <path d="M4.5 16 15.5 4" />
        <circle cx="4.5" cy="16" r="1.3" fill="currentColor" stroke="none" />
        <circle cx="15.5" cy="4" r="1.3" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (id === "highlight") {
    return (
      <svg {...common}>
        <path
          d="M5 16.5h6.5M15.5 4.5l-2-2-8 8 1.5 3.5 3.5 1.5z"
          fill="currentColor"
          fillOpacity=".12"
        />
      </svg>
    );
  }
  if (id === "frame") {
    return (
      <svg {...common}>
        <path d="M4 7h12v9H4zM7 7V4h7v3" />
      </svg>
    );
  }
  if (id === "laser") {
    return (
      <svg {...common}>
        <path d="M4 16c3.5-6 7.5-9 12-9" />
        <path d="M14.5 4v3M13 5.5h3M16.5 8v2M15.5 9h2" />
      </svg>
    );
  }
  if (id === "geo:rectangle") {
    return (
      <svg {...common}>
        <rect x="4" y="5" width="12" height="10" rx="1" />
      </svg>
    );
  }
  if (id === "geo:ellipse") {
    return (
      <svg {...common}>
        <ellipse cx="10" cy="10" rx="6.5" ry="5" />
      </svg>
    );
  }
  if (id === "geo:diamond") {
    return (
      <svg {...common}>
        <path d="M10 3.8 16.2 10 10 16.2 3.8 10z" />
      </svg>
    );
  }
  if (id === "more") {
    return (
      <svg {...common}>
        <circle cx="4.5" cy="10" r="1.2" fill="currentColor" stroke="none" />
        <circle cx="10" cy="10" r="1.2" fill="currentColor" stroke="none" />
        <circle cx="15.5" cy="10" r="1.2" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (id === "menu") {
    return (
      <svg {...common}>
        <circle cx="10" cy="4.5" r="1.3" fill="currentColor" stroke="none" />
        <circle cx="10" cy="10" r="1.3" fill="currentColor" stroke="none" />
        <circle cx="10" cy="15.5" r="1.3" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (id === "undo") {
    return (
      <svg {...common}>
        <path d="M7.5 5 4 8.5 7.5 12" />
        <path d="M4.5 8.5h7.25a4.25 4.25 0 010 8.5H9" />
      </svg>
    );
  }
  if (id === "redo") {
    return (
      <svg {...common}>
        <path d="M12.5 5 16 8.5 12.5 12" />
        <path d="M15.5 8.5H8.25a4.25 4.25 0 000 8.5H11" />
      </svg>
    );
  }
  if (id === "trash") {
    return (
      <svg {...common}>
        <path d="M4 6h12M8 6V4.5h4V6M5.5 6l.8 10.2a1 1 0 001 .8h5.4a1 1 0 001-.8L14.5 6M8.5 9v5M11.5 9v5" />
      </svg>
    );
  }
  if (id === "duplicate") {
    return (
      <svg {...common}>
        <rect x="7" y="7" width="9.5" height="9.5" rx="1.5" />
        <path d="M13 7V5a1.5 1.5 0 00-1.5-1.5h-6A1.5 1.5 0 004 5v6a1.5 1.5 0 001.5 1.5H7" />
      </svg>
    );
  }
  if (id === "minus") {
    return (
      <svg {...common}>
        <path d="M5 10h10" />
      </svg>
    );
  }
  if (id === "plus") {
    return (
      <svg {...common}>
        <path d="M5 10h10M10 5v10" />
      </svg>
    );
  }
  if (id === "check") {
    return (
      <svg {...common}>
        <path d="M5 10.5 8.5 14 15 6.5" />
      </svg>
    );
  }
  if (id === "lock") {
    return (
      <svg {...common}>
        <rect x="5" y="9" width="10" height="8" rx="1.5" />
        <path d="M7.5 9V6.5a2.5 2.5 0 015 0V9" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <circle cx="10" cy="10" r="6" />
    </svg>
  );
}

export function EngineChrome({
  editor,
  width,
  height,
}: {
  editor: CanvasEditor;
  width: number;
  height: number;
}) {
  const tool = useValue(editor.currentToolId);
  const pageId = useValue(editor.currentPageId);
  const camera = useValue(editor.camera);
  const scheme = useValue(editor.colorScheme);
  const dark =
    scheme === "dark" ||
    (scheme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  const locked = useValue(editor.isToolLocked);
  const selection = useValue(editor.selection.selectedIds);
  const records = useValue("chrome-records", () => editor.store.allRecords(), [
    editor.store,
    editor,
  ]);
  const [menu, setMenu] = useState(false);
  const [showMinimap, setShowMinimap] = useState(
    () => localStorage.getItem("duet-canvas:minimap") !== "hidden",
  );
  const [help, setHelp] = useState(false);
  const [toolsMenu, setToolsMenu] = useState(false);
  const [zoomMenu, setZoomMenu] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement | null>(null);
  const showToolLock = !PRIMARY_TOOLS.has(tool);
  const extraToolActive = MORE_TOOLS.some(([id]) => id === tool);
  useMountEffect(() => {
    const pickImage = () => fileInput.current?.click();
    const showToast = (event: Event) => {
      const message = (event as CustomEvent<string>).detail;
      if (message) setToast(message);
    };
    window.addEventListener("duet-pick-image", pickImage);
    window.addEventListener("duet-toast", showToast);
    return () => {
      window.removeEventListener("duet-pick-image", pickImage);
      window.removeEventListener("duet-toast", showToast);
    };
  });
  useMountEffect(() => {
    // Chrome popovers are not modal, so a pointer down anywhere else dismisses
    // them. Trigger buttons are excluded so their own click can toggle them
    // instead of closing and immediately reopening.
    const closeOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target?.closest("[data-tools-menu], [data-tool='more']")) setToolsMenu(false);
      if (!target?.closest("[data-engine-menu], [data-menu-toggle='menu']")) setMenu(false);
      if (!target?.closest("[data-engine-zoom-menu], [data-menu-toggle='zoom']"))
        setZoomMenu(false);
    };
    window.addEventListener("pointerdown", closeOnOutsidePointer, true);
    return () => window.removeEventListener("pointerdown", closeOnOutsidePointer, true);
  });
  const pages = sortedPages(editor.store);
  const scene = useMemo(() => buildScene(records, pageId), [records, pageId]);
  const shapes = records.filter((record): record is TLShape => record.typeName === "shape");
  const openMarks = scene.shapes.filter(
    (shape) =>
      (shape.meta as { kind?: string; status?: string }).kind === "mark" &&
      (shape.meta as { status?: string }).status === "open" &&
      markHasText(shape),
  );
  const markCount = openMarks.length;
  const itemCount = scene.shapes.filter((shape) => {
    const kind = (shape.meta as { kind?: string }).kind;
    return (
      shape.type !== "arrow" &&
      kind !== "region" &&
      kind !== "reply-label" &&
      kind !== "answered-badge"
    );
  }).length;
  // The window is only a fallback for the first frame, before the canvas is measured.
  const viewportWidth = width || window.innerWidth;
  const viewportHeight = height || window.innerHeight;
  const setTool = (next: string) => {
    if (next === "image") {
      fileInput.current?.click();
      return;
    }
    editor.setCurrentTool(next);
    editor.setCursor(next === "select" ? "default" : next === "hand" ? "grab" : "crosshair");
  };
  const deleteSelection = () => {
    const ids = editor.selection.selectedIds.get();
    if (!ids.length) return;
    const bindingIds = records
      .filter(
        (record) =>
          record.typeName === "binding" &&
          (ids.includes(record.fromId) || ids.includes(record.toId)),
      )
      .map((record) => record.id);
    editor.run(() => editor.store.remove([...ids, ...bindingIds] as TLShape["id"][]));
    editor.selection.clear();
  };
  const duplicate = () => {
    const selected = idsShapes();
    if (!selected.length) return;
    const clones = cloneShapes(selected);
    editor.run(() => editor.store.put(clones));
    editor.selection.select(clones.map((shape) => shape.id));
  };
  const idsShapes = () => shapes.filter((shape) => selection.includes(shape.id));
  const zoomTo = (command: ZoomCommand) => {
    applyZoom(editor, { w: viewportWidth, h: viewportHeight }, command, scene);
    setZoomMenu(false);
  };
  const exportJson = () => {
    const blob = new Blob([JSON.stringify(editor.store.allRecords(), null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "canvas.json";
    anchor.click();
    URL.revokeObjectURL(url);
    setToast("Exported canvas.json");
    setMenu(false);
  };
  const newPage = () => {
    const page = createPage(editor.store, `Page ${pages.length + 1}`);
    editor.currentPageId.set(page.id);
    setMenu(false);
  };
  const toggleMinimap = () => {
    setShowMinimap((shown) => {
      const next = !shown;
      if (next) localStorage.removeItem("duet-canvas:minimap");
      else localStorage.setItem("duet-canvas:minimap", "hidden");
      return next;
    });
  };
  const setTheme = (next: "light" | "dark" | "system") => {
    editor.colorScheme.set(next);
    setDarkMode(
      next === "dark" || (next === "system" && matchMedia("(prefers-color-scheme: dark)").matches),
    );
    setMenu(false);
  };
  return (
    <>
      <div
        data-engine-topbar
        data-dark={dark}
        onPointerDown={(event) => event.stopPropagation()}
        style={chromeBar({ left: 12, top: 10 })}
      >
        <button
          onClick={() => {
            setMenu((value) => !value);
            setToolsMenu(false);
            setZoomMenu(false);
          }}
          data-menu-toggle="menu"
          data-tooltip="Menu"
          aria-label="Menu"
          aria-haspopup="menu"
          aria-expanded={menu}
          className="engine-chrome-icon"
          style={iconButton}
        >
          <ToolIcon id="menu" size={18} />
        </button>
        <select
          value={pageId}
          onChange={(event) => editor.currentPageId.set(event.target.value as typeof pageId)}
          aria-label="Page"
          style={{
            border: "none",
            background: "transparent",
            font: "13px IBM Plex Sans, sans-serif",
            cursor: "pointer",
          }}
        >
          {pages.map((page) => (
            <option key={page.id} value={page.id}>
              {page.name}
            </option>
          ))}
        </select>
        <button
          onClick={() => editor.undo()}
          data-tooltip="Undo"
          aria-label="Undo"
          className="engine-chrome-icon"
          style={iconButton}
        >
          <ToolIcon id="undo" size={18} />
        </button>
        <button
          onClick={() => editor.redo()}
          data-tooltip="Redo"
          aria-label="Redo"
          className="engine-chrome-icon"
          style={iconButton}
        >
          <ToolIcon id="redo" size={18} />
        </button>
        <button
          onClick={deleteSelection}
          data-tooltip="Delete"
          aria-label="Delete"
          className="engine-chrome-icon"
          disabled={!selection.length}
          style={{ ...iconButton, opacity: selection.length ? 1 : 0.4 }}
        >
          <ToolIcon id="trash" size={18} />
        </button>
        <button
          onClick={duplicate}
          data-tooltip="Duplicate"
          aria-label="Duplicate"
          className="engine-chrome-icon"
          disabled={!selection.length}
          style={{ ...iconButton, opacity: selection.length ? 1 : 0.4 }}
        >
          <ToolIcon id="duplicate" size={18} />
        </button>
      </div>
      <div
        data-engine-status
        data-dark={dark}
        onPointerDown={(event) => event.stopPropagation()}
        style={{
          position: "absolute",
          top: 12,
          right: 12,
          display: "flex",
          gap: 8,
          alignItems: "center",
          font: "12px IBM Plex Sans, sans-serif",
          zIndex: 7,
        }}
      >
        <span
          data-open-marks={markCount}
          onClick={() => {
            const mark = nextOpenMark(openMarks, editor.selection.selectedIds.get());
            if (!mark) return;
            editor.selection.select([mark.id]);
            const props = mark.props as { w?: number; h?: number };
            const box = {
              x: mark.x,
              y: mark.y,
              w: Number(props.w ?? 200),
              h: Number(props.h ?? 200),
            };
            editor.camera.set(
              cameraCenteredOn(
                editor.camera.get(),
                { x: box.x + box.w / 2, y: box.y + box.h / 2 },
                { w: viewportWidth, h: viewportHeight },
              ),
            );
          }}
          style={{
            ...pill,
            borderColor: markCount > 0 ? "#e0457b" : "#e5e7eb",
            color: markCount > 0 ? "#e0457b" : "#1d1d1d",
          }}
        >
          {itemCount} items · {markCount} open marks
        </span>
        <ChatToggle />
      </div>
      <div
        data-engine-toolbar
        data-dark={dark}
        onPointerDown={(event) => event.stopPropagation()}
        style={{
          position: "absolute",
          left: "50%",
          bottom: 8,
          transform: "translateX(-50%)",
          height: 48,
          boxSizing: "border-box",
          display: "flex",
          gap: 4,
          padding: 4,
          maxWidth: "calc(100vw - 24px)",
          overflow: "visible",
          background: "#ffffff",
          border: "1px solid #e5e7eb",
          borderRadius: 12,
          boxShadow: "0 8px 24px rgba(15,23,31,0.12)",
          zIndex: 6,
        }}
      >
        {TOOLS.map(([id, label]) => (
          <button
            key={id}
            data-tool={id}
            data-active={tool === id}
            data-tooltip={label}
            aria-label={label}
            onClick={() => setTool(id)}
            className="engine-tool-button"
            style={{
              ...toolButton,
              background: tool === id ? (dark ? "#173a5e" : "#e7f5ff") : "transparent",
              color: tool === id ? (dark ? "#74c0fc" : "#1c7ed6") : dark ? "#dee2e6" : "#495057",
            }}
          >
            <ToolIcon id={id} />
          </button>
        ))}
        <button
          data-tool="more"
          data-active={extraToolActive}
          data-tooltip="More tools"
          aria-label="More tools"
          aria-haspopup="menu"
          aria-expanded={toolsMenu}
          onClick={() => {
            setToolsMenu((value) => !value);
            setMenu(false);
            setZoomMenu(false);
          }}
          className="engine-tool-button"
          style={{
            ...toolButton,
            background: extraToolActive ? (dark ? "#173a5e" : "#e7f5ff") : "transparent",
            color: extraToolActive ? (dark ? "#74c0fc" : "#1c7ed6") : dark ? "#dee2e6" : "#495057",
          }}
        >
          <ToolIcon id="more" />
        </button>
        {showToolLock && (
          <>
            <span
              aria-hidden
              style={{
                width: 1,
                height: 24,
                alignSelf: "center",
                background: dark ? "#343a40" : "#e9ecef",
                margin: "0 2px",
              }}
            />
            <button
              data-tool-lock
              data-tooltip={locked ? "Unlock tool" : "Lock tool"}
              aria-label={locked ? "Unlock tool" : "Lock tool"}
              aria-pressed={locked}
              data-active={locked}
              onClick={() => editor.isToolLocked.set(!locked)}
              className="engine-tool-button"
              style={{
                ...toolButton,
                width: 32,
                background: locked ? (dark ? "#173a5e" : "#e7f5ff") : "transparent",
                color: locked ? (dark ? "#74c0fc" : "#1c7ed6") : dark ? "#dee2e6" : "#495057",
              }}
            >
              <ToolIcon id="lock" size={17} />
            </button>
          </>
        )}
      </div>
      {toolsMenu && (
        <div
          data-tools-menu
          data-dark={dark}
          onPointerDown={(event) => event.stopPropagation()}
          style={{
            ...chromeBar({ padding: "5px" }),
            left: "50%",
            top: "auto",
            bottom: 58,
            transform: "translateX(-50%)",
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 2,
            minWidth: 230,
          }}
        >
          {MORE_TOOLS.map(([id, label]) => (
            <button
              key={id}
              data-more-tool={id}
              className="engine-menu-item"
              onClick={() => {
                setTool(id);
                setToolsMenu(false);
              }}
              style={{ ...menuButton, display: "flex", alignItems: "center", gap: 7 }}
            >
              <ToolIcon id={id} size={16} />
              <span>{label}</span>
            </button>
          ))}
        </div>
      )}
      {showMinimap && <Minimap editor={editor} width={width} height={height} dark={dark} />}
      <div
        data-engine-zoom
        data-dark={dark}
        onPointerDown={(event) => event.stopPropagation()}
        style={{ ...chromeBar({}), left: 12, bottom: 14, top: undefined }}
      >
        <button
          onClick={() => zoomTo("out")}
          data-tooltip="Zoom out"
          aria-label="Zoom out"
          className="engine-chrome-icon"
          style={iconButton}
        >
          <ToolIcon id="minus" size={16} />
        </button>
        <button
          onClick={() => {
            setZoomMenu((open) => !open);
            setMenu(false);
            setToolsMenu(false);
          }}
          data-menu-toggle="zoom"
          data-tooltip="Zoom"
          aria-label="Zoom"
          aria-haspopup="menu"
          aria-expanded={zoomMenu}
          className="engine-chrome-icon"
          style={{ ...iconButton, minWidth: 48 }}
        >
          {Math.round(camera.z * 100)}%
        </button>
        <button
          onClick={() => zoomTo("in")}
          data-tooltip="Zoom in"
          aria-label="Zoom in"
          className="engine-chrome-icon"
          style={iconButton}
        >
          <ToolIcon id="plus" size={16} />
        </button>
      </div>
      {zoomMenu && (
        <div
          data-engine-zoom-menu
          data-dark={dark}
          role="menu"
          aria-label="Zoom"
          onPointerDown={(event) => event.stopPropagation()}
          style={{
            ...chromeBar({ padding: "4px" }),
            left: 12,
            top: undefined,
            // Above the zoom pill, like the reference: the menu covers the
            // minimap only while it is open.
            bottom: 64,
            flexDirection: "column",
            alignItems: "stretch",
            gap: 0,
            minWidth: 220,
            borderRadius: 11,
            boxShadow: "0 8px 24px rgba(15,23,31,0.16)",
          }}
        >
          <MenuItem label="Zoom in" shortcut="Ctrl + =" onClick={() => zoomTo("in")} />
          <MenuItem label="Zoom out" shortcut="Ctrl + -" onClick={() => zoomTo("out")} />
          <MenuItem label="Zoom to 100%" shortcut="Shift + 0" onClick={() => zoomTo("actual")} />
          <MenuSeparator dark={dark} />
          <MenuItem label="Zoom to fit" shortcut="Shift + 1" onClick={() => zoomTo("fit")} />
          <MenuItem
            label="Zoom to selection"
            shortcut="Shift + 2"
            disabled={!selection.length}
            onClick={() => zoomTo("fit-selection")}
          />
        </div>
      )}
      {menu && (
        <div
          data-engine-menu
          data-dark={dark}
          onPointerDown={(event) => event.stopPropagation()}
          style={{
            ...chromeBar({ padding: "4px" }),
            top: 52,
            left: 12,
            display: "flex",
            flexDirection: "column",
            alignItems: "stretch",
            gap: 0,
            minWidth: 220,
            borderRadius: 11,
            boxShadow: "0 8px 24px rgba(15,23,31,0.16)",
          }}
        >
          <MenuItem label="New page" onClick={newPage} />
          <MenuItem label="Export JSON" onClick={exportJson} />
          <MenuSeparator dark={dark} />
          <MenuGroup label="Preferences" />
          <MenuItem
            label="Tool lock"
            shortcut="Shift + L"
            checked={locked}
            onClick={() => {
              editor.isToolLocked.set(!locked);
              setMenu(false);
            }}
          />
          <MenuItem
            label="Minimap"
            checked={showMinimap}
            onClick={() => {
              toggleMinimap();
              setMenu(false);
            }}
          />
          <MenuSeparator dark={dark} />
          <MenuGroup label="Theme" />
          <MenuItem label="Light" checked={scheme === "light"} onClick={() => setTheme("light")} />
          <MenuItem label="Dark" checked={scheme === "dark"} onClick={() => setTheme("dark")} />
          <MenuItem
            label="System"
            checked={scheme === "system"}
            onClick={() => setTheme("system")}
          />
          <MenuSeparator dark={dark} />
          <MenuItem
            label="Keyboard shortcuts"
            onClick={() => {
              setHelp(true);
              setMenu(false);
            }}
          />
        </div>
      )}
      {help && (
        <div
          data-engine-help
          data-dark={dark}
          onPointerDown={(event) => event.stopPropagation()}
          style={{
            position: "absolute",
            inset: 0,
            background: "rgba(15,23,31,0.25)",
            display: "grid",
            placeItems: "center",
            zIndex: 20,
          }}
          onClick={() => setHelp(false)}
        >
          <div
            onClick={(event) => event.stopPropagation()}
            style={{
              ...chromeBar({}),
              position: "relative",
              display: "grid",
              gap: 8,
              width: 330,
              padding: 18,
            }}
          >
            <strong style={{ font: "600 15px IBM Plex Sans, sans-serif" }}>
              Keyboard shortcuts
            </strong>
            {[
              ["V / H", "Select / hand"],
              ["A / T / N / I", "Arrow / text / note / image"],
              ["L / G / F", "Line / highlight / frame"],
              ["R / O", "Rectangle / ellipse"],
              ["E / K", "Eraser / laser"],
              ["Shift+L", "Toggle tool lock"],
              ["Space", "Hold to pan"],
              ["Right/middle drag", "Pan"],
              ["Ctrl+Z / Ctrl+Shift+Z", "Undo / redo"],
              ["Ctrl+C / Ctrl+V / Ctrl+D", "Copy / paste / duplicate"],
              ["Ctrl+M", "Mark selection"],
              ["Ctrl + = / -", "Zoom in / out"],
              ["Shift + 0", "Zoom to 100%"],
              ["Shift + 1 / 2", "Zoom to fit / selection"],
            ].map(([keys, label]) => (
              <div
                key={keys}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 20,
                  font: "13px IBM Plex Sans, sans-serif",
                }}
              >
                <span>{label}</span>
                <code>{keys}</code>
              </div>
            ))}
            <button onClick={() => setHelp(false)} style={{ ...pill, justifySelf: "end" }}>
              Close
            </button>
          </div>
        </div>
      )}
      {toast && (
        <div
          data-engine-toast
          data-dark={dark}
          onPointerDown={(event) => event.stopPropagation()}
          style={{
            position: "absolute",
            bottom: 64,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 9,
            ...pill,
            cursor: "default",
          }}
        >
          {toast}
        </div>
      )}
      <input
        ref={fileInput}
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp"
        style={{ display: "none" }}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) window.dispatchEvent(new CustomEvent("duet-add-image", { detail: file }));
          event.currentTarget.value = "";
        }}
      />
    </>
  );
}

function MenuItem({
  label,
  shortcut,
  checked,
  disabled,
  onClick,
}: {
  label: string;
  shortcut?: string;
  checked?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="engine-menu-item"
      role={checked === undefined ? "menuitem" : "menuitemcheckbox"}
      aria-checked={checked}
      aria-disabled={disabled}
      style={{
        ...menuButton,
        opacity: disabled ? 0.45 : 1,
        cursor: disabled ? "default" : "pointer",
      }}
    >
      <span style={{ width: 16, display: "grid", placeItems: "center" }}>
        {checked && <ToolIcon id="check" size={14} />}
      </span>
      <span style={{ flex: 1 }}>{label}</span>
      {shortcut && <span style={{ opacity: 0.55, fontSize: 12 }}>{shortcut}</span>}
    </button>
  );
}

function MenuGroup({ label }: { label: string }) {
  return (
    <div
      style={{
        padding: "6px 10px 2px 34px",
        font: "600 11px IBM Plex Sans, sans-serif",
        color: "#868e96",
        textTransform: "uppercase",
        letterSpacing: "0.04em",
      }}
    >
      {label}
    </div>
  );
}

function MenuSeparator({ dark }: { dark: boolean }) {
  return (
    <div
      aria-hidden
      style={{ height: 1, margin: "4px 6px", background: dark ? "#343a40" : "#e9ecef" }}
    />
  );
}

function chromeBar({
  left,
  top,
  padding = "4px 6px",
}: {
  left?: number;
  top?: number;
  padding?: string;
}) {
  return {
    position: "absolute" as const,
    left,
    top,
    display: "flex" as const,
    alignItems: "center" as const,
    gap: 2,
    padding,
    background: "#ffffff",
    border: "1px solid #e5e7eb",
    borderRadius: 9,
    boxShadow: "0 2px 8px rgba(15,23,31,0.08)",
    font: "12px IBM Plex Sans, sans-serif",
    zIndex: 7,
  };
}
const iconButton = {
  border: "none",
  background: "transparent",
  cursor: "pointer",
  height: 32,
  minWidth: 32,
  padding: "0 7px",
  borderRadius: 6,
  display: "grid",
  placeItems: "center",
  font: "13px IBM Plex Sans, sans-serif",
  color: "#495057",
};
const toolButton = {
  width: 44,
  height: 38,
  border: "none",
  borderRadius: 8,
  display: "grid",
  placeItems: "center",
  cursor: "pointer",
};
const pill = {
  padding: "6px 10px",
  background: "#ffffff",
  border: "1px solid #e5e7eb",
  borderRadius: 9,
  boxShadow: "0 2px 8px rgba(15,23,31,0.08)",
  font: "12px IBM Plex Sans, sans-serif",
  cursor: "pointer",
};
const menuButton = {
  border: "none",
  background: "transparent",
  textAlign: "left" as const,
  padding: "0 10px 0 8px",
  height: 34,
  borderRadius: 7,
  cursor: "pointer",
  font: "13px IBM Plex Sans, sans-serif",
  display: "flex",
  alignItems: "center",
  gap: 10,
};
