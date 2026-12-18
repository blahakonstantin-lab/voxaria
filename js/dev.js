/* VOXARIA – Entwicklermodus: Code-Prüfung (nur Prüfsumme gespeichert) und Röntgenblick */
'use strict';
// SHA-256 ohne Abhängigkeiten (crypto.subtle gibt es nicht überall, z. B. ohne https)
function sha256hex(str) {
  const K = [], H = [];
  const frac = v => ((v - Math.floor(v)) * 4294967296) >>> 0;
  for (let n = 2, found = 0; found < 64; n++) {
    let prime = true;
    for (let d = 2; d * d <= n; d++) if (n % d === 0) { prime = false; break; }
    if (!prime) continue;
    if (found < 8) H.push(frac(Math.sqrt(n)));
    K.push(frac(Math.cbrt(n)));
    found++;
  }
  const bytes = new TextEncoder().encode(str);
  const len = bytes.length, n = ((len + 9 + 63) >> 6) << 6;
  const m = new Uint8Array(n); m.set(bytes); m[len] = 0x80;
  const dv = new DataView(m.buffer);
  dv.setUint32(n - 4, (len * 8) >>> 0); dv.setUint32(n - 8, Math.floor(len / 536870912));
  const W = new Uint32Array(64);
  const ror = (x, k) => (x >>> k) | (x << (32 - k));
  for (let o = 0; o < n; o += 64) {
    for (let i = 0; i < 16; i++) W[i] = dv.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = W[i - 15], b = W[i - 2];
      W[i] = (W[i - 16] + (ror(a, 7) ^ ror(a, 18) ^ (a >>> 3)) + W[i - 7] + (ror(b, 17) ^ ror(b, 19) ^ (b >>> 10))) | 0;
    }
    let a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (ror(e, 6) ^ ror(e, 11) ^ ror(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + W[i]) | 0;
      const t2 = ((ror(a, 2) ^ ror(a, 13) ^ ror(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
    H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
  }
  return H.map(v => (v >>> 0).toString(16).padStart(8, '0')).join('');
}
// Nur die Prüfsumme des Codes steht hier, nicht der Code selbst.
const DEV_HASH = 'ad6e03291e9d9cbb06b679cbaf3c94b02c638b9f8788de95537780b20dcb588e';
function devCodeOk(code) {
  const c = String(code || '').trim().toUpperCase();
  if (!c || c.length > 40) return false;
  try { return sha256hex(c) === DEV_HASH; } catch (e) { return false; }
}

// Röntgenblick: diese Blöcke werden beim Zeichnen ausgeblendet, damit Erze und Höhlen sichtbar werden
const XRAY_HIDE = new Uint8Array(256);
(() => {
  const S0 = VoxShared();
  const keys = ['stone', 'deepstone', 'dirt', 'grass', 'sand', 'gravel', 'snow_grass', 'snow', 'ice', 'water', 'sandstone', 'moss', 'basalt', 'ash',
    'clay', 'packed_ice', 'petal_grass', 'oak_leaves', 'spruce_leaves', 'birch_leaves', 'cherry_leaves', 'tall_grass', 'fern', 'dead_bush',
    'flower_red', 'flower_yellow', 'flower_blue', 'flower_purple', 'cactus', 'skystone', 'cloud', 'cobble', 'mossy_cobble'];
  for (const k of keys) if (S0.B[k] !== undefined) XRAY_HIDE[S0.B[k]] = 1;
  for (let i = 100; i <= 106; i++) XRAY_HIDE[i] = 1; // fließendes Wasser
})();
function xrayPad(pb, pl) {
  for (let i = 0; i < pb.length; i++) if (XRAY_HIDE[pb[i]]) { pb[i] = 0; pl[i] = 0xffff; }
}
