import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import type { AddressInfo } from "node:net";
import { PageRecordType, type TLPageId } from "@tldraw/tlschema";
import type { IndexKey } from "@tldraw/utils";
import { WebSocket, WebSocketServer } from "ws";
import { CanvasRoom, type ServerMessage } from "./room.ts";
import { SQLiteSyncStorage } from "./storage/storage.ts";

const page = (id: string, name: string) =>
  PageRecordType.create({ id: id as TLPageId, name, index: "a2" as IndexKey });

async function waitFor(check: () => boolean, timeout = 2000) {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > timeout) throw new Error("Timed out waiting for a room message");
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

async function openClient(port: number, sessionId: string) {
  const socket = new WebSocket(`ws://127.0.0.1:${port}/connect?sessionId=${sessionId}`);
  const messages: ServerMessage[] = [];
  socket.on("message", (data) => messages.push(JSON.parse(data.toString()) as ServerMessage));
  await new Promise<void>((resolve, reject) => {
    socket.once("open", () => resolve());
    socket.once("error", reject);
  });
  await waitFor(() => messages.some((message) => message.type === "snapshot"));
  return { socket, messages };
}

test("room snapshots, broadcasts, deletes and survives a disconnect", async () => {
  const db = new DatabaseSync(":memory:");
  const storage = new SQLiteSyncStorage(db);
  const room = new CanvasRoom({ storage, closeStorage: () => db.close() });
  const wss = new WebSocketServer({ port: 0 });
  await new Promise((resolve) => wss.once("listening", resolve));
  const port = (wss.address() as AddressInfo).port;
  wss.on("connection", (socket, request) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    room.connect(url.searchParams.get("sessionId") ?? "unknown", socket);
  });

  const a = await openClient(port, "a");
  const b = await openClient(port, "b");
  try {
    assert.equal(room.getNumActiveSessions(), 2);
    const added = page("page:room-added", "Room added");
    a.socket.send(JSON.stringify({ type: "push", puts: [added], deletes: [] }));
    await waitFor(() =>
      b.messages.some((m) => m.type === "update" && m.puts.some((r) => r.id === added.id)),
    );
    assert.ok(
      !a.messages.some((m) => m.type === "update" && m.puts.some((r) => r.id === added.id)),
      "the sender should not receive its own update",
    );
    assert.equal(storage.transaction((txn) => txn.get(added.id)).result?.id, added.id);

    const external = page("page:room-external", "Room external");
    storage.transaction((txn) => txn.set(external.id, external));
    await waitFor(() =>
      b.messages.some((m) => m.type === "update" && m.puts.some((r) => r.id === external.id)),
    );

    b.socket.send(JSON.stringify({ type: "push", puts: [], deletes: [added.id] }));
    await waitFor(() =>
      a.messages.some((m) => m.type === "update" && m.deletes.includes(added.id)),
    );
    assert.ok(
      !b.messages.some((m) => m.type === "update" && m.deletes.includes(added.id)),
      "the sender should not receive its own delete",
    );
    assert.equal(storage.transaction((txn) => txn.get(added.id)).result, undefined);

    b.socket.send("{not json");
    await waitFor(() => b.messages.some((m) => m.type === "error"));

    b.socket.close();
    await waitFor(() => room.getNumActiveSessions() === 1);
    const afterClose = page("page:room-after-close", "After close");
    a.socket.send(JSON.stringify({ type: "push", puts: [afterClose], deletes: [] }));
    await waitFor(
      () => storage.transaction((txn) => txn.get(afterClose.id)).result?.id === afterClose.id,
    );
    assert.ok(
      !a.messages.some((m) => m.type === "update" && m.puts.some((r) => r.id === afterClose.id)),
      "a lone sender should not receive an echo either",
    );
    assert.equal(storage.transaction((txn) => txn.get(afterClose.id)).result?.id, afterClose.id);
  } finally {
    a.socket.close();
    b.socket.close();
    await new Promise<void>((resolve) => wss.close(() => resolve()));
    room.close();
  }
});
