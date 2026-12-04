import { DatabaseSync, type StatementSync } from "node:sqlite";
import type { SerializedSchema } from "@tldraw/store";
import {
  createTLSchema,
  DocumentRecordType,
  PageRecordType,
  TLDOCUMENT_ID,
  type TLPageId,
  type TLRecord,
} from "@tldraw/tlschema";
import type { IndexKey } from "@tldraw/utils";

// The on-disk format is shared with the tldraw sync server:
// documents/objects(id, state BLOB, lastChangedClock), tombstones(id, clock),
// metadata(migrationVersion, documentClock, tombstoneHistoryStartsAtClock, schema).
// Records are UTF-8 JSON; the clock is monotonic per write transaction.

export interface ForwardDiff<R> {
  puts: Record<string, R | [before: R, after: R]>;
  deletes: string[];
}

export interface ChangesSince<R> {
  diff: ForwardDiff<R>;
  wipeAll: boolean;
}

export interface TransactionResult<T, R> {
  documentClock: number;
  didChange: boolean;
  result: T;
  changes?: ForwardDiff<R>;
}

export interface SnapshotDocument<R> {
  state: R;
  lastChangedClock: number;
}

export interface Snapshot<R> {
  documentClock: number;
  tombstoneHistoryStartsAtClock: number;
  documents: SnapshotDocument<R>[];
  tombstones?: Record<string, number>;
  schema: SerializedSchema;
}

export interface StorageTransaction<R> {
  get(id: string): R | undefined;
  set(id: string, record: R): void;
  delete(id: string): void;
  keys(): Iterable<string>;
  values(): Iterable<R>;
  entries(): Iterable<[string, R]>;
  getSchema(): SerializedSchema;
  setSchema(schema: SerializedSchema): void;
  getClock(): number;
  getChangesSince(sinceClock: number): ChangesSince<R> | undefined;
}

export interface SyncStorage<R> {
  transaction<T>(
    callback: (txn: StorageTransaction<R>) => T,
    options?: { id?: string; emitChanges?: "always" | "when-different" },
  ): TransactionResult<T, R>;
  getClock(): number;
  onChange(callback: (args: { id?: string; documentClock: number }) => unknown): () => void;
  getSnapshot(): Snapshot<R>;
  getObjectsSnapshot(): SnapshotDocument<R>[];
  getObjectsByIds(ids: Iterable<string>): SnapshotDocument<R>[];
}

type RecordRow = { id: string; state: Uint8Array | string; lastChangedClock?: number };

interface StorageStatements {
  getDocument: StatementSync;
  getObject: StatementSync;
  insertDocument: StatementSync;
  deleteDocument: StatementSync;
  deleteObject: StatementSync;
  allDocuments: StatementSync;
  allObjects: StatementSync;
  changedDocuments: StatementSync;
  changedObjects: StatementSync;
  deleteTombstone: StatementSync;
  insertTombstone: StatementSync;
  deletedSince: StatementSync;
  allTombstones: StatementSync;
  countDocuments: StatementSync;
  countObjects: StatementSync;
  countTombstones: StatementSync;
  getClock: StatementSync;
  setDocumentClock: StatementSync;
  getTombstoneHistory: StatementSync;
  setTombstoneHistory: StatementSync;
  incrementClock: StatementSync;
  getSchema: StatementSync;
  setSchema: StatementSync;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const encode = (record: unknown) => encoder.encode(JSON.stringify(record));
const decode = <R>(state: Uint8Array | string): R =>
  JSON.parse(typeof state === "string" ? state : decoder.decode(state));

function defaultSnapshot(): Snapshot<TLRecord> {
  return {
    documentClock: 0,
    tombstoneHistoryStartsAtClock: 0,
    schema: createTLSchema().serialize(),
    documents: [
      { state: DocumentRecordType.create({ id: TLDOCUMENT_ID }) as TLRecord, lastChangedClock: 0 },
      {
        state: PageRecordType.create({
          id: "page:page" as TLPageId,
          name: "Page 1",
          index: "a1" as IndexKey,
        }) as TLRecord,
        lastChangedClock: 0,
      },
    ],
  };
}

const CREATE_TABLES = `
CREATE TABLE IF NOT EXISTS documents (
	id TEXT PRIMARY KEY,
	state BLOB NOT NULL,
	lastChangedClock INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_documents_lastChangedClock ON documents(lastChangedClock);
CREATE TABLE IF NOT EXISTS objects (
	id TEXT PRIMARY KEY,
	state BLOB NOT NULL,
	lastChangedClock INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_objects_lastChangedClock ON objects(lastChangedClock);
CREATE TABLE IF NOT EXISTS tombstones (
	id TEXT PRIMARY KEY,
	clock INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tombstones_clock ON tombstones(clock);
CREATE TABLE IF NOT EXISTS metadata (
	migrationVersion INTEGER NOT NULL,
	documentClock INTEGER NOT NULL,
	tombstoneHistoryStartsAtClock INTEGER NOT NULL,
	schema TEXT NOT NULL
);
`;

// The reference storage's default page. Keeping it means a fresh data dir is
// usable by the MCP server before any browser has opened the canvas.
class StorageTransactionImpl<R extends { id: string }> implements StorageTransaction<R> {
  private readonly storage: SQLiteSyncStorage<R>;
  private clock: number;
  private incremented = false;
  private closed = false;

  constructor(storage: SQLiteSyncStorage<R>, clock: number) {
    this.storage = storage;
    this.clock = clock;
  }

  close() {
    this.closed = true;
  }

  private assertOpen() {
    if (this.closed) throw new Error("Storage transaction has ended");
  }

  private advanceClock(): number {
    if (!this.incremented) {
      this.incremented = true;
      this.storage.stmts.incrementClock.run();
      this.clock = this.storage.getClock();
    }
    return this.clock;
  }

  getClock(): number {
    this.assertOpen();
    return this.clock;
  }

  get(id: string): R | undefined {
    this.assertOpen();
    const row = (this.storage.stmts.getDocument.all(id)[0] ??
      this.storage.stmts.getObject.all(id)[0]) as RecordRow | undefined;
    return row ? decode<R>(row.state) : undefined;
  }

  set(id: string, record: R): void {
    this.assertOpen();
    if (record.id !== id) throw new Error(`Record id mismatch: ${id} !== ${record.id}`);
    const clock = this.advanceClock();
    this.storage.stmts.deleteTombstone.run(id);
    this.storage.stmts.insertDocument.run(id, encode(record), clock);
  }

  delete(id: string): void {
    this.assertOpen();
    const exists =
      this.storage.stmts.getDocument.all(id).length > 0 ||
      this.storage.stmts.getObject.all(id).length > 0;
    if (!exists) return;
    const clock = this.advanceClock();
    this.storage.stmts.deleteDocument.run(id);
    this.storage.stmts.deleteObject.run(id);
    this.storage.stmts.insertTombstone.run(id, clock);
  }

  *entries(): IterableIterator<[string, R]> {
    this.assertOpen();
    for (const row of this.storage.stmts.allDocuments.all() as RecordRow[]) {
      this.assertOpen();
      yield [row.id, decode<R>(row.state)];
    }
    for (const row of this.storage.stmts.allObjects.all() as RecordRow[]) {
      this.assertOpen();
      yield [row.id, decode<R>(row.state)];
    }
  }

  *keys(): IterableIterator<string> {
    for (const [id] of this.entries()) yield id;
  }

  *values(): IterableIterator<R> {
    for (const [, record] of this.entries()) yield record;
  }

  getSchema(): SerializedSchema {
    return this.storage.getSchema();
  }

  setSchema(schema: SerializedSchema): void {
    this.storage.stmts.setSchema.run(JSON.stringify(schema));
  }

  getChangesSince(sinceClock: number): ChangesSince<R> | undefined {
    this.assertOpen();
    if (sinceClock === this.clock) return undefined;
    const from = sinceClock > this.clock ? -1 : sinceClock;
    const wipeAll = from < this.storage.tombstoneHistoryStartsAtClock();
    const diff: ForwardDiff<R> = { puts: {}, deletes: [] };
    if (wipeAll) {
      for (const row of [
        ...this.storage.stmts.allDocuments.all(),
        ...this.storage.stmts.allObjects.all(),
      ] as RecordRow[]) {
        const state = decode<R>(row.state);
        diff.puts[row.id] = state;
      }
    } else {
      const rows = [
        ...this.storage.stmts.changedDocuments.all(from),
        ...this.storage.stmts.changedObjects.all(from),
      ] as RecordRow[];
      for (const row of rows) {
        const state = decode<R>(row.state);
        diff.puts[row.id] = state;
      }
      for (const row of this.storage.stmts.deletedSince.all(from) as { id: string }[]) {
        diff.deletes.push(row.id);
      }
    }
    return { diff, wipeAll };
  }
}

export class SQLiteSyncStorage<R extends { id: string } = TLRecord> implements SyncStorage<R> {
  readonly stmts: StorageStatements;
  private readonly listeners = new Set<(args: { id?: string; documentClock: number }) => unknown>();

  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync, options: { snapshot?: Snapshot<R> } = {}) {
    this.db = db;
    db.exec(CREATE_TABLES);
    const meta = db.prepare("SELECT migrationVersion, schema FROM metadata LIMIT 1").all()[0] as
      | { migrationVersion: number; schema: string }
      | undefined;
    if (!meta) {
      db.prepare(
        "INSERT INTO metadata (migrationVersion, documentClock, tombstoneHistoryStartsAtClock, schema) VALUES (3, 0, 0, ?)",
      ).run("");
    } else {
      db.prepare("UPDATE metadata SET migrationVersion = 3").run();
    }

    this.stmts = prepareStatements(db);

    const schemaRow = this.stmts.getSchema.all()[0] as { schema: string } | undefined;
    const hasSchema = Boolean(schemaRow?.schema);
    const documentCount = this.stmts.countDocuments.all()[0] as { count: number } | undefined;
    const objectCount = this.stmts.countObjects.all()[0] as { count: number } | undefined;
    const tombstoneCount = this.stmts.countTombstones.all()[0] as { count: number } | undefined;
    const records =
      (documentCount?.count ?? 0) + (objectCount?.count ?? 0) + (tombstoneCount?.count ?? 0);

    if (!hasSchema) {
      if (records > 0) {
        throw new Error(
          "The canvas database has records but no stored schema. Refusing to initialize and overwrite it; back it up first.",
        );
      }
      this.initialize(options.snapshot ?? (defaultSnapshot() as unknown as Snapshot<R>));
    }

    const objects = (this.stmts.countObjects.all()[0] as { count: number }).count;
    if (objects > 0) {
      throw new Error(
        `The canvas database has ${objects} object-lane records. This build does not write that lane yet; back up the database and keep the tldraw server for it.`,
      );
    }
  }

  private initialize(snapshot: Snapshot<R>) {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      this.db.exec("DELETE FROM documents; DELETE FROM objects; DELETE FROM tombstones");
      for (const document of snapshot.documents) {
        this.stmts.insertDocument.run(
          document.state.id,
          encode(document.state),
          document.lastChangedClock,
        );
      }
      for (const [id, clock] of Object.entries(snapshot.tombstones ?? {})) {
        this.stmts.insertTombstone.run(id, clock);
      }
      this.stmts.setDocumentClock.run(snapshot.documentClock);
      this.stmts.setTombstoneHistory.run(snapshot.tombstoneHistoryStartsAtClock);
      this.stmts.setSchema.run(JSON.stringify(snapshot.schema));
      this.db.exec("COMMIT");
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  transaction<T>(
    callback: (txn: StorageTransaction<R>) => T,
    options: { id?: string; emitChanges?: "always" | "when-different" } = {},
  ): TransactionResult<T, R> {
    const clockBefore = this.getClock();
    this.db.exec("BEGIN IMMEDIATE");
    const txn = new StorageTransactionImpl(this, clockBefore);
    try {
      const result = callback(txn);
      if (
        result &&
        typeof result === "object" &&
        "then" in result &&
        typeof result.then === "function"
      ) {
        throw new Error("Storage transactions must be synchronous");
      }
      const changes =
        options.emitChanges === "always" ? txn.getChangesSince(clockBefore)?.diff : undefined;
      this.db.exec("COMMIT");
      const documentClock = this.getClock();
      const didChange = documentClock > clockBefore;
      if (didChange) this.notify({ id: options.id, documentClock });
      return { documentClock, didChange, result, changes };
    } catch (error) {
      try {
        this.db.exec("ROLLBACK");
      } catch {
        // The transaction may already have been rolled back by SQLite.
      }
      throw error;
    } finally {
      txn.close();
    }
  }

  getClock(): number {
    const row = this.stmts.getClock.all()[0] as { documentClock: number } | undefined;
    return row?.documentClock ?? 0;
  }

  tombstoneHistoryStartsAtClock(): number {
    const row = this.stmts.getTombstoneHistory.all()[0] as
      | { tombstoneHistoryStartsAtClock: number }
      | undefined;
    return row?.tombstoneHistoryStartsAtClock ?? 0;
  }

  getSchema(): SerializedSchema {
    const row = this.stmts.getSchema.all()[0] as { schema: string } | undefined;
    if (!row?.schema) throw new Error("Storage schema is missing");
    return JSON.parse(row.schema) as SerializedSchema;
  }

  onChange(callback: (args: { id?: string; documentClock: number }) => unknown): () => void {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  private notify(args: { id?: string; documentClock: number }) {
    for (const listener of this.listeners) {
      try {
        listener(args);
      } catch (error) {
        console.error("Canvas storage onChange listener failed", error);
      }
    }
  }

  getSnapshot(): Snapshot<R> {
    const documents = (this.stmts.allDocuments.all() as RecordRow[]).map((row) => ({
      state: decode<R>(row.state),
      lastChangedClock: row.lastChangedClock ?? 0,
    }));
    const tombstones = Object.fromEntries(
      (this.stmts.allTombstones.all() as { id: string; clock: number }[]).map((row) => [
        row.id,
        row.clock,
      ]),
    );
    return {
      documentClock: this.getClock(),
      tombstoneHistoryStartsAtClock: this.tombstoneHistoryStartsAtClock(),
      documents,
      tombstones,
      schema: this.getSchema(),
    };
  }

  getObjectsSnapshot(): SnapshotDocument<R>[] {
    return (this.stmts.allObjects.all() as RecordRow[]).map((row) => ({
      state: decode<R>(row.state),
      lastChangedClock: row.lastChangedClock ?? 0,
    }));
  }

  getObjectsByIds(ids: Iterable<string>): SnapshotDocument<R>[] {
    const out: SnapshotDocument<R>[] = [];
    const seen = new Set<string>();
    for (const id of ids) {
      if (seen.has(id)) continue;
      seen.add(id);
      const row = this.stmts.getObject.all(id)[0] as RecordRow | undefined;
      if (row)
        out.push({ state: decode<R>(row.state), lastChangedClock: row.lastChangedClock ?? 0 });
    }
    return out;
  }
}

function prepareStatements(db: DatabaseSync): StorageStatements {
  const stmt = (sql: string) => db.prepare(sql);
  return {
    getDocument: stmt("SELECT id, state, lastChangedClock FROM documents WHERE id = ?"),
    getObject: stmt("SELECT id, state, lastChangedClock FROM objects WHERE id = ?"),
    insertDocument: stmt(
      "INSERT OR REPLACE INTO documents (id, state, lastChangedClock) VALUES (?, ?, ?)",
    ),
    deleteDocument: stmt("DELETE FROM documents WHERE id = ?"),
    deleteObject: stmt("DELETE FROM objects WHERE id = ?"),
    allDocuments: stmt("SELECT id, state, lastChangedClock FROM documents"),
    allObjects: stmt("SELECT id, state, lastChangedClock FROM objects"),
    changedDocuments: stmt("SELECT id, state FROM documents WHERE lastChangedClock > ?"),
    changedObjects: stmt("SELECT id, state FROM objects WHERE lastChangedClock > ?"),
    deleteTombstone: stmt("DELETE FROM tombstones WHERE id = ?"),
    insertTombstone: stmt("INSERT OR REPLACE INTO tombstones (id, clock) VALUES (?, ?)"),
    deletedSince: stmt("SELECT id FROM tombstones WHERE clock > ?"),
    allTombstones: stmt("SELECT id, clock FROM tombstones ORDER BY clock ASC"),
    countDocuments: stmt("SELECT count(*) AS count FROM documents"),
    countObjects: stmt("SELECT count(*) AS count FROM objects"),
    countTombstones: stmt("SELECT count(*) AS count FROM tombstones"),
    getClock: stmt("SELECT documentClock FROM metadata LIMIT 1"),
    setDocumentClock: stmt("UPDATE metadata SET documentClock = ?"),
    getTombstoneHistory: stmt("SELECT tombstoneHistoryStartsAtClock FROM metadata LIMIT 1"),
    setTombstoneHistory: stmt("UPDATE metadata SET tombstoneHistoryStartsAtClock = ?"),
    incrementClock: stmt("UPDATE metadata SET documentClock = documentClock + 1"),
    getSchema: stmt("SELECT schema FROM metadata LIMIT 1"),
    setSchema: stmt("UPDATE metadata SET schema = ?"),
  };
}
