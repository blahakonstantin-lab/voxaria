// Node-Werkzeug: Terrain-Vorschau als PNG + Zeitmessung
const fs = require('fs'), zlib = require('zlib'), path = require('path');
const { VoxShared } = require('../js/shared.js');
const { VoxGen } = require('../js/gen.js');
const { VoxMesh } = require('../js/mesh.js');
const S = VoxShared(), G = VoxGen(S), M = VoxMesh(S);
const seed = +(process.argv[2] || 12345);
const out = process.argv[3] || path.join(__dirname, '..', '..', 'preview');
fs.mkdirSync(out, { recursive: true });

function crc32(buf) { let c, crc = 0xffffffff; for (let n = 0; n < buf.length; n++) { c = (crc ^ buf[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; } return (crc ^ 0xffffffff) >>> 0; }
function png(w, h, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; rgb.copy ? rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3) : raw.set(rgb.subarray(y * w * 3, (y + 1) * w * 3), y * (w * 3 + 1) + 1); }
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const gen = G.makeGen(seed);
const BC = [[40, 80, 170], [230, 215, 150], [120, 190, 80], [50, 130, 50], [60, 110, 90], [235, 240, 250], [235, 200, 120], [245, 170, 210], [80, 200, 190], [90, 50, 50], [160, 160, 170], [170, 200, 240], [70, 130, 220]];
// Draufsicht
const W = 768, SC = 3;
const img = new Uint8Array(W * W * 3);
const col = {};
const ic = {};
const counts = new Array(13).fill(0);
let isl = 0;
for (let py = 0; py < W; py++) for (let px = 0; px < W; px++) {
  const x = (px - W / 2) * SC, z = (py - W / 2) * SC;
  gen.column(x, z, col);
  counts[col.b]++;
  let c = BC[col.b];
  const shade = 0.75 + (col.h - S.SEA) * 0.006;
  let r = c[0] * shade, g = c[1] * shade, b = c[2] * shade;
  if (gen.island(x, z, ic)) { isl++; r = r * 0.4 + 255 * 0.6; g = g * 0.4 + 255 * 0.6; b = b * 0.4 + 140 * 0.6; }
  const i = (py * W + px) * 3;
  img[i] = Math.max(0, Math.min(255, r)); img[i + 1] = Math.max(0, Math.min(255, g)); img[i + 2] = Math.max(0, Math.min(255, b));
}
const sp = gen.findSpawn();
const spx = Math.round(sp.x / SC + W / 2), spz = Math.round(sp.z / SC + W / 2);
for (let d = -4; d <= 4; d++) for (const [a, b] of [[spx + d, spz], [spx, spz + d]]) if (a >= 0 && b >= 0 && a < W && b < W) { const i = (b * W + a) * 3; img[i] = 255; img[i + 1] = 0; img[i + 2] = 0; }
fs.writeFileSync(path.join(out, 'map.png'), png(W, W, Buffer.from(img)));
const tot = W * W;
console.log('Biome-Anteile:', G.BIOME_NAMES.map((n, i) => n + ' ' + (100 * counts[i] / tot).toFixed(1) + '%').join(', '));
console.log('Inseln:', (100 * isl / tot).toFixed(1) + '%', 'Spawn:', sp);

// Zeitmessung Chunk-Erzeugung + Meshing
let t0 = Date.now(), N = 0;
const chunks = new Map();
for (let cz = -3; cz <= 3; cz++) for (let cx = -3; cx <= 3; cx++) { chunks.set(cx + ',' + cz, gen.generate(cx, cz)); N++; }
const tg = (Date.now() - t0) / N;
// Querschnitt: x-Schnitt bei z = 8 über Chunks -3..3
const CWD = 7 * 16, CHH = S.CH;
const cs = new Uint8Array(CWD * CHH * 3);
const BCOL = (id) => {
  const k = S.BLOCKS[id] ? S.BLOCKS[id].key : '';
  if (id === 0) return [20, 20, 30];
  if (k === 'water' || k.startsWith('water')) return [40, 90, 220];
  if (k === 'lava' || k.startsWith('lava')) return [255, 110, 20];
  if (k.includes('leaves')) return [40, 150, 40];
  if (k.includes('log')) return [120, 80, 40];
  if (k.includes('crystal') || k.includes('cluster')) return [220, 60, 255];
  if (k.includes('ore')) return [250, 220, 90];
  if (k === 'grass' || k === 'petal_grass' || k === 'moss') return [90, 200, 70];
  if (k === 'dirt') return [130, 90, 60];
  if (k === 'sand' || k === 'sandstone') return [220, 200, 140];
  if (k === 'skystone') return [180, 170, 230];
  if (k === 'cloud') return [250, 250, 255];
  if (k === 'deepstone') return [70, 70, 80];
  return [130, 130, 135];
};
for (let x = 0; x < CWD; x++) {
  const cx = Math.floor(x / 16) - 3, lx = x & 15;
  const ch = chunks.get(cx + ',0');
  for (let y = 0; y < CHH; y++) {
    const id = ch.blocks[lx | (8 << 4) | (y << 8)];
    const c = BCOL(id);
    const i = ((CHH - 1 - y) * CWD + x) * 3;
    cs[i] = c[0]; cs[i + 1] = c[1]; cs[i + 2] = c[2];
  }
}
fs.writeFileSync(path.join(out, 'section.png'), png(CWD, CHH, Buffer.from(cs)));

// Meshing-Test für einen Abschnitt in der Mitte (ohne Nachbarn => Luft)
const ch0 = chunks.get('0,0');
const pb = new Uint8Array(18 * 18 * 18), pl = new Uint16Array(18 * 18 * 18);
let faces = 0;
t0 = Date.now();
for (let sy = 0; sy < S.NSEC; sy++) {
  pb.fill(0); pl.fill(15);
  for (let y = -1; y <= 16; y++) for (let z = -1; z <= 16; z++) for (let x = -1; x <= 16; x++) {
    const wy = sy * 16 + y;
    let id = 0;
    if (wy < 0) id = 1; else if (wy < S.CH) {
      const cx = x < 0 ? -1 : x > 15 ? 1 : 0, cz = z < 0 ? -1 : z > 15 ? 1 : 0;
      const c = chunks.get(cx + ',' + cz);
      id = c.blocks[(x & 15) | ((z & 15) << 4) | (wy << 8)];
    }
    pb[(x + 1) + (z + 1) * 18 + (y + 1) * 324] = id;
  }
  const r = M.meshSection(pb, pl);
  faces += (r.solid.length + r.trans.length) / 12;
}
const tm = (Date.now() - t0) / S.NSEC;
console.log(`Generierung: ${tg.toFixed(2)} ms/Chunk, Meshing: ${tm.toFixed(2)} ms/Abschnitt (inkl. Padding), Flächen Chunk 0,0: ${faces}`);
const hist = {};
for (const [k, c] of chunks) for (let i = 0; i < c.blocks.length; i++) { const id = c.blocks[i]; hist[id] = (hist[id] || 0) + 1; }
console.log('Blöcke:', Object.entries(hist).sort((a, b) => b[1] - a[1]).map(([id, n]) => (S.BLOCKS[id] ? S.BLOCKS[id].key : id) + ':' + n).join(' '));
