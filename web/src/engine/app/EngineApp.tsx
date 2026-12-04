import { useCallback, useEffect, useRef, useState } from "react";
import { useValue } from "@tldraw/state-react";
import type { TLPageId, TLRecord } from "@tldraw/tlschema";
import { CanvasEditor } from "../editor.ts";
import { visiblePageBounds } from "../model/camera.ts";
import { createCanvasStore } from "../model/store.ts";
import { SyncClient } from "../sync/client.ts";
import { InteractiveCanvas } from "../interaction/InteractiveCanvas.tsx";
import { ChatPanel } from "../../chat/ChatPanel.tsx";
import { setDarkMode } from "../../chat/theme.ts";

// The only direct useEffect is this reusable mount hook.
function useMountEffect(effect: () => void | (() => void)) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(effect, []);
}

function useViewportSize() {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const ref = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const measure = () => setSize({ width: node.clientWidth, height: node.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return { ref, ...size };
}

export function EngineApp() {
  const [editor] = useState(() => {
    const store = createCanvasStore();
    return new CanvasEditor(store);
  });
  const viewport = useViewportSize();
  const canvasSize = useRef({ width: viewport.width, height: viewport.height });
  canvasSize.current = { width: viewport.width, height: viewport.height };
  const contextScheduled = useRef(false);
  const pushContext = useCallback(() => {
    if (contextScheduled.current) return;
    contextScheduled.current = true;
    queueMicrotask(() => {
      contextScheduled.current = false;
      const { width, height } = canvasSize.current;
      if (width <= 0 || height <= 0) return;
      const camera = editor.camera.get();
      fetch("/api/context", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          selectedShapeIds: editor.selection.selectedIds.get(),
          currentPageId: editor.currentPageId.get(),
          viewport: visiblePageBounds(camera, { w: width, h: height }),
        }),
      }).catch(() => {});
    });
  }, [editor]);

  useMountEffect(() => {
    type Saved = {
      pageId?: string;
      camera?: { x: number; y: number; z: number };
      colorScheme?: "light" | "dark" | "system";
    };
    const saved: Saved = (() => {
      try {
        return JSON.parse(localStorage.getItem("duet-canvas:engine-state") ?? "{}") as Saved;
      } catch {
        return {};
      }
    })();
    if (saved.colorScheme) {
      editor.colorScheme.set(saved.colorScheme);
      setDarkMode(
        saved.colorScheme === "dark" ||
          (saved.colorScheme === "system" && matchMedia("(prefers-color-scheme: dark)").matches),
      );
    }
    let restored = false;
    const saveState = () => {
      localStorage.setItem(
        "duet-canvas:engine-state",
        JSON.stringify({
          pageId: editor.currentPageId.get(),
          camera: editor.camera.get(),
          colorScheme: editor.colorScheme.get(),
        }),
      );
      pushContext();
    };
    window.addEventListener("beforeunload", saveState);
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; theme?: "light" | "dark" | "system" } | null;
      if (data?.type === "duet-theme" && data.theme) {
        editor.colorScheme.set(data.theme);
        setDarkMode(
          data.theme === "dark" ||
            (data.theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches),
        );
      }
    };
    window.addEventListener("message", onMessage);
    const protocol = location.protocol === "https:" ? "wss" : "ws";
    const sessionId = localStorage.getItem("duet-canvas:engine-session") ?? crypto.randomUUID();
    localStorage.setItem("duet-canvas:engine-session", sessionId);
    const client = new SyncClient({
      url: `${protocol}://${location.host}/connect?sessionId=${sessionId}`,
      store: editor.store,
    });
    const stop = editor.store.listen(
      () => {
        const pages = editor.store
          .allRecords()
          .filter(
            (record): record is TLRecord & { typeName: "page" } => record.typeName === "page",
          );
        if (!pages.some((page) => page.id === editor.currentPageId.get()) && pages[0]) {
          editor.currentPageId.set(pages[0].id as TLPageId);
        }
        if (!restored && pages.length > 0) {
          restored = true;
          if (saved.pageId && pages.some((page) => page.id === saved.pageId))
            editor.currentPageId.set(saved.pageId as TLPageId);
          if (saved.camera) editor.camera.set(saved.camera);
        }
        pushContext();
      },
      { scope: "document" },
    );
    return () => {
      stop();
      window.removeEventListener("beforeunload", saveState);
      window.removeEventListener("message", onMessage);
      client.close();
      editor.store.dispose();
    };
  });

  useEffect(() => {
    pushContext();
  }, [pushContext, viewport.width, viewport.height]);

  return (
    <div style={{ position: "fixed", inset: 0, display: "flex", overflow: "hidden" }}>
      <div ref={viewport.ref} style={{ flex: 1, minWidth: 0, position: "relative" }}>
        <InteractiveCanvas editor={editor} width={viewport.width} height={viewport.height} />
      </div>
      <ChatPanel />
    </div>
  );
}
