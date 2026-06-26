// Generates placeholder PWA icons (brand-purple rounded square with a "C").
// Replace public/icons/* with the real Cosmetech logo whenever ready.
import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = join(__dirname, "..", "public", "icons");
mkdirSync(outDir, { recursive: true });

// Simple 5x7 bitmap font for the letter "C".
const C = [
  "01110",
  "10001",
  "10000",
  "10000",
  "10000",
  "10001",
  "01110",
];

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function makePng(size) {
  const bg = [0x6d, 0x28, 0xd9]; // brand purple
  const fg = [0xff, 0xff, 0xff];
  const raw = Buffer.alloc((size * 3 + 1) * size);
  const radius = Math.floor(size * 0.18);

  const glyphW = 5,
    glyphH = 7;
  const scale = Math.floor(size / 12);
  const gx0 = Math.floor((size - glyphW * scale) / 2);
  const gy0 = Math.floor((size - glyphH * scale) / 2);

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 3 + 1);
    raw[rowStart] = 0; // filter byte
    for (let x = 0; x < size; x++) {
      // rounded-corner mask
      let inside = true;
      const cx = x < radius ? radius : x >= size - radius ? size - radius - 1 : x;
      const cy = y < radius ? radius : y >= size - radius ? size - radius - 1 : y;
      const dx = x - cx,
        dy = y - cy;
      if (dx * dx + dy * dy > radius * radius) inside = false;

      let color = inside ? bg : [0x0b, 0x06, 0x12];

      // draw the "C"
      const lx = Math.floor((x - gx0) / scale);
      const ly = Math.floor((y - gy0) / scale);
      if (lx >= 0 && lx < glyphW && ly >= 0 && ly < glyphH && C[ly][lx] === "1") {
        color = fg;
      }

      const p = rowStart + 1 + x * 3;
      raw[p] = color[0];
      raw[p + 1] = color[1];
      raw[p + 2] = color[2];
    }
  }

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  const idat = deflateSync(raw);
  return Buffer.concat([
    sig,
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

for (const size of [192, 512]) {
  writeFileSync(join(outDir, `icon-${size}.png`), makePng(size));
  console.log(`wrote icon-${size}.png`);
}
