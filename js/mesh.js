/* VOXARIA – Mesher für 16³-Abschnitte (rein, läuft auch im Worker).
   Eingabe: gepolsterte 18³-Arrays (Blöcke + Licht) inkl. Nachbarn.
   Vertex = 3 × uint32:
     w0: x(9) y(9) z(9) in 1/16, Normale(3)
     w1: Texturschicht(8) u(5) v(5) AO(2) Flags(8)
     w2: Licht Himmel/R/G/B je 6 Bit (0..60) */
function VoxMesh(S) {
  'use strict';
  const { SHAPE, PASS, LIQ, CULL, CULLSAME, AOC, FTEX, FLAGS, OPQ, LLEVEL, SH_CUBE, SH_CROSS, SH_TORCH, SH_SLAB, SH_LIQUID, FL_FLOW } = S;
  const P = 18, P2 = 324;
  const FN = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const FR = [[0, 0, -1], [0, 0, 1], [1, 0, 0], [1, 0, 0], [1, 0, 0], [-1, 0, 0]];
  const FU = [[0, 1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1], [0, 1, 0], [0, 1, 0]];
  const CSR = [-1, 1, 1, -1], CSU = [-1, -1, 1, 1];
  const off = v => v[0] + v[1] * P2 + v[2] * P;
  const FOFF = new Int32Array(6), COFF = new Int32Array(72), CPOS = new Int32Array(72), CUV = new Int32Array(48);
  const RAX = [], RDIR = [], UAX = [], UDIR = [];
  for (let f = 0; f < 6; f++) {
    FOFF[f] = off(FN[f]);
    for (let a = 0; a < 3; a++) { if (FR[f][a]) { RAX[f] = a; RDIR[f] = FR[f][a]; } if (FU[f][a]) { UAX[f] = a; UDIR[f] = FU[f][a]; } }
    for (let k = 0; k < 4; k++) {
      const sr = CSR[k], su = CSU[k], j = (f * 4 + k) * 3;
      COFF[j] = FOFF[f] + sr * off(FR[f]);
      COFF[j + 1] = FOFF[f] + su * off(FU[f]);
      COFF[j + 2] = FOFF[f] + sr * off(FR[f]) + su * off(FU[f]);
      for (let a = 0; a < 3; a++) CPOS[j + a] = 8 + FN[f][a] * 8 + sr * FR[f][a] * 8 + su * FU[f][a] * 8;
      CUV[(f * 4 + k) * 2] = sr < 0 ? 0 : 16;
      CUV[(f * 4 + k) * 2 + 1] = su < 0 ? 16 : 0;
    }
  }

  class Buf {
    constructor() { this.a = new Uint32Array(12 * 4096); this.n = 0; }
    reserve(k) {
      if (this.n + k > this.a.length) {
        const b = new Uint32Array(Math.max(this.a.length * 2, this.n + k));
        b.set(this.a.subarray(0, this.n)); this.a = b;
      }
    }
    out() { return this.a.slice(0, this.n); }
  }
  const solid = new Buf(), trans = new Buf();
  let blk = null, lit = null;
  const AOV = new Int32Array(4), LTV = new Int32Array(4);

  let EXTRA = 0; // 2 Zusatzbits (Wassertiefe)
  function vtx(buf, x16, y16, z16, nrm, tex, u, v, ao, fl, light) {
    const a = buf.a, n = buf.n;
    a[n] = x16 | (y16 << 9) | (z16 << 18) | (nrm << 27) | (EXTRA << 30);
    a[n + 1] = tex | (u << 8) | (v << 13) | (ao << 18) | (fl << 20);
    a[n + 2] = light;
    buf.n = n + 3;
  }
  function flat(L) {
    return ((L & 15) << 2) | ((((L >> 4) & 15) << 2) << 6) | ((((L >> 8) & 15) << 2) << 12) | ((((L >> 12) & 15) << 2) << 18);
  }

  // Würfelfläche mit weichem Licht + Umgebungsverdeckung
  function face(buf, p, x, y, z, b, f, fl, ytop, back) {
    buf.reserve(back ? 24 : 12);
    const tex = FTEX[b * 6 + f];
    const L0 = lit[p + FOFF[f]];
    const s0 = L0 & 15, r0 = (L0 >> 4) & 15, g0 = (L0 >> 8) & 15, b0 = (L0 >> 12) & 15;
    for (let k = 0; k < 4; k++) {
      const q = (f * 4 + k) * 3;
      const i1 = p + COFF[q], i2 = p + COFF[q + 1], ic = p + COFF[q + 2];
      const n1 = blk[i1], n2 = blk[i2], nc = blk[ic];
      const o1 = AOC[n1], o2 = AOC[n2], oc = AOC[nc];
      AOV[k] = (o1 && o2) ? 0 : 3 - (o1 + o2 + oc);
      let s = s0, r = r0, g = g0, bb = b0, c = 1;
      if (!OPQ[n1]) { const L = lit[i1]; s += L & 15; r += (L >> 4) & 15; g += (L >> 8) & 15; bb += (L >> 12) & 15; c++; }
      if (!OPQ[n2]) { const L = lit[i2]; s += L & 15; r += (L >> 4) & 15; g += (L >> 8) & 15; bb += (L >> 12) & 15; c++; }
      if (!OPQ[nc] && !(o1 && o2)) { const L = lit[ic]; s += L & 15; r += (L >> 4) & 15; g += (L >> 8) & 15; bb += (L >> 12) & 15; c++; }
      const m = 4 / c;
      LTV[k] = ((s * m + 0.5) | 0) | (((r * m + 0.5) | 0) << 6) | (((g * m + 0.5) | 0) << 12) | (((bb * m + 0.5) | 0) << 18);
    }
    const flip = AOV[0] + AOV[2] < AOV[1] + AOV[3];
    const X = x << 4, Y = y << 4, Z = z << 4;
    for (let j = 0; j < 4; j++) {
      const k = flip ? (j + 1) & 3 : j;
      const q = (f * 4 + k) * 3;
      let py = CPOS[q + 1];
      if (py === 16) py = ytop;
      vtx(buf, X + CPOS[q], Y + py, Z + CPOS[q + 2], f, tex, CUV[(f * 4 + k) * 2], CUV[(f * 4 + k) * 2 + 1], AOV[k], fl, LTV[k]);
    }
    if (back) { // Rückseite (z. B. Wasseroberfläche von unten)
      for (let j = 3; j >= 0; j--) {
        const k = flip ? (j + 1) & 3 : j;
        const q = (f * 4 + k) * 3;
        let py = CPOS[q + 1];
        if (py === 16) py = ytop;
        vtx(buf, X + CPOS[q], Y + py, Z + CPOS[q + 2], 3, tex, CUV[(f * 4 + k) * 2], CUV[(f * 4 + k) * 2 + 1], 3, fl, LTV[k]);
      }
    }
  }

  function cube(p, x, y, z, b) {
    const buf = PASS[b] === 2 ? trans : solid;
    const fl = FLAGS[b];
    for (let f = 0; f < 6; f++) {
      const nb = blk[p + FOFF[f]];
      if (nb !== 0) {
        if (CULL[nb]) continue;
        if (nb === b && CULLSAME[b]) continue;
      }
      EXTRA = LIQ[nb] === 1 ? 1 : 0; // Fläche unter Wasser (Lichtmuster)
      face(buf, p, x, y, z, b, f, fl, 16, false);
      EXTRA = 0;
    }
  }

  function liquid(p, x, y, z, b) {
    const L = LIQ[b];
    const above = blk[p + P2];
    const covered = LIQ[above] === L || CULL[above];
    const lvl = LLEVEL[b];
    const ytop = covered ? 16 : (lvl ? Math.max(2, 14 - lvl * 2) : 14);
    const buf = PASS[b] === 2 ? trans : solid;
    const base = FLAGS[b];
    const falling = LIQ[above] === L;
    for (let f = 0; f < 6; f++) {
      const nb = blk[p + FOFF[f]];
      if (LIQ[nb] === L) continue;
      if (CULL[nb]) continue;
      if (nb === S.B.ice && f === 2) continue;
      let fl = base;
      if (falling && f !== 2 && f !== 3) fl |= FL_FLOW;
      if (f === 2 && L === 1) {
        let d = 0, q = p - P2;
        while (q >= 0 && LIQ[blk[q]] === 1 && d < 8) { d++; q -= P2; }
        if (q < 0) d = 8;
        EXTRA = d <= 1 ? 0 : d <= 3 ? 1 : d <= 6 ? 2 : 3;
      }
      face(buf, p, x, y, z, b, f, fl, ytop, f === 2 && L === 1);
      EXTRA = 0;
    }
  }

  function cross(p, x, y, z, b) {
    const lt = flat(lit[p]);
    const tex = FTEX[b * 6];
    const fl = FLAGS[b];
    const X = x << 4, Y = y << 4, Z = z << 4;
    solid.reserve(48);
    plane(X + 1, Y, Z + 1, X + 15, Z + 15, tex, fl, lt);
    plane(X + 15, Y, Z + 1, X + 1, Z + 15, tex, fl, lt);
  }
  function plane(x0, y0, z0, x1, z1, tex, fl, lt) {
    const h = 16;
    vtx(solid, x0, y0, z0, 6, tex, 0, 16, 3, fl, lt);
    vtx(solid, x1, y0, z1, 6, tex, 16, 16, 3, fl, lt);
    vtx(solid, x1, y0 + h, z1, 6, tex, 16, 0, 3, fl, lt);
    vtx(solid, x0, y0 + h, z0, 6, tex, 0, 0, 3, fl, lt);
    vtx(solid, x1, y0, z1, 6, tex, 16, 16, 3, fl, lt);
    vtx(solid, x0, y0, z0, 6, tex, 0, 16, 3, fl, lt);
    vtx(solid, x0, y0 + h, z0, 6, tex, 0, 0, 3, fl, lt);
    vtx(solid, x1, y0 + h, z1, 6, tex, 16, 0, 3, fl, lt);
  }

  // Quader (Fackel, Stufe) – Koordinaten in 1/16
  const BC = [0, 0, 0], BH = [0, 0, 0], BP = [0, 0, 0];
  function box(p, x, y, z, b, x0, y0, z0, x1, y1, z1, mask, ownLight) {
    const buf = PASS[b] === 2 ? trans : solid;
    const fl = FLAGS[b];
    BC[0] = (x0 + x1) / 2; BC[1] = (y0 + y1) / 2; BC[2] = (z0 + z1) / 2;
    BH[0] = (x1 - x0) / 2; BH[1] = (y1 - y0) / 2; BH[2] = (z1 - z0) / 2;
    const X = x << 4, Y = y << 4, Z = z << 4;
    for (let f = 0; f < 6; f++) {
      if (!(mask & (1 << f))) continue;
      const edge = (f === 0 && x1 === 16) || (f === 1 && x0 === 0) || (f === 2 && y1 === 16) || (f === 3 && y0 === 0) || (f === 4 && z1 === 16) || (f === 5 && z0 === 0);
      if (edge && CULL[blk[p + FOFF[f]]]) continue;
      const lt = flat(ownLight || !edge ? lit[p] : lit[p + FOFF[f]]);
      buf.reserve(12);
      const tex = FTEX[b * 6 + f];
      const ra = RAX[f], rd = RDIR[f], ua = UAX[f], ud = UDIR[f];
      for (let k = 0; k < 4; k++) {
        const sr = CSR[k], su = CSU[k];
        for (let a = 0; a < 3; a++) BP[a] = BC[a] + FN[f][a] * BH[a] + sr * FR[f][a] * BH[a] + su * FU[f][a] * BH[a];
        const u = rd > 0 ? BP[ra] : 16 - BP[ra];
        const v = 16 - (ud > 0 ? BP[ua] : 16 - BP[ua]);
        vtx(buf, X + BP[0], Y + BP[1], Z + BP[2], f, tex, u, v, 3, fl, lt);
      }
    }
  }

  function meshSection(blocks, light) {
    blk = blocks; lit = light;
    solid.n = 0; trans.n = 0;
    for (let y = 0; y < 16; y++) for (let z = 0; z < 16; z++) {
      let p = 1 + (z + 1) * P + (y + 1) * P2;
      for (let x = 0; x < 16; x++, p++) {
        const b = blk[p];
        if (b === 0) continue;
        const sh = SHAPE[b];
        if (sh === SH_CUBE) cube(p, x, y, z, b);
        else if (sh === SH_LIQUID) liquid(p, x, y, z, b);
        else if (sh === SH_CROSS) cross(p, x, y, z, b);
        else if (sh === SH_TORCH) box(p, x, y, z, b, 7, 0, 7, 9, 10, 9, 0b110111, true);
        else if (sh === SH_SLAB) box(p, x, y, z, b, 0, 0, 0, 16, 8, 16, 0b111111, false);
      }
    }
    blk = lit = null;
    return { solid: solid.out(), trans: trans.out() };
  }

  return { meshSection, FN };
}
if (typeof module !== 'undefined') module.exports = { VoxMesh };
