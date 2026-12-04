// Builds the deterministic reference canvas used by the parity harness.
//
//   node parity/seed.ts [dataDir]
//
// It runs the real server shape API against a throwaway data directory, so the
// fixture is ordinary tldraw records, not a hand-written mock. Run it before
// every capture; the reference app may write instance/user records on load.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = resolve(process.argv[2] ?? join(root, ".parity", "data"));
const parityDir = dirname(dataDir);

rmSync(dataDir, { recursive: true, force: true });
mkdirSync(dataDir, { recursive: true });
mkdirSync(parityDir, { recursive: true });

// config.ts reads these at import time.
process.env.DATA_DIR = dataDir;
process.env.HOST = "127.0.0.1";
process.env.PORT = "5859";

const { createPage, createShapes, listPages, addTextBlock, addMedia, replyToMark } =
  await import("../server/src/shapes.ts");
const { room, closeRoom } = await import("../server/src/room.ts");

// A valid 64x64 PNG so the media card has a real decodeable image.
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const byte of buf) {
    c ^= byte;
    for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([
    Buffer.alloc(4)
      .fill(0)
      .map((_, i) => (data.length >>> (24 - i * 8)) & 0xff),
    body,
    crc,
  ]);
}

function makePng(w: number, h: number): Buffer {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    const row = y * (w * 3 + 1);
    raw[row] = 0;
    for (let x = 0; x < w; x++) {
      const p = row + 1 + x * 3;
      raw[p] = 32 + Math.round((x / w) * 200);
      raw[p + 1] = 80 + Math.round((y / h) * 120);
      raw[p + 2] = 180;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const pages = listPages();
const gallery = pages[0] ?? createPage("Gallery");
const empty = createPage("Empty");
const shapes = createShapes(
  [
    {
      type: "rectangle",
      x: 80,
      y: 90,
      w: 240,
      h: 150,
      text: "Rectangle",
      color: "blue",
      fill: "semi",
    },
    {
      type: "ellipse",
      x: 420,
      y: 90,
      w: 240,
      h: 150,
      text: "Ellipse",
      color: "green",
      fill: "semi",
    },
    {
      type: "diamond",
      x: 80,
      y: 330,
      w: 240,
      h: 150,
      text: "Diamond",
      color: "orange",
      fill: "semi",
    },
    { type: "note", x: 420, y: 330, w: 240, h: 150, text: "A note", color: "yellow" },
    { type: "arrow", from: 0, to: 1, text: "straight", route: "straight" },
    { type: "arrow", from: 2, to: 3, text: "elbow", route: "elbow" },
  ],
  gallery.id,
).created;
const [rectangle, ellipse, diamond, note] = shapes;

addMedia({
  file: makePng(64, 64),
  name: "gradient.png",
  x: 800,
  y: 90,
  w: 240,
  caption: "Media card",
  pageId: gallery.id,
});
addTextBlock({
  text: "An agent text block with a short paragraph, used to check wrapping and spacing.",
  x: 800,
  y: 390,
  pageId: gallery.id,
});

// A mark is a note with the user's mark metadata. The server only creates notes,
// so patch the metadata the same way the Mark tool does.
const mark = createShapes(
  [{ type: "note", x: 800, y: 620, w: 240, h: 140, text: "Why is this blue?", color: "light-red" }],
  gallery.id,
).created[0]!;
room.storage.transaction((txn) => {
  const shape = txn.get(mark.id);
  if (!shape) throw new Error("seeded mark disappeared");
  txn.set(mark.id, {
    ...shape,
    meta: { author: "user", kind: "mark", status: "open", targetIds: [rectangle!.id] },
  } as typeof shape);
});
replyToMark(mark.id, "Because it is the primary action, and blue is the accent.");

writeFileSync(
  join(parityDir, "fixture.json"),
  JSON.stringify(
    {
      pages: { gallery: gallery.id, empty: empty.id },
      shapes: {
        rectangle: rectangle!.id,
        ellipse: ellipse!.id,
        diamond: diamond!.id,
        note: note!.id,
        mark: mark.id,
      },
      counts: { shapes: shapes.length + 1, pages: 2 },
    },
    null,
    "\t",
  ) + "\n",
);

if (process.env.PARITY_UPDATE_SPIKE === "1") {
  const records = room.storage.transaction((txn) => Array.from(txn.values())).result;
  const spikeDir = join(root, "web/src/engine/spike");
  mkdirSync(spikeDir, { recursive: true });
  writeFileSync(
    join(spikeDir, "fixture.json"),
    JSON.stringify(
      records.filter(
        (record) =>
          record.typeName === "page" ||
          record.typeName === "shape" ||
          record.typeName === "binding",
      ),
      null,
      "\t",
    ) + "\n",
  );
}

console.log(`seeded ${dataDir}`);
closeRoom();
process.exit(0);
