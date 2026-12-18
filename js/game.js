/* VOXARIA – Spielablauf: Welten, Eingabe, Abbauen/Bauen, Umgebung, Wetter, Speichern */
'use strict';

// ---------- Speicher (mit Rückfall auf Arbeitsspeicher) ----------
const STORE = {
  ok: true, mem: Object.create(null),
  get(k) { try { const v = localStorage.getItem(k); if (v !== null) return v; } catch (e) { this.ok = false; } return k in this.mem ? this.mem[k] : null; },
  set(k, v) { this.mem[k] = v; try { localStorage.setItem(k, v); return true; } catch (e) { this.ok = false; return false; } },
  del(k) { delete this.mem[k]; try { localStorage.removeItem(k); } catch (e) { /* egal */ } },
};
function strHash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h | 0; }
const DAY_LEN = 1200; // Sekunden pro Tag
const COLD = new Set([GEN.BI.SNOW, GEN.BI.PEAKS, GEN.BI.FROZEN_OCEAN, GEN.BI.TAIGA]);
let GAME_TEX = null;

class Game {
  constructor() {
    this.canvas = $('c');
    this.settings = Object.assign({ view: 7, fov: 75, sens: 1, res: 1, music: 0.45, sfx: 0.9, bloom: true, bob: true, invY: false, mobs: true, fps: false, keepInv: true }, this.loadJSON('voxaria.settings') || {});
    this.audio = new VoxAudio();
    this.audio.vol.music = this.settings.music; this.audio.vol.sfx = this.settings.sfx;
    this.time = 0; this.state = 'boot'; this.mode = 'survival'; this.sel = 0;
    this.inv = new Inventory(36);
    this.inv.onChange = () => { if (this.ui) this.ui.dirty = true; };
    this.keys = Object.create(null);
    this.inp = { fwd: 0, back: 0, left: 0, right: 0, jump: 0, sneak: 0, sprint: 0, jumpPressed: false, joyX: 0, joyY: 0 };
    this.mouseL = false; this.mouseR = false;
    this.shake = 0; this.flash = 0; this.portalFx = 0; this.swing = 0; this.view3 = false; this.hideHud = false;
    this.tod = 0.3; this.wid = null; this.meta = null;
    this.weather = { type: 'klar', t: 200, rain: 0, nextBolt: 5, bolt: null };
    this.env = { dayLight: 1, skyLightCol: [1, 1, 1], minLight: 0.03, day: 1, night: 0 };
    this.chests = new Map(); this.portals = [];
    this.fpsAcc = 0; this.fpsN = 0; this.fps = 60;
    this.delayed = [];
    this.touch = (('ontouchstart' in window) || navigator.maxTouchPoints > 0) && matchMedia('(pointer: coarse)').matches;
    document.body.classList.toggle('touch', this.touch);
    if (this.touch) $('invHint').textContent = 'Antippen: aufnehmen und ablegen';
  }
  loadJSON(k) { try { const v = STORE.get(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
  saveSettings() { STORE.set('voxaria.settings', JSON.stringify(this.settings)); }

  // ---------- Start ----------
  boot(hot) {
    this.hot = hot || {};
    try { this.r = new Renderer(this.canvas); }
    catch (e) {
      console.error(e);
      $('loadTxt').textContent = 'Dein Browser kann leider kein WebGL2 – probiere einen aktuellen Chrome, Edge, Firefox oder Safari.';
      return;
    }
    this.tex = VoxTextures(S);
    this.r.setTextures(this.tex);
    GAME_TEX = { layerPixel: (l, x, y) => { const i = l * 1024 + (y * 16 + x) * 4, d = this.tex.layers; return d[i + 3] > 100 ? [d[i] / 255, d[i + 1] / 255, d[i + 2] / 255] : null; } };
    this.models = buildMobModels(this.r);
    this.itemModels = new ItemModels(this.r, id => this.tex.iconFor(id));
    this.crack = [];
    for (let i = 0; i < 8; i++) this.crack.push(new ModelBuilder().box(-0.5, -0.5, -0.5, 0.5, 0.5, 0.5, S.TEX['crack_' + i]).build(this.r));
    this.parts = new Particles(7000);
    this.ui = new UI(this);
    this.ui.init();
    this.entities = new Entities(this);
    this.player = new Player(this);
    this.applySettings();
    this.bindInput();
    // Hintergrundwelt fürs Menü
    this.menuWorld(1337);
    this.state = 'menuload';
    this.last = performance.now();
    requestAnimationFrame(t => this.frame(t));
    try { window.claude?.hot?.snapshot?.(() => this.snapshot()); } catch (e) { /* egal */ }
    addEventListener('pagehide', () => this.save());
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.save(); if (this.state === 'play') this.pause(); } });
    addEventListener('resize', () => this.applySettings());
  }
  snapshot() {
    const s = { wid: this.wid, play: !!this.wid };
    if (!STORE.ok && this.wid) { try { const d = this.saveData(); const j = JSON.stringify(d); if (j.length < 1500000) s.save = d; } catch (e) { /* egal */ } }
    return s;
  }
  applySettings() {
    const s = this.settings;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.round(innerWidth * dpr));
    this.canvas.height = Math.max(1, Math.round(innerHeight * dpr));
    if (this.r) { this.r.scale = s.res * Math.min(1, 1.5 / dpr); this.r.bloom = s.bloom; }
    if (this.world) { this.world.viewR = s.view; this.world.loadR = s.view + 1; }
    $('debug').classList.toggle('hide', !(this.debug || s.fps));
  }
  disposeWorld() {
    const w = this.world;
    if (!w) return;
    for (const ch of w.chunks.values()) this.r.freeChunk(ch);
    for (const rec of w.jobs.workers) try { rec.w.terminate(); } catch (e) { /* egal */ }
    this.world = null;
  }
  makeWorld(seed, mods) {
    this.disposeWorld();
    const w = new World(seed, mods);
    w.renderer = this.r;
    w.viewR = this.settings.view; w.loadR = this.settings.view + 1;
    w.onFall = (x, y, z, b) => { w.setBlock(x, y, z, 0); this.entities.fallingBlock(x, y, z, b); return true; };
    w.onBlockBreakNatural = (x, y, z, b) => { if (this.mode === 'survival' && this.wid) for (const [id, n] of dropsFor(b, null, Math.random)) this.entities.dropItem(x + 0.5, y + 0.3, z + 0.5, id, n); };
    this.world = w;
    this.entities.clear();
    this.parts.n = 0;
    return w;
  }
  menuWorld(seed) {
    const w = this.makeWorld(seed);
    const sp = w.gen.findSpawn();
    this.menuCam = { x: sp.x, y: Math.max(sp.y + 18, 80), z: sp.z, a: 0 };
    w.viewR = Math.min(6, this.settings.view); w.loadR = w.viewR + 1;
    this.wid = null;
    this.tod = 0.29;
    this.weather.type = 'klar'; this.weather.rain = 0;
  }

  // ---------- Welten ----------
  listWorlds() { const l = this.loadJSON('voxaria.worlds') || []; return l.sort((a, b) => (b.played || 0) - (a.played || 0)); }
  quickPlay() { const l = this.listWorlds(); if (l.length) this.loadWorld(l[0].id); else this.newWorld('Meine Welt', '', 'survival'); }
  newWorld(name, seedTxt, mode) {
    let seed;
    if (!seedTxt) seed = (Math.random() * 2147483647) | 0;
    else if (/^-?\d+$/.test(seedTxt)) seed = parseInt(seedTxt, 10) | 0;
    else seed = strHash(seedTxt);
    const id = 'w' + Date.now().toString(36) + ((Math.random() * 1e6) | 0).toString(36);
    const meta = { id, name, seed, seedText: seedTxt || String(seed), mode, created: Date.now(), played: Date.now() };
    const l = this.listWorlds(); l.push(meta); STORE.set('voxaria.worlds', JSON.stringify(l));
    this.startWorld(meta, null);
  }
  loadWorld(id) {
    const meta = this.listWorlds().find(w => w.id === id);
    if (!meta) { this.ui.toast('Welt nicht gefunden'); return; }
    let save = this.loadJSON('voxaria.world.' + id);
    if (!save && this.hot && this.hot.save && this.hot.wid === id) save = this.hot.save;
    this.startWorld(meta, save);
  }
  deleteWorld(id) {
    STORE.set('voxaria.worlds', JSON.stringify(this.listWorlds().filter(w => w.id !== id)));
    STORE.del('voxaria.world.' + id);
  }
  startWorld(meta, save) {
    this.audio.init();
    this.meta = meta; this.wid = meta.id; this.mode = meta.mode; this.freshSpawn = false;
    const w = this.makeWorld(meta.seed, save && save.mods ? World.parseMods(save.mods) : null);
    this.chests = new Map();
    if (save && save.chests) for (const k in save.chests) { const inv = new Inventory(27); inv.load(save.chests[k]); this.chests.set(k, inv); }
    this.portals = save && save.portals ? save.portals.slice() : [];
    this.visited = new Set(save && save.visited || []);
    const sp = save && save.spawn ? save.spawn : w.gen.findSpawn();
    this.spawn = { x: sp.x, y: sp.y, z: sp.z };
    const p = this.player;
    if (save && save.player) {
      const q = save.player;
      p.reset(q.x, q.y, q.z); p.yaw = q.yaw || 0; p.pitch = q.pitch || 0; p.hp = q.hp || 20; p.flying = !!q.flying && this.mode === 'creative';
      this.sel = q.sel || 0;
    } else { p.reset(sp.x, sp.y + 0.5, sp.z); p.yaw = Math.PI * 0.75; this.sel = 0; this.freshSpawn = true; }
    this.inv.slots.fill(null);
    if (save && save.inv) this.inv.load(save.inv);
    else this.starterKit();
    this.tod = save && typeof save.tod === 'number' ? save.tod : 0.3;
    this.weather = { type: save && save.weather ? save.weather.type : 'klar', t: save && save.weather ? save.weather.t : 240, rain: 0, nextBolt: 6, bolt: null };
    if (this.weather.type !== 'klar') this.weather.rain = 1;
    this.playTime = save && save.playTime || 0;
    this.lastSave = this.time;
    this.tipsShown = !!(save && save.player);
    this.tipT = 3;
    this.state = 'loading';
    this.ui.showMenu(false);
    this.ui.showHUD(false);
    this.ui.setLoading(0, 'Welt „' + meta.name + '“ wird erschaffen …');
    w.setCenter(p.x, p.z);
    this.ui.dirty = true;
    this.save();
  }
  starterKit() {
    if (this.mode === 'creative') {
      [B.grass, B.oak_planks, B.stone_bricks, B.glass, B.neon_cyan, B.lamp, B.trampoline, B.boost, B.bomb].forEach((id, i) => { this.inv.slots[i] = { id, n: 64, d: 0 }; });
      this.inv.slots[9] = { id: I.blaster, n: 1, d: 0 }; this.inv.slots[10] = { id: I.wand, n: 1, d: 0 }; this.inv.slots[11] = { id: I.grapple, n: 1, d: 0 }; this.inv.slots[12] = { id: I.drill, n: 1, d: 0 };
    } else this.inv.slots[0] = { id: I.apple, n: 3, d: 0 };
    this.inv.changed();
  }
  saveData() {
    const p = this.player, m = this.meta;
    const chests = {}; for (const [k, inv] of this.chests) chests[k] = inv.toJSON();
    return {
      v: 1, id: m.id, name: m.name, seed: m.seed, mode: this.mode,
      player: { x: +p.x.toFixed(3), y: +p.y.toFixed(3), z: +p.z.toFixed(3), yaw: p.yaw, pitch: p.pitch, hp: p.dead ? 20 : p.hp, flying: p.flying, sel: this.sel },
      inv: this.inv.toJSON(), tod: this.tod, weather: { type: this.weather.type, t: this.weather.t },
      mods: this.world.serializeMods(), chests, portals: this.portals, spawn: this.spawn, visited: [...(this.visited || [])], playTime: this.playTime,
    };
  }
  save() {
    if (!this.wid || !this.world || this.state === 'loading') return;
    try {
      const d = this.saveData();
      const ok = STORE.set('voxaria.world.' + this.wid, JSON.stringify(d));
      const l = this.listWorlds(); const m = l.find(w => w.id === this.wid);
      if (m) { m.played = Date.now(); m.mode = this.mode; STORE.set('voxaria.worlds', JSON.stringify(l)); }
      if (!ok && !this._warned) { this._warned = true; this.ui.msg(STORE.ok ? 'Speicher ist voll – Welt konnte nicht gespeichert werden.' : 'Dieser Browser erlaubt kein Speichern – die Welt bleibt nur bis zum Schließen erhalten.'); }
      this.world.modsDirty = false;
    } catch (e) { console.warn(e); }
    this.lastSave = this.time;
  }
  toMenu() {
    this.save();
    this.ui.closeInventory();
    for (const id of ['pause', 'death']) $(id).classList.add('hide');
    this.ui.closeAllSubs();
    this.unlock();
    this.ui.showHUD(false);
    this.menuWorld((Math.random() * 1e6) | 0);
    this.state = 'menuload';
    this.ui.setLoading(0.1, 'Zurück zum Hauptmenü …');
  }

  // ---------- Eingabe ----------
  bindInput() {
    const c = this.canvas;
    addEventListener('keydown', e => this.onKey(e, true));
    addEventListener('keyup', e => this.onKey(e, false));
    addEventListener('blur', () => { this.keys = Object.create(null); this.mouseL = this.mouseR = false; });
    c.addEventListener('contextmenu', e => e.preventDefault());
    c.addEventListener('mousedown', e => {
      this.audio.init();
      if (this.state !== 'play') return;
      if (!this.locked && !this.dragMode) { this.lock(); if (!this.dragMode) return; }
      if (e.button === 0) { this.mouseL = true; this.clickL = true; }
      if (e.button === 2) { if (this.locked) { this.mouseR = true; this.clickR = true; } else { this.rDown = { x: e.clientX, y: e.clientY, moved: false }; } }
      if (e.button === 1) { e.preventDefault(); this.pickBlock(); }
    });
    addEventListener('mouseup', e => {
      if (e.button === 0) this.mouseL = false;
      if (e.button === 2) {
        this.mouseR = false;
        if (this.rDown && !this.rDown.moved && this.state === 'play') { this.clickR = true; this.rTap = true; }
        this.rDown = null;
      }
    });
    addEventListener('mousemove', e => {
      if (this.state !== 'play') return;
      if (this.locked || (this.rDown && this.dragMode)) {
        if (this.rDown) { if (Math.abs(e.clientX - this.rDown.x) + Math.abs(e.clientY - this.rDown.y) > 5) this.rDown.moved = true; }
        this.look(e.movementX || 0, e.movementY || 0);
      }
    });
    c.addEventListener('wheel', e => { if (this.state === 'play') { e.preventDefault(); this.select((this.sel + (e.deltaY > 0 ? 1 : -1) + 9) % 9); } }, { passive: false });
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === c;
      if (was && !this.locked && this.state === 'play' && !this.intentUnlock) this.pause();
      this.intentUnlock = false;
    });
    document.addEventListener('pointerlockerror', () => this.enableDragMode());
    if (this.touch) this.bindTouch();
  }
  enableDragMode() {
    if (this.dragMode) return;
    this.dragMode = true;
    if (!this.touch) this.ui.msg('Maus-Fang ist hier nicht erlaubt: Rechte Maustaste halten und ziehen zum Umschauen, kurz klicken zum Bauen. Pfeiltasten drehen auch.');
  }
  lock() {
    if (this.touch) { this.dragMode = true; return; }
    if (this.dragMode) return;
    try {
      const p = this.canvas.requestPointerLock && this.canvas.requestPointerLock();
      if (p && p.catch) p.catch(() => this.enableDragMode());
      if (!this.canvas.requestPointerLock) this.enableDragMode();
    } catch (e) { this.enableDragMode(); }
  }
  unlock() { if (document.pointerLockElement) { this.intentUnlock = true; try { document.exitPointerLock(); } catch (e) { /* egal */ } } }
  look(dx, dy) {
    const p = this.player, s = 0.0024 * this.settings.sens;
    p.yaw -= dx * s;
    p.pitch -= dy * s * (this.settings.invY ? -1 : 1);
    p.pitch = Math.max(-1.55, Math.min(1.55, p.pitch));
  }
  onKey(e, down) {
    const k = e.code;
    if (this.ui.chatOpen) return;
    if (down && (k === 'F1' || k === 'F3' || k === 'F5' || k === 'Tab' || k === 'Space' || k.startsWith('Arrow'))) e.preventDefault();
    if (this.state === 'menu' || this.state === 'menuload') { if (down && k === 'Escape' && this.ui.anySub()) this.ui.closeSub(); return; }
    if (down && !e.repeat) {
      if (k === 'Escape') {
        if (this.ui.anySub()) { this.ui.closeSub(); return; }
        if (this.state === 'inv') { this.closeInv(); return; }
        if (this.state === 'pause') { this.resume(true); return; }
        if (this.state === 'play') { this.pause(); return; }
      }
      if (k === 'KeyE') { if (this.state === 'play') this.openInv(); else if (this.state === 'inv') this.closeInv(); return; }
      if (this.state === 'inv' && k.startsWith('Digit') && this.ui.hoverSlot) {
        const n = +k.slice(5) - 1;
        if (n >= 0 && n < 9 && this.ui.hoverSlot[0] === 'inv') { const i = this.ui.hoverSlot[1]; const a = this.inv.slots[i]; this.inv.slots[i] = this.inv.slots[n]; this.inv.slots[n] = a; this.inv.changed(); }
        return;
      }
      if (this.state !== 'play') return;
      if (k.startsWith('Digit')) { const n = +k.slice(5) - 1; if (n >= 0 && n < 9) this.select(n); }
      if (k === 'KeyQ') this.dropSelected(e.ctrlKey);
      if (k === 'KeyT' || k === 'Slash' || k === 'Enter') { e.preventDefault(); this.state = 'chat'; this.unlock(); this.ui.openChat(k === 'Slash' ? '/' : ''); return; }
      if (k === 'F1') { this.hideHud = !this.hideHud; $('hud').style.opacity = this.hideHud ? 0 : 1; }
      if (k === 'F3') { this.debug = !this.debug; this.applySettings(); }
      if (k === 'F5') this.view3 = !this.view3;
      if (k === 'KeyW') { if (this.time - (this.lastW || 0) < 0.3) this.inp.sprintTap = true; this.lastW = this.time; }
      if (k === 'KeyF' && this.mode === 'creative') { this.player.flying = !this.player.flying; this.player.vy = 0; }
    }
    if (k === 'KeyW' && !down) this.inp.sprintTap = false;
    this.keys[k] = down;
  }
  bindTouch() {
    const joy = $('joy'), knob = joy.firstChild;
    let jid = null, jx = 0, jy = 0;
    const jr = () => joy.getBoundingClientRect();
    joy.addEventListener('touchstart', e => { e.preventDefault(); const t = e.changedTouches[0]; jid = t.identifier; this.audio.init(); }, { passive: false });
    const jmove = e => {
      for (const t of e.changedTouches) if (t.identifier === jid) {
        const r = jr(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        let dx = (t.clientX - cx) / (r.width / 2), dy = (t.clientY - cy) / (r.height / 2);
        const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
        jx = dx; jy = dy; const tr = r.width * 0.31; knob.style.transform = `translate(${dx * tr}px,${dy * tr}px)`;
        this.inp.joyX = dx; this.inp.joyY = -dy;
        this.touchSprint = l > 0.95;
      }
    };
    const jend = e => { for (const t of e.changedTouches) if (t.identifier === jid) { jid = null; this.inp.joyX = this.inp.joyY = 0; knob.style.transform = ''; this.touchSprint = false; } };
    joy.addEventListener('touchmove', jmove, { passive: false }); joy.addEventListener('touchend', jend); joy.addEventListener('touchcancel', jend);
    // Umschauen + Tippen
    const looks = new Map();
    this.canvas.addEventListener('touchstart', e => {
      e.preventDefault(); this.audio.init();
      if (this.state !== 'play') return;
      for (const t of e.changedTouches) looks.set(t.identifier, { x: t.clientX, y: t.clientY, sx: t.clientX, sy: t.clientY, t: this.time, moved: false });
    }, { passive: false });
    this.canvas.addEventListener('touchmove', e => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        const L = looks.get(t.identifier); if (!L) continue;
        this.look((t.clientX - L.x) * 1.6, (t.clientY - L.y) * 1.6);
        L.x = t.clientX; L.y = t.clientY;
        if (Math.abs(t.clientX - L.sx) + Math.abs(t.clientY - L.sy) > 12) L.moved = true;
      }
    }, { passive: false });
    const tend = e => {
      for (const t of e.changedTouches) {
        const L = looks.get(t.identifier); if (!L) continue;
        looks.delete(t.identifier);
        if (!L.moved && this.time - L.t < 0.35 && this.state === 'play') this.clickR = true;
      }
      this.touchMine = false;
    };
    this.canvas.addEventListener('touchend', tend); this.canvas.addEventListener('touchcancel', tend);
    this._touchLooks = looks;
    const hold = (id, on, off) => { const el = $(id); el.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); this.audio.init(); on(); }, { passive: false }); el.addEventListener('touchend', e => { e.preventDefault(); off && off(); }); el.addEventListener('touchcancel', () => off && off()); };
    hold('tJump', () => { this.touchJump = true; this.inp.jumpPressedT = true; }, () => { this.touchJump = false; });
    hold('tSneak', () => { this.touchSneak = !this.touchSneak; $('tSneak').style.background = this.touchSneak ? 'rgba(255,210,63,.5)' : ''; });
    hold('tMine', () => { this.mouseL = true; this.clickL = true; }, () => { this.mouseL = false; });
    hold('tPlace', () => { this.clickR = true; this.mouseR = true; }, () => { this.mouseR = false; });
    hold('tInv', () => { if (this.state === 'play') this.openInv(); else if (this.state === 'inv') this.closeInv(); });
    hold('tMenu', () => { if (this.state === 'play') this.pause(); });
    hold('tFly', () => { if (this.mode === 'creative') { this.player.flying = !this.player.flying; this.player.vy = 0; } });
  }
  select(i) { this.sel = i; this.ui.dirty = true; this.ui.showItemName(); this.audio.play('select', null, 0.4); this.mine = null; }
  readInput() {
    const k = this.keys, inp = this.inp;
    inp.fwd = k.KeyW || k.ArrowUp ? 1 : 0; inp.back = k.KeyS || k.ArrowDown ? 1 : 0;
    inp.left = k.KeyA ? 1 : 0; inp.right = k.KeyD ? 1 : 0;
    const jump = !!(k.Space || this.touchJump);
    inp.jumpPressed = (jump && !this._jumpWas) || !!inp.jumpPressedT; inp.jumpPressedT = false;
    this._jumpWas = jump; inp.jump = jump;
    inp.sneak = !!(k.ShiftLeft || k.ShiftRight || this.touchSneak);
    inp.sprint = !!(k.ControlLeft || k.ControlRight || inp.sprintTap || this.touchSprint);
    // Pfeiltasten drehen
    if (k.ArrowLeft) this.player.yaw += 2.2 * this.dt;
    if (k.ArrowRight) this.player.yaw -= 2.2 * this.dt;
    if (k.PageUp) this.player.pitch = Math.min(1.55, this.player.pitch + 1.6 * this.dt);
    if (k.PageDown) this.player.pitch = Math.max(-1.55, this.player.pitch - 1.6 * this.dt);
    return inp;
  }

  // ---------- Zustände ----------
  pause() { if (this.state !== 'play') return; this.state = 'pause'; this.unlock(); this.mouseL = this.mouseR = false; $('pause').classList.remove('hide'); $('pInfo').textContent = this.meta ? `${this.meta.name} · ${this.mode === 'creative' ? 'Kreativ' : 'Überleben'} · Startwert ${this.meta.seedText || this.meta.seed}` : ''; this.save(); }
  resume(fromClick) {
    $('pause').classList.add('hide');
    this.ui.closeAllSubs();
    if (this.player.dead) return;
    this.state = 'play';
    if (fromClick) this.lock();
  }
  openInv(chest) { this.state = 'inv'; this.unlock(); this.mouseL = this.mouseR = false; this.mine = null; this.ui.openInventory(chest); }
  closeInv() { this.ui.closeInventory(); this.state = 'play'; this.lock(); }
  onDeath(cause) {
    const msgs = { Sturz: 'Du bist zu tief gefallen.', Lava: 'Lava ist heiß!', Feuer: 'Du bist verbrannt.', Ertrinken: 'Dir ging die Luft aus.', Schattling: 'Ein Schattling hat dich erwischt.', Explosion: 'Zu nah an der Explosion!', Kaktus: 'Kakteen pieksen.', Leere: 'Du bist ins Nichts gefallen.', Magma: 'Magma ist heiß!' };
    $('deathMsg').textContent = msgs[cause] || 'Du bist gestorben.';
    this.audio.play('death');
    if (!this.settings.keepInv) { for (let i = 0; i < 36; i++) { const s = this.inv.slots[i]; if (s) this.entities.dropItem(this.player.x, this.player.y + 1, this.player.z, s.id, s.n, s.d); this.inv.slots[i] = null; } this.inv.changed(); }
    this.ui.closeInventory();
    this.state = 'dead'; this.unlock();
    $('death').classList.remove('hide');
  }
  respawn() {
    $('death').classList.add('hide');
    const p = this.player;
    p.reset(this.spawn.x, this.spawn.y + 0.5, this.spawn.z);
    this.world.setCenter(p.x, p.z);
    this.state = 'play'; this.lock();
  }

  // ---------- Hauptschleife ----------
  frame(now) {
    requestAnimationFrame(t => this.frame(t));
    let dt = (now - this.last) / 1000; this.last = now;
    if (!(dt > 0)) dt = 0.016;
    this.fpsAcc += dt; this.fpsN++;
    if (this.fpsAcc > 0.5) { this.fps = Math.round(this.fpsN / this.fpsAcc); this.fpsAcc = 0; this.fpsN = 0; }
    dt = Math.min(dt, 0.05);
    this.dt = dt;
    this.time += dt;
    const w = this.world;
    if (!w) return;
    try {
      if (this.state === 'menuload' || this.state === 'menu') this.menuFrame(dt, now);
      else if (this.state === 'loading') this.loadingFrame(dt, now);
      else this.gameFrame(dt, now);
    } catch (e) { console.error(e); if (!this._errShown) { this._errShown = true; this.ui.msg('Fehler: ' + e.message); } }
  }
  menuFrame(dt, now) {
    const w = this.world, mc = this.menuCam;
    mc.a += dt * 0.035;
    const cam = { x: mc.x + Math.cos(mc.a) * 30, y: mc.y, z: mc.z + Math.sin(mc.a) * 30, yaw: mc.a + Math.PI / 2 + 0.35, pitch: -0.22, fov: 70 };
    w.setCenter(cam.x, cam.z);
    w.update(now, this.state === 'menuload' ? 30 : 10);
    w.time += dt;
    this.tod = 0.29 + Math.sin(this.time * 0.02) * 0.02;
    if (this.state === 'menuload') {
      const f = this.readyFraction(cam.x, cam.z, 3);
      this.ui.setLoading(0.1 + f * 0.9, null);
      if (f > 0.9 || this.time > 25) { this.state = 'menu'; this.ui.setLoading(null); this.ui.showMenu(true); this.afterMenuReady(); }
    }
    this.renderFrame(cam, dt, false);
  }
  afterMenuReady() {
    if (this._hotDone) return;
    this._hotDone = true;
    const h = this.hot;
    if (h && h.wid) {
      const ok = this.listWorlds().some(m => m.id === h.wid);
      if (!ok && h.save) { const s = h.save; const l = this.listWorlds(); l.push({ id: s.id, name: s.name, seed: s.seed, mode: s.mode, created: Date.now(), played: Date.now() }); STORE.set('voxaria.worlds', JSON.stringify(l)); }
      if (ok || h.save) this.loadWorld(h.wid);
    }
  }
  readyFraction(x, z, R) {
    const w = this.world; let n = 0, k = 0;
    const cx = Math.floor(x) >> 4, cz = Math.floor(z) >> 4;
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      if (dx * dx + dz * dz > R * R + 1) continue;
      n++;
      const ch = w.getChunk(cx + dx, cz + dz);
      if (ch && ch.state === 3 && !ch.dirty && !ch.pend) k++;
    }
    return k / n;
  }
  loadingFrame(dt, now) {
    const w = this.world, p = this.player;
    w.setCenter(p.x, p.z);
    w.update(now, 30);
    const f = this.readyFraction(p.x, p.z, 2);
    this.ui.setLoading(f, null);
    if (f >= 1 || this.time - (this._loadStart || (this._loadStart = this.time)) > 30) {
      this._loadStart = 0;
      // Spieler sicher absetzen
      if (this.freshSpawn) { const q = this.safeSpot(p.x, p.z); if (q) { p.x = q.x; p.y = q.y; p.z = q.z; this.spawn = { x: q.x, y: q.y - 0.5, z: q.z }; } p.yaw = this.bestView(p.x, p.y, p.z); p.pitch = -0.05; this.freshSpawn = false; }
      let y = Math.floor(p.y);
      if (!boxFree(w, p.x, p.y, p.z, p.w, p.h)) { while (y < S.CH - 2 && !boxFree(w, p.x, y, p.z, p.w, p.h)) y++; p.y = y; }
      p.fallTop = p.y;
      this.state = 'play';
      this.ui.setLoading(null);
      this.ui.showHUD(true);
      this.ui.dirty = true;
      $('modeTag').textContent = this.mode === 'creative' ? 'Kreativ' : 'Überleben';
      $('death').classList.add('hide'); $('pause').classList.add('hide');
      this.ui.toast(this.meta.name, 2500);
      if (!this.tipsShown) {
        this.tipsShown = true;
        const tips = this.mode === 'survival'
          ? (this.touch
            ? ['Halte „Abbau“, während du auf einen Baumstamm schaust, um Holz zu sammeln.', 'Tippe „Taschen“: Aus Holz werden Bretter, eine Werkbank und Werkzeuge.', 'Nachts kommen Schattlinge – Fackeln und Licht helfen!', 'Raketenrucksack, Gleitschirm und Enterhaken kannst du an der Werkbank bauen.']
            : ['Halte die linke Maustaste auf einem Baumstamm, um Holz zu sammeln.', 'Drücke E: Aus Holz werden Bretter, eine Werkbank und Werkzeuge.', 'Nachts kommen Schattlinge – Fackeln und Licht helfen!', 'Raketenrucksack, Gleitschirm und Enterhaken kannst du an der Werkbank bauen.'])
          : (this.touch
            ? ['Kreativmodus: „Flug“ antippen zum Fliegen.', 'Tippe „Taschen“ für die Kreativ-Palette mit allen Blöcken.', 'Probier Sprungpolster, Turboplatten und Sprengkristalle aus!']
            : ['Kreativmodus: Zweimal Leertaste (oder F) zum Fliegen.', 'Drücke E für die Kreativ-Palette mit allen Blöcken.', 'Probier Sprungpolster, Turboplatten und Sprengkristalle aus!']);
        tips.forEach((t, i) => this.later(1 + i * 6, () => this.ui.msg(t)));
      }
      if (!this.touch) this.ui.msg(this.dragMode ? 'Rechte Maustaste halten und ziehen zum Umschauen.' : 'Klicke ins Bild, um loszulegen.');
    }
    this.renderFrame(this.camFor(p), dt, false);
  }
  later(t, f) { this.delayed.push({ at: this.time + t, f }); }
  safeSpot(x0, z0) {
    // sucht einen offenen Platz mit Blick in die Ferne (schöner erster Eindruck)
    const w = this.world;
    const GROUND = new Set([B.grass, B.sand, B.snow_grass, B.dirt, B.moss, B.petal_grass, B.stone, B.snow, B.gravel, B.sandstone]);
    let best = null, bestScore = -1;
    for (let r = 0; r <= 22; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
      const x = Math.floor(x0) + dx, z = Math.floor(z0) + dz;
      if (!w.isReady(x, z)) continue;
      const top = w.topY(x, z);
      if (top < S.SEA || !GROUND.has(w.getBlock(x, top, z))) continue;
      if (!boxFree(w, x + 0.5, top + 1, z + 0.5, 0.8, 2)) continue;
      let open = 0;
      for (let oz = -2; oz <= 2; oz++) for (let ox = -2; ox <= 2; ox++) for (let oy = 1; oy <= 3; oy++) if (!S.SOLID[w.getBlock(x + ox, top + oy, z + oz)]) open++;
      const score = open - r * 0.35;
      if (score > bestScore) { bestScore = score; best = { x: x + 0.5, y: top + 1, z: z + 0.5 }; }
      if (open >= 74 && r <= 6) return best;
    }
    return best;
  }
  bestView(x, y, z) {
    // Blickrichtung mit der weitesten freien Sicht (über mehrere Strahlen geglättet)
    const w = this.world, N = 32, ds = [];
    for (let k = 0; k < N; k++) {
      const yaw = k / N * Math.PI * 2, dx = -Math.sin(yaw), dz = -Math.cos(yaw);
      let tot = 0;
      for (const hy of [1.6, 3.5]) {
        let d = 1;
        for (; d < 48; d++) { const b = w.getBlock(Math.floor(x + dx * d), Math.floor(y + hy), Math.floor(z + dz * d)); if (S.SOLID[b]) break; }
        tot += d;
      }
      ds.push(tot);
    }
    let bestK = 0, bestS = -1;
    for (let k = 0; k < N; k++) { let m = 1e9, sum = 0; for (let j = -3; j <= 3; j++) { const v = ds[(k + j + N) % N]; m = Math.min(m, v); sum += v; } const sc = m * 4 + sum; if (sc > bestS) { bestS = sc; bestK = k; } }
    return bestK / N * Math.PI * 2;
  }
  gameFrame(dt, now) {
    const w = this.world, p = this.player;
    const active = this.state === 'play' || this.state === 'inv' || this.state === 'chat' || this.state === 'dead';
    if (this.delayed.length) { const due = this.delayed.filter(d => d.at <= this.time); if (due.length) { this.delayed = this.delayed.filter(d => d.at > this.time); due.forEach(d => d.f()); } }
    if (active) {
      const inp = this.state === 'play' ? this.readInput() : { fwd: 0, back: 0, left: 0, right: 0, jump: 0, sneak: 0, sprint: 0, jumpPressed: false };
      if (this.state !== 'play') { this.mouseL = this.mouseR = false; }
      p.update(dt, inp);
      if (this.state === 'play') this.interact(dt);
      this.entities.update(dt);
      w.time += dt;
      this.tod = (this.tod + dt / DAY_LEN) % 1;
      this.playTime += dt;
      this.updateWeather(dt);
      this.ambient(dt);
      if (this.portalLock) { const ub = p.blockUnder(); if (ub !== B.portal_stone) this.portalLock = null; }
      const bi = w.biomeAt(Math.floor(p.x), Math.floor(p.z));
      if (bi !== this.lastBiome) { this.lastBiome = bi; this.biomeT = 2.5; }
      if (this.biomeT > 0) { this.biomeT -= dt; if (this.biomeT <= 0 && !this.visited.has(bi)) { this.visited.add(bi); if (this.playTime > 3) { this.ui.toast('Neues Gebiet entdeckt: ' + GEN.BIOME_NAMES[bi], 3200); this.audio.play('craft', null, 0.4); } } }
      if (this.time - this.lastSave > 45) this.save();
    }
    this.parts.update(this.state === 'pause' ? 0 : dt, w, this);
    w.setCenter(p.x, p.z);
    w.update(now, 9);
    this.shake = Math.max(0, this.shake - dt * 2.5);
    this.flash = Math.max(0, this.flash - dt * 4);
    this.portalFx = Math.max(0, this.portalFx - dt * 1.2);
    this.swing = Math.max(0, this.swing - dt * 3.5);
    const cam = this.camFor(p);
    this.renderFrame(cam, dt, true);
    this.ui.frame(dt);
    if (!$('debug').classList.contains('hide')) this.updateDebug();
  }

  // ---------- Kamera ----------
  camFor(p) {
    const s = this.settings;
    let fov = s.fov + (p.sprint && Math.hypot(p.vx, p.vz) > 5 ? 8 : 0) + (p.boostT > 0 ? 14 * Math.min(1, p.boostT) : 0) + (p.flying && p.sprint ? 10 : 0);
    this.fovS = this.fovS === undefined ? fov : this.fovS + (fov - this.fovS) * Math.min(1, this.dt * 8);
    let x = p.x, y = p.eyeY, z = p.z, yaw = p.yaw, pitch = p.pitch;
    if (s.bob && !this.view3 && p.onGround) { const b = p.bobAmt; y += Math.abs(Math.sin(p.bob * Math.PI)) * 0.07 * b - 0.03 * b; x += Math.cos(yaw) * Math.sin(p.bob * Math.PI) * 0.035 * b; z -= Math.sin(yaw) * Math.sin(p.bob * Math.PI) * 0.035 * b; }
    if (p.landT > 0) y -= p.landT * 0.6;
    if (this.view3) {
      const fx = -Math.sin(yaw) * Math.cos(pitch), fy = Math.sin(pitch), fz = -Math.cos(yaw) * Math.cos(pitch);
      const hit = this.world.raycast(x, y, z, -fx, -fy, -fz, 4.5, false);
      const d = hit ? Math.max(0.3, hit.dist - 0.3) : 4.5;
      x -= fx * d; y -= fy * d; z -= fz * d;
    }
    if (this.shake > 0) { const k = this.shake * this.shake * 0.25; x += (Math.random() - 0.5) * k; y += (Math.random() - 0.5) * k; z += (Math.random() - 0.5) * k; }
    return { x, y, z, yaw, pitch, fov: this.fovS };
  }

  // ---------- Umgebung ----------
  computeEnv(cam) {
    const t = this.tod, w = this.world;
    const a = (t - 0.25) * Math.PI * 2;
    let sd = [Math.cos(a), Math.sin(a), 0.3]; const l = Math.hypot(sd[0], sd[1], sd[2]); sd = sd.map(v => v / l);
    const sm = (e0, e1, x) => { const k = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return k * k * (3 - 2 * k); };
    const rain = this.weather.rain * (this.localRain === undefined ? 1 : this.localRain);
    const day = sm(-0.12, 0.25, sd[1]);
    const night = 1 - sm(-0.25, 0.05, sd[1]);
    const sunset = Math.max(0, 1 - Math.abs(sd[1]) * 3.2);
    const mix = (p, q, k) => p.map((v, i) => v + (q[i] - v) * k);
    let zen = mix([0.014, 0.02, 0.06], [0.22, 0.46, 0.92], day);
    let hor = mix([0.045, 0.065, 0.14], [0.62, 0.79, 0.98], day);
    hor = mix(hor, [0.98, 0.55, 0.32], sunset * 0.55 * (1 - rain));
    zen = mix(zen, [0.32, 0.32, 0.6], sunset * 0.35 * (1 - rain));
    const bi = w.biomeAt(Math.floor(cam.x), Math.floor(cam.z));
    this.biomeTint = this.biomeTint || [0, 0, 0];
    const tgt = bi === GEN.BI.VOLCANO ? [0.18, -0.05, -0.12] : bi === GEN.BI.MUSHROOM ? [0.08, -0.04, 0.14] : bi === GEN.BI.DESERT ? [0.08, 0.04, -0.06] : [0, 0, 0];
    for (let i = 0; i < 3; i++) this.biomeTint[i] += (tgt[i] - this.biomeTint[i]) * Math.min(1, this.dt * 0.5);
    hor = hor.map((v, i) => Math.max(0, v + this.biomeTint[i] * (0.4 + 0.6 * day)));
    const grey = (c, k) => { const g = (c[0] + c[1] + c[2]) / 3; return mix(c, [g, g, g], k); };
    zen = grey(zen, rain * 0.7).map(v => v * (1 - rain * 0.45));
    hor = grey(hor, rain * 0.6).map(v => v * (1 - rain * 0.4));
    let skyLightCol = mix(mix([0.55, 0.65, 1.0], [1, 0.98, 0.95], day), [1, 0.78, 0.62], sunset * 0.5);
    const dayLight = (0.19 + 0.81 * day) * (1 - rain * 0.35);
    const cold = COLD.has(bi) ? 1 : 0.25;
    this.coldS = this.coldS === undefined ? cold : this.coldS + (cold - this.coldS) * Math.min(1, this.dt * 0.3);
    const env = { sunDir: sd, day, night, zenith: zen, horizon: hor, fogCol: hor, skyLightCol, dayLight, aurora: night * this.coldS * (1 - rain), minLight: 0.04 + night * 0.012 };
    this.env = env;
    return env;
  }
  updateWeather(dt) {
    const W = this.weather, p = this.player, w = this.world;
    W.t -= dt;
    if (W.t <= 0) {
      const r = Math.random();
      if (W.type === 'klar') { W.type = r < 0.7 ? 'regen' : 'gewitter'; W.t = 120 + Math.random() * 200; }
      else { W.type = 'klar'; W.t = 300 + Math.random() * 500; }
    }
    const target = W.type === 'klar' ? 0 : 1;
    W.rain += (target - W.rain) * Math.min(1, dt * 0.08);
    const bi = w.biomeAt(Math.floor(p.x), Math.floor(p.z));
    const lr = bi === GEN.BI.DESERT || bi === GEN.BI.VOLCANO ? 0 : 1;
    this.localRain = this.localRain === undefined ? lr : this.localRain + (lr - this.localRain) * Math.min(1, dt * 0.3);
    this.snowy = COLD.has(bi) || p.y > 110;
    const R = W.rain * this.localRain;
    // Niederschlag
    if (R > 0.02 && this.state !== 'pause') {
      const n = Math.min(40, Math.floor(R * (this.snowy ? 260 : 700) * dt + Math.random()));
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * 22;
        const x = p.x + Math.cos(a) * d + p.vx * 0.6, z = p.z + Math.sin(a) * d + p.vz * 0.6;
        const top = w.topY(Math.floor(x), Math.floor(z));
        const y = Math.max(p.y + 10 + Math.random() * 8, top + 3);
        if (top > p.y + 30) continue;
        if (this.snowy) this.parts.emit({ x, y, z, vx: 0.4, vy: -2.2 - Math.random(), vz: 0.3, life: 9, size: 0.09, col: [1, 1, 1, 0.9], flags: 2 | 4 | 16 });
        else this.parts.emit({ x, y, z, vx: 1.2, vy: -24 - Math.random() * 6, vz: 0.6, life: 2, size: 0.045, col: [0.72, 0.8, 0.95, 0.5], layer: -2, uvs: 9, flags: 2 | 4 | 8 });
      }
    }
    const exposed = w.skyExposed(Math.floor(p.x), Math.floor(p.eyeY), Math.floor(p.z));
    this.audio.loop('rain', !this.snowy && R > 0.05 ? R * (exposed ? 0.32 : 0.12) : 0);
    // Blitze
    if (W.type === 'gewitter' && W.rain > 0.7 && this.localRain > 0.5) {
      W.nextBolt -= dt;
      if (W.nextBolt <= 0) {
        W.nextBolt = 5 + Math.random() * 12;
        const a = Math.random() * Math.PI * 2, d = 25 + Math.random() * 70;
        const bx = p.x + Math.cos(a) * d, bz = p.z + Math.sin(a) * d;
        const top = Math.max(w.topY(Math.floor(bx), Math.floor(bz)), S.SEA) + 1;
        const pts = []; let x = bx, z = bz;
        for (let y = 200; y > top; y -= 6 + Math.random() * 8) { pts.push(x, y, z); x += (Math.random() - 0.5) * 7; z += (Math.random() - 0.5) * 7; }
        pts.push(bx, top, bz);
        const seg = [];
        for (let i = 0; i + 5 < pts.length; i += 3) seg.push(pts[i] - bx, pts[i + 1], pts[i + 2] - bz, pts[i + 3] - bx, pts[i + 4], pts[i + 5] - bz);
        W.bolt = { data: new Float32Array(seg), x: bx, y: 0, z: bz, t: 0.35 };
        this.flash = 1;
        this.later(d / 120 + 0.2, () => this.audio.play('thunder', null, Math.max(0.3, 1.4 - d / 90)));
      }
    }
    if (W.bolt) { W.bolt.t -= dt; if (W.bolt.t <= 0) W.bolt = null; }
  }
  ambient(dt) {
    const p = this.player, w = this.world, e = this.env;
    const bi = w.biomeAt(Math.floor(p.x), Math.floor(p.z));
    const rnd = Math.random;
    const around = (r, h) => ({ x: p.x + (rnd() - 0.5) * r * 2, y: p.y + rnd() * h - 1, z: p.z + (rnd() - 0.5) * r * 2 });
    // Glühwürmchen
    if (e.night > 0.5 && (bi === GEN.BI.PLAINS || bi === GEN.BI.FOREST || bi === GEN.BI.CHERRY || bi === GEN.BI.MUSHROOM) && rnd() < dt * 6) {
      const q = around(16, 5);
      if (w.getBlock(Math.floor(q.x), Math.floor(q.y), Math.floor(q.z)) === 0) this.parts.emit({ x: q.x, y: q.y, z: q.z, life: 4 + rnd() * 4, size: 0.12, size1: 0.12, col: bi === GEN.BI.MUSHROOM ? [0.3, 1, 1, 1] : [0.85, 1, 0.3, 1], flags: 1 | 16 });
    }
    if (bi === GEN.BI.MUSHROOM && rnd() < dt * 8) { const q = around(14, 8); this.parts.emit({ x: q.x, y: q.y, z: q.z, vy: 0.2, life: 5, size: 0.06, col: [0.4, 0.9, 1, 0.9], flags: 1 | 16 }); }
    if (bi === GEN.BI.CHERRY && rnd() < dt * 10) { const q = around(12, 6); q.y += 6; this.parts.emit({ x: q.x, y: q.y, z: q.z, vx: 0.5, vy: -0.8, vz: 0.2, life: 7, size: 0.07, col: [1, 0.72, 0.85, 1], flags: 2 | 4 | 16 }); }
    if (bi === GEN.BI.VOLCANO && rnd() < dt * 14) { const q = around(16, 10); if (rnd() < 0.5) this.parts.emit({ x: q.x, y: q.y, z: q.z, vy: 1 + rnd(), life: 3, size: 0.06, size1: 0.01, col: [1, 0.5, 0.1, 1], flags: 1 | 16 }); else this.parts.emit({ x: q.x, y: q.y + 6, z: q.z, vy: -0.6, life: 8, size: 0.07, col: [0.35, 0.33, 0.33, 0.8], flags: 2 | 4 | 16 }); }
    if (p.headIn === 1 && rnd() < dt * 4) this.parts.emit({ x: p.x + (rnd() - 0.5), y: p.eyeY - 0.2, z: p.z + (rnd() - 0.5), vy: 1.5, life: 2, size: 0.07, col: [0.8, 0.9, 1, 0.8], flags: 16 });
  }
  rainSplash(x, y, z, liquid) {
    if (Math.random() < 0.35) this.parts.emit({ x, y: y + 0.05, z, vx: (Math.random() - 0.5) * 1.5, vy: 1.6, vz: (Math.random() - 0.5) * 1.5, life: 0.25, size: 0.06, col: liquid ? [0.75, 0.85, 1, 0.7] : [0.8, 0.85, 0.95, 0.5], grav: 12 });
  }

  // ---------- Interaktion ----------
  eyeDir() { const p = this.player; return [-Math.sin(p.yaw) * Math.cos(p.pitch), Math.sin(p.pitch), -Math.cos(p.yaw) * Math.cos(p.pitch)]; }
  held() { return this.inv.slots[this.sel]; }
  interact(dt) {
    const p = this.player, w = this.world;
    if (p.dead) return;
    const crea = this.mode === 'creative';
    const reach = crea ? 7 : 5;
    const [dx, dy, dz] = this.eyeDir();
    const ex = p.x, ey = p.eyeY, ez = p.z;
    const hit = w.raycast(ex, ey, ez, dx, dy, dz, reach, false);
    const mob = this.entities.raycast(ex, ey, ez, dx, dy, dz, hit ? hit.dist : reach);
    this.target = mob ? null : hit;
    this.cool = Math.max(0, (this.cool || 0) - dt);
    // --- Abbauen / Angreifen ---
    if (this.clickL && mob) {
      const st = this.held(), it = st && S.ITEMS[st.id];
      const dmg = it && it.dmg ? it.dmg : 1;
      if (this.entities.hurt(mob.e, dmg, p.x, p.z, 6)) { this.useDurability(1); this.swing = 1; }
      this.clickL = false;
    }
    if (this.mouseL && this.target && !mob) {
      const t = this.target;
      if (crea) {
        if (this.cool <= 0 && (this.clickL || this.holdT > 0.25)) { this.breakBlock(t.x, t.y, t.z, t); this.cool = 0.2; this.swing = 1; }
        this.holdT = (this.holdT || 0) + dt;
      } else {
        const st = this.held();
        if (!this.mine || this.mine.x !== t.x || this.mine.y !== t.y || this.mine.z !== t.z || this.mine.b !== t.b) this.mine = { x: t.x, y: t.y, z: t.z, b: t.b, p: 0, snd: 0, face: t.face };
        const bt = breakTime(t.b, st) * (st && S.ITEMS[st.id].drill ? 1.3 : 1);
        if (this.cool <= 0) {
          this.mine.p += dt / bt;
          this.mine.snd -= dt;
          if (this.mine.snd <= 0) { this.mine.snd = 0.23; this.audio.material(p.matOf(t.b), 'hit', { x: t.x + 0.5, y: t.y + 0.5, z: t.z + 0.5 }); this.swing = 1; this.blockDust(t.x, t.y, t.z, t.b, 2, t.face); }
          if (this.mine.p >= 1) { this.breakBlock(t.x, t.y, t.z, t); this.mine = null; this.cool = 0.12; }
        }
      }
    } else { this.mine = null; this.holdT = 0; }
    this.clickL = false;
    // --- Bauen / Benutzen ---
    this.useCool = Math.max(0, (this.useCool || 0) - dt);
    if (this.clickR) { this.clickR = false; this.use(hit, mob); this.rRepeat = 0.3; }
    else if (this.mouseR && (this.locked || this.touch)) { this.rRepeat -= dt; if (this.rRepeat <= 0) { this.use(hit, mob); this.rRepeat = 0.22; } }
  }
  use(hit, mob) {
    const p = this.player, w = this.world, st = this.held(), it = st && S.ITEMS[st.id];
    const crea = this.mode === 'creative';
    // Essen
    if (it && it.food) {
      if (p.hp < p.maxHp && !crea) { p.hp = Math.min(p.maxHp, p.hp + it.food); this.consume(1); this.audio.play('eat'); this.swing = 1; this.burst(p.x, p.eyeY - 0.3, p.z, [1, 0.4, 0.4, 1], 8); }
      return;
    }
    if (it && it.use === 'grapple') { this.fireHook(); return; }
    if (it && it.use === 'blaster') {
      if (this.useCool > 0) return;
      this.useCool = 0.3;
      const [dx, dy, dz] = this.eyeDir();
      this.entities.plasma(p.x + dx * 0.6, p.eyeY - 0.15 + dy * 0.6, p.z + dz * 0.6, dx, dy, dz, 'player');
      this.audio.play('zap'); this.swing = 0.6;
      return;
    }
    if (it && (it.use === 'jetpack' || it.use === 'glider')) { const key = this.touch ? '„Sprung“' : 'die Leertaste'; this.ui.msg(it.use === 'jetpack' ? `Raketenrucksack: einfach im Inventar tragen und in der Luft ${key} halten.` : `Gleitschirm: im Inventar tragen und beim Fallen ${key} halten.`); return; }
    if (!hit) return;
    const b = hit.b, d = S.BLOCKS[b];
    // Blöcke mit Funktion
    const sneakPlace = this.inp.sneak && st && it.block;
    if (!sneakPlace) {
      if (b === B.bomb) { w.setBlock(hit.x, hit.y, hit.z, 0); this.entities.primeBomb(hit.x, hit.y, hit.z, 2.6); this.swing = 1; return; }
      if (b === B.chest) { this.openInv(this.chestAt(hit.x, hit.y, hit.z)); return; }
      if (b === B.workbench || b === B.furnace) { if (!crea) { this.openInv(); return; } }
    }
    if (it && it.use === 'wand') { this.wandUse(hit); return; }
    if (!st || !it.block) return;
    // Setzen
    let x = hit.px, y = hit.py, z = hit.pz;
    if (S.REPL[b] && !S.LIQ[b] || (S.LIQ[b] && st.id !== b)) { x = hit.x; y = hit.y; z = hit.z; }
    if (y < 0 || y >= S.CH) return;
    const cur = w.getBlock(x, y, z);
    if (cur !== 0 && !S.REPL[cur]) return;
    const nd = S.BLOCKS[st.id];
    if (nd.plant || nd.shape === S.SH_TORCH) {
      const below = w.getBlock(x, y - 1, z);
      if (!COLH[below] || S.LIQ[below]) { if (!(nd.key.startsWith('cluster') && COLH[w.getBlock(x, y + 1, z)])) return; }
    }
    if (COLH[st.id] && !this.blockFreeOfBodies(x, y, z)) return;
    if (w.setBlock(x, y, z, st.id)) {
      if (!crea) this.consume(1);
      this.audio.material(nd.snd, 'place', { x: x + 0.5, y: y + 0.5, z: z + 0.5 });
      this.swing = 1;
      if (st.id === B.portal_stone) this.portals.push(`${x},${y},${z}`);
      w.flushNear(x, z);
    }
  }
  blockFreeOfBodies(x, y, z) {
    const ov = (e, w, h) => x < e.x + w / 2 && x + 1 > e.x - w / 2 && z < e.z + w / 2 && z + 1 > e.z - w / 2 && y < e.y + h && y + 1 > e.y;
    const p = this.player;
    if (ov(p, p.w, p.h)) return false;
    for (const e of this.entities.list) if (!e.dead && e.type !== 'item' && e.type !== 'plasma' && ov(e, e.w, e.h)) return false;
    return true;
  }
  consume(n) { const s = this.inv.slots[this.sel]; if (!s) return; s.n -= n; if (s.n <= 0) this.inv.slots[this.sel] = null; this.inv.changed(); }
  useDurability(n) {
    if (this.mode === 'creative') return;
    const s = this.inv.slots[this.sel]; if (!s) return;
    const it = S.ITEMS[s.id]; if (!it.dur) return;
    s.d = (s.d || 0) + n;
    if (s.d >= it.dur) { this.inv.slots[this.sel] = null; this.audio.play('break_tool'); this.ui.msg(it.name + ' ist zerbrochen!'); }
    this.inv.changed();
  }
  breakBlock(x, y, z, hit) {
    const w = this.world, st = this.held(), crea = this.mode === 'creative';
    const it = st && S.ITEMS[st.id];
    const list = [[x, y, z]];
    if (it && it.drill && hit) {
      const f = hit.face, ax = f < 2 ? 0 : f < 4 ? 1 : 2;
      for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) {
        if (!a && !c) continue;
        const q = ax === 0 ? [x, y + a, z + c] : ax === 1 ? [x + a, y, z + c] : [x + a, y + c, z];
        const bb = w.getBlock(q[0], q[1], q[2]);
        if (bb && S.BLOCKS[bb].hard >= 0 && !S.LIQ[bb] && breakTime(bb, st) < 3) list.push(q);
      }
    }
    for (const [bx, by, bz] of list) {
      const b = w.getBlock(bx, by, bz);
      if (!b || S.LIQ[b]) continue;
      const d = S.BLOCKS[b];
      if (d.hard < 0 && !crea) continue;
      if (b === B.bedrock && !crea) continue;
      if (!w.setBlock(bx, by, bz, 0)) continue;
      this.audio.material(d.snd, 'break', { x: bx + 0.5, y: by + 0.5, z: bz + 0.5 });
      this.blockDust(bx, by, bz, b, 14);
      if (b === B.chest) this.removeChest(bx, by, bz);
      if (b === B.portal_stone) this.portals = this.portals.filter(k => k !== `${bx},${by},${bz}`);
      if (!crea) for (const [id, n] of dropsFor(b, st, Math.random)) this.entities.dropItem(bx + 0.5, by + 0.3, bz + 0.5, id, n);
    }
    if (!crea && it && it.tool) this.useDurability(1);
    w.flushNear(x, z);
  }
  pickBlock() {
    if (this.mode !== 'creative' || !this.target) return;
    let id = this.target.b;
    if (id >= 100 && id <= 106) id = B.water; if (id >= 107) id = B.lava;
    for (let i = 0; i < 9; i++) if (this.inv.slots[i] && this.inv.slots[i].id === id) { this.select(i); return; }
    this.inv.slots[this.sel] = { id, n: 64, d: 0 }; this.inv.changed(); this.ui.showItemName();
  }
  dropSelected(all) {
    const s = this.inv.slots[this.sel]; if (!s) return;
    const n = all ? s.n : 1;
    this.dropStack({ id: s.id, n, d: s.d });
    s.n -= n; if (s.n <= 0) this.inv.slots[this.sel] = null;
    this.inv.changed(); this.swing = 0.6;
  }
  dropStack(st) {
    const p = this.player, [dx, dy, dz] = this.eyeDir();
    this.entities.dropItem(p.x + dx * 0.4, p.eyeY - 0.3, p.z + dz * 0.4, st.id, st.n, st.d, [dx * 6, dy * 6 + 2.5, dz * 6]);
  }
  fireHook() {
    const p = this.player;
    if (p.hook) { p.hook = null; return; }
    const [dx, dy, dz] = this.eyeDir();
    const hit = this.world.raycast(p.x, p.eyeY, p.z, dx, dy, dz, 48, false);
    this.audio.play('hook');
    this.swing = 1;
    if (!hit) return;
    p.hook = { x: p.x + dx * hit.dist, y: p.eyeY + dy * hit.dist, z: p.z + dz * hit.dist, t: 0 };
    this.later(Math.min(0.3, hit.dist / 120), () => this.audio.play('hookhit', p.hook || p));
  }
  wandUse(hit) {
    const w = this.world, crea = this.mode === 'creative';
    const f = hit.face; if (f < 0) return;
    const n = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]][f];
    const b = hit.b;
    let budget = crea ? 81 : this.inv.count(b);
    if (!budget || S.LIQ[b]) { this.ui.msg('Baustab: Du brauchst passende Blöcke im Inventar.'); return; }
    const seen = new Set(), q = [[hit.x, hit.y, hit.z]], out = [];
    const ax = [0, 1, 2].filter(a => !n[a]);
    while (q.length && out.length < budget && out.length < 81) {
      const [x, y, z] = q.shift();
      const k = x + ',' + y + ',' + z; if (seen.has(k)) continue; seen.add(k);
      if (w.getBlock(x, y, z) !== b) continue;
      const tx = x + n[0], ty = y + n[1], tz = z + n[2];
      const t = w.getBlock(tx, ty, tz);
      if (t !== 0 && !S.REPL[t]) continue;
      if (Math.abs(x - hit.x) > 4 || Math.abs(y - hit.y) > 4 || Math.abs(z - hit.z) > 4) continue;
      if (COLH[b] && !this.blockFreeOfBodies(tx, ty, tz)) continue;
      out.push([tx, ty, tz, b]);
      for (const a of ax) for (const s of [-1, 1]) { const c = [x, y, z]; c[a] += s; q.push(c); }
    }
    if (!out.length) return;
    w.setMany(out);
    if (!crea) this.inv.remove(b, out.length);
    this.audio.play('craft', null, 0.5); this.swing = 1;
    for (const [x, y, z] of out) if (Math.random() < 0.5) this.parts.emit({ x: x + 0.5, y: y + 0.5, z: z + 0.5, vy: 1, life: 0.6, size: 0.2, size1: 0.02, col: [1, 0.85, 0.3, 1], flags: 1 });
    w.flushNear(hit.x, hit.z);
  }
  nearStation(st) {
    const id = st === 'werkbank' ? B.workbench : B.furnace;
    const p = this.player, w = this.world;
    const k = st + Math.floor(p.x) + ',' + Math.floor(p.y) + ',' + Math.floor(p.z);
    if (this._stCache && this._stCache[st] && this._stCache[st].k === k && this.time - this._stCache[st].t < 1) return this._stCache[st].v;
    let v = false;
    for (let y = -2; y <= 3 && !v; y++) for (let z = -4; z <= 4 && !v; z++) for (let x = -4; x <= 4; x++) if (w.getBlock(Math.floor(p.x) + x, Math.floor(p.y) + y, Math.floor(p.z) + z) === id) { v = true; break; }
    this._stCache = this._stCache || {}; this._stCache[st] = { k, t: this.time, v };
    return v;
  }
  onCrafted(id) {
    const it = S.ITEMS[id];
    if (it && (it.use || it.drill)) this.ui.toast('Neu: ' + it.name + '!', 3000);
  }
  chestAt(x, y, z) {
    const k = `${x},${y},${z}`;
    let c = this.chests.get(k);
    if (!c) { c = new Inventory(27); this.chests.set(k, c); }
    c.onChange = () => { this.ui.dirty = true; };
    return c;
  }
  closeChest() { this.save(); }
  removeChest(x, y, z) {
    const k = `${x},${y},${z}`, c = this.chests.get(k);
    if (!c) return;
    for (const s of c.slots) if (s) this.entities.dropItem(x + 0.5, y + 0.5, z + 0.5, s.id, s.n, s.d);
    this.chests.delete(k);
  }
  usePortal(x, y, z) {
    const key = `${x},${y},${z}`;
    if (this.portalLock === key) return;
    const p = this.player;
    if (!this.portals.includes(key)) this.portals.push(key);
    const list = this.portals;
    const others = list.filter(k => k !== key);
    this.audio.play('portal');
    this.portalFx = 1;
    this.burst(p.x, p.y + 1, p.z, [0.7, 0.4, 1, 1], 30);
    if (others.length) {
      const idx = list.indexOf(key);
      const target = list[(idx + 1) % list.length] === key ? others[0] : list[(idx + 1) % list.length];
      const [tx, ty, tz] = target.split(',').map(Number);
      p.x = tx + 0.5; p.y = ty + 1.02; p.z = tz + 0.5; p.vx = p.vy = p.vz = 0; p.fallTop = p.y;
      this.portalLock = target;
      this.world.setCenter(p.x, p.z);
      this.ui.toast('Sprungtor!', 1500);
    } else {
      p.vy = 31; p.safeFall = true; p.onGround = false;
      this.ui.msg('Himmelssprung! (Mit einem zweiten Sprungtor kannst du dich teleportieren.)');
    }
  }
  explode(x, y, z, r, opts) {
    opts = opts || {};
    const w = this.world, crea = this.mode === 'creative';
    const R = Math.ceil(r);
    const list = [], chain = [], drops = [];
    if (!opts.noBlocks) {
      for (let dy = -R; dy <= R; dy++) for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
        const bx = Math.floor(x + dx), by = Math.floor(y + dy), bz = Math.floor(z + dz);
        const d = Math.hypot(bx + 0.5 - x, by + 0.5 - y, bz + 0.5 - z);
        if (d > r * (0.78 + 0.22 * S.hrand(bx, by, bz, 7))) continue;
        const b = w.getBlock(bx, by, bz);
        if (!b || S.LIQ[b]) continue;
        const def = S.BLOCKS[b];
        if (def.hard < 0 || (b === B.obsidian && r < 5)) continue;
        if (b === B.bomb) { chain.push([bx, by, bz]); list.push([bx, by, bz, 0]); continue; }
        list.push([bx, by, bz, 0]);
        if (b === B.chest) this.removeChest(bx, by, bz);
        if (!crea && Math.random() < 0.25) drops.push([bx, by, bz, b]);
      }
      w.setMany(list);
      for (const [bx, by, bz] of chain) this.entities.primeBomb(bx, by, bz, 0.25 + Math.random() * 0.45);
      for (const [bx, by, bz, b] of drops) for (const [id, n] of dropsFor(b, { id: I.drill }, Math.random)) this.entities.dropItem(bx + 0.5, by + 0.5, bz + 0.5, id, n);
      w.flushNear(Math.floor(x), Math.floor(z));
    }
    // Schaden & Rückstoß
    const hurtR = r * 2;
    for (const e of this.entities.list) {
      if (e.dead) continue;
      const dx = e.x - x, dy = e.y + e.h / 2 - y, dz = e.z - z, d = Math.hypot(dx, dy, dz);
      if (d > hurtR) continue;
      const k = (1 - d / hurtR), l = d || 1;
      e.vx += dx / l * k * 16; e.vy += dy / l * k * 10 + k * 6; e.vz += dz / l * k * 16;
      if (e.type === 'flausch' || e.type === 'schattling' || e.type === 'rochen') this.entities.hurt(e, k * r * 4, x, z, 0);
    }
    const p = this.player;
    { const dx = p.x - x, dy = p.y + 0.9 - y, dz = p.z - z, d = Math.hypot(dx, dy, dz);
      if (d < hurtR) {
        const k = 1 - d / hurtR, l = d || 1;
        p.vx += dx / l * k * 18; p.vy += dy / l * k * 10 + k * 8; p.vz += dz / l * k * 18; p.onGround = false;
        if (opts.source !== 'plasma' || d < r) p.damage(Math.round(k * r * 3), 'Explosion', x, z);
      }
      this.shake = Math.min(1.2, this.shake + Math.max(0, 1 - d / 45) * (r / 3));
    }
    // Effekte
    this.audio.play('explode', { x, y, z }, Math.min(1.6, r / 3));
    const n = Math.round(12 + r * 10);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, b2 = Math.acos(Math.random() * 2 - 1), s = Math.random() * r * 2.4;
      const vx = Math.sin(b2) * Math.cos(a) * s, vy = Math.cos(b2) * s, vz = Math.sin(b2) * Math.sin(a) * s;
      this.parts.emit({ x, y, z, vx, vy, vz, life: 0.4 + Math.random() * 0.5, size: 0.5 + r * 0.25, size1: 0.1, col: [1, 0.55 + Math.random() * 0.35, 0.15, 1], flags: 1, drag: 3 });
      if (i % 2 === 0) this.parts.emit({ x: x + vx * 0.2, y: y + vy * 0.2, z: z + vz * 0.2, vx: vx * 0.3, vy: vy * 0.3 + 1, vz: vz * 0.3, life: 1.5 + Math.random() * 1.5, size: 0.4 + r * 0.15, size1: 1.2 + r * 0.3, col: [0.25, 0.24, 0.25, 0.7], drag: 1.5 });
    }
    let k = 0;
    for (const [bx, by, bz] of list) { if (k++ > 30) break; const b = drops.length ? drops[0][3] : B.stone; this.blockDust(bx, by, bz, w.getBlock(bx, by, bz) || b, 2); }
    this.flash = Math.max(this.flash, 0.25);
  }
  // Partikel-Helfer
  blockDust(x, y, z, b, n, face) {
    const L = lightAt(this, x + 0.5, y + 1.2, z + 0.5);
    const layer = S.FTEX[b * 6 + (face === undefined ? 0 : face)];
    for (let i = 0; i < n; i++) {
      this.parts.emit({ x: x + 0.15 + Math.random() * 0.7, y: y + 0.15 + Math.random() * 0.7, z: z + 0.15 + Math.random() * 0.7, vx: (Math.random() - 0.5) * 4, vy: Math.random() * 4 + 1, vz: (Math.random() - 0.5) * 4, life: 0.6 + Math.random() * 0.6, size: 0.1 + Math.random() * 0.06, col: [L[0], L[1], L[2], 1], layer, u: Math.random() * 0.75, v: Math.random() * 0.75, uvs: 0.25, grav: 22, flags: 2 });
    }
  }
  dust(x, y, z, b, n) { if (b) this.blockDust(Math.floor(x), Math.floor(y - 0.5), Math.floor(z), b, Math.round(n)); }
  burst(x, y, z, col, n) { for (let i = 0; i < n; i++) this.parts.emit({ x, y, z, vx: (Math.random() - 0.5) * 6, vy: Math.random() * 5, vz: (Math.random() - 0.5) * 6, life: 0.6 + Math.random() * 0.5, size: 0.16, size1: 0.02, col, flags: 1, drag: 2 }); }

  // ---------- Befehle ----------
  command(txt) {
    const a = txt.replace(/^\//, '').trim().split(/\s+/), c = (a[0] || '').toLowerCase();
    const p = this.player, say = t => this.ui.msg(t);
    const cheat = () => { this.cheated = true; };
    switch (c) {
      case 'hilfe': case 'help': case '?':
        say('/zeit tag|nacht|mittag|<0-24> · /wetter klar|regen|gewitter · /modus kreativ|überleben · /gib <name> [anzahl] · /tp x y z · /spawn · /heilen · /fliegen · /kreatur flauschling|schattling|rochen · /startwert'); break;
      case 'zeit': case 'time': {
        const v = (a[1] || '').toLowerCase();
        const m = { tag: 0.3, morgen: 0.26, mittag: 0.5, abend: 0.72, nacht: 0.85, mitternacht: 0 };
        if (v in m) this.tod = m[v]; else if (!isNaN(+v) && v !== '') this.tod = (((+v % 24) + 24) % 24) / 24; else { say('Benutze: /zeit tag|nacht|mittag|abend|<Stunde>'); break; }
        say('Zeit gesetzt.'); cheat(); break;
      }
      case 'wetter': case 'weather': {
        const v = (a[1] || '').toLowerCase();
        if (!['klar', 'regen', 'gewitter'].includes(v)) { say('Benutze: /wetter klar|regen|gewitter'); break; }
        this.weather.type = v; this.weather.t = 300; this.weather.nextBolt = 2; this.weather.rain = v === 'klar' ? 0 : 1; say('Wetter: ' + v); break;
      }
      case 'modus': case 'gm': case 'gamemode': {
        const v = (a[1] || '').toLowerCase();
        if (v.startsWith('k') || v === 'c' || v === '1' || v === 'creative') this.setMode('creative');
        else if (v.startsWith('ü') || v.startsWith('u') || v === 's' || v === '0' || v === 'survival') this.setMode('survival');
        else say('Benutze: /modus kreativ|überleben');
        break;
      }
      case 'gib': case 'give': {
        let n = 1, nameParts = a.slice(1);
        if (nameParts.length > 1 && /^\d+$/.test(nameParts[nameParts.length - 1])) n = Math.min(640, +nameParts.pop());
        const id = findItem(nameParts.join(' '));
        if (id === null) { say('Unbekannter Gegenstand: ' + nameParts.join(' ')); break; }
        this.inv.add(id, n); say(`${n}× ${S.ITEMS[id].name} erhalten.`); cheat(); break;
      }
      case 'tp': {
        const v = a.slice(1, 4).map(Number);
        if (v.length < 3 || v.some(isNaN)) { say('Benutze: /tp x y z'); break; }
        p.x = v[0] + 0.5; p.y = v[1]; p.z = v[2] + 0.5; p.vx = p.vy = p.vz = 0; p.fallTop = p.y; say('Teleportiert.'); break;
      }
      case 'spawn': p.x = this.spawn.x; p.y = this.spawn.y + 0.5; p.z = this.spawn.z; p.vy = 0; p.fallTop = p.y; break;
      case 'heilen': case 'heal': p.hp = p.maxHp; p.air = 10; p.burnT = 0; say('Geheilt.'); break;
      case 'fliegen': case 'fly': if (this.mode === 'creative') { p.flying = !p.flying; } else say('Fliegen geht nur im Kreativmodus – oder mit dem Raketenrucksack!'); break;
      case 'startwert': case 'seed': say('Startwert: ' + (this.meta ? (this.meta.seedText || this.meta.seed) : '?')); break;
      case 'kreatur': case 'summon': {
        const v = (a[1] || '').toLowerCase();
        const t = v.startsWith('fl') ? 'flausch' : v.startsWith('sch') ? 'schattling' : v.startsWith('ro') || v.startsWith('him') ? 'rochen' : null;
        if (!t) { say('Benutze: /kreatur flauschling|schattling|rochen'); break; }
        const [dx, , dz] = this.eyeDir();
        this.entities.spawnMob(t, p.x + dx * 3, p.y + (t === 'rochen' ? 3 : 0.2), p.z + dz * 3);
        break;
      }
      default: say('Unbekannter Befehl. /hilfe zeigt alle Befehle.');
    }
  }
  setMode(m) {
    this.mode = m; this.meta.mode = m;
    if (m === 'survival') this.player.flying = false;
    $('modeTag').textContent = m === 'creative' ? 'Kreativ' : 'Überleben';
    this.ui.msg('Spielmodus: ' + (m === 'creative' ? 'Kreativ' : 'Überleben'));
    this.save();
  }

  // ---------- Zeichnen ----------
  renderFrame(cam, dt, inGame) {
    const env = this.computeEnv(cam);
    const w = this.world, p = this.player;
    const far = w.viewR * 16;
    this.far = far;
    const camBlock = w.getBlock(Math.floor(cam.x), Math.floor(cam.y), Math.floor(cam.z));
    const under = S.LIQ[camBlock] === 1, inLava = S.LIQ[camBlock] === 2;
    this.audio.setUnderwater(under);
    this.audio.listener = { x: cam.x, y: cam.y, z: cam.z, yaw: cam.yaw };
    this.audio.night = env.night;
    const rain = this.weather.rain * (this.localRain === undefined ? 1 : this.localRain);
    let fogStart = far * 0.55, fogEnd = far * 0.97;
    if (rain > 0) { fogStart *= 1 - rain * 0.45; fogEnd *= 1 - rain * 0.3; }
    let fogCol = env.fogCol;
    if (inLava) { fogCol = [0.9, 0.3, 0.05]; fogStart = 0; fogEnd = 3; }
    else if (under) fogCol = [0.05 * (0.3 + env.day), 0.2 * (0.3 + env.day), 0.35 * (0.3 + env.day)];
    this.parts.fill(cam);
    const lines = [];
    if (inGame && this.target && !this.hideHud && this.state === 'play') {
      const t = this.target, d = S.BLOCKS[t.b];
      const h = d.shape === S.SH_SLAB ? 0.5 : d.shape === S.SH_TORCH ? 0.65 : 1;
      const x0 = d.shape === S.SH_TORCH ? 0.4 : -0.002, x1 = d.shape === S.SH_TORCH ? 0.6 : 1.002;
      if (!this._sel || this._selH !== h + ':' + x0) { this._selH = h + ':' + x0; const v = [], c = [[x0, -0.002, x0], [x1, -0.002, x0], [x1, -0.002, x1], [x0, -0.002, x1]]; for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4]; v.push(a[0], a[1], a[2], b[0], b[1], b[2], a[0], h + 0.002, a[2], b[0], h + 0.002, b[2], a[0], a[1], a[2], a[0], h + 0.002, a[2]); } this._sel = new Float32Array(v); }
      lines.push({ data: this._sel, x: t.x, y: t.y, z: t.z, col: [0.02, 0.02, 0.05, 0.75] });
    }
    if (p.hook && inGame) {
      const [dx, dy, dz] = this.eyeDir();
      const hx = p.x + dx * 0.5 + Math.cos(p.yaw) * 0.25, hy = p.eyeY - 0.3, hz = p.z + dz * 0.5 - Math.sin(p.yaw) * 0.25;
      lines.push({ data: new Float32Array([0, 0, 0, p.hook.x - hx, p.hook.y - hy, p.hook.z - hz]), x: hx, y: hy, z: hz, col: [0.85, 0.7, 0.45, 1] });
    }
    if (this.weather.bolt) { const b = this.weather.bolt; lines.push({ data: b.data, x: b.x, y: 0, z: b.z, col: [0.9, 0.9, 1, 1] }); }
    const self = this;
    const st = Object.assign({}, env, {
      cam, far, world: w, time: this.time, rain, under, clouds: true, flash: Math.min(1, this.flash),
      gamma: 1, fogCol, fogStart, fogEnd, shake: 0,
      particles: this.parts, lines,
      hurt: inGame ? Math.min(1, p.hurtT * 1.4) + (p.hp <= 4 && this.mode === 'survival' ? 0.25 + Math.sin(this.time * 4) * 0.1 : 0) : 0,
      sat: 1 - (inGame && p.dead ? 0.8 : 0),
      portal: this.portalFx,
      drawModels(r, vp) {
        r.beginModels(vp, st);
        self.entities.draw(r, cam);
        if (inGame && self.mine && self.mine.p > 0.02) {
          const m = self.mine;
          const stage = Math.min(7, Math.floor(m.p * 8));
          const s = 1.004, h = S.SHAPE[m.b] === S.SH_SLAB ? 0.5 : 1;
          r.drawModel(self.crack[stage], M4.mul(M4.trans(m.x + 0.5 - cam.x, m.y + h / 2 - cam.y, m.z + 0.5 - cam.z), M4.scale(s, s * h, s)), [0.6, 0.6, 0.6], 0, 0);
        }
        if (inGame && self.view3 && !p.dead) self.drawPlayerModel(r, cam);
      },
      drawHand: inGame && !this.view3 && !p.dead && !this.hideHud ? r => this.drawHand(r, cam) : null,
    });
    this.r.render(st);
  }
  drawHand(r) {
    const p = this.player;
    r.beginModels(r.proj, { fogCol: [0, 0, 0], fogStart: 1000, fogEnd: 2000, under: false });
    const L = lightAt(this, p.x, p.eyeY, p.z);
    const sw = Math.sin(Math.min(1, this.swing) * Math.PI);
    const bob = this.settings.bob ? p.bobAmt : 0;
    const bx = Math.sin(p.bob * Math.PI) * 0.03 * bob, by = -Math.abs(Math.cos(p.bob * Math.PI)) * 0.03 * bob;
    const st = this.held();
    let m;
    if (!st) {
      m = M4.mul(M4.trans(0.48 + bx - sw * 0.12, -0.42 + by + sw * 0.08, -0.55 - sw * 0.15), M4.mul(M4.rotX(-0.25 - sw * 0.9), M4.rotY(0.15)));
      r.drawModel(this.models.arm, m, L, 0, 0);
      return;
    }
    const model = this.itemModels.get(st.id);
    if (model.kind === 'block') m = M4.mul(M4.trans(0.5 + bx - sw * 0.15, -0.45 + by + sw * 0.1, -0.75 - sw * 0.2), M4.mul(M4.rotX(-sw * 0.8), M4.mul(M4.rotY(0.75), M4.scale(0.36, 0.36, 0.36))));
    else m = M4.mul(M4.trans(0.46 + bx - sw * 0.1, -0.34 + by + sw * 0.05, -0.66 - sw * 0.15), M4.mul(M4.rotX(-sw * 1.1), M4.mul(M4.rotY(-1.3), M4.mul(M4.rotZ(0.35), M4.scale(0.42, 0.42, 0.42)))));
    const it = S.ITEMS[st.id];
    const emis = it.block && S.BLOCKS[st.id].emissive ? 0.6 : 0;
    r.drawModel(model, m, L, 0, emis);
  }
  drawPlayerModel(r, cam) {
    const p = this.player, M = this.models;
    const L = lightAt(this, p.x, p.y + 1, p.z);
    const base = M4.mul(M4.trans(p.x - cam.x, p.y - cam.y, p.z - cam.z), M4.rotY(p.yaw));
    const sp = Math.hypot(p.vx, p.vz), sw = Math.sin(p.bob * Math.PI) * Math.min(1, sp / 4) * 0.9;
    const hurt = p.hurtT > 0.3 ? 1 : 0;
    r.drawModel(M.pBody, M4.mul(base, M4.trans(0, 1.1, 0)), L, hurt, 0);
    r.drawModel(M.pHead, M4.mul(base, M4.mul(M4.trans(0, 1.48, 0), M4.mul(M4.rotX(p.pitch * 0.8), M4.trans(0, 0, 0)))), L, hurt, 0);
    r.drawModel(M.pArm, M4.mul(base, M4.mul(M4.trans(-0.36, 1.46, 0), M4.rotX(sw - Math.sin(Math.min(1, this.swing) * Math.PI) * 1.2))), L, hurt, 0);
    r.drawModel(M.pArm, M4.mul(base, M4.mul(M4.trans(0.36, 1.46, 0), M4.rotX(-sw))), L, hurt, 0);
    r.drawModel(M.pLeg, M4.mul(base, M4.mul(M4.trans(-0.13, 0.72, 0), M4.rotX(-sw))), L, hurt, 0);
    r.drawModel(M.pLeg, M4.mul(base, M4.mul(M4.trans(0.13, 0.72, 0), M4.rotX(sw))), L, hurt, 0);
    if (this.inv.has(I.jetpack) && this.mode === 'survival') r.drawModel(M.pPack, M4.mul(base, M4.trans(0, 1.1, 0)), L, 0, 0);
    if (p.gliding) { if (!M.canopy) M.canopy = new ModelBuilder().box(-1.4, 0, -0.6, 1.4, 0.08, 0.6, -1, [0.3, 0.75, 1]).box(-1.4, -0.06, -0.6, -1.0, 0.0, 0.6, -1, [1, 0.45, 0.6]).box(1.0, -0.06, -0.6, 1.4, 0.0, 0.6, -1, [1, 0.45, 0.6]).build(r); r.drawModel(M.canopy, M4.mul(base, M4.trans(0, 2.6, 0)), L, 0, 0); }
  }
  updateDebug() {
    const p = this.player, w = this.world;
    const h = Math.floor(this.tod * 24) % 24, mi = Math.floor(this.tod * 24 * 60) % 60;
    let lit = 0; for (const c of w.chunks.values()) if (c.state === 3) lit++;
    const bi = w.biomeAt(Math.floor(p.x), Math.floor(p.z));
    const L = w.getLight(Math.floor(p.x), Math.floor(p.eyeY), Math.floor(p.z));
    $('debug').textContent = this.debug
      ? `VOXARIA  ${this.fps} FPS\nXYZ ${p.x.toFixed(1)} / ${p.y.toFixed(1)} / ${p.z.toFixed(1)}\nGebiet: ${GEN.BIOME_NAMES[bi]}  Licht: Himmel ${L & 15}  RGB ${(L >> 4) & 15},${(L >> 8) & 15},${(L >> 12) & 15}\nUhrzeit ${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}  Wetter: ${this.weather.type}\nChunks ${lit}  Abschnitte ${this.r.stats.drawn}  Dreiecke ${(this.r.stats.tris / 1000).toFixed(0)}k\nObjekte ${this.entities.list.length}  Partikel ${this.parts.n}  Worker ${w.jobs.sync ? 'aus' : w.jobs.workers.length}\nStartwert ${this.meta ? (this.meta.seedText || this.meta.seed) : '-'}`
      : `${this.fps} FPS`;
  }
}

// ---------- Los geht's ----------
{
  const game = new Game();
  window.__game = game;
  const start = data => game.boot(data || {});
  try {
    const h = window.claude && window.claude.hot;
    if (h && h.ready) h.ready(start); else start(h && h.data || {});
  } catch (e) { start({}); }
}
