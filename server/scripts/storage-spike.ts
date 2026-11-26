// Phase 0 spike: the new storage must read the real canvas database, migrate
// its schema, write a record, and hand the file back to the reference storage.
// It works on a copy; the live database is never opened for write.
import assert from 'node:assert/strict'
import { copyFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { NodeSqliteWrapper, SQLiteSyncStorage as ReferenceStorage } from '@tldraw/sync-core'
import { PageRecordType, type TLRecord, type TLPageId } from '@tldraw/tlschema'
import type { IndexKey } from '@tldraw/utils'
import { schema } from '../src/mediaCard.ts'
import { SQLiteSyncStorage } from '../src/storage/storage.ts'

const source = process.argv[2] ?? join(process.env.APPDATA ?? '', 'duet-canvas', 'canvas.db')
if (!existsSync(source)) throw new Error(`No canvas database at ${source}`)

const dir = mkdtempSync(join(tmpdir(), 'canvas-storage-spike-'))
const database = join(dir, 'canvas.db')
copyFileSync(source, database)
for (const suffix of ['-wal', '-shm']) {
	if (existsSync(`${source}${suffix}`)) copyFileSync(`${source}${suffix}`, `${database}${suffix}`)
}

try {
	const firstDb = new DatabaseSync(database)
	const first = new SQLiteSyncStorage(firstDb)
	const before = first.getSnapshot()
	assert.equal(before.documents.length, 507, 'document count')
	assert.equal(Object.keys(before.tombstones ?? {}).length, 832, 'tombstone count')
	assert.equal(before.documentClock, 1114, 'document clock')
	assert.equal(first.getObjectsSnapshot().length, 0, 'object lane')
	console.log(`read ${before.documents.length} documents / ${Object.keys(before.tombstones ?? {}).length} tombstones`)

	const migrated = first.transaction((txn) => {
		schema.migrateStorage(txn)
		txn.setSchema(schema.serialize())
		return txn.getSchema()
	}).result
	assert.equal(migrated.schemaVersion, 2)
	assert.ok('sequences' in migrated)
	assert.ok(migrated.sequences['com.tldraw.shape.media-card'] !== undefined, 'media-card sequence')
	console.log('schema migrated to the current media-card schema')

	const page = PageRecordType.create({
		id: 'page:storage-spike' as TLPageId,
		name: 'Storage spike',
		index: 'a9' as IndexKey,
	})
	const written = first.transaction((txn) => {
		txn.set(page.id, page)
		return txn.get(page.id)
	})
	assert.equal(written.documentClock, 1115)
	assert.equal(written.result?.id, page.id)
	console.log(`wrote ${page.id} at clock ${written.documentClock}`)
	firstDb.close()

	const referenceDb = new DatabaseSync(database)
	const reference = new ReferenceStorage<TLRecord>({ sql: new NodeSqliteWrapper(referenceDb) })
	const fromReference = reference.transaction((txn) => txn.get(page.id)).result
	assert.equal(fromReference?.id, page.id, 'reference storage reads the new record')
	assert.equal(reference.getClock(), 1115)
	reference.transaction((txn) => txn.delete(page.id))
	assert.equal(reference.getClock(), 1116)
	// The reference storage prunes tombstones on a trailing throttle; let it
	// finish before closing the database it holds statements on.
	const { promise: pruneDone, resolve: pruneFinished } = Promise.withResolvers<void>()
	setTimeout(pruneFinished, 1100)
	await pruneDone
	referenceDb.close()
	console.log('reference storage reads the record and tombstones it')

	const finalDb = new DatabaseSync(database)
	const final = new SQLiteSyncStorage(finalDb)
	assert.equal(final.transaction((txn) => txn.get(page.id)).result, undefined)
	const changes = final.transaction((txn) => txn.getChangesSince(1115)).result
	assert.deepEqual(changes?.diff.deletes, [page.id])
	assert.equal(final.getClock(), 1116)
	finalDb.close()
	console.log('new storage sees the reference tombstone and the final clock')
	console.log('PASS')
} finally {
	rmSync(dir, { recursive: true, force: true })
}
