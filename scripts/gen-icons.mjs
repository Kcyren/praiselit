// Rasterizes the Psalter icon to PNG with pure Node (no native deps). Run: node scripts/gen-icons.mjs
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const BG = [0x0e, 0x17, 0x26], GOLD = [0xe0, 0xb1, 0x5a];
const inRRect = (x, y, rx, ry, w, h, r) => {
  if (x < rx || y < ry || x > rx + w || y > ry + h) return false;
  const cx = Math.min(Math.max(x, rx + r), rx + w - r), cy = Math.min(Math.max(y, ry + r), ry + h - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
};
function color(x, y) { // in 512 space; returns [rgb, alpha-of-gold]
  if (inRRect(x, y, 232, 110, 48, 292, 12) || inRRect(x, y, 160, 180, 192, 48, 12)) return 1;
  const d = Math.hypot(x - 256, y - 256);
  if (Math.abs(d - 170) <= 5) return 0.3;
  return 0;
}
function png(size, file) {
  const S = 4, raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      let a = 0;
      for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++)
        a += color(((x + (sx + 0.5) / S) / size) * 512, ((y + (sy + 0.5) / S) / size) * 512);
      a /= S * S;
      for (let c = 0; c < 3; c++) raw[y * (size * 3 + 1) + 1 + x * 3 + c] = Math.round(BG[c] * (1 - a) + GOLD[c] * a);
    }
  }
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const v of b) c = crcT[(c ^ v) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2;
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
png(192, 'apps/web/public/icon-192.png');
png(512, 'apps/web/public/icon-512.png');
png(180, 'apps/web/public/apple-touch-icon.png');
console.log('icons written');
