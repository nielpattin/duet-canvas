import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { test } from "node:test";
import { DocumentRecordType, PageRecordType, TLDOCUMENT_ID, type TLPageId } from "@tldraw/tlschema";
import type { IndexKey } from "@tldraw/utils";
import {
  SyncClient,
  type SyncServerMessage,
  type SyncTransport,
} from "../../src/engine/sync/client.ts";
import { canvasSchema } from "../../src/engine/model/schema.ts";
import { createCanvasStore } from "../../src/engine/model/store.ts";

// The MIT store schedules listener effects on the next animation frame.
let nextFrame = 0;
const frames = new Map<number, NodeJS.Immediate>();
globalThis.requestAnimationFrame = (callback) => {
  const id = ++nextFrame;
  frames.set(
    id,
    setImmediate(() => {
      frames.delete(id);
      callback(performance.now());
    }),
  );
  return id;
};
globalThis.cancelAnimationFrame = (id) => {
  const handle = frames.get(id);
  if (handle) {
    clearImmediate(handle);
    frames.delete(id);
  }
};

const page = (id: string, name: string) =>
  PageRecordType.create({ id: id as TLPageId, name, index: "a2" as IndexKey });

const snapshot = (records: ReturnType<typeof page>[], clock = 1): SyncServerMessage => ({
  type: "snapshot",
  protocol: 1,
  clock,
  schema: canvasSchema.serialize(),
  records: [DocumentRecordType.create({ id: TLDOCUMENT_ID }), ...records],
});

const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

// Ticks on the timer phase: the client reconnects from setTimeout, which Node clamps to ~1ms,
// so a setImmediate budget of 100 can expire in well under a millisecond and never see it fire.
const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

async function waitFor(check: () => boolean, attempts = 100) {
  for (let i = 0; i < attempts; i++) {
    if (check()) return;
    await tick();
  }
  throw new Error("Timed out waiting for the sync client");
}

class FakeTransport implements SyncTransport {
  readonly sent: string[] = [];
  closed = false;
  private openHandlers = new Set<() => void>();
  private messageHandlers = new Set<(data: string) => void>();
  private closeHandlers = new Set<() => void>();
  private errorHandlers = new Set<(error: Error) => void>();

  send(data: string) {
    this.sent.push(data);
  }
  close() {
    this.closed = true;
    for (const handler of this.closeHandlers) handler();
  }
  onOpen(handler: () => void) {
    this.openHandlers.add(handler);
    return () => this.openHandlers.delete(handler);
  }
  onMessage(handler: (data: string) => void) {
    this.messageHandlers.add(handler);
    return () => this.messageHandlers.delete(handler);
  }
  onClose(handler: () => void) {
    this.closeHandlers.add(handler);
    return () => this.closeHandlers.delete(handler);
  }
  onError(handler: (error: Error) => void) {
    this.errorHandlers.add(handler);
    return () => this.errorHandlers.delete(handler);
  }
  serverMessage(message: SyncServerMessage) {
    for (const handler of this.messageHandlers) handler(JSON.stringify(message));
  }
  serverClose() {
    for (const handler of this.closeHandlers) handler();
  }
}

test("snapshot fills the store and local changes are pushed", async () => {
  const store = createCanvasStore();
  const transport = new FakeTransport();
  const client = new SyncClient({ url: "ws://test", store, transport: () => transport });
  try {
    const first = page("page:first", "First");
    transport.serverMessage(snapshot([first], 5));
    assert.equal(store.get(first.id)?.id, first.id);
    assert.equal(client.clock.get(), 5);
    assert.equal(client.status.get(), "online");

    const second = page("page:second", "Second");
    store.put([second]);
    await waitFor(() => transport.sent.length > 0);
    assert.equal(transport.sent.length, 1);
    assert.deepEqual(JSON.parse(transport.sent[0]!), {
      type: "push",
      puts: [second],
      deletes: [],
    });

    const third = page("page:third", "Third");
    transport.serverMessage({
      type: "update",
      clock: 6,
      puts: [third],
      deletes: [second.id],
      wipeAll: false,
    });
    assert.equal(store.get(third.id)?.id, third.id);
    assert.equal(store.get(second.id), undefined);
    assert.equal(client.clock.get(), 6);
  } finally {
    client.close();
  }
  assert.equal(transport.closed, true);
});

test("a local change made before the snapshot is kept and sent", async () => {
  const store = createCanvasStore();
  const transport = new FakeTransport();
  const client = new SyncClient({ url: "ws://test", store, transport: () => transport });
  try {
    const early = page("page:early", "Early");
    const localFlushed = new Promise<void>((resolve) => {
      const off = store.listen(
        () => {
          off();
          resolve();
        },
        { source: "user", scope: "document" },
      );
    });
    store.put([early]);
    await localFlushed;
    assert.equal(transport.sent.length, 0);

    const first = page("page:first", "First");
    transport.serverMessage(snapshot([first], 2));
    await flush();
    assert.equal(store.get(early.id)?.id, early.id);
    assert.equal(JSON.parse(transport.sent[0]!).puts[0].id, early.id);
  } finally {
    client.close();
  }
});

test("a closed socket reconnects and re-snapshots", async () => {
  const store = createCanvasStore();
  const transports: FakeTransport[] = [];
  const client = new SyncClient({
    url: "ws://test",
    store,
    transport: () => {
      const transport = new FakeTransport();
      transports.push(transport);
      return transport;
    },
    reconnectDelay: 0,
  });
  try {
    transports[0]!.serverClose();
    assert.equal(client.status.get(), "offline");
    await waitFor(() => transports.length === 2);
    const first = page("page:resnapshot", "Resnapshot");
    transports[1]!.serverMessage(snapshot([first], 3));
    assert.equal(client.status.get(), "online");
    assert.equal(store.get(first.id)?.id, first.id);
  } finally {
    client.close();
  }
});
