import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import type { SerializedSchema } from "@tldraw/store";
import type { TLRecord } from "@tldraw/tlschema";
import type { RawData, WebSocket } from "ws";
import { DATA_DIR } from "./config.ts";
import { schema } from "./mediaCard.ts";
import { SQLiteSyncStorage } from "./storage/storage.ts";

export const ROOM_PROTOCOL = 1;

export type ServerMessage =
  | {
      type: "snapshot";
      protocol: number;
      clock: number;
      schema: SerializedSchema;
      records: TLRecord[];
    }
  | { type: "update"; clock: number; puts: TLRecord[]; deletes: string[]; wipeAll: boolean }
  | { type: "error"; message: string };

export type ClientMessage = { type: "push"; puts: TLRecord[]; deletes: string[] };

interface Session {
  id: string;
  socket: WebSocket;
}

interface CanvasRoomOptions {
  storage: SQLiteSyncStorage<TLRecord>;
  closeStorage?: () => void;
}

// One canvas, owned by the server. The room is transport-agnostic beyond the
// WebSocket send/close surface so tests can drive it directly.
export class CanvasRoom {
  readonly storage: SQLiteSyncStorage<TLRecord>;
  private readonly sessions = new Map<string, Session>();
  private readonly closeStorage?: () => void;
  private readonly unsubscribe: () => void;
  private lastBroadcastClock: number;

  constructor({ storage, closeStorage }: CanvasRoomOptions) {
    this.storage = storage;
    this.closeStorage = closeStorage;
    storage.transaction((txn) => {
      schema.migrateStorage(txn);
    });
    this.lastBroadcastClock = storage.getClock();
    this.unsubscribe = storage.onChange(({ id }) => this.flush(id));
  }

  getNumActiveSessions(): number {
    return this.sessions.size;
  }

  connect(sessionId: string, socket: WebSocket) {
    const old = this.sessions.get(sessionId);
    if (old && old.socket !== socket) {
      old.socket.close(4001, "session replaced");
      this.sessions.delete(sessionId);
    }

    const snapshot = this.storage.getSnapshot();
    const session: Session = { id: sessionId, socket };
    this.sessions.set(sessionId, session);
    this.lastBroadcastClock = Math.max(this.lastBroadcastClock, snapshot.documentClock);
    this.send(session, {
      type: "snapshot",
      protocol: ROOM_PROTOCOL,
      clock: snapshot.documentClock,
      schema: snapshot.schema,
      records: snapshot.documents.map((document) => document.state),
    });

    socket.on("message", (data: RawData) => this.handleMessage(session, data));
    socket.on("close", () => {
      if (this.sessions.get(sessionId) === session) this.sessions.delete(sessionId);
    });
    socket.on("error", () => {
      if (this.sessions.get(sessionId) === session) this.sessions.delete(sessionId);
    });
  }

  private handleMessage(session: Session, data: RawData) {
    let message: unknown;
    try {
      message = JSON.parse(data.toString());
    } catch {
      this.send(session, { type: "error", message: "Invalid JSON" });
      return;
    }
    if (!isPush(message)) {
      this.send(session, { type: "error", message: "Expected a push message" });
      return;
    }
    try {
      const types = schema.types as unknown as Record<
        string,
        { validate(record: unknown): unknown }
      >;
      for (const record of message.puts) {
        const validator = types[record.typeName];
        if (!validator) throw new Error(`Unknown record type: ${record.typeName}`);
        validator.validate(record);
      }
      this.storage.transaction(
        (txn) => {
          for (const record of message.puts) txn.set(record.id, record);
          for (const id of message.deletes) txn.delete(id);
        },
        { id: session.id },
      );
    } catch (error) {
      this.send(session, {
        type: "error",
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private flush(originId?: string) {
    const clock = this.storage.getClock();
    if (clock === this.lastBroadcastClock) return;
    if (this.sessions.size === 0) {
      this.lastBroadcastClock = clock;
      return;
    }
    const { result } = this.storage.transaction((txn) =>
      txn.getChangesSince(this.lastBroadcastClock),
    );
    if (!result) {
      this.lastBroadcastClock = clock;
      return;
    }
    const changes = result;
    const puts = Object.values(changes.diff.puts).map((value) =>
      Array.isArray(value) ? value[1] : value,
    );
    const message: ServerMessage = {
      type: "update",
      clock,
      puts,
      deletes: changes.diff.deletes,
      wipeAll: changes.wipeAll,
    };
    this.lastBroadcastClock = clock;
    for (const session of this.sessions.values()) {
      // The sender already has this state locally. Echoing intermediate
      // pointer-move writes back to it makes a drag visibly jump backwards.
      if (originId && session.id === originId) continue;
      this.send(session, message);
    }
  }

  private send(session: Session, message: ServerMessage) {
    try {
      session.socket.send(JSON.stringify(message));
    } catch {
      session.socket.close(1011, "send failed");
      if (this.sessions.get(session.id) === session) this.sessions.delete(session.id);
    }
  }

  close() {
    this.unsubscribe();
    for (const session of this.sessions.values()) session.socket.close(1001, "room closed");
    this.sessions.clear();
    this.closeStorage?.();
  }
}

function isPush(value: unknown): value is ClientMessage {
  if (!value || typeof value !== "object") return false;
  const candidate = value as { type?: unknown; puts?: unknown; deletes?: unknown };
  return (
    candidate.type === "push" &&
    Array.isArray(candidate.puts) &&
    candidate.puts.every(
      (record) =>
        record &&
        typeof record === "object" &&
        typeof (record as TLRecord).id === "string" &&
        typeof (record as TLRecord).typeName === "string",
    ) &&
    Array.isArray(candidate.deletes) &&
    candidate.deletes.every((id) => typeof id === "string")
  );
}

const db = new DatabaseSync(join(DATA_DIR, "canvas.db"));
const storage = new SQLiteSyncStorage<TLRecord>(db);

export const room = new CanvasRoom({ storage, closeStorage: () => db.close() });

export function closeRoom() {
  room.close();
}
