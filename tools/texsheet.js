// Kontaktbogen aller Texturen + Symbole als PNG
const fs = require('fs'), zlib = require('zlib');
const { VoxShared } = require('../js/shared.js');
const { VoxTextures } = require('../js/textures.js');
const S = VoxShared(); const T = VoxTextures(S);
function crc32(buf) { let c, crc = 0xffffffff; for (let n = 0; n < buf.length; n++) { c = (crc ^ buf[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; } return (crc ^ 0xffffffff) >>> 0; }
function png(w, h, rgb) { const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3); } const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); }; const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]); }
const imgs = [];
S.TEXNAMES.forEach((n, i) => imgs.push(T.layers.subarray(i * 1024, (i + 1) * 1024)));
Object.keys(T.ICONS).forEach(k => imgs.push(T.ICONS[k].d));
const SC = 4, PAD = 2, COLS = 16, cell = 16 * SC + PAD;
const rows = Math.ceil(imgs.length / COLS);
const W = COLS * cell, H = rows * cell;
const buf = Buffer.alloc(W * H * 3);
for (let i = 0; i < W * H; i++) { buf[i * 3] = 70; buf[i * 3 + 1] = 90; buf[i * 3 + 2] = 110; }
imgs.forEach((d, k) => { const ox = (k % COLS) * cell, oy = Math.floor(k / COLS) * cell; for (let y = 0; y < 16 * SC; y++) for (let x = 0; x < 16 * SC; x++) { const s = ((y / SC | 0) * 16 + (x / SC | 0)) * 4; const a = d[s + 3] / 255; const i = ((oy + y) * W + ox + x) * 3; const bg = ((x >> 3) + (y >> 3)) % 2 ? 60 : 90; buf[i] = d[s] * a + bg * (1 - a); buf[i + 1] = d[s + 1] * a + bg * (1 - a); buf[i + 2] = d[s + 2] * a + bg * (1 - a); } });
fs.writeFileSync(process.argv[2], png(W, H, buf));
console.log('textures', S.TEXNAMES.length, 'icons', Object.keys(T.ICONS).length, 'missing:', S.TEXNAMES.filter((n) => !T.texData[n] || false).join(','));
