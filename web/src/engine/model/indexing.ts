import type { IndexKey } from "@tldraw/utils";
import { getIndexAbove, getIndexBetween } from "@tldraw/utils";

export function nextIndexAfter(indices: IndexKey[]): IndexKey {
  let last: IndexKey | null = null;
  for (const index of indices) {
    if (last === null || index > last) last = index;
  }
  return getIndexAbove(last);
}

export function indexBetween(below: IndexKey | null, above: IndexKey | null): IndexKey {
  return getIndexBetween(below, above);
}
