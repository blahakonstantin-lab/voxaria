/* VOXARIA – Welt: Chunks, Licht (Himmel + RGB), Blockänderungen, Flüssigkeiten, Worker */
'use strict';
const S = VoxShared();
const GEN = VoxGen(S);
const MESH = VoxMesh(S);
const { CH, CV, CA, SEA, NSEC, B, BLOCKS, OPQ, SOLID, SKYDOWN, DECAY, EMIT, LIQ, REPL, PLANT } = S;
const ST_PENDING = 0, ST_GEN = 1, ST_LIGHTING = 2, ST_LIT = 3;

// ---------- Worker-Pool (mit Rückfall auf Hauptthread) ----------
class Jobs {
  constructor() {
    this.workers = [];
    this.cb = new Map();
    this.nextId = 1;
    this.sync = true;
    this.syncGen = null;
    this.queue = [];
    this.pendingJobs = [];
    try {
      if (typeof Worker === 'undefined' || typeof Blob === 'undefined') throw new Error('no worker');
      const src = VoxShared.toString() + '\n' + VoxGen.toString() + '\n' + VoxMesh.toString() + `
const S = VoxShared(), G = VoxGen(S), M = VoxMesh(S); let gen = null, gseed = null;
onmessage = function (e) {
  const m = e.data;
  if (m.t === 'ping') { postMessage({ t: 'pong', id: m.id }); return; }
  if (m.t === 'gen') {
    if (gseed !== m.seed) { gen = G.makeGen(m.seed); gseed = m.seed; }
    const r = gen.generate(m.cx, m.cz);
    postMessage({ t: 'gen', id: m.id, blocks: r.blocks, biomes: r.biomes, heights: r.heights }, [r.blocks.buffer, r.biomes.buffer, r.heights.buffer]);
  } else if (m.t === 'mesh') {
    const r = M.meshSection(m.blocks, m.light);
    postMessage({ t: 'mesh', id: m.id, solid: r.solid, trans: r.trans }, [r.solid.buffer, r.trans.buffer]);
  }
};`;
      const url = URL.createObjectURL(new Blob([src], { type: 'application/javascript' }));
      const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1));
      for (let i = 0; i < n; i++) {
        const w = new Worker(url);
        const rec = { w, busy: 0 };
        w.onmessage = e => this._done(rec, e.data);
        w.onerror = err => { console.warn('Worker-Fehler', err); this._fail(); };
        this.workers.push(rec);
      }
      this.sync = false;
      this.ready = new Promise(res => {
        let ok = false;
        const id = this.nextId++;
        this.cb.set(id, () => { ok = true; res(true); });
        this.workers[0].w.postMessage({ t: 'ping', id });
        setTimeout(() => { if (!ok) { this._fail(); res(false); } }, 4000);
      });
    } catch (e) {
      console.warn('Worker nicht verfügbar, nutze Hauptthread', e);
      this._fail();
      this.ready = Promise.resolve(false);
    }
  }
  _fail() {
    if (this.sync && !this.workers.length) return;
    for (const r of this.workers) try { r.w.terminate(); } catch (e) { /* egal */ }
    this.workers = [];
    this.sync = true;
    // offene Jobs synchron neu starten
    const pending = this.pendingJobs || [];
    this.pendingJobs = [];
    for (const j of pending) this.queue.push(j);
  }
  _done(rec, m) {
    rec.busy--;
    const f = this.cb.get(m.id);
    if (f) { this.cb.delete(m.id); f(m); }
    if (this.pendingJobs) this.pendingJobs = this.pendingJobs.filter(j => j.id !== m.id);
  }
  get load() { let s = 0; for (const r of this.workers) s += r.busy; return s + (this.queue ? this.queue.length : 0); }
  capacity() { return this.sync ? 1 : this.workers.length * 2; }
  post(msg, transfer, cb) {
    const id = this.nextId++;
    msg.id = id;
    this.cb.set(id, cb);
    if (!this.queue) this.queue = [];
    if (!this.pendingJobs) this.pendingJobs = [];
    if (this.sync) { this.queue.push(msg); return; }
    let best = this.workers[0];
    for (const r of this.workers) if (r.busy < best.busy) best = r;
    best.busy++;
    this.pendingJobs.push(msg);
    best.w.postMessage(msg, transfer);
  }
  // synchroner Betrieb: Jobs im Zeitbudget abarbeiten
  runSync(seed, until) {
    if (!this.queue) return;
    while (this.queue.length && performance.now() < until) {
      const m = this.queue.shift();
      let res;
      if (m.t === 'gen') {
        if (!this.syncGen || this.syncSeed !== seed) { this.syncGen = GEN.makeGen(seed); this.syncSeed = seed; }
        const r = this.syncGen.generate(m.cx, m.cz);
        res = { t: 'gen', id: m.id, blocks: r.blocks, biomes: r.biomes, heights: r.heights };
      } else {
        const r = MESH.meshSection(m.blocks, m.light);
        res = { t: 'mesh', id: m.id, solid: r.solid, trans: r.trans };
      }
      const f = this.cb.get(m.id);
      if (f) { this.cb.delete(m.id); f(res); }
    }
  }
}

class Chunk {
  constructor(cx, cz) {
    this.cx = cx; this.cz = cz;
    this.blocks = null; this.light = null; this.biomes = null; this.heights = null;
    this.skyTop = new Int16Array(CA);
    this.state = ST_PENDING;
    this.nb = [null, null, null, null]; // +x, -x, +z, -z
    this.slot = -1;
    this.dirty = 0; this.pend = 0;
    this.ver = new Uint32Array(NSEC); this.applied = new Uint32Array(NSEC);
    this.mesh = new Array(NSEC).fill(null);
    this.lastSeen = 0;
  }
}

const QN = 1 << 21, QM = QN - 1;
const qA = new Int32Array(QN), qR = new Int32Array(QN), qRl = new Uint8Array(QN);

class World {
  constructor(seed, mods) {
    this.seed = seed | 0;
    this.gen = GEN.makeGen(this.seed);
    this.chunks = new Map();
    this.slots = [];
    this.free = [];
    this.mods = mods || new Map();       // Schlüssel -> Map(index -> id)
    this.data = new Map();               // Blockdaten (Truhen): "x,y,z" -> Objekt
    this.jobs = new Jobs();
    this.renderer = null;
    this.lightQ = [];
    this.loadR = 8;
    this.viewR = 7;
    this.center = { cx: 0, cz: 0 };
    this.ticks = [];                     // geplante Blockupdates
    this.tickSet = new Set();
    this.time = 0;
    this.onBlockBreakNatural = null;     // Callback (Pflanzen fallen ab)
    this.onFall = null;                  // Callback für fallende Blöcke
    this.genInflight = 0;
    this.stats = { gen: 0, mesh: 0, light: 0 };
    this.listeners = [];
  }
  static key(cx, cz) { return (cx + 32768) * 65536 + (cz + 32768); }
  getChunk(cx, cz) { return this.chunks.get(World.key(cx, cz)); }
  chunkAt(x, z) { return this.chunks.get(World.key(x >> 4, z >> 4)); }

  getBlock(x, y, z) {
    if (y < 0) return B.bedrock;
    if (y >= CH) return 0;
    const c = this.chunks.get(World.key(x >> 4, z >> 4));
    if (!c || c.state < ST_GEN) return 0;
    return c.blocks[(x & 15) | ((z & 15) << 4) | (y << 8)];
  }
  isReady(x, z) { const c = this.chunks.get(World.key(x >> 4, z >> 4)); return !!c && c.state >= ST_LIT; }
  getLight(x, y, z) {
    if (y >= CH) return 15;
    if (y < 0) return 0;
    const c = this.chunks.get(World.key(x >> 4, z >> 4));
    if (!c || c.state < ST_LIT) return 15;
    return c.light[(x & 15) | ((z & 15) << 4) | (y << 8)];
  }
  biomeAt(x, z) {
    const c = this.chunks.get(World.key(x >> 4, z >> 4));
    if (c && c.biomes) return c.biomes[(x & 15) | ((z & 15) << 4)];
    const o = {}; this.gen.column(x, z, o); return o.b;
  }
  skyExposed(x, y, z) { const c = this.chunks.get(World.key(x >> 4, z >> 4)); if (!c || c.state < ST_GEN) return true; return y > c.skyTop[(x & 15) | ((z & 15) << 4)]; }
  topY(x, z) { const c = this.chunks.get(World.key(x >> 4, z >> 4)); if (!c || c.state < ST_GEN) return -1; return c.skyTop[(x & 15) | ((z & 15) << 4)]; }

  // ---------- Laden/Entladen ----------
  setCenter(px, pz) { this.center.cx = Math.floor(px) >> 4; this.center.cz = Math.floor(pz) >> 4; }
  update(now, budgetMs) {
    const until = now + budgetMs;
    const { cx, cz } = this.center;
    const R = this.loadR;
    // 1) fehlende Chunks anfordern (nächste zuerst)
    if (!this._order || this._orderR !== R) {
      const o = [];
      for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) { const d = dx * dx + dz * dz; if (d <= (R + 0.5) * (R + 0.5)) o.push([dx, dz, d]); }
      o.sort((a, b) => a[2] - b[2]);
      this._order = o; this._orderR = R;
    }
    const cap = this.jobs.capacity() + 2;
    for (const [dx, dz] of this._order) {
      if (this.genInflight >= cap) break;
      const k = World.key(cx + dx, cz + dz);
      if (this.chunks.has(k)) continue;
      this.requestChunk(cx + dx, cz + dz);
    }
    // 2) synchron arbeiten (falls ohne Worker)
    if (this.jobs.sync) this.jobs.runSync(this.seed, now + budgetMs * 0.6);
    // 3) Licht (nächste zuerst)
    if (this.lightQ.length) {
      this.lightQ.sort((a, b) => this._dist(a) - this._dist(b));
      while (this.lightQ.length && performance.now() < until) {
        const ch = this.lightQ.shift();
        if (ch.state !== ST_GEN) continue;
        this.lightChunk(ch);
      }
    }
    // 4) Meshing
    this.scheduleMeshes(until);
    // 5) Blockupdates
    this.runTicks(now);
    // 6) Entladen
    this.unloadFar();
  }
  _dist(ch) { const dx = ch.cx - this.center.cx, dz = ch.cz - this.center.cz; return dx * dx + dz * dz; }

  requestChunk(cx, cz) {
    const ch = new Chunk(cx, cz);
    const k = World.key(cx, cz);
    this.chunks.set(k, ch);
    this.genInflight++;
    this.jobs.post({ t: 'gen', seed: this.seed, cx, cz }, [], m => {
      this.genInflight--;
      if (this.chunks.get(k) !== ch) return; // inzwischen entladen
      this.stats.gen++;
      this.onGenerated(ch, m);
    });
  }
  onGenerated(ch, m) {
    ch.blocks = m.blocks; ch.biomes = m.biomes; ch.heights = m.heights;
    const mods = this.mods.get(World.key(ch.cx, ch.cz));
    if (mods) for (const [i, id] of mods) ch.blocks[i] = id;
    // Himmelshöhe
    for (let ci = 0; ci < CA; ci++) {
      let y = CH - 1;
      while (y >= 0 && SKYDOWN[ch.blocks[ci | (y << 8)]]) y--;
      ch.skyTop[ci] = y;
    }
    ch.slot = this.free.length ? this.free.pop() : this.slots.length;
    this.slots[ch.slot] = ch;
    const n = [this.getChunk(ch.cx + 1, ch.cz), this.getChunk(ch.cx - 1, ch.cz), this.getChunk(ch.cx, ch.cz + 1), this.getChunk(ch.cx, ch.cz - 1)];
    for (let i = 0; i < 4; i++) {
      const o = n[i];
      if (o && o.state >= ST_GEN) { ch.nb[i] = o; o.nb[i ^ 1] = ch; }
    }
    ch.state = ST_GEN;
    this.lightQ.push(ch);
  }

  unloadFar() {
    const { cx, cz } = this.center;
    const R = this.loadR + 2;
    if (this._unloadTick = (this._unloadTick || 0) + 1, this._unloadTick % 30) return;
    for (const [k, ch] of this.chunks) {
      const dx = ch.cx - cx, dz = ch.cz - cz;
      if (dx * dx + dz * dz <= R * R) continue;
      if (ch.state === ST_PENDING) continue; // wartet noch auf Worker
      this.chunks.delete(k);
      for (let i = 0; i < 4; i++) { const o = ch.nb[i]; if (o) o.nb[i ^ 1] = null; ch.nb[i] = null; }
      if (ch.slot >= 0) { this.slots[ch.slot] = null; this.free.push(ch.slot); }
      if (this.renderer) this.renderer.freeChunk(ch);
      ch.state = -1;
      const li = this.lightQ.indexOf(ch); if (li >= 0) this.lightQ.splice(li, 1);
    }
  }

  // ---------- Licht ----------
  lightChunk(ch) {
    const t0 = performance.now();
    ch.state = ST_LIGHTING;
    const L = ch.light = new Uint16Array(CV);
    const Bk = ch.blocks, top = ch.skyTop;
    for (let ci = 0; ci < CA; ci++) for (let y = CH - 1; y > top[ci]; y--) L[ci | (y << 8)] = 15;
    // Himmel
    let h = 0, t = 0;
    const base = ch.slot * CV;
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const ci = x | (z << 4);
      const my = top[ci];
      let m = my;
      const tn = (nx, nz) => {
        if (nx >= 0 && nx < 16 && nz >= 0 && nz < 16) return top[nx | (nz << 4)];
        const o = nx > 15 ? ch.nb[0] : nx < 0 ? ch.nb[1] : nz > 15 ? ch.nb[2] : ch.nb[3];
        if (o && o.state >= ST_LIT) return o.skyTop[(nx & 15) | ((nz & 15) << 4)];
        return my;
      };
      m = Math.max(m, tn(x + 1, z), tn(x - 1, z), tn(x, z + 1), tn(x, z - 1));
      if (m > CH - 2) m = CH - 2;
      for (let y = my + 1; y <= m; y++) { qA[t] = base + (ci | (y << 8)); t = (t + 1) & QM; }
      if (my >= 0 && my < CH - 1 && !OPQ[Bk[ci | (my << 8)]] && m <= my) { qA[t] = base + (ci | ((my + 1) << 8)); t = (t + 1) & QM; }
    }
    t = this._pushBorders(ch, 0, t);
    this._qh = h; this._qt = t;
    this.propagate(0);
    // Blocklicht
    const emitters = [];
    for (let i = 0; i < CV; i++) { const e = EMIT[Bk[i]]; if (e) { L[i] |= e; emitters.push(i); } }
    for (let c = 1; c <= 3; c++) {
      const sh = c * 4;
      h = 0; t = 0;
      for (const i of emitters) if ((L[i] >> sh) & 15) { qA[t] = base + i; t = (t + 1) & QM; }
      t = this._pushBorders(ch, sh, t);
      this._qh = h; this._qt = t;
      this.propagate(sh);
    }
    ch.state = ST_LIT;
    ch.dirty = (1 << NSEC) - 1;
    this.stats.light += performance.now() - t0;
  }
  _pushBorders(ch, sh, t) {
    const sides = [[ch.nb[0], 0, 1, 0], [ch.nb[1], 15, 1, 0], [ch.nb[2], 0, 0, 1], [ch.nb[3], 15, 0, 1]];
    // nb[0] (+x): seine x=0-Kante; nb[1] (-x): x=15; nb[2] (+z): z=0; nb[3] (-z): z=15
    for (let s = 0; s < 4; s++) {
      const o = sides[s][0];
      if (!o || o.state < ST_LIT) continue;
      const L = o.light, ob = o.slot * CV;
      for (let y = 0; y < CH; y++) for (let k = 0; k < 16; k++) {
        const i = s < 2 ? (sides[s][1] | (k << 4) | (y << 8)) : (k | (sides[s][1] << 4) | (y << 8));
        if (((L[i] >> sh) & 15) > 1) { qA[t] = ob + i; t = (t + 1) & QM; }
      }
    }
    return t;
  }

  propagate(sh) {
    let h = this._qh, t = this._qt;
    const slots = this.slots;
    while (h !== t) {
      const e = qA[h]; h = (h + 1) & QM;
      const slot = (e / CV) | 0, i = e - slot * CV;
      const ch = slots[slot];
      if (!ch) continue;
      const lv = (ch.light[i] >> sh) & 15;
      if (lv <= 1) continue;
      const x = i & 15, z = (i >> 4) & 15, y = i >> 8;
      let o, ni;
      // +x
      if (x < 15) { o = ch; ni = i + 1; } else { o = ch.nb[0]; ni = i - 15; }
      if (o) t = this._vis(o, ni, lv, sh, false, t);
      if (x > 0) { o = ch; ni = i - 1; } else { o = ch.nb[1]; ni = i + 15; }
      if (o) t = this._vis(o, ni, lv, sh, false, t);
      if (z < 15) { o = ch; ni = i + 16; } else { o = ch.nb[2]; ni = i - 240; }
      if (o) t = this._vis(o, ni, lv, sh, false, t);
      if (z > 0) { o = ch; ni = i - 16; } else { o = ch.nb[3]; ni = i + 240; }
      if (o) t = this._vis(o, ni, lv, sh, false, t);
      if (y < CH - 1) t = this._vis(ch, i + 256, lv, sh, false, t);
      if (y > 0) t = this._vis(ch, i - 256, lv, sh, true, t);
    }
    this._qh = h; this._qt = t;
  }
  _vis(ch, i, lv, sh, down, t) {
    if (ch.state < ST_LIGHTING) return t;
    const b = ch.blocks[i];
    if (OPQ[b]) return t;
    const nl = (sh === 0 && down && lv === 15 && SKYDOWN[b]) ? 15 : lv - DECAY[b];
    const L = ch.light, cur = (L[i] >> sh) & 15;
    if (cur >= nl) return t;
    L[i] = (L[i] & ~(15 << sh)) | (nl << sh);
    this.markDirty(ch, i);
    qA[t] = ch.slot * CV + i;
    return (t + 1) & QM;
  }

  // Licht nach Blockänderungen neu berechnen (Liste von [chunk, index, alterBlock])
  relight(list) {
    const reseed = [];
    for (let c = 0; c < 4; c++) {
      const sh = c * 4;
      let rh = 0, rt = 0, at = 0;
      reseed.length = 0;
      for (const [ch, i] of list) {
        const L = ch.light, lv = (L[i] >> sh) & 15;
        if (lv > 0) { L[i] &= ~(15 << sh); qR[rt] = ch.slot * CV + i; qRl[rt] = lv; rt = (rt + 1) & QM; this.markDirty(ch, i); }
      }
      // Entfernen
      const slots = this.slots;
      while (rh !== rt) {
        const e = qR[rh], lv = qRl[rh]; rh = (rh + 1) & QM;
        const slot = (e / CV) | 0, i = e - slot * CV;
        const ch = slots[slot]; if (!ch) continue;
        const x = i & 15, z = (i >> 4) & 15, y = i >> 8;
        for (let d = 0; d < 6; d++) {
          let o = ch, ni;
          if (d === 0) { if (x < 15) ni = i + 1; else { o = ch.nb[0]; ni = i - 15; } }
          else if (d === 1) { if (x > 0) ni = i - 1; else { o = ch.nb[1]; ni = i + 15; } }
          else if (d === 2) { if (z < 15) ni = i + 16; else { o = ch.nb[2]; ni = i - 240; } }
          else if (d === 3) { if (z > 0) ni = i - 16; else { o = ch.nb[3]; ni = i + 240; } }
          else if (d === 4) { if (y >= CH - 1) continue; ni = i + 256; }
          else { if (y <= 0) continue; ni = i - 256; }
          if (!o || o.state < ST_LIGHTING) continue;
          const L = o.light, cur = (L[ni] >> sh) & 15;
          if (cur === 0) continue;
          if (cur < lv || (sh === 0 && d === 5 && lv === 15 && cur === 15)) {
            L[ni] &= ~(15 << sh);
            this.markDirty(o, ni);
            qR[rt] = o.slot * CV + ni; qRl[rt] = cur; rt = (rt + 1) & QM;
            if (sh && ((EMIT[o.blocks[ni]] >> sh) & 15)) reseed.push(o, ni);
          } else {
            qA[at] = o.slot * CV + ni; at = (at + 1) & QM;
          }
        }
      }
      // neue Quellen + Nachbarn
      for (let k = 0; k < reseed.length; k += 2) {
        const o = reseed[k], ni = reseed[k + 1];
        const em = (EMIT[o.blocks[ni]] >> sh) & 15;
        const L = o.light;
        if (((L[ni] >> sh) & 15) < em) { L[ni] = (L[ni] & ~(15 << sh)) | (em << sh); this.markDirty(o, ni); }
        qA[at] = o.slot * CV + ni; at = (at + 1) & QM;
      }
      for (const [ch, i] of list) {
        const b = ch.blocks[i];
        if (sh) {
          const em = (EMIT[b] >> sh) & 15;
          if (em) { const L = ch.light; if (((L[i] >> sh) & 15) < em) L[i] = (L[i] & ~(15 << sh)) | (em << sh); qA[at] = ch.slot * CV + i; at = (at + 1) & QM; }
        } else if (i >> 8 === CH - 1 && SKYDOWN[b]) {
          ch.light[i] |= 15; qA[at] = ch.slot * CV + i; at = (at + 1) & QM;
        }
        if (!OPQ[b]) {
          const x = i & 15, z = (i >> 4) & 15, y = i >> 8;
          const nbs = [
            x < 15 ? [ch, i + 1] : [ch.nb[0], i - 15], x > 0 ? [ch, i - 1] : [ch.nb[1], i + 15],
            z < 15 ? [ch, i + 16] : [ch.nb[2], i - 240], z > 0 ? [ch, i - 16] : [ch.nb[3], i + 240],
            y < CH - 1 ? [ch, i + 256] : [null, 0], y > 0 ? [ch, i - 256] : [null, 0]
          ];
          for (const [o, ni] of nbs) if (o && o.state >= ST_LIGHTING && ((o.light[ni] >> sh) & 15) > 0) { qA[at] = o.slot * CV + ni; at = (at + 1) & QM; }
        }
      }
      this._qh = 0; this._qt = at;
      this.propagate(sh);
    }
  }

  // Abschnitte markieren, die einen Voxel (inkl. Polsterung) enthalten
  markDirty(ch, i) {
    const x = i & 15, z = (i >> 4) & 15, y = i >> 8, s = y >> 4, ly = y & 15;
    let m = 1 << s;
    if (ly === 0 && s > 0) m |= 1 << (s - 1);
    else if (ly === 15 && s < NSEC - 1) m |= 1 << (s + 1);
    ch.dirty |= m;
    const ex = x === 15 ? ch.nb[0] : x === 0 ? ch.nb[1] : null;
    const ez = z === 15 ? ch.nb[2] : z === 0 ? ch.nb[3] : null;
    if (ex) ex.dirty |= m;
    if (ez) ez.dirty |= m;
    if (ex && ez) { const d = z === 15 ? ex.nb[2] : ex.nb[3]; if (d) d.dirty |= m; }
  }

  // ---------- Meshing ----------
  neighborsLit(ch) {
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const o = this.getChunk(ch.cx + dx, ch.cz + dz);
      if (!o || o.state < ST_LIT) return false;
    }
    return true;
  }
  scheduleMeshes(until) {
    if (!this.renderer) return;
    const { cx, cz } = this.center;
    const R = this.viewR;
    if (!this._morder || this._morderR !== R) {
      const o = [];
      for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) { const d = dx * dx + dz * dz; if (d <= (R + 0.5) * (R + 0.5)) o.push([dx, dz, d]); }
      o.sort((a, b) => a[2] - b[2]);
      this._morder = o; this._morderR = R;
    }
    let cap = this.jobs.sync ? 1e9 : this.jobs.capacity() * 3 - this.jobs.load;
    for (const [dx, dz] of this._morder) {
      if (performance.now() > until || cap <= 0) break;
      const ch = this.getChunk(cx + dx, cz + dz);
      if (!ch || ch.state < ST_LIT || !(ch.dirty & ~ch.pend)) continue;
      if (!this.neighborsLit(ch)) continue;
      for (let s = 0; s < NSEC && cap > 0; s++) {
        const bit = 1 << s;
        if (!(ch.dirty & bit) || (ch.pend & bit)) continue;
        this.meshSection(ch, s, this.jobs.sync);
        cap--;
      }
    }
  }
  meshSection(ch, s, now) {
    const bit = 1 << s;
    ch.dirty &= ~bit;
    const ver = ++ch.ver[s];
    const pb = new Uint8Array(5832), pl = new Uint16Array(5832);
    this.buildPad(ch, s, pb, pl);
    if (this.xray && typeof xrayPad === 'function') xrayPad(pb, pl);
    if (now) {
      const r = MESH.meshSection(pb, pl);
      this._applyMesh(ch, s, ver, r.solid, r.trans);
      return;
    }
    ch.pend |= bit;
    this.jobs.post({ t: 'mesh', blocks: pb, light: pl }, [], m => {
      ch.pend &= ~bit;
      if (ch.state < 0) return;
      this._applyMesh(ch, s, ver, m.solid, m.trans);
    });
  }
  _applyMesh(ch, s, ver, solid, trans) {
    if (ver <= ch.applied[s]) return;
    ch.applied[s] = ver;
    this.stats.mesh++;
    if (this.renderer) this.renderer.uploadSection(ch, s, solid, trans);
  }
  // dringende Abschnitte sofort (z. B. nach Spieler-Edit)
  flushNear(x, z) {
    const cx = x >> 4, cz = z >> 4;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const ch = this.getChunk(cx + dx, cz + dz);
      if (!ch || ch.state < ST_LIT || !ch.dirty || !this.neighborsLit(ch)) continue;
      for (let s = 0; s < NSEC; s++) if (ch.dirty & (1 << s)) this.meshSection(ch, s, true);
    }
  }
  buildPad(ch, s, pb, pl) {
    const cs = [];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) cs.push(this.getChunk(ch.cx + dx, ch.cz + dz));
    const y0 = s * 16;
    for (let y = -1; y <= 16; y++) {
      const wy = y0 + y;
      const prow = (y + 1) * 324;
      if (wy < 0) { pb.fill(B.bedrock, prow, prow + 324); pl.fill(0, prow, prow + 324); continue; }
      if (wy >= CH) { pb.fill(0, prow, prow + 324); pl.fill(15, prow, prow + 324); continue; }
      for (let z = -1; z <= 16; z++) {
        const rz = z < 0 ? 0 : z > 15 ? 2 : 1;
        const lz = z & 15;
        const p = prow + (z + 1) * 18;
        const src = (lz << 4) | (wy << 8);
        const cW = cs[rz * 3], cC = cs[rz * 3 + 1], cE = cs[rz * 3 + 2];
        pb[p] = cW.blocks[src | 15]; pl[p] = cW.light[src | 15];
        pb.set(cC.blocks.subarray(src, src + 16), p + 1);
        pl.set(cC.light.subarray(src, src + 16), p + 1);
        pb[p + 17] = cE.blocks[src]; pl[p + 17] = cE.light[src];
      }
    }
  }

  // Röntgenblick an/aus: alle geladenen Abschnitte neu bauen
  setXray(on) {
    on = !!on;
    if (this.xray === on) return;
    this.xray = on;
    for (const ch of this.chunks.values()) if (ch.state >= ST_LIT) ch.dirty = (1 << NSEC) - 1;
  }
  // Änderung von einem anderen Spieler: sofort, oder vormerken, falls der Chunk noch nicht geladen ist
  applyEdit(x, y, z, id) {
    if (y < 0 || y >= CH || id < 0 || id > 255 || !BLOCKS[id]) return false;
    const k = World.key(x >> 4, z >> 4), ch = this.chunks.get(k);
    if (ch && ch.state >= ST_LIT) return this.setBlock(x, y, z, id);
    const i = (x & 15) | ((z & 15) << 4) | (y << 8);
    if (ch && ch.state >= ST_GEN && ch.blocks) { ch.blocks[i] = id; this._updateSkyTop(ch, i); }
    let m = this.mods.get(k);
    if (!m) { m = new Map(); this.mods.set(k, m); }
    m.set(i, id);
    this.modsDirty = true;
    return true;
  }

  // ---------- Blockänderungen ----------
  setBlock(x, y, z, id, opts) {
    if (y < 0 || y >= CH) return false;
    const ch = this.chunks.get(World.key(x >> 4, z >> 4));
    if (!ch || ch.state < ST_LIT) return false;
    const i = (x & 15) | ((z & 15) << 4) | (y << 8);
    const old = ch.blocks[i];
    if (old === id) return false;
    ch.blocks[i] = id;
    this._recordMod(ch, i, id);
    this._updateSkyTop(ch, i);
    this.relight([[ch, i, old]]);
    this.markDirty(ch, i);
    if (!opts || !opts.noTick) this.notifyAround(x, y, z);
    for (const f of this.listeners) f(x, y, z, old, id);
    return true;
  }
  // viele Blöcke auf einmal (Explosion)
  setMany(list) {
    const changed = [];
    for (const [x, y, z, id] of list) {
      if (y < 0 || y >= CH) continue;
      const ch = this.chunks.get(World.key(x >> 4, z >> 4));
      if (!ch || ch.state < ST_LIT) continue;
      const i = (x & 15) | ((z & 15) << 4) | (y << 8);
      const old = ch.blocks[i];
      if (old === id) continue;
      ch.blocks[i] = id;
      this._recordMod(ch, i, id);
      changed.push([ch, i, old, x, y, z]);
    }
    for (const c of changed) this._updateSkyTop(c[0], c[1]);
    if (changed.length) this.relight(changed);
    for (const c of changed) { this.markDirty(c[0], c[1]); this.notifyAround(c[3], c[4], c[5]); }
    return changed.length;
  }
  _recordMod(ch, i, id) {
    const k = World.key(ch.cx, ch.cz);
    let m = this.mods.get(k);
    if (!m) { m = new Map(); this.mods.set(k, m); }
    m.set(i, id);
    this.modsDirty = true;
  }
  _updateSkyTop(ch, i) {
    const ci = i & 255, y = i >> 8;
    const top = ch.skyTop[ci];
    if (!SKYDOWN[ch.blocks[i]]) { if (y > top) ch.skyTop[ci] = y; }
    else if (y === top) { let yy = y - 1; while (yy >= 0 && SKYDOWN[ch.blocks[ci | (yy << 8)]]) yy--; ch.skyTop[ci] = yy; }
  }

  // ---------- geplante Updates: Pflanzen, Sand, Flüssigkeiten ----------
  notifyAround(x, y, z) {
    this.schedule(x, y, z, 0);
    this.schedule(x + 1, y, z, 0); this.schedule(x - 1, y, z, 0);
    this.schedule(x, y + 1, z, 0); this.schedule(x, y - 1, z, 0);
    this.schedule(x, y, z + 1, 0); this.schedule(x, y, z - 1, 0);
  }
  schedule(x, y, z, delay) {
    if (y < 0 || y >= CH) return;
    const k = x + ',' + y + ',' + z;
    if (this.tickSet.has(k)) return;
    this.tickSet.add(k);
    this.ticks.push({ x, y, z, at: this.time + delay, k });
  }
  runTicks() {
    if (!this.ticks.length) return;
    let n = 0;
    const keep = [];
    const list = this.ticks;
    this.ticks = [];
    for (const t of list) {
      if (t.at > this.time || n > 400) { keep.push(t); continue; }
      this.tickSet.delete(t.k);
      n++;
      this.tickBlock(t.x, t.y, t.z);
    }
    for (const t of keep) this.ticks.push(t);
  }
  liquidLevel(id) {
    if (id === B.water || id === B.lava) return 0;
    if (id >= 100 && id <= 106) return id - 99;
    if (id >= 107 && id <= 109) return id - 106;
    return -1;
  }
  liquidId(kind, lvl) { if (kind === 1) return lvl === 0 ? B.water : 99 + lvl; return lvl === 0 ? B.lava : 106 + lvl; }
  tickBlock(x, y, z) {
    if (!this.isReady(x, z)) return;
    const b = this.getBlock(x, y, z);
    const d = BLOCKS[b];
    if (!d) return;
    // Pflanzen brauchen Halt
    if (PLANT[b]) {
      const below = this.getBlock(x, y - 1, z);
      const above = this.getBlock(x, y + 1, z);
      const isCluster = d.key.startsWith('cluster');
      const ok = SOLID[below] && !LIQ[below] || (isCluster && SOLID[above]);
      if (!ok) { this.setBlock(x, y, z, 0); if (this.onBlockBreakNatural) this.onBlockBreakNatural(x, y, z, b); }
      return;
    }
    if (d.fall) {
      const below = this.getBlock(x, y - 1, z);
      if (y > 0 && (below === 0 || REPL[below])) {
        if (this.onFall && this.onFall(x, y, z, b)) return;
        let yy = y - 1;
        while (yy > 0) { const bb = this.getBlock(x, yy - 1, z); if (bb === 0 || REPL[bb]) yy--; else break; }
        this.setBlock(x, y, z, 0);
        this.setBlock(x, yy, z, b);
      }
      return;
    }
    const kind = LIQ[b];
    if (!kind) return;
    this.tickLiquid(x, y, z, b, kind);
  }
  tickLiquid(x, y, z, b, kind) {
    const lvl = this.liquidLevel(b);
    const maxL = kind === 1 ? 7 : 3;
    const delay = kind === 1 ? 0.25 : 1.2;
    const isSame = id => LIQ[id] === kind;
    const above = this.getBlock(x, y + 1, z);
    // Halt prüfen (fließende Blöcke)
    if (lvl > 0) {
      let support = isSame(above);
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      if (!support) for (const [dx, dz] of dirs) { const n = this.getBlock(x + dx, y, z + dz); if (isSame(n) && this.liquidLevel(n) < lvl) { support = true; break; } }
      if (!support) {
        const nl = lvl + 1;
        if (nl > maxL) this.setBlock(x, y, z, 0); else { this.setBlock(x, y, z, this.liquidId(kind, nl), { noTick: true }); this.schedule(x, y, z, delay); }
        this.notifyAround(x, y, z);
        return;
      }
    }
    // Wasser trifft Lava
    const other = kind === 1 ? 2 : 1;
    const dirs6 = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]];
    if (kind === 2) {
      for (const [dx, dy, dz] of dirs6) {
        const n = this.getBlock(x + dx, y + dy, z + dz);
        if (LIQ[n] === other) { this.setBlock(x, y, z, lvl === 0 ? B.obsidian : B.cobble); return; }
      }
    }
    // nach unten fließen
    const below = this.getBlock(x, y - 1, z);
    if (y > 0 && (below === 0 || (REPL[below] && !LIQ[below]))) {
      this.setBlock(x, y - 1, z, this.liquidId(kind, Math.min(maxL, Math.max(1, kind === 1 ? 1 : lvl + 1))), { noTick: true });
      this.schedule(x, y - 1, z, delay);
      return;
    }
    if (LIQ[below] === other) {
      if (kind === 1) this.setBlock(x, y - 1, z, this.liquidLevel(below) === 0 ? B.obsidian : B.stone);
      return;
    }
    if (isSame(below) && lvl > 0) return;
    // seitlich ausbreiten
    const nl = lvl + 1;
    if (nl > maxL) return;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = this.getBlock(x + dx, y, z + dz);
      if (n === 0 || (REPL[n] && !LIQ[n])) {
        if (n !== 0 && this.onBlockBreakNatural) this.onBlockBreakNatural(x + dx, y, z + dz, n);
        this.setBlock(x + dx, y, z + dz, this.liquidId(kind, nl), { noTick: true });
        this.schedule(x + dx, y, z + dz, delay);
      } else if (isSame(n) && this.liquidLevel(n) > nl) {
        this.setBlock(x + dx, y, z + dz, this.liquidId(kind, nl), { noTick: true });
        this.schedule(x + dx, y, z + dz, delay);
      } else if (kind === 1 && LIQ[n] === 2) {
        this.setBlock(x + dx, y, z + dz, this.liquidLevel(n) === 0 ? B.obsidian : B.cobble);
      }
    }
  }

  // ---------- Strahlverfolgung ----------
  raycast(ox, oy, oz, dx, dy, dz, maxD, pickLiquid) {
    let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
    const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    const tdx = Math.abs(1 / dx), tdy = Math.abs(1 / dy), tdz = Math.abs(1 / dz);
    let tx = (dx > 0 ? x + 1 - ox : ox - x) * tdx, ty = (dy > 0 ? y + 1 - oy : oy - y) * tdy, tz = (dz > 0 ? z + 1 - oz : oz - z) * tdz;
    let face = -1, t = 0;
    for (let k = 0; k < 256 && t <= maxD; k++) {
      const b = this.getBlock(x, y, z);
      if (b && (pickLiquid ? true : !LIQ[b])) {
        const sh = S.SHAPE[b];
        let hit = true;
        if (sh === S.SH_SLAB) { // genauer Test gegen untere Hälfte
          const hy = oy + dy * t - y;
          if (hy > 0.5 + 1e-4) { const tt = (y + 0.5 - oy) / dy; hit = dy < 0 && tt <= Math.min(tx, ty, tz) + 1e-6; if (hit) { t = tt; face = 2; } }
        }
        if (hit) return { x, y, z, b, face, dist: t, px: x + (face === 0 ? 1 : face === 1 ? -1 : 0), py: y + (face === 2 ? 1 : face === 3 ? -1 : 0), pz: z + (face === 4 ? 1 : face === 5 ? -1 : 0) };
      }
      if (tx < ty && tx < tz) { x += sx; t = tx; tx += tdx; face = sx > 0 ? 1 : 0; }
      else if (ty < tz) { y += sy; t = ty; ty += tdy; face = sy > 0 ? 3 : 2; }
      else { z += sz; t = tz; tz += tdz; face = sz > 0 ? 5 : 4; }
      if (y < -1 || y > CH + 1) break;
    }
    return null;
  }

  // ---------- Speichern ----------
  serializeMods() {
    const out = {};
    for (const [k, m] of this.mods) {
      if (!m.size) continue;
      const bytes = new Uint8Array(m.size * 3);
      let j = 0;
      for (const [i, id] of m) { bytes[j++] = i & 255; bytes[j++] = (i >> 8) & 255; bytes[j++] = id; }
      out[k] = b64(bytes);
    }
    return out;
  }
  static parseMods(obj) {
    const mods = new Map();
    if (!obj) return mods;
    for (const k in obj) {
      const bytes = unb64(obj[k]);
      const m = new Map();
      for (let j = 0; j + 2 < bytes.length; j += 3) m.set(bytes[j] | (bytes[j + 1] << 8), bytes[j + 2]);
      mods.set(+k, m);
    }
    return mods;
  }
}
function b64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); }
function unb64(str) { const s = atob(str); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; }
