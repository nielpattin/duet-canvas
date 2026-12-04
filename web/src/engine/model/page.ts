import { PageRecordType, type TLPage, type TLPageId, type TLShape } from "@tldraw/tlschema";
import { getIndexAbove, uniqueId } from "@tldraw/utils";
import type { CanvasStore } from "./store.ts";

export const DEFAULT_PAGE_ID = "page:page" as TLPageId;

export function sortedPages(store: CanvasStore): TLPage[] {
  return store
    .allRecords()
    .filter((record): record is TLPage => record.typeName === "page")
    .sort((a, b) => (a.index < b.index ? -1 : a.index > b.index ? 1 : 0));
}

export function createPage(store: CanvasStore, name: string): TLPage {
  const pages = sortedPages(store);
  const page = PageRecordType.create({
    id: `page:${uniqueId()}` as TLPageId,
    name,
    index: getIndexAbove(pages.at(-1)?.index ?? null),
  });
  store.put([page]);
  return page;
}

export function topLevelShapes(store: CanvasStore, pageId: TLPageId): TLShape[] {
  return store
    .allRecords()
    .filter(
      (record): record is TLShape => record.typeName === "shape" && record.parentId === pageId,
    )
    .sort((a, b) => (a.index < b.index ? -1 : a.index > b.index ? 1 : 0));
}
