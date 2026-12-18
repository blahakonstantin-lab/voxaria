/* VOXARIA – prozedurale Texturen (16×16) und Item-Symbole. Alles wird zur Laufzeit gemalt. */
function VoxTextures(S) {
  'use strict';
  const N = 16;
  const clamp = v => v < 0 ? 0 : v > 255 ? 255 : v;
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const shade = (c, f) => [c[0] * f, c[1] * f, c[2] * f];
  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  function strSeed(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h | 0; }

  class T {
    constructor(name) { this.d = new Uint8ClampedArray(N * N * 4); this.r = S.rng(strSeed(name)); }
    px(x, y, c, a = 255) { x = ((x % N) + N) % N; y = ((y % N) + N) % N; const i = (y * N + x) * 4; this.d[i] = clamp(c[0]); this.d[i + 1] = clamp(c[1]); this.d[i + 2] = clamp(c[2]); this.d[i + 3] = a; }
    get(x, y) { x = ((x % N) + N) % N; y = ((y % N) + N) % N; const i = (y * N + x) * 4; return [this.d[i], this.d[i + 1], this.d[i + 2], this.d[i + 3]]; }
    alpha(x, y) { return this.d[(((y % N) + N) % N * N + ((x % N) + N) % N) * 4 + 3]; }
    setA(x, y, a) { this.d[(y * N + x) * 4 + 3] = a; }
    each(fn) { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) fn(x, y); }
    fill(c, a = 255) { this.each((x, y) => this.px(x, y, c, a)); return this; }
    clear() { this.d.fill(0); return this; }
    rect(x0, y0, w, h, c, a = 255) { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) this.px(x, y, c, a); }
    mul(x, y, f) { const c = this.get(x, y); this.px(x, y, [c[0] * f, c[1] * f, c[2] * f], c[3]); }
  }

  // kachelbares Wertrauschen
  function vnoise(r, n) {
    const g = new Float32Array(n * n);
    for (let i = 0; i < g.length; i++) g[i] = r();
    return (x, y) => {
      const fx = x / N * n, fy = y / N * n, x0 = Math.floor(fx), y0 = Math.floor(fy);
      let tx = fx - x0, ty = fy - y0; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
      const a = g[(x0 % n) + (y0 % n) * n], b = g[((x0 + 1) % n) + (y0 % n) * n], c = g[(x0 % n) + ((y0 + 1) % n) * n], d = g[((x0 + 1) % n) + ((y0 + 1) % n) * n];
      return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
    };
  }
  function fbm(r, oct = [2, 4, 8, 16], w = [0.45, 0.3, 0.17, 0.08]) {
    const fs = oct.map(n => vnoise(r, n));
    return (x, y) => { let s = 0; for (let i = 0; i < fs.length; i++) s += fs[i](x, y) * w[i]; return s; };
  }
  // kachelbares Voronoi -> {d1, d2, id}
  function voronoi(r, k) {
    const pts = []; for (let i = 0; i < k; i++) pts.push([r() * N, r() * N, r()]);
    return (x, y) => {
      let d1 = 1e9, d2 = 1e9, id = 0;
      for (const p of pts) {
        let dx = Math.abs(x + 0.5 - p[0]), dy = Math.abs(y + 0.5 - p[1]);
        if (dx > N / 2) dx = N - dx; if (dy > N / 2) dy = N - dy;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < d1) { d2 = d1; d1 = d; id = p[2]; } else if (d < d2) d2 = d;
      }
      return { d1, d2, id };
    };
  }
  function noisy(t, base, amt, n) { const f = n || fbm(t.r); t.each((x, y) => { const v = (f(x, y) - 0.5) * 2 * amt + (t.r() - 0.5) * amt * 0.5; t.px(x, y, [base[0] + v, base[1] + v, base[2] + v]); }); return t; }
  function speck(t, col, p, a = 255) { t.each((x, y) => { if (t.r() < p) t.px(x, y, col, a); }); }
  function bevel(t, hi = 1.15, lo = 0.8) { for (let i = 0; i < N; i++) { t.mul(i, 0, hi); t.mul(0, i, hi); t.mul(i, N - 1, lo); t.mul(N - 1, i, lo); } }

  // ---------- Grundmaterialien ----------
  const G = Object.create(null);
  const C = {
    stone: [124, 128, 138], deep: [74, 76, 90], dirt: [128, 88, 58], grass: [88, 170, 66], sand: [228, 208, 152],
    snow: [238, 244, 252], water: [38, 108, 212], oak: [104, 74, 46], spruce: [66, 46, 34], birch: [222, 220, 208],
    cherry: [92, 46, 54], sky: [172, 166, 210]
  };
  function stoneLike(t, base, amt) {
    noisy(t, base, amt);
    const v = voronoi(t.r, 7);
    t.each((x, y) => { const q = v(x, y); if (q.d2 - q.d1 < 0.7 && t.r() < 0.5) t.mul(x, y, 0.85); if (q.id < 0.2) t.mul(x, y, 1.05); });
  }
  G.stone = t => { stoneLike(t, C.stone, 13); speck(t, [150, 154, 165], 0.04); };
  G.deepstone = t => { noisy(t, C.deep, 10); t.each((x, y) => { if ((y + ((x * 0.3) | 0)) % 5 === 0) t.mul(x, y, 0.82); }); speck(t, [100, 104, 120], 0.04); };
  G.bedrock = t => { const v = voronoi(t.r, 9); t.each((x, y) => { const q = v(x, y); const b = 40 + q.id * 55 - (q.d2 - q.d1 < 1 ? 18 : 0); t.px(x, y, [b, b * 0.95, b * 1.12]); }); };
  G.dirt = t => { noisy(t, C.dirt, 14); speck(t, [96, 64, 42], 0.06); speck(t, [156, 116, 82], 0.04); };
  G.grass_top = t => { noisy(t, C.grass, 16); speck(t, [124, 204, 86], 0.12); speck(t, [62, 132, 50], 0.1); };
  function sideTop(t, col, light, dark, minL, maxL) {
    G.dirt(t);
    for (let x = 0; x < N; x++) {
      const len = minL + ((t.r() * (maxL - minL + 1)) | 0);
      for (let y = 0; y < len; y++) { const c = t.r() < 0.25 ? light : t.r() < 0.2 ? dark : col; t.px(x, y, mix(c, [0, 0, 0], y * 0.03)); }
      t.mul(x, len, 0.8);
    }
  }
  G.grass_side = t => sideTop(t, C.grass, [124, 204, 86], [62, 132, 50], 2, 5);
  G.snow = t => { noisy(t, C.snow, 5); speck(t, [205, 220, 245], 0.08); };
  G.snow_side = t => sideTop(t, C.snow, [255, 255, 255], [205, 220, 245], 3, 5);
  G.sand = t => { noisy(t, C.sand, 9); speck(t, [240, 226, 180], 0.08); speck(t, [196, 176, 120], 0.06); };
  G.gravel = t => { const v = voronoi(t.r, 12); t.each((x, y) => { const q = v(x, y); const b = 95 + q.id * 70; let c = [b, b * 0.96, b * 0.92]; if (q.d2 - q.d1 < 0.9) c = shade(c, 0.65); else if (q.d1 < 1.2) c = shade(c, 1.12); t.px(x, y, c); }); };
  G.clay = t => { noisy(t, [158, 164, 180], 6); t.each((x, y) => { if ((x + y * 3) % 11 === 0) t.mul(x, y, 0.93); }); };
  G.ice = t => { noisy(t, [150, 200, 248], 10); t.each((x, y) => { const c = t.get(x, y); const streak = (x + y) % 9 === 0 || (x - y + 32) % 13 === 0; t.px(x, y, streak ? [225, 242, 255] : c, streak ? 220 : 170); }); };
  G.packed_ice = t => { noisy(t, [140, 186, 240], 10); t.each((x, y) => { if ((x + y) % 7 === 0) t.px(x, y, [200, 228, 255]); }); };
  G.water = t => { const f = fbm(t.r, [2, 4], [0.6, 0.4]); t.each((x, y) => { const v = f(x, y); t.px(x, y, mix([44, 118, 214], [30, 92, 196], v), 150); }); };
  G.lava = t => { const f = fbm(t.r); t.each((x, y) => { const v = f(x, y); let c; if (v > 0.6) c = [255, 236, 120]; else if (v > 0.48) c = [255, 160, 40]; else if (v > 0.32) c = [226, 82, 18]; else c = [140, 36, 14]; t.px(x, y, c); }); };
  G.flow_water = t => { const f = fbm(t.r, [2, 4, 8], [0.5, 0.35, 0.15]); t.each((x, y) => { const v = f(x, y * 0.5); const hi = v > 0.6; t.px(x, y, hi ? [150, 205, 250] : mix([50, 125, 220], [30, 90, 195], v), hi ? 210 : 165); }); };

  // ---------- Holz ----------
  function bark(t, base, groove) { const f = fbm(t.r, [2, 4, 16], [0.3, 0.4, 0.3]); t.each((x, y) => { const v = (f(x * 3 % N, y) - 0.5) * 30; let c = [base[0] + v, base[1] + v, base[2] + v]; if ((x + ((y / 5) | 0)) % 4 === 0) c = shade(c, groove); t.px(x, y, c); }); }
  function rings(t, wood, barkC) { t.each((x, y) => { const d = Math.sqrt((x - 7.5) ** 2 + (y - 7.5) ** 2); let c = mix(wood, shade(wood, 0.8), (Math.sin(d * 2.1) + 1) * 0.25); if (d > 6.6) c = barkC; t.px(x, y, c); }); speck(t, shade(wood, 0.85), 0.05); }
  G.oak_log = t => bark(t, C.oak, 0.72);
  G.oak_log_top = t => rings(t, [182, 146, 96], C.oak);
  G.spruce_log = t => bark(t, C.spruce, 0.7);
  G.spruce_log_top = t => rings(t, [150, 112, 74], C.spruce);
  G.birch_log = t => { noisy(t, C.birch, 8); for (let k = 0; k < 7; k++) { const y = (t.r() * 16) | 0, x = (t.r() * 14) | 0, w = 1 + ((t.r() * 3) | 0); t.rect(x, y, w, 1, [40, 40, 44]); } };
  G.birch_log_top = t => rings(t, [216, 196, 150], C.birch);
  G.cherry_log = t => bark(t, C.cherry, 0.72);
  G.cherry_log_top = t => rings(t, [214, 150, 140], C.cherry);
  G.mushroom_stem = t => { noisy(t, [222, 214, 196], 8); t.each((x, y) => { if (x % 5 === 2) t.mul(x, y, 0.92); }); };
  G.mushroom_stem_top = t => { noisy(t, [210, 196, 176], 8); };
  function planks(t, base) {
    const f = fbm(t.r, [2, 8, 16], [0.3, 0.4, 0.3]);
    t.each((x, y) => { const v = (f(x, y * 4 % N) - 0.5) * 26; t.px(x, y, [base[0] + v, base[1] + v, base[2] + v]); });
    for (let row = 0; row < 4; row++) {
      const y = row * 4 + 3;
      for (let x = 0; x < N; x++) t.px(x, y, shade(base, 0.62));
      const j = (row * 7 + 3) % N; for (let yy = row * 4; yy < row * 4 + 3; yy++) t.px(j, yy, shade(base, 0.7));
      t.mul(0, row * 4, 1.0);
    }
    for (let row = 0; row < 4; row++) for (let x = 0; x < N; x++) t.mul(x, row * 4, 1.08);
  }
  G.oak_planks = t => planks(t, [176, 136, 84]);
  G.spruce_planks = t => planks(t, [120, 84, 54]);
  G.birch_planks = t => planks(t, [214, 196, 142]);
  G.cherry_planks = t => planks(t, [226, 168, 164]);

  // ---------- Laub ----------
  function leaves(t, base, hi, holes, blossom) {
    const f = fbm(t.r, [4, 8, 16], [0.4, 0.4, 0.2]);
    t.each((x, y) => {
      const v = f(x, y);
      let c = mix(shade(base, 0.7), hi, v);
      if (t.r() < 0.15) c = shade(c, 0.8);
      if (blossom && t.r() < blossom) c = t.r() < 0.5 ? [255, 236, 246] : [250, 190, 222];
      const a = v < holes ? 0 : 255;
      t.px(x, y, c, a);
    });
  }
  G.oak_leaves = t => leaves(t, [56, 140, 48], [118, 196, 82], 0.3);
  G.spruce_leaves = t => leaves(t, [34, 92, 66], [70, 140, 100], 0.28);
  G.birch_leaves = t => leaves(t, [104, 168, 60], [170, 214, 104], 0.3);
  G.cherry_leaves = t => leaves(t, [236, 140, 186], [255, 206, 228], 0.26, 0.12);

  // ---------- Bausteine ----------
  function cobble(t, base, moss) {
    const v = voronoi(t.r, 9);
    t.each((x, y) => { const q = v(x, y); let c = shade(base, 0.82 + q.id * 0.36); if (q.d2 - q.d1 < 1.0) c = shade(base, 0.48); else if (q.d1 < 1.5) c = shade(c, 1.1); t.px(x, y, c); });
    if (moss) { const f = fbm(t.r); t.each((x, y) => { if (f(x, y) > 0.55) t.px(x, y, mix([70, 140, 60], [110, 180, 80], t.r())); }); }
  }
  G.cobble = t => cobble(t, [128, 130, 136]);
  G.mossy_cobble = t => cobble(t, [124, 128, 130], true);
  function brickWall(t, base, mortar, bh, bw, vary) {
    t.each((x, y) => {
      const row = (y / bh) | 0, off = row % 2 ? bw / 2 : 0;
      const bx = Math.floor((x + off) / bw);
      const edge = y % bh === bh - 1 || (x + off) % bw === bw - 1;
      const k = S.hrand(bx, row, 7, 99);
      let c = edge ? mortar : shade(base, 1 - vary / 2 + k * vary);
      if (!edge && (y % bh === 0)) c = shade(c, 1.1);
      t.px(x, y, c);
    });
    speck(t, shade(base, 0.85), 0.05);
  }
  G.stone_bricks = t => brickWall(t, [132, 134, 142], [84, 86, 94], 8, 16, 0.12);
  G.bricks = t => brickWall(t, [168, 72, 56], [206, 196, 184], 4, 8, 0.25);
  G.glass = t => { t.clear(); t.each((x, y) => { if (x === 0 || y === 0 || x === 15 || y === 15) t.px(x, y, [210, 236, 246], 255); }); [[3, 4], [4, 3], [5, 2], [11, 10], [12, 9]].forEach(([x, y]) => t.px(x, y, [240, 250, 255], 255)); };
  G.sandstone = t => { noisy(t, [220, 196, 140], 7); t.each((x, y) => { if (y % 5 === 4) t.mul(x, y, 0.86); if (y < 2) t.mul(x, y, 1.06); }); };
  G.sandstone_top = t => { noisy(t, [224, 202, 146], 6); bevel(t, 1.05, 0.9); };
  G.cactus = t => { noisy(t, [62, 140, 58], 10); t.each((x, y) => { if (x % 4 === 0) t.mul(x, y, 0.78); if (x % 4 === 2 && y % 4 === 1) t.px(x, y, [226, 230, 190]); }); };
  G.cactus_top = t => { noisy(t, [70, 150, 64], 8); t.each((x, y) => { const d = Math.hypot(x - 7.5, y - 7.5); if (d > 6.5) t.mul(x, y, 0.75); if (d < 2) t.mul(x, y, 1.15); }); };
  G.skystone = t => { stoneLike(t, C.sky, 10); speck(t, [240, 236, 255], 0.05); speck(t, [140, 130, 190], 0.05); };
  G.chiseled = t => { brickWall(t, [110, 116, 130], [70, 74, 88], 8, 8, 0.08); const glyph = [[3, 3], [4, 3], [4, 4], [4, 5], [3, 5], [11, 2], [11, 3], [12, 4], [11, 5], [6, 10], [7, 11], [8, 10], [9, 11], [10, 10], [12, 12], [13, 12], [12, 13]]; glyph.forEach(([x, y]) => t.px(x, y, [110, 220, 255])); };

  // ---------- Erze & Kristalle ----------
  function ore(t, col, hi, n) { G.stone(t); for (let k = 0; k < n; k++) { const cx = 2 + ((t.r() * 12) | 0), cy = 2 + ((t.r() * 12) | 0); for (let j = 0; j < 4; j++) { const x = cx + ((t.r() * 3) | 0) - 1, y = cy + ((t.r() * 3) | 0) - 1; t.px(x, y, j === 0 ? hi : col); } t.px(cx + 1, cy + 1, shade(col, 0.6)); } }
  G.coal_ore = t => ore(t, [36, 36, 40], [80, 80, 90], 6);
  G.iron_ore = t => ore(t, [214, 170, 138], [244, 214, 190], 5);
  G.gold_ore = t => ore(t, [250, 204, 52], [255, 244, 150], 5);
  G.azure_ore = t => ore(t, [50, 130, 255], [150, 220, 255], 5);
  function crystal(t, col) {
    t.each((x, y) => {
      const a = ((x + y) >> 2) & 1, b = ((x - y + 16) >> 2) & 1;
      const f = 0.72 + 0.18 * a + 0.12 * b;
      let c = shade(col, f);
      const d = Math.hypot(x - 7.5, y - 7.5);
      c = mix(c, [255, 255, 255], Math.max(0, 0.5 - d / 12));
      t.px(x, y, c);
    });
    speck(t, [255, 255, 255], 0.04);
    bevel(t, 1.2, 0.7);
  }
  G.crystal_cyan = t => crystal(t, [80, 220, 255]);
  G.crystal_magenta = t => crystal(t, [222, 84, 255]);
  G.crystal_amber = t => crystal(t, [255, 186, 60]);
  function cluster(t, col) {
    t.clear();
    const spikes = [[7, 2, 2], [4, 6, 1], [11, 5, 1], [2, 10, 1], [13, 9, 1], [9, 8, 1]];
    for (const [sx, top, w] of spikes) for (let y = top; y < 16; y++) for (let x = sx - w; x <= sx + w; x++) {
      const taper = Math.max(0, w - Math.floor((y - top) / 3 < 1 ? (1 - (y - top) / 3) * w : 0));
      if (Math.abs(x - sx) > taper) continue;
      const c = x < sx ? shade(col, 1.15) : x > sx ? shade(col, 0.75) : mix(col, [255, 255, 255], 0.35);
      t.px(x, y, c, 255);
    }
  }
  G.cluster_cyan = t => cluster(t, [90, 224, 255]);
  G.cluster_magenta = t => cluster(t, [224, 96, 255]);
  G.cluster_amber = t => cluster(t, [255, 192, 72]);

  // ---------- Pflanzen ----------
  function sprite(t, rows, pal) { t.clear(); rows.forEach((row, y) => { for (let x = 0; x < N; x++) { const ch = row[x]; if (ch && ch !== '.') t.px(x, y, pal[ch], 255); } }); }
  G.torch = t => {
    t.clear();
    for (let y = 8; y < 16; y++) { t.px(7, y, [120, 84, 50]); t.px(8, y, [96, 66, 40]); }
    t.px(7, 7, [255, 250, 200]); t.px(8, 7, [255, 220, 110]); t.px(7, 6, [255, 236, 140]); t.px(8, 6, [255, 170, 60]);
    t.px(7, 8, [255, 190, 80]); t.px(8, 8, [230, 130, 40]);
  };
  const flower = (petal, center) => t => {
    t.clear();
    for (let y = 8; y < 16; y++) t.px(7, y, [66, 140, 52]);
    t.px(6, 12, [80, 160, 60]); t.px(5, 11, [80, 160, 60]); t.px(8, 13, [80, 160, 60]); t.px(9, 12, [80, 160, 60]);
    [[7, 4], [6, 5], [8, 5], [5, 6], [9, 6], [6, 7], [8, 7], [7, 8], [5, 5], [9, 5], [7, 3]].forEach(([x, y], i) => t.px(x, y, i % 3 ? petal : shade(petal, 0.8)));
    t.px(7, 6, center); t.px(7, 5, shade(petal, 1.15));
  };
  G.flower_red = flower([232, 52, 48], [255, 214, 80]);
  G.flower_yellow = flower([255, 206, 50], [200, 110, 30]);
  G.flower_blue = flower([90, 150, 255], [240, 250, 255]);
  G.flower_purple = flower([176, 90, 230], [255, 230, 120]);
  G.tall_grass = t => { t.clear(); for (let k = 0; k < 9; k++) { let x = 1 + ((t.r() * 14) | 0); const h = 6 + ((t.r() * 9) | 0); for (let y = 15; y > 15 - h; y--) { if (t.r() < 0.25) x += t.r() < 0.5 ? -1 : 1; x = Math.max(0, Math.min(15, x)); t.px(x, y, mix([60, 132, 46], [130, 206, 90], (15 - y) / 15)); } } };
  G.fern = t => { t.clear(); for (let k = 0; k < 4; k++) { const sx = 3 + k * 3; for (let y = 4 + (k % 2) * 2; y < 16; y++) { t.px(sx, y, [48, 120, 56]); if (y % 2 === 0) { t.px(sx - 1, y - 1, [70, 150, 70]); t.px(sx + 1, y - 1, [70, 150, 70]); } } } };
  G.dead_bush = t => { t.clear(); const br = [[7, 15, 7, 8], [7, 10, 4, 6], [7, 11, 11, 7], [5, 7, 3, 4], [10, 8, 12, 5], [7, 8, 8, 4]]; for (const [x0, y0, x1, y1] of br) { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let i = 0; i <= n; i++) t.px(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), [130, 92, 54]); } };
  G.glow_shroom = t => { t.clear(); const sh = [[4, 10, 2], [10, 8, 3], [7, 12, 1]]; for (const [cx, cy, r] of sh) { for (let y = cy + 1; y < 16; y++) t.px(cx, y, [220, 214, 200]); for (let x = cx - r; x <= cx + r; x++) for (let y = cy - r; y <= cy; y++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r + 1) t.px(x, y, (x + y) % 3 === 0 ? [180, 255, 255] : [70, 200, 230]); } };
  G.glowcap = t => { noisy(t, [84, 64, 172], 14); const v = voronoi(t.r, 6); t.each((x, y) => { const q = v(x, y); if (q.d1 < 1.6) t.px(x, y, q.d1 < 0.8 ? [210, 255, 255] : [90, 230, 240]); }); };
  G.moss_top = t => { noisy(t, [54, 150, 142], 14); speck(t, [140, 255, 236], 0.05); speck(t, [36, 104, 110], 0.1); };
  G.moss_side = t => sideTop(t, [54, 150, 142], [140, 255, 236], [36, 104, 110], 2, 5);
  G.petal_grass_top = t => { G.grass_top(t); speck(t, [255, 190, 220], 0.1); speck(t, [255, 236, 246], 0.04); };

  // ---------- Vulkan ----------
  G.basalt = t => { noisy(t, [62, 60, 66], 10); t.each((x, y) => { if (x % 4 === 3) t.mul(x, y, 0.7); if (x % 4 === 0) t.mul(x, y, 1.12); }); };
  G.basalt_top = t => { const v = voronoi(t.r, 6); t.each((x, y) => { const q = v(x, y); t.px(x, y, q.d2 - q.d1 < 0.8 ? [36, 34, 40] : shade([70, 68, 76], 0.9 + q.id * 0.2)); }); };
  G.ash = t => { noisy(t, [112, 106, 106], 12); speck(t, [140, 134, 132], 0.08); speck(t, [70, 66, 66], 0.06); };
  G.magma = t => { const v = voronoi(t.r, 8); t.each((x, y) => { const q = v(x, y); const e = q.d2 - q.d1; let c = shade([64, 34, 30], 0.8 + q.id * 0.4); if (e < 0.6) c = [255, 190, 60]; else if (e < 1.2) c = [230, 90, 24]; t.px(x, y, c); }); };
  G.obsidian = t => { noisy(t, [32, 22, 48], 8); t.each((x, y) => { if ((x * 2 + y) % 13 === 0) t.px(x, y, [100, 70, 150]); }); speck(t, [70, 50, 110], 0.06); };

  // ---------- Spezialblöcke ----------
  G.workbench_top = t => { planks(t, [176, 136, 84]); for (let i = 1; i < 15; i++) { t.px(i, 1, [90, 60, 36]); t.px(i, 14, [90, 60, 36]); t.px(1, i, [90, 60, 36]); t.px(14, i, [90, 60, 36]); t.px(i, 7, [120, 84, 50]); t.px(7, i, [120, 84, 50]); } };
  G.workbench_side = t => { planks(t, [160, 120, 74]); for (let y = 4; y < 12; y++) t.px(4, y, [90, 60, 36]); t.rect(3, 3, 3, 2, [170, 170, 180]); for (let x = 9; x < 14; x++) t.px(x, 9 + ((x % 2)), [190, 190, 200]); t.rect(8, 10, 2, 3, [110, 76, 44]); };
  G.furnace_side = t => { brickWall(t, [118, 120, 128], [80, 82, 90], 4, 8, 0.15); t.rect(4, 8, 8, 6, [26, 22, 22]); for (let x = 5; x < 11; x++) { t.px(x, 12, [255, 140, 40]); t.px(x, 13, [255, 200, 80]); if (x % 2) t.px(x, 11, [230, 90, 30]); } t.rect(4, 7, 8, 1, [70, 72, 80]); };
  G.furnace_top = t => { stoneLike(t, [118, 120, 128], 10); bevel(t, 1.1, 0.8); };
  G.bomb_side = t => { noisy(t, [56, 58, 66], 8); for (let x = 0; x < N; x++) for (const y of [0, 1, 14, 15]) t.px(x, y, ((x + y) >> 1) % 2 ? [250, 200, 40] : [30, 30, 32]); for (let y = 4; y < 12; y++) for (let x = 4; x < 12; x++) { const d = Math.abs(x - 7.5) + Math.abs(y - 7.5); if (d < 4.5) t.px(x, y, d < 2 ? [255, 210, 210] : [235, 40, 60]); } };
  G.bomb_top = t => { noisy(t, [60, 62, 70], 8); bevel(t, 1.15, 0.75); t.rect(7, 6, 2, 4, [40, 40, 44]); t.px(8, 5, [255, 120, 40]); t.px(7, 4, [255, 220, 120]); };
  G.lamp = t => { t.each((x, y) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); t.px(x, y, d > 6.5 ? [170, 140, 70] : mix([255, 255, 240], [255, 226, 150], d / 7)); }); [[4, 4], [11, 4], [4, 11], [11, 11]].forEach(([x, y]) => t.px(x, y, [255, 255, 255])); };
  const neon = col => t => { t.each((x, y) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); let c = d > 6.6 ? shade(col, 0.55) : mix([255, 255, 255], col, Math.min(1, 0.25 + d / 6)); t.px(x, y, c); }); };
  S.NEON.forEach(n => { const cols = { neon_pink: [255, 70, 200], neon_cyan: [40, 230, 255], neon_lime: [150, 255, 40], neon_orange: [255, 150, 30], neon_violet: [150, 70, 255], neon_white: [230, 236, 255] }; G[n[0]] = neon(cols[n[0]]); });
  const COLV = { white: '#e9ecef', lightgray: '#a3a8b0', black: '#25262b', red: '#d6403a', orange: '#f08c28', yellow: '#f5d03b', lime: '#8fd43a', green: '#3f8f3a', cyan: '#2fb4bf', blue: '#3a5fd6', purple: '#8a48c8', pink: '#ef7ab4' };
  S.COLORS.forEach(c => { G['color_' + c[0]] = t => { noisy(t, hex(COLV[c[0]]), 5); bevel(t, 1.1, 0.85); }; });
  G.trampoline_top = t => { t.each((x, y) => { const d = Math.hypot(x - 7.5, y - 7.5); t.px(x, y, Math.floor(d * 0.9) % 2 ? [40, 120, 240] : [240, 246, 255]); }); bevel(t, 0.7, 0.6); };
  G.trampoline_side = t => { noisy(t, [60, 64, 74], 6); for (let x = 0; x < N; x++) { const y = 5 + ((x % 4 < 2) ? x % 4 : 4 - x % 4) * 2; t.px(x, y, [200, 210, 225]); t.px(x, y + 1, [150, 160, 175]); } t.rect(0, 0, 16, 3, [40, 120, 240]); };
  G.boost_top = t => { noisy(t, [44, 46, 56], 6); for (const oy of [2, 8]) for (let i = 0; i < 5; i++) { t.px(3 + i, oy + i, [60, 220, 255]); t.px(12 - i, oy + i, [60, 220, 255]); t.px(4 + i, oy + i, [170, 245, 255]); t.px(11 - i, oy + i, [170, 245, 255]); } };
  G.boost_side = t => { noisy(t, [70, 74, 86], 6); t.rect(0, 0, 16, 2, [60, 220, 255]); t.rect(0, 14, 16, 2, [40, 42, 50]); };
  G.cloud = t => { const f = fbm(t.r); t.each((x, y) => { const v = f(x, y); t.px(x, y, mix([226, 232, 246], [255, 255, 255], v), 225); }); };
  G.iron_block = t => { noisy(t, [206, 210, 218], 6); bevel(t, 1.12, 0.72); t.each((x, y) => { if (x === y || x === y + 1) t.mul(x, y, 1.08); }); };
  G.gold_block = t => { noisy(t, [246, 200, 60], 8); bevel(t, 1.15, 0.7); t.each((x, y) => { if (x === y || x === y + 1) t.px(x, y, [255, 244, 170]); }); };
  G.azure_block = t => { crystal(t, [60, 120, 255]); };
  G.galaxy = t => { t.fill([18, 10, 40]); speck(t, [255, 255, 255], 0.06); };
  G.portal_stone = t => { t.fill([30, 14, 60]); speck(t, [200, 160, 255], 0.1); bevel(t, 1.4, 0.8); };
  G.bookshelf = t => { planks(t, [150, 110, 66]); const cols = [[190, 50, 50], [50, 110, 190], [60, 150, 70], [200, 160, 50], [130, 60, 160]]; for (const oy of [1, 9]) for (let x = 1; x < 15; x++) { const c = cols[(S.ihash(x, oy, 3, 1) % cols.length)]; const h = 5 + (S.ihash(x, oy, 4, 2) % 2); for (let y = oy + (6 - h); y < oy + 6; y++) t.px(x, y, (y === oy + 6 - h) ? shade(c, 1.2) : c); } };
  G.pumpkin_top = t => { noisy(t, [226, 128, 30], 10); t.each((x, y) => { if (x % 4 === 0) t.mul(x, y, 0.8); }); t.rect(7, 6, 2, 3, [90, 120, 40]); };
  G.pumpkin_face = t => { noisy(t, [226, 128, 30], 10); t.each((x, y) => { if (x % 4 === 0) t.mul(x, y, 0.82); }); const glow = [255, 230, 120]; [[3, 5], [4, 5], [4, 4], [11, 5], [12, 5], [11, 4]].forEach(([x, y]) => t.px(x, y, glow)); for (let x = 3; x < 13; x++) { t.px(x, 10, glow); if (x % 3) t.px(x, 11, glow); } };
  G.chest_top = t => { planks(t, [150, 104, 58]); bevel(t, 1.1, 0.7); t.rect(0, 7, 16, 2, [220, 180, 60]); };
  G.chest_side = t => { planks(t, [150, 104, 58]); bevel(t, 1.1, 0.7); t.rect(0, 5, 16, 1, [60, 40, 24]); t.rect(6, 4, 4, 4, [230, 190, 70]); t.px(7, 6, [40, 30, 20]); t.px(8, 6, [40, 30, 20]); };
  G.hay_top = t => { noisy(t, [214, 182, 70], 12); t.each((x, y) => { if ((x * 3 + y) % 5 === 0) t.mul(x, y, 0.85); }); };
  G.hay_side = t => { noisy(t, [210, 176, 66], 10); t.each((x, y) => { if (y % 3 === 0) t.mul(x, y, 0.9); if (y === 4 || y === 11) t.px(x, y, [150, 90, 40]); }); };
  G.wool_white = t => { const f = fbm(t.r, [4, 8, 16], [0.4, 0.4, 0.2]); t.each((x, y) => t.px(x, y, mix([214, 216, 226], [252, 252, 255], f(x, y)))); };
  for (let i = 0; i < 8; i++) {
    G['crack_' + i] = t => {
      t.clear();
      const r = S.rng(77);
      const n = 2 + i * 3;
      for (let k = 0; k < n; k++) {
        let x = 8 + ((r() * 6) | 0) - 3, y = 8 + ((r() * 6) | 0) - 3;
        const len = 2 + ((r() * (3 + i)) | 0);
        const dx = r() < 0.5 ? 1 : -1, dy = r() < 0.5 ? 1 : -1;
        for (let s = 0; s < len; s++) { t.px(x, y, [20, 20, 20], 200); if (r() < 0.5) x += dx; else y += dy; if (x < 0 || y < 0 || x > 15 || y > 15) break; }
      }
    };
  }
  G.rope = t => { t.each((x, y) => t.px(x, y, ((x + y) % 4 < 2) ? [180, 150, 100] : [140, 110, 70])); };

  // ---------- alles erzeugen ----------
  const names = S.TEXNAMES;
  const layers = new Uint8Array(names.length * N * N * 4);
  const mode = new Uint8Array(names.length); // 0 deckend, 1 Ausschnitt, 2 durchscheinend
  const TRANSL = { water: 1, ice: 1, cloud: 1, flow_water: 1 };
  const texData = Object.create(null);
  names.forEach((name, i) => {
    const t = new T(name);
    const g = G[name];
    if (g) g(t); else { t.each((x, y) => t.px(x, y, ((x >> 2) + (y >> 2)) % 2 ? [255, 0, 255] : [0, 0, 0])); }
    layers.set(t.d, i * N * N * 4);
    let hasA = false; for (let k = 3; k < t.d.length; k += 4) if (t.d[k] < 255) { hasA = true; break; }
    mode[i] = TRANSL[name] ? 2 : hasA ? 1 : 0;
    texData[name] = t.d;
  });

  // ---------- Item-Symbole (16×16 Pixelkunst) ----------
  function canvas() { return new T('icon' + Math.random()).clear(); }
  function line(t, x0, y0, x1, y1, c, th = 1) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2 || 1;
    for (let i = 0; i <= n; i++) { const x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n); for (let a = 0; a < th; a++) for (let b = 0; b < th; b++) if (x + a < 16 && y + b < 16) t.px(x + a, y + b, c); }
  }
  function disc(t, cx, cy, r, c) { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) t.px(x, y, c); }
  function poly(t, pts, c) {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      let inside = false; const px = x + 0.5, py = y + 0.5;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi)) inside = !inside; }
      if (inside) t.px(x, y, c);
    }
  }
  // automatische Schattierung + Kontur
  function finish(t, outline = [24, 20, 28]) {
    const a = (x, y) => (x < 0 || y < 0 || x > 15 || y > 15) ? 0 : t.alpha(x, y);
    const src = new Uint8ClampedArray(t.d);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      if (!a(x, y)) continue;
      const i = (y * 16 + x) * 4;
      let f = 1;
      if (!a(x - 1, y) || !a(x, y - 1)) f = 1.22; else if (!a(x + 1, y) || !a(x, y + 1)) f = 0.72;
      src[i] = clamp(t.d[i] * f); src[i + 1] = clamp(t.d[i + 1] * f); src[i + 2] = clamp(t.d[i + 2] * f);
    }
    const out = new Uint8ClampedArray(src);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      if (a(x, y)) continue;
      if (a(x - 1, y) || a(x + 1, y) || a(x, y - 1) || a(x, y + 1)) { const i = (y * 16 + x) * 4; out[i] = outline[0]; out[i + 1] = outline[1]; out[i + 2] = outline[2]; out[i + 3] = 255; }
    }
    t.d.set(out);
    return t;
  }
  const MAT = { wood: [170, 128, 76], stone: [150, 152, 160], iron: [226, 230, 238], crystal: [90, 220, 255], drill: [255, 180, 60] };
  const HANDLE = [120, 82, 46];
  const ICONS = Object.create(null);
  function toolIcon(kind, mat) {
    const t = canvas(), m = MAT[mat];
    if (kind === 'sword') {
      line(t, 3, 12, 12, 3, m, 2);
      line(t, 2, 9, 6, 13, [90, 70, 50], 1); line(t, 3, 9, 7, 13, [200, 170, 60], 1);
      line(t, 1, 13, 3, 11, HANDLE, 2);
      t.px(13, 2, shade(m, 1.2));
    } else {
      line(t, 2, 13, 10, 5, HANDLE, 2);
      if (kind === 'pick') { const pts = [[3, 3], [6, 1], [10, 1], [13, 3], [15, 7], [14, 9], [12, 5], [9, 3], [6, 3]]; poly(t, pts, m); line(t, 4, 3, 13, 6, m, 1); poly(t, [[4, 2], [9, 1], [13, 3], [14, 7], [15, 11], [13, 9], [11, 5], [8, 3]], m); }
      if (kind === 'axe') { poly(t, [[8, 3], [11, 0], [15, 2], [15, 7], [12, 9], [10, 6]], m); }
      if (kind === 'shovel') { poly(t, [[9, 4], [12, 1], [15, 2], [15, 5], [12, 7]], m); disc(t, 13, 3.5, 2.2, m); }
    }
    return finish(t);
  }
  for (const mat of ['wood', 'stone', 'iron', 'crystal']) for (const kind of ['pick', 'axe', 'shovel', 'sword']) ICONS[mat + '_' + kind] = toolIcon(kind, mat);
  ICONS.drill = (() => { const t = canvas(); poly(t, [[1, 11], [6, 6], [10, 10], [5, 15]], [90, 96, 110]); poly(t, [[6, 6], [14, 1], [10, 10]], [255, 190, 60]); line(t, 7, 7, 13, 2, [255, 230, 140], 1); line(t, 2, 12, 4, 14, [60, 220, 255], 1); return finish(t); })();
  ICONS.stick = (() => { const t = canvas(); line(t, 4, 12, 12, 4, HANDLE, 2); return finish(t); })();
  ICONS.coal = (() => { const t = canvas(); disc(t, 8, 8.5, 5, [44, 42, 48]); disc(t, 5.5, 6, 2.6, [56, 54, 62]); t.px(6, 6, [120, 120, 130]); t.px(10, 9, [90, 90, 100]); return finish(t); })();
  const ingot = c => { const t = canvas(); poly(t, [[2, 10], [5, 6], [14, 6], [11, 10]], shade(c, 1.1)); poly(t, [[2, 10], [11, 10], [11, 13], [2, 13]], c); poly(t, [[11, 10], [14, 6], [14, 9], [11, 13]], shade(c, 0.7)); return finish(t); };
  ICONS.iron_ingot = ingot([214, 218, 226]);
  ICONS.gold_ingot = ingot([250, 204, 60]);
  const gem = (c, tall) => { const t = canvas(); const pts = tall ? [[8, 1], [12, 6], [8, 15], [4, 6]] : [[5, 3], [11, 3], [14, 7], [8, 14], [2, 7]]; poly(t, pts, c); line(t, tall ? 8 : 5, tall ? 2 : 4, 8, 13, shade(c, 1.25), 1); return finish(t); };
  ICONS.azurite = gem([60, 130, 255]);
  ICONS.crystal_shard = gem([90, 230, 255], true);
  ICONS.fiber = (() => { const t = canvas(); for (let k = 0; k < 3; k++) for (let y = 2; y < 15; y++) t.px(4 + k * 3 + Math.round(Math.sin(y * 0.7 + k) * 1.2), y, [110, 170, 70]); return finish(t); })();
  ICONS.fluff = (() => { const t = canvas(); disc(t, 6, 9, 4, [250, 236, 246]); disc(t, 10, 8, 4.5, [255, 246, 252]); disc(t, 8, 6, 3.5, [255, 255, 255]); return finish(t, [150, 120, 160]); })();
  ICONS.shadow = (() => { const t = canvas(); disc(t, 8, 8, 5.5, [70, 30, 110]); disc(t, 8, 8, 3.5, [150, 70, 230]); disc(t, 8, 8, 1.6, [240, 200, 255]); t.px(13, 3, [180, 120, 255]); t.px(2, 12, [180, 120, 255]); return finish(t); })();
  ICONS.apple = (() => { const t = canvas(); disc(t, 8, 9.5, 5.2, [220, 40, 50]); disc(t, 6.5, 8, 1.4, [255, 140, 140]); line(t, 8, 2, 8, 4, [100, 70, 40], 1); poly(t, [[9, 3], [13, 1], [12, 4]], [80, 170, 60]); return finish(t); })();
  ICONS.glowberry = (() => { const t = canvas(); [[6, 6], [10, 7], [7, 11], [11, 11]].forEach(([x, y]) => { disc(t, x, y, 2.6, [255, 170, 40]); t.px(x - 1, y - 1, [255, 250, 200]); }); line(t, 8, 1, 8, 5, [80, 150, 60], 1); return finish(t); })();
  ICONS.feather = (() => { const t = canvas(); poly(t, [[3, 14], [6, 7], [12, 2], [14, 3], [9, 9]], [200, 236, 255]); line(t, 3, 14, 13, 3, [120, 170, 230], 1); return finish(t, [40, 60, 100]); })();
  ICONS.grapple = (() => { const t = canvas(); line(t, 2, 14, 9, 7, [170, 130, 80], 1); line(t, 9, 7, 12, 4, [190, 196, 210], 2); poly(t, [[10, 2], [13, 1], [15, 4], [13, 7], [13, 4], [11, 4]], [210, 216, 230]); t.px(10, 6, [210, 216, 230]); t.px(9, 5, [210, 216, 230]); return finish(t); })();
  ICONS.jetpack = (() => { const t = canvas(); poly(t, [[3, 2], [7, 2], [7, 11], [3, 11]], [190, 70, 60]); poly(t, [[9, 2], [13, 2], [13, 11], [9, 11]], [190, 70, 60]); t.rect(4, 3, 1, 7, [240, 140, 120]); t.rect(10, 3, 1, 7, [240, 140, 120]); t.rect(6, 5, 4, 3, [120, 124, 140]); poly(t, [[3, 12], [7, 12], [5, 15]], [255, 200, 60]); poly(t, [[9, 12], [13, 12], [11, 15]], [255, 200, 60]); return finish(t); })();
  ICONS.blaster = (() => { const t = canvas(); poly(t, [[2, 7], [13, 7], [13, 10], [2, 10]], [90, 96, 120]); poly(t, [[3, 10], [6, 10], [5, 14], [2, 14]], [60, 64, 80]); t.rect(13, 8, 2, 1, [80, 255, 220]); t.rect(5, 6, 6, 1, [80, 255, 220]); return finish(t); })();
  ICONS.glider = (() => { const t = canvas(); poly(t, [[1, 8], [8, 2], [15, 8], [8, 6]], [80, 200, 255]); line(t, 8, 6, 8, 13, [120, 90, 60], 1); poly(t, [[3, 8], [8, 4], [8, 6]], [255, 120, 160]); return finish(t); })();
  ICONS.wand = (() => { const t = canvas(); line(t, 3, 13, 10, 6, [140, 100, 60], 1); poly(t, [[11, 1], [12, 4], [15, 5], [12, 6], [11, 9], [10, 6], [7, 5], [10, 4]], [255, 220, 80]); return finish(t); })();

  ICONS.thunder_staff = (() => { const t = canvas(); line(t, 3, 14, 9, 8, [90, 70, 130], 1); poly(t, [[10, 0], [15, 0], [11, 5], [14, 5], [7, 12], [9, 7], [6, 7]], [255, 236, 90]); t.px(12, 1, [255, 255, 220]); return finish(t, [70, 50, 20]); })();
  ICONS.shaper = (() => { const t = canvas(); line(t, 3, 14, 9, 8, [120, 90, 60], 1); disc(t, 11, 5, 4, [90, 200, 110]); disc(t, 10, 4, 2, [170, 250, 170]); t.rect(9, 7, 5, 2, [130, 90, 50]); return finish(t, [20, 60, 30]); })();
  ICONS.crater_staff = (() => { const t = canvas(); line(t, 3, 14, 9, 8, [80, 80, 90], 1); disc(t, 11, 5, 4, [255, 110, 40]); disc(t, 11, 5, 2.2, [255, 220, 90]); t.px(14, 1, [255, 200, 80]); t.px(8, 1, [255, 160, 60]); return finish(t, [90, 30, 10]); })();

  function iconFor(id) {
    const it = S.ITEMS[id];
    if (!it) return null;
    if (it.block) return null;
    if (it.tool && it.mat !== 'drill') return ICONS[it.key];
    return ICONS[it.key] || ICONS.stick;
  }

  return { layers, mode, count: names.length, texData, ICONS, iconFor, N };
}
if (typeof module !== 'undefined') module.exports = { VoxTextures };
