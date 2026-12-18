/* VOXARIA – Partikel, Physik, Kreaturen, fallende Blöcke, Bomben, Gegenstände */
'use strict';

// ---------- Kollision ----------
const COLH = new Float32Array(256);
for (let i = 0; i < 256; i++) { const d = S.BLOCKS[i]; if (d && d.solid) COLH[i] = d.shape === S.SH_SLAB ? 0.5 : 1; }

// bewegt einen Körper (x,z = Mitte, y = Fuß) mit Kollision. Gibt Treffer pro Achse zurück.
function sweepBox(world, e, dx, dy, dz) {
  const EPS = 1e-4, hw = e.w / 2;
  let hitX = false, hitY = false, hitZ = false;
  // Y
  if (dy !== 0) {
    const x0 = e.x - hw, x1 = e.x + hw, z0 = e.z - hw, z1 = e.z + hw, y0 = e.y, y1 = e.y + e.h;
    const bx0 = Math.floor(x0 + EPS), bx1 = Math.floor(x1 - EPS), bz0 = Math.floor(z0 + EPS), bz1 = Math.floor(z1 - EPS);
    if (dy < 0) {
      const ys = Math.floor(y0 + dy), ye = Math.floor(y0 - EPS + 1) ;
      for (let by = Math.min(ye, Math.floor(y0)); by >= ys; by--) for (let bx = bx0; bx <= bx1; bx++) for (let bz = bz0; bz <= bz1; bz++) {
        const h = COLH[world.getBlock(bx, by, bz)];
        if (!h) continue;
        const top = by + h;
        if (top <= y0 + EPS && top > y0 + dy) { dy = top - y0; hitY = true; }
      }
    } else {
      const ys = Math.floor(y1 - EPS), ye = Math.floor(y1 + dy);
      for (let by = ys; by <= ye; by++) for (let bx = bx0; bx <= bx1; bx++) for (let bz = bz0; bz <= bz1; bz++) {
        const h = COLH[world.getBlock(bx, by, bz)];
        if (!h) continue;
        if (by >= y1 - EPS && by < y1 + dy) { dy = by - y1; hitY = true; }
      }
    }
    e.y += dy;
  }
  // X
  if (dx !== 0) {
    const x0 = e.x - hw, x1 = e.x + hw, z0 = e.z - hw, z1 = e.z + hw, y0 = e.y, y1 = e.y + e.h;
    const by0 = Math.floor(y0 + EPS) - 1, by1 = Math.floor(y1 - EPS), bz0 = Math.floor(z0 + EPS), bz1 = Math.floor(z1 - EPS);
    if (dx > 0) {
      const xs = Math.floor(x1 - EPS), xe = Math.floor(x1 + dx);
      for (let bx = xs; bx <= xe; bx++) for (let by = by0; by <= by1; by++) for (let bz = bz0; bz <= bz1; bz++) {
        const h = COLH[world.getBlock(bx, by, bz)];
        if (!h || by + h <= y0 + EPS || by >= y1 - EPS) continue;
        if (bx >= x1 - EPS && bx < x1 + dx) { dx = bx - x1; hitX = true; }
      }
    } else {
      const xs = Math.floor(x0 + EPS), xe = Math.floor(x0 + dx);
      for (let bx = xs; bx >= xe; bx--) for (let by = by0; by <= by1; by++) for (let bz = bz0; bz <= bz1; bz++) {
        const h = COLH[world.getBlock(bx, by, bz)];
        if (!h || by + h <= y0 + EPS || by >= y1 - EPS) continue;
        if (bx + 1 <= x0 + EPS && bx + 1 > x0 + dx) { dx = bx + 1 - x0; hitX = true; }
      }
    }
    e.x += dx;
  }
  // Z
  if (dz !== 0) {
    const x0 = e.x - hw, x1 = e.x + hw, z0 = e.z - hw, z1 = e.z + hw, y0 = e.y, y1 = e.y + e.h;
    const by0 = Math.floor(y0 + EPS) - 1, by1 = Math.floor(y1 - EPS), bx0 = Math.floor(x0 + EPS), bx1 = Math.floor(x1 - EPS);
    if (dz > 0) {
      const zs = Math.floor(z1 - EPS), ze = Math.floor(z1 + dz);
      for (let bz = zs; bz <= ze; bz++) for (let by = by0; by <= by1; by++) for (let bx = bx0; bx <= bx1; bx++) {
        const h = COLH[world.getBlock(bx, by, bz)];
        if (!h || by + h <= y0 + EPS || by >= y1 - EPS) continue;
        if (bz >= z1 - EPS && bz < z1 + dz) { dz = bz - z1; hitZ = true; }
      }
    } else {
      const zs = Math.floor(z0 + EPS), ze = Math.floor(z0 + dz);
      for (let bz = zs; bz >= ze; bz--) for (let by = by0; by <= by1; by++) for (let bx = bx0; bx <= bx1; bx++) {
        const h = COLH[world.getBlock(bx, by, bz)];
        if (!h || by + h <= y0 + EPS || by >= y1 - EPS) continue;
        if (bz + 1 <= z0 + EPS && bz + 1 > z0 + dz) { dz = bz + 1 - z0; hitZ = true; }
      }
    }
    e.z += dz;
  }
  return { hitX, hitY, hitZ };
}
// prüft, ob ein Körper an Position frei ist
function boxFree(world, x, y, z, w, h) {
  const hw = w / 2, EPS = 1e-3;
  for (let by = Math.floor(y + EPS) - 1; by <= Math.floor(y + h - EPS); by++)
    for (let bx = Math.floor(x - hw + EPS); bx <= Math.floor(x + hw - EPS); bx++)
      for (let bz = Math.floor(z - hw + EPS); bz <= Math.floor(z + hw - EPS); bz++) {
        const hh = COLH[world.getBlock(bx, by, bz)];
        if (hh && by + hh > y + EPS && by < y + h - EPS) return false;
      }
  return true;
}
// Physikschritt mit Stufensteigen
function physStep(world, e, dt, stepH) {
  const dx = e.vx * dt, dy = e.vy * dt, dz = e.vz * dt;
  const ox = e.x, oy = e.y, oz = e.z;
  const r = sweepBox(world, e, dx, dy, dz);
  if (stepH && e.onGround && (r.hitX || r.hitZ)) {
    // Stufe hoch versuchen
    const sx = e.x, sy = e.y, sz = e.z;
    e.x = ox; e.y = oy; e.z = oz;
    const up = sweepBox(world, e, 0, stepH, 0);
    const r2 = sweepBox(world, e, dx, 0, dz);
    sweepBox(world, e, 0, -stepH - 0.01, 0);
    const d1 = (sx - ox) ** 2 + (sz - oz) ** 2, d2 = (e.x - ox) ** 2 + (e.z - oz) ** 2;
    if (d2 > d1 + 1e-6 && !up.hitY) { r.hitX = r2.hitX; r.hitZ = r2.hitZ; }
    else { e.x = sx; e.y = sy; e.z = sz; }
  }
  if (r.hitX) e.vx = 0;
  if (r.hitZ) e.vz = 0;
  e.onGround = r.hitY && dy < 0;
  if (r.hitY) e.vy = 0;
  return r;
}

// ---------- Licht an einer Position ----------
function lightAt(game, x, y, z) {
  const L = game.world.getLight(Math.floor(x), Math.floor(y), Math.floor(z));
  const br = l => { l /= 15; return l / (3 - 2 * l); };
  const sky = br(L & 15) * game.env.dayLight;
  const sc = game.env.skyLightCol;
  const r = br((L >> 4) & 15) * 1.15, g = br((L >> 8) & 15) * 1.15, b = br((L >> 12) & 15) * 1.15;
  const m = game.env.minLight + 0.04;
  // klassisch zusammengesetzt + Rohwerte (Himmel, R, G, B) fürs Shader-Paket
  return [Math.max(sky * sc[0], r) + m, Math.max(sky * sc[1], g) + m, Math.max(sky * sc[2], b) + m, (L & 15) / 15, ((L >> 4) & 15) / 15, ((L >> 8) & 15) / 15, ((L >> 12) & 15) / 15];
}

// ---------- Partikel ----------
class Particles {
  constructor(n) {
    this.max = n;
    this.n = 0;
    const F = () => new Float32Array(n);
    this.x = F(); this.y = F(); this.z = F(); this.vx = F(); this.vy = F(); this.vz = F();
    this.life = F(); this.ml = F(); this.size = F(); this.size1 = F(); this.r = F(); this.g = F(); this.b = F(); this.a = F();
    this.u = F(); this.v = F(); this.uvs = F(); this.layer = F(); this.grav = F(); this.drag = F();
    this.flags = new Uint8Array(n); // 1 additiv, 2 kollidiert, 4 stirbt bei Kollision, 8 Regen, 16 schwebt (Glühwürmchen)
    this.dataNorm = new Float32Array(n * 12); this.dataAdd = new Float32Array(n * 12);
    this.countNorm = 0; this.countAdd = 0; this.count = 0;
  }
  emit(o) {
    if (this.n >= this.max) return -1;
    const i = this.n++;
    this.x[i] = o.x; this.y[i] = o.y; this.z[i] = o.z;
    this.vx[i] = o.vx || 0; this.vy[i] = o.vy || 0; this.vz[i] = o.vz || 0;
    this.life[i] = this.ml[i] = o.life || 1;
    this.size[i] = o.size || 0.1; this.size1[i] = o.size1 !== undefined ? o.size1 : this.size[i];
    const c = o.col || [1, 1, 1, 1];
    this.r[i] = c[0]; this.g[i] = c[1]; this.b[i] = c[2]; this.a[i] = c[3] === undefined ? 1 : c[3];
    this.layer[i] = o.layer === undefined ? -1 : o.layer;
    this.u[i] = o.u || 0; this.v[i] = o.v || 0; this.uvs[i] = o.uvs || 1;
    this.grav[i] = o.grav || 0; this.drag[i] = o.drag || 0;
    this.flags[i] = o.flags || 0;
    return i;
  }
  kill(i) {
    const j = --this.n;
    if (i === j) return;
    this.x[i] = this.x[j]; this.y[i] = this.y[j]; this.z[i] = this.z[j]; this.vx[i] = this.vx[j]; this.vy[i] = this.vy[j]; this.vz[i] = this.vz[j];
    this.life[i] = this.life[j]; this.ml[i] = this.ml[j]; this.size[i] = this.size[j]; this.size1[i] = this.size1[j];
    this.r[i] = this.r[j]; this.g[i] = this.g[j]; this.b[i] = this.b[j]; this.a[i] = this.a[j];
    this.u[i] = this.u[j]; this.v[i] = this.v[j]; this.uvs[i] = this.uvs[j]; this.layer[i] = this.layer[j];
    this.grav[i] = this.grav[j]; this.drag[i] = this.drag[j]; this.flags[i] = this.flags[j];
  }
  update(dt, world, game) {
    for (let i = 0; i < this.n; i++) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.kill(i); i--; continue; }
      const f = this.flags[i];
      this.vy[i] -= this.grav[i] * dt;
      if (this.drag[i]) { const k = Math.max(0, 1 - this.drag[i] * dt); this.vx[i] *= k; this.vy[i] *= k; this.vz[i] *= k; }
      if (f & 16) { const t = game.time + i; this.vx[i] += Math.sin(t * 1.3) * dt * 0.8; this.vy[i] += Math.cos(t * 1.7) * dt * 0.5; this.vz[i] += Math.sin(t * 0.9 + 1) * dt * 0.8; }
      const nx = this.x[i] + this.vx[i] * dt, ny = this.y[i] + this.vy[i] * dt, nz = this.z[i] + this.vz[i] * dt;
      if (f & 2) {
        const b = world.getBlock(Math.floor(nx), Math.floor(ny), Math.floor(nz));
        if (COLH[b] || ((f & 8) && S.LIQ[b])) {
          if (f & 4) {
            if (f & 8 && game) game.rainSplash(this.x[i], Math.floor(ny) + (COLH[b] || 0.9), this.z[i], S.LIQ[b]);
            this.kill(i); i--; continue;
          }
          if (COLH[b]) {
            if (Math.floor(ny) !== Math.floor(this.y[i])) { this.vy[i] *= -0.25; this.vx[i] *= 0.6; this.vz[i] *= 0.6; }
            else { this.vx[i] *= -0.3; this.vz[i] *= -0.3; }
            continue;
          }
        }
        if (f & 8) { const top = world.topY(Math.floor(nx), Math.floor(nz)); if (top >= 0 && ny < top + 1) { if (game) game.rainSplash(nx, top + 1, nz, S.LIQ[world.getBlock(Math.floor(nx), top, Math.floor(nz))]); this.kill(i); i--; continue; } }
      }
      this.x[i] = nx; this.y[i] = ny; this.z[i] = nz;
    }
  }
  fill(cam) {
    let cn = 0, ca = 0;
    const dn = this.dataNorm, da = this.dataAdd;
    for (let i = 0; i < this.n; i++) {
      const add = this.flags[i] & 1;
      const d = add ? da : dn;
      let o = add ? ca++ * 12 : cn++ * 12;
      const t = this.life[i] / this.ml[i];
      const sz = this.size1[i] + (this.size[i] - this.size1[i]) * t;
      d[o] = this.x[i] - cam.x; d[o + 1] = this.y[i] - cam.y; d[o + 2] = this.z[i] - cam.z; d[o + 3] = sz;
      d[o + 4] = this.r[i]; d[o + 5] = this.g[i]; d[o + 6] = this.b[i];
      d[o + 7] = this.a[i] * (this.layer[i] >= 0 ? 1 : Math.min(1, t * 3));
      d[o + 8] = this.u[i]; d[o + 9] = this.v[i]; d[o + 10] = this.uvs[i]; d[o + 11] = this.layer[i];
    }
    this.countNorm = cn; this.countAdd = ca; this.count = cn + ca;
  }
}

// ---------- Modellbau ----------
class ModelBuilder {
  constructor() { this.v = []; }
  quad(p, n, layer, col, uv) {
    uv = uv || [[0, 1], [1, 1], [1, 0], [0, 0]];
    for (const i of [0, 1, 2, 0, 2, 3]) { const q = p[i]; this.v.push(q[0], q[1], q[2], n[0], n[1], n[2], uv[i][0], uv[i][1], layer, col[0], col[1], col[2]); }
  }
  box(x0, y0, z0, x1, y1, z1, layers, col, faces) {
    const L = f => Array.isArray(layers) ? layers[f] : layers;
    const F = faces === undefined ? 63 : faces;
    col = col || [1, 1, 1];
    if (F & 1) this.quad([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], L(0), col);
    if (F & 2) this.quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], L(1), col);
    if (F & 4) this.quad([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], L(2), col);
    if (F & 8) this.quad([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], L(3), col);
    if (F & 16) this.quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], L(4), col);
    if (F & 32) this.quad([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], L(5), col);
    return this;
  }
  build(r) { return r.makeModel(new Float32Array(this.v)); }
}

// Modelle für Items (Block-Würfel oder extrudierte Pixel-Symbole)
class ItemModels {
  constructor(r, icons) { this.r = r; this.icons = icons; this.cache = new Map(); }
  get(id) {
    let m = this.cache.get(id);
    if (m) return m;
    const mb = new ModelBuilder();
    const it = S.ITEMS[id];
    let kind = 'sprite';
    if (it && it.block) {
      const d = S.BLOCKS[id];
      const lay = f => S.FTEX[id * 6 + f];
      if (d.shape === S.SH_CROSS || d.shape === S.SH_TORCH) {
        this._sprite(mb, null, lay(0));
      } else if (d.shape === S.SH_SLAB) {
        mb.box(-0.5, -0.5, -0.5, 0.5, 0, 0.5, [0, 1, 2, 3, 4, 5].map(lay)); kind = 'block';
      } else { mb.box(-0.5, -0.5, -0.5, 0.5, 0.5, 0.5, [0, 1, 2, 3, 4, 5].map(lay)); kind = 'block'; }
    } else {
      const ic = this.icons(id);
      this._sprite(mb, ic, -1);
    }
    m = mb.build(this.r); m.kind = kind;
    this.cache.set(id, m);
    return m;
  }
  _sprite(mb, ic, layer) {
    // extrudierte Pixel
    const th = 1 / 32;
    const raw = (x, y) => {
      if (x < 0 || y < 0 || x > 15 || y > 15) return null;
      if (ic) { const i = (y * 16 + x) * 4; return ic.d[i + 3] > 100 ? [ic.d[i] / 255, ic.d[i + 1] / 255, ic.d[i + 2] / 255] : null; }
      return GAME_TEX.layerPixel(layer, x, y);
    };
    const G = [];
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) G.push(raw(x, y));
    const at = (x, y) => (x < 0 || y < 0 || x > 15 || y > 15) ? null : G[y * 16 + x];
    const lum = c => c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15;
    // dunkle Umrisslinien (für die Symbole gedacht) in 3D weicher machen
    const C = G.map((c, i) => {
      if (!c || lum(c) > 0.16) return c;
      const x = i & 15, y = i >> 4;
      if (at(x + 1, y) && at(x - 1, y) && at(x, y + 1) && at(x, y - 1)) return c;
      let r = 0, g = 0, b = 0, n = 0;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) { const q = at(x + ox, y + oy); if (q && lum(q) > 0.16) { r += q[0]; g += q[1]; b += q[2]; n++; } }
      return n ? [r / n * 0.58, g / n * 0.58, b / n * 0.58] : c;
    });
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const c = C[y * 16 + x]; if (!c) continue;
      let F = 16 | 32;
      if (!at(x + 1, y)) F |= 1; if (!at(x - 1, y)) F |= 2; if (!at(x, y - 1)) F |= 4; if (!at(x, y + 1)) F |= 8;
      const x0 = x / 16 - 0.5, x1 = (x + 1) / 16 - 0.5, y1 = (16 - y) / 16 - 0.5, y0 = (15 - y) / 16 - 0.5;
      mb.box(x0, y0, -th, x1, y1, th, -1, c, F);
    }
  }
}

// ---------- Kreaturen-Modelle ----------
function buildMobModels(r) {
  const T = n => S.TEX[n];
  const M = {};
  // Flauschling (eingefärbt über Vertexfarbe -> mehrere Farben)
  M.flausch = {};
  const pastel = { rosa: [1, 0.78, 0.9], minze: [0.72, 1, 0.86], lila: [0.84, 0.76, 1], creme: [1, 0.96, 0.82], himmel: [0.72, 0.88, 1] };
  for (const k in pastel) {
    const c = pastel[k], dk = c.map(v => v * 0.7);
    const mb = new ModelBuilder();
    mb.box(-0.38, 0.12, -0.42, 0.38, 0.78, 0.42, T('wool_white'), c);
    mb.box(-0.3, 0.78, -0.08, -0.14, 0.98, 0.1, T('wool_white'), c);
    mb.box(0.14, 0.78, -0.08, 0.3, 0.98, 0.1, T('wool_white'), c);
    mb.box(-0.24, 0.46, -0.44, -0.1, 0.62, -0.42, -1, [0.08, 0.06, 0.12]);
    mb.box(0.1, 0.46, -0.44, 0.24, 0.62, -0.42, -1, [0.08, 0.06, 0.12]);
    mb.box(-0.21, 0.56, -0.445, -0.16, 0.61, -0.43, -1, [1, 1, 1]);
    mb.box(0.13, 0.56, -0.445, 0.18, 0.61, -0.43, -1, [1, 1, 1]);
    mb.box(-0.34, 0.36, -0.435, -0.24, 0.44, -0.425, -1, [1, 0.55, 0.65]);
    mb.box(0.24, 0.36, -0.435, 0.34, 0.44, -0.425, -1, [1, 0.55, 0.65]);
    mb.box(-0.06, 0.4, -0.44, 0.06, 0.46, -0.425, -1, [0.4, 0.2, 0.25]);
    for (const [fx, fz] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]]) mb.box(fx - 0.09, 0, fz - 0.09, fx + 0.09, 0.14, fz + 0.09, -1, dk);
    M.flausch[k] = mb.build(r);
  }
  M.flauschColors = Object.keys(pastel);
  // Schattling
  const dark = [0.32, 0.24, 0.44], lay = T('basalt');
  M.sBody = new ModelBuilder().box(-0.27, 0.72, -0.16, 0.27, 1.42, 0.16, lay, dark).box(-0.25, 1.42, -0.24, 0.25, 1.88, 0.24, lay, dark)
    .box(-0.25, 1.84, -0.1, -0.12, 2.06, 0.05, lay, dark).box(0.12, 1.84, -0.1, 0.25, 2.06, 0.05, lay, dark).build(r);
  M.sArm = new ModelBuilder().box(-0.08, -0.72, -0.08, 0.08, 0, 0.08, lay, dark).build(r);
  M.sLeg = new ModelBuilder().box(-0.1, -0.72, -0.1, 0.1, 0, 0.1, lay, dark).build(r);
  M.sEyes = new ModelBuilder().box(-0.19, 1.62, -0.25, -0.06, 1.71, -0.235, -1, [1, 0.3, 1]).box(0.06, 1.62, -0.25, 0.19, 1.71, -0.235, -1, [1, 0.3, 1]).build(r);
  // Himmelsrochen
  const sky = [0.6, 0.85, 1.0], skl = T('ice');
  M.rBody = new ModelBuilder().box(-0.55, -0.14, -1.0, 0.55, 0.14, 0.7, skl, sky).box(-0.3, -0.1, -1.25, 0.3, 0.1, -1.0, skl, sky)
    .box(-0.05, -0.05, 0.7, 0.05, 0.05, 2.1, skl, [0.5, 0.7, 0.95]).build(r);
  M.rWing = new ModelBuilder().box(0, -0.05, -0.75, 1.7, 0.05, 0.45, skl, sky).box(1.7, -0.04, -0.5, 2.3, 0.04, 0.2, skl, sky).build(r);
  M.rGlow = new ModelBuilder().box(-0.12, 0.14, -0.7, 0.12, 0.17, -0.45, -1, [0.4, 1, 1]).box(-0.25, 0.14, -0.2, -0.08, 0.17, 0.0, -1, [0.4, 1, 1]).box(0.08, 0.14, -0.2, 0.25, 0.17, 0.0, -1, [0.4, 1, 1])
    .box(-0.42, -0.02, -1.26, -0.28, 0.06, -1.2, -1, [1, 1, 1]).box(0.28, -0.02, -1.26, 0.42, 0.06, -1.2, -1, [1, 1, 1]).build(r);
  // Hand (Arm) – Ärmel der Abenteurerjacke
  const skin = [0.96, 0.76, 0.62];
  M.arms = [];
  M.armFor = i => { i = ((i | 0) % 8 + 8) % 8; const pl = FIGURE_PALS[i]; return M.arms[i] || (M.arms[i] = new ModelBuilder().box(-0.085, -0.085, -0.5, 0.085, 0.085, -0.36, -1, skin).box(-0.1, -0.1, -0.37, 0.1, 0.1, 0.12, -1, pl[0]).box(-0.105, -0.105, -0.4, 0.105, 0.105, -0.34, -1, pl[1]).build(r)); };
  M.arm = M.armFor(0);
  // Spielerfigur (für Drittperson und Mitspieler): Abenteurerin mit Mütze und Fliegerbrille – 8 Farben
  M.figures = [];
  M.figure = i => { i = ((i | 0) % 8 + 8) % 8; return M.figures[i] || (M.figures[i] = buildFigure(r, FIGURE_PALS[i])); };
  const f0 = M.figure(0);
  M.pHead = f0.head; M.pBody = f0.body; M.pArm = f0.arm; M.pLeg = f0.leg;
  M.pPack = new ModelBuilder().box(-0.2, -0.3, 0.13, -0.03, 0.25, 0.32, -1, [0.75, 0.27, 0.23]).box(0.03, -0.3, 0.13, 0.2, 0.25, 0.32, -1, [0.75, 0.27, 0.23])
    .box(-0.18, -0.38, 0.15, -0.05, -0.3, 0.3, -1, [0.3, 0.3, 0.34]).box(0.05, -0.38, 0.15, 0.18, -0.3, 0.3, -1, [0.3, 0.3, 0.34]).build(r);
  return M;
}
// Farben der Spielerfiguren: Jacke, dunkle Jacke, Mütze, Schal
const FIGURE_PALS = [
  [[0.96, 0.46, 0.2], [0.8, 0.34, 0.14], [0.13, 0.55, 0.62], [0.12, 0.74, 0.7]],
  [[0.25, 0.45, 0.95], [0.16, 0.3, 0.72], [0.95, 0.8, 0.2], [0.95, 0.85, 0.3]],
  [[0.3, 0.72, 0.3], [0.2, 0.52, 0.2], [0.55, 0.3, 0.16], [0.95, 0.9, 0.5]],
  [[0.6, 0.36, 0.86], [0.44, 0.24, 0.66], [0.95, 0.5, 0.72], [0.98, 0.75, 0.9]],
  [[0.86, 0.2, 0.22], [0.62, 0.12, 0.14], [0.2, 0.2, 0.25], [0.95, 0.95, 0.95]],
  [[0.95, 0.78, 0.18], [0.78, 0.6, 0.1], [0.25, 0.5, 0.95], [0.3, 0.75, 1.0]],
  [[0.98, 0.5, 0.7], [0.82, 0.34, 0.54], [0.5, 0.9, 0.8], [1.0, 1.0, 1.0]],
  [[0.86, 0.88, 0.92], [0.66, 0.68, 0.74], [0.9, 0.3, 0.2], [0.2, 0.6, 0.95]],
];
function buildFigure(r, pal) {
  const skin = [0.96, 0.76, 0.62], jacket = pal[0], jacketD = pal[1], hat = pal[2], scarf = pal[3], pants = [0.45, 0.42, 0.3], boots = [0.3, 0.2, 0.14];
  const F = {};
  F.head = new ModelBuilder().box(-0.25, 0, -0.25, 0.25, 0.5, 0.25, -1, skin)
    .box(-0.27, 0.3, -0.27, 0.27, 0.56, 0.27, -1, hat).box(-0.08, 0.56, -0.08, 0.08, 0.7, 0.08, -1, [1, 0.85, 0.3])
    .box(-0.28, 0.34, -0.28, 0.28, 0.4, 0.28, -1, [0.18, 0.14, 0.12])
    .box(-0.2, 0.33, -0.3, -0.04, 0.45, -0.27, -1, [1, 0.82, 0.25]).box(0.04, 0.33, -0.3, 0.2, 0.45, -0.27, -1, [1, 0.82, 0.25])
    .box(-0.15, 0.17, -0.26, -0.07, 0.25, -0.25, -1, [0.1, 0.1, 0.15]).box(0.07, 0.17, -0.26, 0.15, 0.25, -0.25, -1, [0.1, 0.1, 0.15])
    .box(-0.08, 0.07, -0.26, 0.08, 0.1, -0.25, -1, [0.75, 0.42, 0.38]).build(r);
  F.body = new ModelBuilder().box(-0.25, -0.38, -0.13, 0.25, 0.38, 0.13, -1, jacket)
    .box(-0.27, 0.24, -0.15, 0.27, 0.38, 0.15, -1, scarf).box(-0.1, -0.05, -0.16, 0.0, 0.24, -0.13, -1, scarf)
    .box(-0.26, -0.3, -0.14, 0.26, -0.22, 0.14, -1, [0.3, 0.2, 0.12]).box(-0.04, -0.31, -0.15, 0.04, -0.21, -0.14, -1, [1, 0.85, 0.3])
    .box(-0.01, -0.22, -0.14, 0.01, 0.24, -0.13, -1, jacketD).build(r);
  F.arm = new ModelBuilder().box(-0.1, -0.7, -0.1, 0.1, -0.55, 0.1, -1, skin).box(-0.12, -0.56, -0.12, 0.12, 0.01, 0.12, -1, jacket).box(-0.125, -0.58, -0.125, 0.125, -0.52, 0.125, -1, jacketD).build(r);
  F.leg = new ModelBuilder().box(-0.12, -0.6, -0.12, 0.12, 0, 0.12, -1, pants).box(-0.13, -0.72, -0.15, 0.13, -0.56, 0.13, -1, boots).build(r);
  return F;
}

// ---------- Objekte ----------
let ENT_ID = 1;
class Entity {
  constructor(type, x, y, z) {
    this.id = ENT_ID++; this.type = type;
    this.x = x; this.y = y; this.z = z; this.vx = 0; this.vy = 0; this.vz = 0;
    this.w = 0.6; this.h = 0.8; this.onGround = false; this.dead = false; this.age = 0;
    this.yaw = Math.random() * Math.PI * 2; this.hp = 10; this.maxHp = 10; this.hurtT = 0; this.inWater = false;
  }
}

class Entities {
  constructor(game) {
    this.game = game;
    this.list = [];
    this.spawnT = 0;
  }
  get world() { return this.game.world; }
  add(e) { this.list.push(e); return e; }
  clear() { this.list.length = 0; }
  count(type) { let n = 0; for (const e of this.list) if (e.type === type && !e.dead) n++; return n; }

  // --- Gegenstände ---
  dropItem(x, y, z, id, n, d, vel) {
    if (!id || n <= 0) return;
    const e = new Entity('item', x, y, z);
    e.item = { id, n, d: d || 0 };
    e.w = 0.25; e.h = 0.25;
    e.vx = vel ? vel[0] : (Math.random() - 0.5) * 3; e.vy = vel ? vel[1] : 3 + Math.random() * 2; e.vz = vel ? vel[2] : (Math.random() - 0.5) * 3;
    e.pickDelay = vel ? 1.2 : 0.4;
    e.spin = Math.random() * 6;
    return this.add(e);
  }
  primeBomb(x, y, z, fuse) {
    const e = new Entity('bomb', x + 0.5, y, z + 0.5);
    e.w = 0.98; e.h = 0.98; e.fuse = fuse; e.vy = fuse > 1 ? 4 : 0;
    this.game.audio.play('ignite', { x, y, z });
    return this.add(e);
  }
  fallingBlock(x, y, z, b) {
    const e = new Entity('fall', x + 0.5, y, z + 0.5);
    e.w = 0.98; e.h = 0.98; e.block = b;
    return this.add(e);
  }
  plasma(x, y, z, dx, dy, dz, owner) {
    const e = new Entity('plasma', x, y, z);
    e.vx = dx * 42; e.vy = dy * 42; e.vz = dz * 42; e.owner = owner; e.w = 0.2; e.h = 0.2;
    return this.add(e);
  }
  spawnMob(type, x, y, z) {
    const e = new Entity(type, x, y, z);
    const M = this.game.models;
    if (type === 'flausch') { e.w = 0.8; e.h = 0.95; e.hp = e.maxHp = 8; e.color = M.flauschColors[(Math.random() * M.flauschColors.length) | 0]; e.speed = 1.6; }
    if (type === 'schattling') { e.w = 0.6; e.h = 1.95; e.hp = e.maxHp = 16; e.speed = 2.9; e.attackT = 0; }
    if (type === 'rochen') { e.w = 1.6; e.h = 0.4; e.hp = e.maxHp = 10; e.speed = 5; e.cx = x; e.cz = z; e.cy = y; e.radius = 10 + Math.random() * 14; e.ang = Math.random() * 6.28; e.dir = Math.random() < 0.5 ? 1 : -1; }
    e.think = 0; e.wanderT = 0; e.tx = x; e.tz = z; e.flee = 0; e.sndT = 2 + Math.random() * 8;
    return this.add(e);
  }

  // --- Schaden an Kreaturen ---
  hurt(e, dmg, fromX, fromZ, kb, remoteKiller) {
    if (e.dead || e.hurtT > 0.35) return false;
    if (e.remote) {
      // Kreatur des Gastgebers: Treffer melden, hier nur Rückmeldung zeigen
      const g = this.game;
      if (g.net && g.net.isClient) g.net.hitMob(e, dmg, fromX, fromZ, kb);
      e.hurtT = 0.5; e.lastHitMe = g.time;
      g.audio.play(e.type === 'flausch' ? 'flausch_hurt' : e.type === 'schattling' ? 'schattling_hurt' : 'rochen', e);
      return true;
    }
    e.hp -= dmg; e.hurtT = 0.5;
    const dx = e.x - fromX, dz = e.z - fromZ, l = Math.hypot(dx, dz) || 1;
    const k = kb === undefined ? 6 : kb;
    e.vx += dx / l * k; e.vz += dz / l * k; if (e.type !== 'rochen') e.vy = Math.max(e.vy, 5);
    const a = this.game.audio;
    if (e.type === 'flausch') { a.play('flausch_hurt', e); e.flee = 5; }
    else if (e.type === 'schattling') a.play('schattling_hurt', e);
    else if (e.type === 'rochen') { a.play('rochen', e); e.flee = 6; }
    if (e.hp <= 0) this.kill(e, !!remoteKiller);
    return true;
  }
  kill(e, noDrop) {
    e.dead = true;
    const g = this.game;
    if (g.net) g.net.onMobKilled(e);
    g.audio.play('poof', e);
    const col = e.type === 'schattling' ? [0.3, 0.15, 0.4, 1] : e.type === 'rochen' ? [0.7, 0.9, 1, 1] : [1, 1, 1, 1];
    for (let i = 0; i < 24; i++) g.parts.emit({ x: e.x + (Math.random() - 0.5) * e.w, y: e.y + Math.random() * e.h, z: e.z + (Math.random() - 0.5) * e.w, vx: (Math.random() - 0.5) * 3, vy: Math.random() * 3, vz: (Math.random() - 0.5) * 3, life: 0.8 + Math.random() * 0.6, size: 0.35, size1: 0.05, col, drag: 2 });
    if (noDrop) return;
    if (e.type === 'flausch') this.dropItem(e.x, e.y + 0.5, e.z, I.fluff, 1 + (Math.random() < 0.5 ? 1 : 0));
    if (e.type === 'schattling') this.dropItem(e.x, e.y + 0.8, e.z, I.shadow, 1 + (Math.random() < 0.3 ? 1 : 0));
    if (e.type === 'rochen') this.dropItem(e.x, e.y, e.z, I.feather, 1 + ((Math.random() * 3) | 0));
  }

  // --- Mehrspieler: Kreaturen des Gastgebers nachbilden ---
  syncGhosts(arr) {
    const g = this.game, M = g.models;
    if (!this.ghosts) this.ghosts = new Map();
    const seen = new Set();
    for (let i = 0; i + 6 < arr.length && i < 7 * 40; i += 7) {
      const id = arr[i], code = arr[i + 1], x = arr[i + 2] / 10, y = arr[i + 3] / 10, z = arr[i + 4] / 10, yaw = arr[i + 5] / 100, fl = arr[i + 6];
      if (![id, code, x, y, z, yaw, fl].every(v => typeof v === 'number' && isFinite(v)) || Math.abs(x) > 3e7 || Math.abs(z) > 3e7 || Math.abs(y) > 1000) continue;
      const type = ['flausch', 'schattling', 'rochen'][code & 3];
      if (!type) continue;
      seen.add(id);
      let e = this.ghosts.get(id);
      if (fl & 4) { // gerade besiegt
        if (e && !e.dead) { this.ghosts.delete(id); this.kill(e, !(g.time - (e.lastHitMe || -99) < 1.5)); }
        continue;
      }
      if (!e || e.dead) {
        e = this.spawnMob(type, x, y, z);
        e.remote = true; e.rid = id; e.yaw = yaw;
        if (type === 'flausch') e.color = M.flauschColors[(code >> 2) % M.flauschColors.length];
        this.ghosts.set(id, e);
      }
      e.tx = x; e.ty = y; e.tz = z; e.tyaw = yaw;
      e.onGround = !!(fl & 2);
      if (fl & 1) e.hurtT = Math.max(e.hurtT, 0.3);
    }
    for (const [id, e] of this.ghosts) if (!seen.has(id)) { this.ghosts.delete(id); e.dead = true; }
  }
  updGhost(e, dt) {
    const k = Math.min(1, dt * 8);
    const ox = e.x, oz = e.z;
    if ((e.tx - e.x) ** 2 + (e.tz - e.z) ** 2 > 100) { e.x = e.tx; e.y = e.ty; e.z = e.tz; }
    else { e.x += (e.tx - e.x) * k; e.y += (e.ty - e.y) * k; e.z += (e.tz - e.z) * k; }
    if (dt > 0) { e.vx = (e.x - ox) / dt; e.vz = (e.z - oz) / dt; }
    let d = e.tyaw - e.yaw; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; e.yaw += d * k;
    if (e.type === 'schattling' && Math.random() < dt * 3) this.game.parts.emit({ x: e.x + (Math.random() - 0.5) * 0.5, y: e.y + Math.random() * 1.8, z: e.z + (Math.random() - 0.5) * 0.5, vy: 0.4, life: 1.2, size: 0.12, size1: 0.02, col: [0.8, 0.3, 1, 1], flags: 1, drag: 1 });
  }
  // nächster Spieler (auch Mitspieler, wenn wir Gastgeber sind)
  target(e) {
    const g = this.game, p = g.player;
    let best = p.dead ? null : p, bd = best ? (p.x - e.x) ** 2 + (p.z - e.z) ** 2 : Infinity;
    if (g.net && g.net.isHost) for (const R of g.net.remotes()) {
      if (R.anim & 32) continue;
      const d = (R.x - e.x) ** 2 + (R.z - e.z) ** 2;
      if (d < bd) { bd = d; best = R; }
    }
    return best;
  }
  nearestD2(x, z) {
    const g = this.game, p = g.player;
    let bd = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (g.net && g.net.isHost) for (const R of g.net.remotes()) bd = Math.min(bd, (R.x - x) ** 2 + (R.z - z) ** 2);
    return bd;
  }

  // --- Strahl gegen Kreaturen ---
  raycast(ox, oy, oz, dx, dy, dz, maxD) {
    let best = null, bd = maxD;
    for (const e of this.list) {
      if (e.dead || (e.type !== 'flausch' && e.type !== 'schattling' && e.type !== 'rochen')) continue;
      const hw = e.w / 2 + 0.05;
      const t = rayBox(ox, oy, oz, dx, dy, dz, e.x - hw, e.y, e.z - hw, e.x + hw, e.y + e.h, e.z + hw);
      if (t !== null && t < bd) { bd = t; best = e; }
    }
    return best ? { e: best, dist: bd } : null;
  }

  // --- Spawnen ---
  spawner(dt) {
    const g = this.game, p = g.player, w = this.world;
    if (g.net && g.net.isClient) return;
    this.spawnT -= dt;
    if (this.spawnT > 0) return;
    this.spawnT = 0.7;
    if (!g.settings.mobs) return;
    const night = g.env.night > 0.6;
    const ang = Math.random() * Math.PI * 2, dist = 20 + Math.random() * 26;
    const x = Math.floor(p.x + Math.cos(ang) * dist), z = Math.floor(p.z + Math.sin(ang) * dist);
    if (!w.isReady(x, z)) return;
    const top = w.topY(x, z);
    if (top < 1) return;
    const ground = w.getBlock(x, top, z);
    const free = boxFree(w, x + 0.5, top + 1, z + 0.5, 0.8, 2);
    const nFl = this.count('flausch'), nSh = this.count('schattling'), nRo = this.count('rochen');
    const r = Math.random();
    if (r < 0.45 && nFl < 7 && free && (ground === B.grass || ground === B.petal_grass || ground === B.snow_grass || ground === B.moss) && top > S.SEA - 2) {
      const k = 1 + ((Math.random() * 3) | 0);
      for (let i = 0; i < k; i++) this.spawnMob('flausch', x + 0.5 + (Math.random() - 0.5) * 2, top + 1.05, z + 0.5 + (Math.random() - 0.5) * 2);
      return;
    }
    if (r < 0.8 && nSh < (g.mode === 'survival' ? 6 : 3)) {
      // nachts an der Oberfläche oder in dunklen Höhlen
      if (night && free && COLH[ground] && !S.LIQ[ground]) { this.spawnMob('schattling', x + 0.5, top + 1.05, z + 0.5); return; }
      const cy = Math.floor(p.y) + ((Math.random() * 16) | 0) - 8;
      if (cy > 2 && cy < top - 4 && COLH[w.getBlock(x, cy - 1, z)] && boxFree(w, x + 0.5, cy, z + 0.5, 0.6, 2)) {
        const L = w.getLight(x, cy, z);
        const bl = Math.max((L >> 4) & 15, (L >> 8) & 15, (L >> 12) & 15);
        if ((L & 15) < 4 && bl < 5) { this.spawnMob('schattling', x + 0.5, cy + 0.02, z + 0.5); return; }
      }
      return;
    }
    if (nRo < 3 && !night) {
      const y = 100 + Math.random() * 30;
      if (w.getBlock(x, Math.floor(y), z) === 0 && Math.abs(p.y - y) < 60) this.spawnMob('rochen', x + 0.5, y, z + 0.5);
    }
  }

  // --- Aktualisieren ---
  update(dt) {
    const g = this.game, w = this.world, p = g.player;
    this.spawner(dt);
    for (const e of this.list) {
      if (e.dead) continue;
      e.age += dt;
      if (e.hurtT > 0) e.hurtT -= dt;
      if (e.remote) { this.updGhost(e, dt); continue; }
      const isMob = e.type === 'flausch' || e.type === 'schattling' || e.type === 'rochen';
      const d2 = isMob ? this.nearestD2(e.x, e.z) : (e.x - p.x) ** 2 + (e.z - p.z) ** 2;
      if (!w.isReady(Math.floor(e.x), Math.floor(e.z))) { if (d2 > 140 * 140) e.dead = true; continue; }
      switch (e.type) {
        case 'item': this.updItem(e, dt); break;
        case 'bomb': this.updBomb(e, dt); break;
        case 'fall': this.updFall(e, dt); break;
        case 'plasma': this.updPlasma(e, dt); break;
        case 'flausch': this.updFlausch(e, dt); break;
        case 'schattling': this.updSchattling(e, dt); break;
        case 'rochen': this.updRochen(e, dt); break;
      }
      if (isMob && d2 > 80 * 80) e.dead = true;
      if (e.y < -20) e.dead = true;
    }
    if (this.list.some(e => e.dead)) this.list = this.list.filter(e => !e.dead);
  }
  _gravity(e, dt, g, drag) {
    const b = this.world.getBlock(Math.floor(e.x), Math.floor(e.y + 0.3), Math.floor(e.z));
    e.inWater = S.LIQ[b] === 1; e.inLava = S.LIQ[b] === 2;
    if (e.inWater || e.inLava) { e.vy -= g * 0.3 * dt; e.vy *= Math.max(0, 1 - 3 * dt); e.vx *= Math.max(0, 1 - 3 * dt); e.vz *= Math.max(0, 1 - 3 * dt); }
    else { e.vy -= g * dt; if (drag) { const k = Math.max(0, 1 - drag * dt); e.vx *= k; e.vz *= k; } }
    if (e.vy < -50) e.vy = -50;
  }
  updItem(e, dt) {
    const g = this.game, p = g.player;
    this._gravity(e, dt, 24, e.onGround ? 8 : 0.5);
    if (e.inWater) e.vy += 30 * dt;
    physStep(this.world, e, dt, 0);
    e.spin += dt * 2;
    if (e.inLava && e.age > 0.2) { e.dead = true; return; }
    if (e.age > 300) { e.dead = true; return; }
    if (e.age < e.pickDelay || p.dead) return;
    const dx = p.x - e.x, dy = (p.y + 0.9) - (e.y + 0.1), dz = p.z - e.z;
    const d = Math.hypot(dx, dy, dz);
    if (d < 2.6) { const k = 14 * dt / Math.max(0.3, d); e.vx += dx * k; e.vy += dy * k + 10 * dt; e.vz += dz * k; }
    if (d < 1.1) {
      const rest = g.inv.add(e.item.id, e.item.n, e.item.d);
      if (rest < e.item.n) { g.audio.play('pop', null, 0.6); g.ui.onPickup(e.item.id, e.item.n - rest); }
      if (rest <= 0) e.dead = true; else e.item.n = rest;
    }
    // zusammenführen
    if ((e.age * 10 | 0) % 7 === 0) for (const o of this.list) {
      if (o === e || o.dead || o.type !== 'item' || o.item.id !== e.item.id || S.ITEMS[e.item.id].stack <= 1) continue;
      if (Math.abs(o.x - e.x) < 0.8 && Math.abs(o.y - e.y) < 0.8 && Math.abs(o.z - e.z) < 0.8 && o.item.n + e.item.n <= 64) { e.item.n += o.item.n; o.dead = true; }
    }
  }
  updBomb(e, dt) {
    this._gravity(e, dt, 24, 4);
    physStep(this.world, e, dt, 0);
    e.fuse -= dt;
    const g = this.game;
    if (Math.random() < dt * 30) g.parts.emit({ x: e.x + (Math.random() - 0.5) * 0.3, y: e.y + 1.05, z: e.z + (Math.random() - 0.5) * 0.3, vx: (Math.random() - 0.5), vy: 2 + Math.random() * 2, vz: (Math.random() - 0.5), life: 0.4, size: 0.12, size1: 0.02, col: [1, 0.7, 0.3, 1], flags: 1, grav: 4 });
    if (e.fuse <= 0) { e.dead = true; if (!e.ghost) g.explode(e.x, e.y + 0.5, e.z, 4.2, { source: 'bomb' }); }
  }
  updFall(e, dt) {
    this._gravity(e, dt, 26, 0);
    const r = physStep(this.world, e, dt, 0);
    if (r.hitY && e.vy === 0 && e.onGround || e.age > 20) {
      e.dead = true;
      const x = Math.floor(e.x), y = Math.floor(e.y + 0.5), z = Math.floor(e.z);
      const cur = this.world.getBlock(x, y, z);
      if (cur === 0 || S.REPL[cur]) this.world.setBlock(x, y, z, e.block);
      else if (this.game.mode === 'survival') this.dropItem(e.x, e.y + 0.5, e.z, e.block, 1);
    }
  }
  updPlasma(e, dt) {
    const g = this.game, w = this.world;
    const sp = Math.hypot(e.vx, e.vy, e.vz), dist = sp * dt;
    const dx = e.vx / sp, dy = e.vy / sp, dz = e.vz / sp;
    const hit = w.raycast(e.x, e.y, e.z, dx, dy, dz, dist, false);
    const mh = this.raycast(e.x, e.y, e.z, dx, dy, dz, dist);
    for (let i = 0; i < 3; i++) g.parts.emit({ x: e.x - dx * i * 0.3, y: e.y - dy * i * 0.3, z: e.z - dz * i * 0.3, vx: (Math.random() - 0.5) * 0.5, vy: (Math.random() - 0.5) * 0.5, vz: (Math.random() - 0.5) * 0.5, life: 0.35, size: 0.35, size1: 0.02, col: [0.3, 1, 0.9, 1], flags: 1 });
    if (mh && (!hit || mh.dist < hit.dist)) {
      this.hurt(mh.e, 8, e.x, e.z, 8);
      g.explode(e.x + dx * mh.dist, e.y + dy * mh.dist, e.z + dz * mh.dist, 1.4, { source: 'plasma', noBlocks: true });
      e.dead = true; return;
    }
    if (hit) { g.explode(e.x + dx * hit.dist, e.y + dy * hit.dist, e.z + dz * hit.dist, 2.2, { source: 'plasma' }); e.dead = true; return; }
    e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt;
    if (e.age > 3) e.dead = true;
  }
  _walk(e, dt, tx, tz, speed) {
    const dx = tx - e.x, dz = tz - e.z, l = Math.hypot(dx, dz);
    if (l > 0.3) {
      const ty = Math.atan2(-dx, -dz);
      let da = ty - e.yaw; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
      e.yaw += da * Math.min(1, dt * 8);
      const acc = e.onGround ? 18 : 4;
      e.vx += (dx / l * speed - e.vx) * Math.min(1, acc * dt);
      e.vz += (dz / l * speed - e.vz) * Math.min(1, acc * dt);
    } else { e.vx *= Math.max(0, 1 - 10 * dt); e.vz *= Math.max(0, 1 - 10 * dt); }
    return l;
  }
  _safeAhead(e) {
    const w = this.world;
    const fx = Math.floor(e.x + e.vx * 0.4), fz = Math.floor(e.z + e.vz * 0.4), fy = Math.floor(e.y);
    for (let k = 0; k < 4; k++) { const b = w.getBlock(fx, fy - 1 - k, fz); if (S.LIQ[b] && k < 2 && e.type !== 'flausch') return false; if (S.LIQ[b] === 2) return false; if (COLH[b]) return true; }
    return false;
  }
  updFlausch(e, dt) {
    const g = this.game, p = this.target(e) || g.player;
    this._gravity(e, dt, 26, e.onGround ? 0 : 0.3);
    if (e.inWater) e.vy += 34 * dt;
    e.wanderT -= dt; e.flee -= dt;
    let speed = e.speed;
    if (e.flee > 0) { const dx = e.x - p.x, dz = e.z - p.z, l = Math.hypot(dx, dz) || 1; e.tx = e.x + dx / l * 6; e.tz = e.z + dz / l * 6; speed = 4.2; }
    else if (e.wanderT <= 0) {
      e.wanderT = 2 + Math.random() * 5;
      if (Math.random() < 0.35) { e.tx = e.x; e.tz = e.z; }
      else { const a = Math.random() * Math.PI * 2, d = 3 + Math.random() * 6; e.tx = e.x + Math.cos(a) * d; e.tz = e.z + Math.sin(a) * d; }
    }
    const l = this._walk(e, dt, e.tx, e.tz, speed);
    if (l > 0.3 && !this._safeAhead(e) && e.flee <= 0) { e.tx = e.x - (e.tx - e.x); e.tz = e.z - (e.tz - e.z); e.vx = -e.vx; e.vz = -e.vz; }
    // hüpfen
    if (e.onGround && l > 0.4) e.vy = 6.5;
    const r = physStep(this.world, e, dt, 0);
    if ((r.hitX || r.hitZ) && e.onGround) e.vy = 8;
    e.sndT -= dt;
    if (e.sndT < 0) { e.sndT = 5 + Math.random() * 12; g.audio.play('flausch', e, 0.6); }
  }
  updSchattling(e, dt) {
    const g = this.game, w = this.world, p = this.target(e) || g.player;
    this._gravity(e, dt, 26, 0);
    if (e.inWater) e.vy += 30 * dt;
    // Sonnenlicht schadet
    const sun = g.env.day > 0.5 && w.skyExposed(Math.floor(e.x), Math.floor(e.y + 1.5), Math.floor(e.z));
    if (sun) {
      e.burn = (e.burn || 0) + dt;
      if (Math.random() < dt * 20) g.parts.emit({ x: e.x + (Math.random() - 0.5) * 0.6, y: e.y + Math.random() * 2, z: e.z + (Math.random() - 0.5) * 0.6, vy: 1.5, life: 1, size: 0.25, size1: 0.6, col: [0.15, 0.1, 0.2, 0.7], drag: 1 });
      if (e.burn > 1) { e.burn = 0; e.hp -= 3; e.hurtT = 0.3; if (e.hp <= 0) { this.kill(e); return; } }
    }
    const dx = p.x - e.x, dz = p.z - e.z, dist = Math.hypot(dx, dz);
    const hunting = g.mode === 'survival' && !p.dead && dist < 28 && Math.abs(p.y - e.y) < 12;
    e.wanderT -= dt;
    let speed = e.speed;
    if (hunting) { e.tx = p.x; e.tz = p.z; }
    else if (e.wanderT <= 0) { e.wanderT = 3 + Math.random() * 4; const a = Math.random() * 6.28; e.tx = e.x + Math.cos(a) * 5; e.tz = e.z + Math.sin(a) * 5; speed = 1.2; }
    else speed = 1.2;
    this._walk(e, dt, e.tx, e.tz, speed);
    const r = physStep(w, e, dt, 0.6);
    if ((r.hitX || r.hitZ) && e.onGround) e.vy = 8.2;
    e.attackT -= dt;
    if (hunting && dist < 1.3 && Math.abs(p.y - e.y) < 1.8 && e.attackT <= 0) {
      e.attackT = 1.0;
      if (p === g.player) p.damage(3, 'Schattling', e.x, e.z);
      else if (g.net) g.net.damagePeer(p.u, 3, 'Schattling', e.x, e.z);
    }
    e.sndT -= dt;
    if (e.sndT < 0) { e.sndT = 4 + Math.random() * 8; g.audio.play('schattling', e, 0.8); }
    if (Math.random() < dt * 3) g.parts.emit({ x: e.x + (Math.random() - 0.5) * 0.5, y: e.y + Math.random() * 1.8, z: e.z + (Math.random() - 0.5) * 0.5, vy: 0.4, life: 1.2, size: 0.12, size1: 0.02, col: [0.8, 0.3, 1, 1], flags: 1, drag: 1 });
  }
  updRochen(e, dt) {
    const g = this.game, w = this.world;
    e.flee -= dt;
    const sp = e.flee > 0 ? 11 : e.speed;
    e.ang += e.dir * sp / e.radius * dt;
    const tx = e.cx + Math.cos(e.ang) * e.radius, tz = e.cz + Math.sin(e.ang) * e.radius;
    const ty = e.cy + Math.sin(e.age * 0.4) * 4;
    const dx = tx - e.x, dy = ty - e.y, dz = tz - e.z, l = Math.hypot(dx, dz) || 1;
    e.vx += (dx / l * sp - e.vx) * Math.min(1, dt * 2); e.vz += (dz / l * sp - e.vz) * Math.min(1, dt * 2); e.vy += (dy - e.vy) * Math.min(1, dt);
    e.yaw = Math.atan2(-e.vx, -e.vz);
    const nx = e.x + e.vx * dt, ny = e.y + e.vy * dt, nz = e.z + e.vz * dt;
    if (COLH[w.getBlock(Math.floor(nx), Math.floor(ny), Math.floor(nz))]) { e.dir = -e.dir; e.cy += 3; e.vx = -e.vx; e.vz = -e.vz; }
    else { e.x = nx; e.y = ny; e.z = nz; }
    e.sndT -= dt;
    if (e.sndT < 0) { e.sndT = 8 + Math.random() * 14; g.audio.play('rochen', e, 0.7); }
    if (Math.random() < dt * 6) g.parts.emit({ x: e.x, y: e.y, z: e.z, vy: -0.3, life: 1.5, size: 0.1, size1: 0.01, col: [0.5, 1, 1, 1], flags: 1 });
  }

  // --- Zeichnen ---
  draw(r, cam) {
    const g = this.game, M = g.models;
    for (const e of this.list) {
      if (e.dead) continue;
      const dx = e.x - cam.x, dy = e.y - cam.y, dz = e.z - cam.z;
      if (dx * dx + dz * dz > (g.far + 8) * (g.far + 8)) continue;
      const light = lightAt(g, e.x, e.y + Math.min(1, e.h * 0.6), e.z);
      const hurt = e.hurtT > 0.2 ? 1 : 0;
      if (e.type === 'item') {
        const m = g.itemModels.get(e.item.id);
        const s = m.kind === 'block' ? 0.28 : 0.42;
        const bob = Math.sin(e.age * 2.5) * 0.06 + 0.2;
        const n = Math.min(3, e.item.n > 1 ? (e.item.n > 16 ? 3 : 2) : 1);
        for (let k = 0; k < n; k++) {
          const mat = M4.mul(M4.trans(dx + k * 0.08, dy + bob + k * 0.06, dz + k * 0.05), M4.mul(M4.rotY(e.spin), M4.scale(s, s, s)));
          r.drawModel(m, mat, light, 0, 0);
        }
      } else if (e.type === 'bomb' || e.type === 'fall') {
        const id = e.type === 'bomb' ? B.bomb : e.block;
        const m = g.itemModels.get(id);
        let s = 1;
        let emis = 0;
        if (e.type === 'bomb') { const f = Math.sin(e.age * (e.fuse < 1 ? 30 : 12)); emis = f > 0.3 ? 1 : 0; s = 1 + Math.max(0, 0.6 - e.fuse) * 0.25; }
        r.drawModel(m, M4.mul(M4.trans(dx, dy + 0.5, dz), M4.scale(s, s, s)), emis ? [2, 2, 2] : light, 0, emis * 0.6);
      } else if (e.type === 'flausch') {
        const hop = e.onGround ? 0 : 1;
        const sq = 1 + (hop ? 0.08 : -0.04) + Math.sin(e.age * 3) * 0.02;
        const mat = M4.mul(M4.trans(dx, dy, dz), M4.mul(M4.rotY(e.yaw), M4.scale(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq))));
        r.drawModel(M.flausch[e.color], mat, light, hurt, 0);
      } else if (e.type === 'schattling') {
        const base = M4.mul(M4.trans(dx, dy, dz), M4.rotY(e.yaw));
        const sp = Math.hypot(e.vx, e.vz), sw = Math.sin(e.age * 9) * Math.min(1, sp / 2) * 0.8;
        r.drawModel(M.sBody, base, light, hurt, 0);
        r.drawModel(M.sEyes, base, [1, 1, 1], 0, 1);
        r.drawModel(M.sArm, M4.mul(base, M4.mul(M4.trans(-0.36, 1.4, 0), M4.rotX(sw - 0.6))), light, hurt, 0);
        r.drawModel(M.sArm, M4.mul(base, M4.mul(M4.trans(0.36, 1.4, 0), M4.rotX(-sw - 0.6))), light, hurt, 0);
        r.drawModel(M.sLeg, M4.mul(base, M4.mul(M4.trans(-0.13, 0.72, 0), M4.rotX(-sw))), light, hurt, 0);
        r.drawModel(M.sLeg, M4.mul(base, M4.mul(M4.trans(0.13, 0.72, 0), M4.rotX(sw))), light, hurt, 0);
      } else if (e.type === 'rochen') {
        const bank = Math.max(-0.5, Math.min(0.5, e.dir * 0.35));
        const base = M4.mul(M4.trans(dx, dy, dz), M4.mul(M4.rotY(e.yaw), M4.rotZ(bank)));
        const flap = Math.sin(e.age * 2.6) * 0.45;
        r.drawModel(M.rBody, base, light, hurt, 0);
        r.drawModel(M.rGlow, base, [1, 1, 1], 0, 1);
        r.drawModel(M.rWing, M4.mul(base, M4.mul(M4.trans(0.5, 0, 0), M4.rotZ(flap))), light, hurt, 0);
        r.drawModel(M.rWing, M4.mul(base, M4.mul(M4.trans(-0.5, 0, 0), M4.mul(M4.rotZ(-flap), M4.scale(-1, 1, 1)))), light, hurt, 0);
      }
    }
  }
}

function rayBox(ox, oy, oz, dx, dy, dz, x0, y0, z0, x1, y1, z1) {
  let tmin = 0, tmax = 1e9;
  const o = [ox, oy, oz], d = [dx, dy, dz], lo = [x0, y0, z0], hi = [x1, y1, z1];
  for (let a = 0; a < 3; a++) {
    if (Math.abs(d[a]) < 1e-9) { if (o[a] < lo[a] || o[a] > hi[a]) return null; continue; }
    let t1 = (lo[a] - o[a]) / d[a], t2 = (hi[a] - o[a]) / d[a];
    if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }
  return tmin;
}
