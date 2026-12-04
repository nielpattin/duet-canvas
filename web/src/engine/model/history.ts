import type { RecordsDiff } from "@tldraw/store";
import { reverseRecordsDiff, squashRecordDiffs } from "@tldraw/store";
import type { TLRecord } from "@tldraw/tlschema";

// The engine owns the undo stack. The editor hands it the diff of a user
// transaction; grouping is done by squashing before record().
export class HistoryManager {
  private undoStack: RecordsDiff<TLRecord>[] = [];
  private redoStack: RecordsDiff<TLRecord>[] = [];
  private limit = 100;

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  record(diff: RecordsDiff<TLRecord>) {
    if (isEmpty(diff)) return;
    this.undoStack.push(diff);
    if (this.undoStack.length > this.limit) this.undoStack.shift();
    this.redoStack = [];
  }

  group(diffs: RecordsDiff<TLRecord>[]) {
    if (diffs.length > 0) this.record(squashRecordDiffs(diffs));
  }

  undo(apply: (diff: RecordsDiff<TLRecord>) => void): boolean {
    const diff = this.undoStack.pop();
    if (!diff) return false;
    this.redoStack.push(diff);
    apply(reverseRecordsDiff(diff));
    return true;
  }

  redo(apply: (diff: RecordsDiff<TLRecord>) => void): boolean {
    const diff = this.redoStack.pop();
    if (!diff) return false;
    this.undoStack.push(diff);
    apply(diff);
    return true;
  }

  clear() {
    this.undoStack = [];
    this.redoStack = [];
  }
}

function isEmpty(diff: RecordsDiff<TLRecord>): boolean {
  return (
    Object.keys(diff.added).length === 0 &&
    Object.keys(diff.updated).length === 0 &&
    Object.keys(diff.removed).length === 0
  );
}
