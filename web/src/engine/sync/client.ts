import { atom } from "@tldraw/state";
import type { RecordsDiff, SerializedSchema } from "@tldraw/store";
import type { TLRecord } from "@tldraw/tlschema";
import type { CanvasStore } from "../model/store.ts";

export type SyncStatus = "connecting" | "online" | "offline";

export type SyncTransport = {
  send(data: string): void;
  close(): void;
  onOpen(handler: () => void): () => void;
  onMessage(handler: (data: string) => void): () => void;
  onClose(handler: () => void): () => void;
  onError(handler: (error: Error) => void): () => void;
};

export type SyncTransportFactory = (url: string) => SyncTransport;

export type SyncServerMessage =
  | {
      type: "snapshot";
      protocol: number;
      clock: number;
      schema: SerializedSchema;
      records: TLRecord[];
    }
  | { type: "update"; clock: number; puts: TLRecord[]; deletes: string[]; wipeAll: boolean }
  | { type: "error"; message: string };

export type SyncClientOptions = {
  url: string;
  store: CanvasStore;
  transport?: SyncTransportFactory;
  reconnectDelay?: number;
};

// Applies server snapshots/diffs to the store and sends user diffs back.
// Server updates are merged as remote so they never enter local history or echo.
export class SyncClient {
  readonly status = atom<SyncStatus>("syncStatus", "connecting");
  readonly clock = atom<number>("syncClock", 0);

  private readonly options: {
    url: string;
    store: CanvasStore;
    transport: SyncTransportFactory;
    reconnectDelay: number;
  };
  private transport: SyncTransport | null = null;
  private off: Array<() => void> = [];
  private readonly stopStore: () => void;
  private ready = false;
  private disposed = false;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly queue: Array<{ puts: TLRecord[]; deletes: string[] }> = [];

  constructor(options: SyncClientOptions) {
    this.options = {
      url: options.url,
      store: options.store,
      transport: options.transport ?? webSocketTransport,
      reconnectDelay: options.reconnectDelay ?? 1200,
    };
    this.stopStore = options.store.listen((entry) => this.onLocalChange(entry.changes), {
      source: "user",
      scope: "document",
    });
    this.open();
  }

  close() {
    this.disposed = true;
    clearTimeout(this.retryTimer);
    this.stopStore();
    this.transport?.close();
    this.transport = null;
    this.status.set("offline");
  }

  private open() {
    if (this.disposed) return;
    this.status.set("connecting");
    const transport = this.options.transport(this.options.url);
    this.transport = transport;
    this.off = [
      transport.onOpen(() => {
        // The server sends a snapshot on open; stay connecting until it arrives.
      }),
      transport.onMessage((data) => this.onMessage(data)),
      transport.onClose(() => this.onClose()),
      transport.onError(() => this.onClose()),
    ];
  }

  private onClose() {
    if (this.disposed || !this.transport) return;
    this.ready = false;
    this.status.set("offline");
    for (const off of this.off) off();
    this.off = [];
    this.transport = null;
    clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => this.open(), this.options.reconnectDelay);
  }

  private onMessage(data: string) {
    let message: SyncServerMessage;
    try {
      message = JSON.parse(data) as SyncServerMessage;
    } catch {
      return;
    }
    if (message.type === "snapshot") {
      this.applySnapshot(message.records);
      this.clock.set(message.clock);
      this.ready = true;
      this.status.set("online");
      for (const queued of this.queue.splice(0)) {
        this.applyUpdate(queued.puts, queued.deletes);
        this.transport?.send(JSON.stringify({ type: "push", ...queued }));
      }
      return;
    }
    if (message.type === "update") {
      if (message.wipeAll) this.applySnapshot(message.puts);
      else this.applyUpdate(message.puts, message.deletes);
      this.clock.set(message.clock);
    }
  }

  private applySnapshot(records: TLRecord[]) {
    this.withRemote(() => {
      const sideEffects = this.options.store.sideEffects as unknown as {
        isEnabled(): boolean;
        setIsEnabled(enabled: boolean): void;
      };
      const enabled = sideEffects.isEnabled();
      sideEffects.setIsEnabled(false);
      try {
        this.options.store.clear();
        this.options.store.put(records);
      } finally {
        sideEffects.setIsEnabled(enabled);
      }
    });
  }

  private applyUpdate(puts: TLRecord[], deletes: string[]) {
    if (puts.length === 0 && deletes.length === 0) return;
    this.withRemote(() => {
      if (puts.length > 0) this.options.store.put(puts);
      if (deletes.length > 0) this.options.store.remove(deletes as TLRecord["id"][]);
    });
  }

  private withRemote(fn: () => void) {
    this.options.store.mergeRemoteChanges(fn);
  }

  private onLocalChange(changes: RecordsDiff<TLRecord>) {
    const puts = [
      ...Object.values(changes.added),
      ...Object.values(changes.updated).map(([, after]) => after),
    ];
    const deletes = Object.keys(changes.removed);
    if (puts.length === 0 && deletes.length === 0) return;
    if (this.ready) this.transport?.send(JSON.stringify({ type: "push", puts, deletes }));
    else this.queue.push({ puts, deletes });
  }
}

function webSocketTransport(url: string): SyncTransport {
  const socket = new WebSocket(url);
  return {
    send: (data) => socket.send(data),
    close: () => socket.close(),
    onOpen: (handler) => listen(socket, "open", handler),
    onMessage: (handler) => {
      const listener = (event: MessageEvent) => handler(String(event.data));
      socket.addEventListener("message", listener);
      return () => socket.removeEventListener("message", listener);
    },
    onClose: (handler) => listen(socket, "close", handler),
    onError: (handler) => listen(socket, "error", () => handler(new Error("WebSocket error"))),
  };
}

function listen(target: WebSocket, event: string, handler: (event: Event) => void): () => void {
  target.addEventListener(event, handler);
  return () => target.removeEventListener(event, handler);
}
