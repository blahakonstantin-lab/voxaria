/* VOXARIA – Oberfläche: Menüs, HUD, Inventar, Herstellen, Kreativ-Palette, Symbole */
'use strict';
const $ = id => document.getElementById(id);
const DESC = {
  grapple: 'Rechtsklick: Haken werfen und dich hinziehen lassen',
  jetpack: 'Im Inventar tragen · in der Luft Leertaste halten',
  glider: 'Im Inventar tragen · im Fall Leertaste halten',
  drill: 'Gräbt 3×3 Blöcke auf einmal',
  blaster: 'Rechtsklick: Plasmakugel abfeuern',
  wand: 'Rechtsklick auf eine Fläche: zieht sie um eine Lage heraus',
  bomb: 'Setzen und mit Rechtsklick zünden',
  trampoline: 'Darauf landen = hoch hinaus',
  boost: 'Drüberlaufen = Turbo',
  portal_stone: 'Teleportiert zum nächsten Sprungtor',
  apple: 'Rechtsklick: essen (+4 Herzenpunkte)', glowberry: 'Rechtsklick: essen (+2)',
  galaxy: 'Ein Stück Sternenhimmel',
  thunder_staff: 'Rechtsklick: Blitz einschlagen lassen (Entwickler)',
  shaper: 'Rechtsklick: Kugel bauen · Ducken + Rechtsklick: Kugel wegnehmen (Entwickler)',
  crater_staff: 'Rechtsklick: riesiger Krater in der Ferne (Entwickler)',
};
// Steuerung: eine Tabelle für alle Eingabegeräte (Tasten nach Position, also auf jeder Tastatur gleich)
const CONTROLS = [
  ['Laufen', ['KeyW', 'KeyA', 'KeyS', 'KeyD'], 'Linker Stick', 'Joystick links'],
  ['Umschauen', ['Maus'], 'Rechter Stick', 'Wischen'],
  ['Springen · Kreativ: 2× = Fliegen', ['Space'], 'A', 'Sprung'],
  ['Ducken · beim Fliegen sinken', ['ShiftLeft'], 'B', 'Ducken'],
  ['Sprinten', ['ControlLeft', '2× KeyW'], 'Linken Stick drücken', 'Joystick ganz nach außen'],
  ['Abbauen · Angreifen', ['Linke Maustaste'], 'RT', 'Abbau (halten)'],
  ['Bauen · Benutzen', ['Rechte Maustaste'], 'LT', 'Kurz tippen oder Setzen'],
  ['Gegenstand wählen', ['1–9', 'Mausrad'], 'LB / RB', 'Schnellleiste antippen'],
  ['Inventar · Herstellen', ['KeyE'], 'X', 'Taschen'],
  ['Fliegen an/aus (Kreativ)', ['KeyF'], 'Steuerkreuz ↑', 'Flug'],
  ['Block aufnehmen', ['Mittlere Maustaste'], 'Rechten Stick drücken', '–'],
  ['Fallen lassen', ['KeyQ'], 'Steuerkreuz ↓', 'im Inventar: Wegwerfen'],
  ['Ansicht von außen', ['F5'], 'Y', 'Ansicht'],
  ['Chat · Befehle', ['KeyT', 'Slash'], '–', 'Chat'],
  ['Pause · Menü', ['Escape'], 'Start', 'Menü'],
  ['Shader an/aus', ['F4'], '–', 'Menü → Einstellungen'],
  ['Anzeige aus · Infos', ['F1', 'F3'], '–', '–'],
  ['Entwickler-Werkzeuge', ['F9'], '–', 'Menü → Entwickler'],
];
const KEY_NAMES = { Space: 'Leertaste', ShiftLeft: 'Umschalt', ControlLeft: 'Strg', Escape: 'Esc', Slash: '/' };
const FUN_NAMES = ['Blockheld', 'Kristallfuchs', 'Wolkenläufer', 'Lavakeks', 'Moosmeister', 'Funkenflug', 'Pixelpirat', 'Sternenbuddler', 'Höhlenhase', 'Turbotaube'];
const escHTML = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

class UI {
  constructor(game) {
    this.g = game;
    this.iconCache = new Map();
    this.cursor = null;
    this.chest = null;
    this.craftFilter = 'all';
    this.palCat = 'natur';
    this.msgList = [];
    this.nameT = 0;
    this.hoverSlot = null;
    this.dirty = true;
  }
  // ---------- Symbole ----------
  texCanvas(name) {
    if (!this._tc) this._tc = new Map();
    let c = this._tc.get(name);
    if (c) return c;
    c = document.createElement('canvas'); c.width = c.height = 16;
    const d = this.g.tex.texData[name];
    if (d) c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(d), 16, 16), 0, 0);
    this._tc.set(name, c);
    return c;
  }
  icon(id) {
    let u = this.iconCache.get(id);
    if (u) return u;
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
    const it = S.ITEMS[id];
    if (it && it.block) {
      const d = S.BLOCKS[id];
      const f = d.texFaces;
      if (d.shape === S.SH_CROSS || d.shape === S.SH_TORCH) x.drawImage(this.texCanvas(f[0]), 4, 4, 56, 56);
      else this.isoCube(x, this.texCanvas(f[2]), this.texCanvas(f[4]), this.texCanvas(f[0]), d.shape === S.SH_SLAB, d.pass === 2 || d.liquid);
    } else if (it) {
      const ic = this.g.tex.iconFor(id);
      if (ic) { const t = document.createElement('canvas'); t.width = t.height = 16; t.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(ic.d), 16, 16), 0, 0); x.drawImage(t, 2, 2, 60, 60); }
    }
    u = c.toDataURL();
    this.iconCache.set(id, u);
    return u;
  }
  isoCube(x, top, left, right, slab, transl) {
    const h = slab ? 14 : 28, o = slab ? 14 : 0;
    x.globalAlpha = transl ? 0.85 : 1;
    x.setTransform(26 / 16, -13 / 16, 26 / 16, 13 / 16, 6, 17 + o); x.drawImage(top, 0, 0);
    x.setTransform(26 / 16, 13 / 16, 0, h / 16, 6, 17 + o); x.drawImage(left, 0, slab ? 8 : 0, 16, slab ? 8 : 16, 0, 0, 16, 16);
    x.fillStyle = 'rgba(0,0,0,0.22)'; x.fillRect(0, 0, 16, 16);
    x.setTransform(26 / 16, -13 / 16, 0, h / 16, 32, 30 + o); x.drawImage(right, 0, slab ? 8 : 0, 16, slab ? 8 : 16, 0, 0, 16, 16);
    x.fillStyle = 'rgba(0,0,0,0.4)'; x.fillRect(0, 0, 16, 16);
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1;
  }
  pixelIcon(rows, cols) {
    const c = document.createElement('canvas'); c.width = rows[0].length; c.height = rows.length;
    const x = c.getContext('2d');
    rows.forEach((r, y) => [...r].forEach((ch, xx) => { if (cols[ch]) { x.fillStyle = cols[ch]; x.fillRect(xx, y, 1, 1); } }));
    return c.toDataURL();
  }

  // ---------- Aufbau ----------
  init() {
    const g = this.g;
    const H = ['..oo.oo..', '.oRRoRRo.', 'oRWRRRRRo', 'oRRRRRRRo', '.oRRRRRo.', '..oRRRo..', '...oRo...', '....o....'];
    const HALF = ['..oo.oo..', '.oRRoeeo.', 'oRWReeeeo', 'oRRReeeeo', '.oRReeeo.', '..oReeo..', '...oeo...', '....o....'];
    const E = ['..oo.oo..', '.oeeoeeo.', 'oeeeeeeeo', 'oeeeeeeeo', '.oeeeeeo.', '..oeeeo..', '...oeo...', '....o....'];
    const col = { o: '#1a0d10', R: '#e8333c', W: '#ffd0d0', e: '#4a3a3e' };
    this.heartImg = [this.pixelIcon(E, col), this.pixelIcon(HALF, col), this.pixelIcon(H, col)];
    const BUB = ['..ooo..', '.oBBBo.', 'oBWBBBo', 'oBBBBBo', 'oBBBBBo', '.oBBBo.', '..ooo..'];
    this.bubImg = this.pixelIcon(BUB, { o: '#123a66', B: '#6ec3ff', W: '#ffffff' });
    // Herzen/Blasen
    for (let i = 0; i < 10; i++) { $('hearts').appendChild(document.createElement('i')); $('bubbles').appendChild(document.createElement('i')); }
    // Schnellleiste
    const hb = $('hotbar');
    for (let i = 0; i < 9; i++) {
      const s = this.makeSlot('hud', i); hb.appendChild(s);
      s.addEventListener('pointerdown', e => { e.stopPropagation(); g.select(i); });
    }
    // Inventar-Raster
    for (let i = 9; i < 36; i++) $('invGrid').appendChild(this.makeSlot('inv', i));
    for (let i = 0; i < 9; i++) $('hotGrid').appendChild(this.makeSlot('inv', i));
    for (let i = 0; i < 27; i++) $('chestGrid').appendChild(this.makeSlot('chest', i));
    $('trash').addEventListener('mousedown', e => { e.preventDefault(); if (this.cursor) { this.cursor = null; g.audio.play('click'); this.renderCursor(); } });
    $('inv').addEventListener('contextmenu', e => e.preventDefault());
    $('inv').addEventListener('mousedown', e => { if (e.target === $('inv') && this.cursor) { this.dropCursor(); } });
    // Herstell-Filter
    $('craftTabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; this.craftFilter = b.dataset.f; [...$('craftTabs').children].forEach(x => x.classList.toggle('on', x === b)); this.renderRecipes(); });
    // Palette
    $('palTabs').innerHTML = PALETTE_CATS.map(([k, n]) => `<button data-c="${k}" class="${k === this.palCat ? 'on' : ''}">${n}</button>`).join('');
    $('palTabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; this.palCat = b.dataset.c; $('palSearch').value = ''; [...$('palTabs').children].forEach(x => x.classList.toggle('on', x === b)); this.renderPalette(); });
    $('palSearch').addEventListener('input', () => this.renderPalette());
    $('palSearch').addEventListener('keydown', e => e.stopPropagation());
    // Maus-Cursor-Item folgen
    addEventListener('mousemove', e => {
      const c = $('cursorItem'); c.style.left = (e.clientX - 24) + 'px'; c.style.top = (e.clientY - 24) + 'px';
      const t = $('tip'); t.style.left = (e.clientX + 16) + 'px'; t.style.top = (e.clientY + 10) + 'px';
    });
    // Menüs
    $('bPlay').onclick = () => { g.audio.init(); g.hostAfterLoad = false; g.quickPlay(); };
    $('bNew').onclick = () => { g.audio.init(); this.openNewWorld(false); };
    $('bWorlds').onclick = () => { g.audio.init(); this.worldsHost = false; this.renderWorlds(); this.openSub('worlds'); };
    $('bMulti').onclick = () => { g.audio.init(); this.openMulti(); };
    $('bSettings').onclick = () => { g.audio.init(); this.openSettings(); };
    $('bHelp').onclick = () => this.openSub('help');
    $('nwBack').onclick = $('wBack').onclick = () => this.closeSub();
    $('helpBack').onclick = () => this.closeSub();
    let mode = 'survival';
    $('nwSurv').onclick = () => { mode = 'survival'; $('nwSurv').classList.add('on'); $('nwCrea').classList.remove('on'); };
    $('nwCrea').onclick = () => { mode = 'creative'; $('nwCrea').classList.add('on'); $('nwSurv').classList.remove('on'); };
    $('nwGo').onclick = () => { const host = $('nwOnline').checked; this.closeAllSubs(); g.hostAfterLoad = host; g.newWorld($('nwName').value.trim() || 'Meine Welt', $('nwSeed').value.trim(), mode); };
    for (const id of ['nwName', 'nwSeed']) $(id).addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') $('nwGo').click(); });
    $('pResume').onclick = () => g.resume(true);
    $('pSettings').onclick = () => this.openSettings();
    $('pHelp').onclick = () => this.openSub('help');
    $('pMenu').onclick = () => g.toMenu();
    $('pOnline').onclick = () => this.openOnline(false);
    $('pDev').onclick = () => this.openDev();
    this.bindNet();
    this.bindDev();
    this.renderControls();
    this.syncDevMenu();
    $('dRespawn').onclick = () => g.respawn();
    $('dMenu').onclick = () => g.toMenu();
    $('setBack').onclick = () => this.closeSub();
    this.bindSettings();
    $('chatIn').addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Enter') { const v = $('chatIn').value.trim(); this.closeChat(); if (v) g.submitChat(v); }
      if (e.key === 'Escape') this.closeChat();
    });
    $('worldList').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const id = b.dataset.id;
      if (b.dataset.a === 'play') { const host = !!this.worldsHost; this.closeAllSubs(); g.hostAfterLoad = host; g.loadWorld(id); }
      if (b.dataset.a === 'del') { if (b.dataset.sure) { g.deleteWorld(id); this.renderWorlds(); } else { b.dataset.sure = '1'; b.textContent = 'Sicher?'; } }
    });
  }
  makeSlot(c, i) {
    const s = document.createElement('div'); s.className = 'slot'; s.dataset.c = c; s.dataset.i = i;
    s.innerHTML = '<span class="n"></span>';
    if (c !== 'hud') {
      s.addEventListener('mousedown', e => { e.preventDefault(); this.slotClick(c, i, e.button, e.shiftKey); });
      s.addEventListener('mouseenter', () => { this.hoverSlot = [c, i]; this.showTip(this.stackAt(c, i)); });
      s.addEventListener('mouseleave', () => { this.hoverSlot = null; $('tip').classList.add('hide'); });
    }
    return s;
  }
  renderSlot(el, st) {
    el.style.backgroundImage = st ? `url(${this.icon(st.id)})` : '';
    el.querySelector('.n').textContent = st && st.n > 1 ? st.n : '';
    let dur = el.querySelector('.dur');
    const it = st && S.ITEMS[st.id];
    if (it && it.dur && st.d > 0) {
      if (!dur) { dur = document.createElement('div'); dur.className = 'dur'; dur.innerHTML = '<i></i>'; el.appendChild(dur); }
      const f = Math.max(0, 1 - st.d / it.dur);
      dur.firstChild.style.width = (f * 100) + '%'; dur.firstChild.style.background = `hsl(${f * 120},90%,50%)`;
    } else if (dur) dur.remove();
  }
  showTip(st) {
    const t = $('tip');
    if (!st) { t.classList.add('hide'); return; }
    const it = S.ITEMS[st.id];
    let s = it.name;
    if (it.dur) s += ` <small style="color:#b9c4b4">(${Math.max(0, it.dur - (st.d || 0))}/${it.dur})</small>`;
    let ds = DESC[it.key];
    if (ds && this.g.touch) ds = ds.replace(/mit Rechtsklick/g, 'durch Antippen').replace(/Rechtsklick/g, 'Tippen').replace(/Leertaste/g, '„Sprung“');
    if (ds) s += `<br><small style="color:#b9c4b4">${ds}</small>`;
    t.innerHTML = s; t.classList.remove('hide');
  }

  // ---------- Bildschirme ----------
  openSub(id) {
    this.subStack = this.subStack || [];
    // darunterliegende Fenster ausblenden, damit sich nichts überlappt
    const under = ['menu', 'pause', 'newWorld', 'worlds', 'settings', 'help', 'multi', 'online', 'dev'].filter(k => k !== id && !$(k).classList.contains('hide'));
    under.forEach(k => $(k).classList.add('hide'));
    this.subStack.push({ id, under });
    $(id).classList.remove('hide');
  }
  closeSub() {
    const e = this.subStack && this.subStack.pop(); if (!e) return;
    $(e.id).classList.add('hide');
    if (e.id === 'settings' || e.id === 'multi' || e.id === 'online') this.g.saveSettings();
    e.under.forEach(k => $(k).classList.remove('hide'));
  }
  anySub() { return this.subStack && this.subStack.length > 0; }
  closeAllSubs() { while (this.anySub()) $(this.subStack.pop().id).classList.add('hide'); }
  showMenu(on) {
    $('menu').classList.toggle('hide', !on);
    if (on) {
      this.syncDevMenu();
      if (!this._joinChecked) {
        this._joinChecked = true;
        let c = ''; try { c = netCleanCode(new URLSearchParams(location.search).get('join')); } catch (e) { c = ''; }
        if (c.length >= 4) setTimeout(() => this.openMulti(c), 50);
      }
      const l = this.g.listWorlds(), b = $('bPlay');
      b.textContent = l.length ? 'Weiterspielen' : 'Spielen';
      if (l.length) { const sm = document.createElement('small'); sm.textContent = l[0].name; b.appendChild(sm); }
    }
  }
  showHUD(on) { $('hud').classList.toggle('hide', !on); $('touch').classList.toggle('hide', !(on && this.g.touch)); }
  setLoading(f, txt) {
    const L = $('loading');
    if (f === null) { L.classList.add('hide'); return; }
    L.classList.remove('hide');
    $('loadBar').style.width = Math.round(f * 100) + '%';
    if (txt) $('loadTxt').textContent = txt;
  }
  renderWorlds() {
    const list = this.g.listWorlds();
    const fmt = t => { try { return new Date(t).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return ''; } };
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const host = !!this.worldsHost;
    $('wHostHint').classList.toggle('hide', !host);
    $('worldList').innerHTML = list.length ? list.map(w => `<li><div><b>${esc(w.name)}</b><small>${w.mode === 'creative' ? 'Kreativ' : 'Überleben'} · ${fmt(w.played)}</small></div><button class="btn small${host ? ' blue' : ''}" data-a="play" data-id="${esc(w.id)}">${host ? 'Online öffnen' : 'Spielen'}</button>${host ? '' : `<button class="btn small red" data-a="del" data-id="${esc(w.id)}">Löschen</button>`}</li>`).join('') : '<li><div>Noch keine Welten. Erschaffe eine neue!</div></li>';
  }
  openSettings() {
    const s = this.g.settings;
    $('sView').value = s.view; $('sFov').value = s.fov; $('sSens').value = s.sens; $('sRes').value = s.res; $('sMusic').value = s.music; $('sSfx').value = s.sfx;
    $('sBloom').checked = s.bloom; $('sBob').checked = s.bob; $('sInv').checked = s.invY; $('sMobs').checked = s.mobs; $('sFps').checked = s.fps; $('sKeep').checked = s.keepInv;
    $('sShaders').checked = !!s.shaders;
    this.settingLabels();
    this.openSub('settings');
  }
  settingLabels() {
    const s = this.g.settings;
    $('sViewV').textContent = s.view + ' Chunks'; $('sFovV').textContent = s.fov + '°'; $('sSensV').textContent = (+s.sens).toFixed(2);
    $('sResV').textContent = Math.round(s.res * 100) + ' %'; $('sMusicV').textContent = Math.round(s.music * 100) + ' %'; $('sSfxV').textContent = Math.round(s.sfx * 100) + ' %';
    for (const b of $('sShaderQ').children) b.classList.toggle('on', +b.dataset.q === s.shaderQ);
    $('sShaderQ').classList.toggle('off', !s.shaders);
  }
  bindSettings() {
    const g = this.g;
    const num = (id, k, f) => $(id).addEventListener('input', () => { g.settings[k] = +$(id).value; this.settingLabels(); if (f) f(); });
    num('sView', 'view', () => g.applySettings());
    num('sFov', 'fov'); num('sSens', 'sens');
    num('sRes', 'res', () => g.applySettings());
    num('sMusic', 'music', () => g.audio.setVolume('music', g.settings.music));
    num('sSfx', 'sfx', () => g.audio.setVolume('sfx', g.settings.sfx));
    const chk = (id, k) => $(id).addEventListener('change', () => { g.settings[k] = $(id).checked; g.applySettings(); });
    chk('sBloom', 'bloom'); chk('sBob', 'bob'); chk('sInv', 'invY'); chk('sMobs', 'mobs'); chk('sFps', 'fps'); chk('sKeep', 'keepInv');
    $('sShaders').addEventListener('change', () => { g.settings.shaders = $('sShaders').checked; g.applySettings(); $('sShaders').checked = !!g.settings.shaders; this.settingLabels(); });
    $('sShaderQ').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; g.settings.shaderQ = +b.dataset.q; g.applySettings(); this.settingLabels(); });
  }
  openChat(prefix) {
    $('chat').classList.remove('hide'); const c = $('chatIn'); c.value = prefix || '';
    c.placeholder = this.g.net && this.g.net.active ? 'Nachricht an alle – oder /befehl (z. B. /hilfe)' : 'Befehl eingeben, z. B. /hilfe';
    setTimeout(() => c.focus(), 0); this.chatOpen = true;
  }
  closeChat() { $('chat').classList.add('hide'); $('chatIn').blur(); this.chatOpen = false; this.g.resume(true); }
  // Chatzeile: Name farbig, Text immer nur als Text (kommt von anderen Spielern)
  chatLine(name, color, text) {
    const d = document.createElement('div'); d.className = 'chat';
    if (name) { const b = document.createElement('b'); b.textContent = name + ':'; if (color) b.style.color = color; d.appendChild(b); }
    else d.style.color = '#ffe28a';
    d.appendChild(document.createTextNode(String(text)));
    $('msgs').appendChild(d);
    this.msgList.push({ d, t: 14 });
    while (this.msgList.length > 9) { const m = this.msgList.shift(); m.d.remove(); }
    if (name) this.g.audio.play('click', null, 0.25);
  }
  onPause() {
    const g = this.g, n = g.net, on = !!(n && n.active);
    $('pOnline').textContent = on ? (n.isHost ? 'Online · Code ' + n.code : 'Mitspieler · Code ' + n.code) + ' · ' + n.playerCount() + ' Spieler' : 'Online spielen';
    $('pMenu').textContent = on && n.isClient ? 'Spiel verlassen' : 'Speichern & Hauptmenü';
    $('pDev').classList.toggle('hide', !g.dev);
  }

  // ---------- Steuerung ----------
  keyLabel(k) {
    if (k.startsWith('2× ')) return '2× ' + this.keyLabel(k.slice(3));
    if (KEY_NAMES[k]) return KEY_NAMES[k];
    const lm = this.layoutMap && this.layoutMap.get(k);
    if (lm && /^Key/.test(k)) return lm.toUpperCase();
    return k.replace(/^Key/, '').replace(/^Digit/, '');
  }
  renderControls() {
    const kb = keys => keys.map(k => `<kbd>${escHTML(this.keyLabel(k))}</kbd>`).join(' ');
    const one = t => t === '–' ? '<span class="dim">–</span>' : t.split(' / ').map(x => `<kbd>${escHTML(x)}</kbd>`).join(' ');
    let h = '<tr><th>Aktion</th><th>Tastatur &amp; Maus</th><th class="pad">Controller</th><th class="tch">Touch</th></tr>';
    for (const [act, keys, pad, touch] of CONTROLS) h += `<tr><td>${escHTML(act)}</td><td>${kb(keys)}</td><td class="pad">${one(pad)}</td><td class="tch">${one(touch)}</td></tr>`;
    $('ctab').innerHTML = h;
    // Tastatur-Belegung (z. B. AZERTY) anzeigen, falls der Browser sie verrät
    if (!this._layoutAsked) {
      this._layoutAsked = true;
      try {
        if (navigator.keyboard && navigator.keyboard.getLayoutMap) navigator.keyboard.getLayoutMap().then(m => { this.layoutMap = m; this.renderControls(); }, () => {});
      } catch (e) { /* nicht erlaubt */ }
    }
  }

  // ---------- Entwicklercode ----------
  syncDevMenu() {
    const on = this.g.dev;
    $('devRow').classList.toggle('hide', on);
    $('devOn').classList.toggle('hide', !on);
    $('pDev').classList.toggle('hide', !on);
  }
  tryDevCode() {
    const v = $('devIn').value, m = $('devMsg');
    if (!v.trim()) return;
    if (typeof devCodeOk === 'function' && devCodeOk(v)) {
      this.g.setDev(true);
      $('devIn').value = '';
      m.textContent = 'Entwicklermodus freigeschaltet! Im Spiel: F9 oder Pause → Entwickler-Werkzeuge.';
      m.style.color = '#ffc58f';
      this.g.audio.play('craft');
    } else {
      m.textContent = 'Dieser Code stimmt nicht.';
      m.style.color = '#ff8b8b';
      this.g.audio.play('click');
    }
    this.syncDevMenu();
  }
  bindDev() {
    const g = this.g;
    $('devGo').onclick = () => { g.audio.init(); this.tryDevCode(); };
    $('devIn').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') this.tryDevCode(); });
    $('devOff').onclick = () => { g.setDev(false); $('devMsg').textContent = 'Entwicklermodus ist aus.'; $('devMsg').style.color = ''; this.syncDevMenu(); };
    // Fenster
    $('dvOpts').addEventListener('change', e => { const c = e.target; if (c && c.dataset.o) g.devSet(c.dataset.o, c.checked); });
    $('dvSpeed').addEventListener('input', () => { $('dvSpeedV').textContent = $('dvSpeed').value + '×'; });
    $('dvSpeed').addEventListener('change', () => g.devSet('speed', +$('dvSpeed').value));
    $('dvTime').addEventListener('input', () => { $('dvTimeV').textContent = this.fmtHour(+$('dvTime').value); });
    $('dvTime').addEventListener('change', () => g.setTime(+$('dvTime').value / 24));
    $('dvWeather').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; g.setWeather(b.dataset.w); for (const x of $('dvWeather').children) x.classList.toggle('on', x === b); });
    $('dvMob').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; g.summon(b.dataset.m); g.audio.play('click'); });
    $('dvBiome').innerHTML = GEN.BIOME_NAMES.map((n, i) => `<option value="${i}">${escHTML(n)}</option>`).join('');
    $('dvGo').onclick = () => { g.devBiome(GEN.BIOME_NAMES[+$('dvBiome').value] || ''); g.resume(true); };
    $('dvItems').onclick = () => g.giveDevItems();
    $('dvGadgets').onclick = () => g.giveGadgets();
    $('dvHeal').onclick = () => g.command('/heilen');
    $('dvSpawn').onclick = () => { g.command('/spawn'); g.resume(true); };
    $('dvBack').onclick = () => this.closeSub();
  }
  fmtHour(h) { h = ((h % 24) + 24) % 24; const hh = Math.floor(h), mm = Math.round((h - hh) * 60); return String(hh).padStart(2, '0') + ':' + String(mm % 60).padStart(2, '0') + ' Uhr'; }
  openDev() {
    const g = this.g;
    if (!g.dev || !g.world || !g.meta || !['play', 'pause', 'chat', 'inv'].includes(g.state)) return;
    if (g.state === 'inv') g.closeInv(true);
    if (g.state === 'play') g.pause();
    this.syncDev();
    const top = this.subStack && this.subStack[this.subStack.length - 1];
    if (!top || top.id !== 'dev') this.openSub('dev');
  }
  syncDev() {
    const g = this.g, o = g.devOpts;
    for (const c of $('dvOpts').querySelectorAll('input')) c.checked = !!o[c.dataset.o];
    $('dvSpeed').value = o.speed || 1; $('dvSpeedV').textContent = (o.speed || 1) + '×';
    const h = (g.tod || 0) * 24; $('dvTime').value = h; $('dvTimeV').textContent = this.fmtHour(h);
    for (const b of $('dvWeather').children) b.classList.toggle('on', b.dataset.w === g.weather.type);
  }

  // ---------- Mehrspieler ----------
  bindNet() {
    const g = this.g;
    const stop = id => $(id).addEventListener('keydown', e => e.stopPropagation());
    ['mpName', 'mpCode', 'onName'].forEach(stop);
    $('mpName').addEventListener('input', () => this.saveName('mpName'));
    $('onName').addEventListener('input', () => this.saveName('onName'));
    $('mpCode').addEventListener('input', () => { const c = $('mpCode'), v = netCleanCode(c.value); if (c.value !== v) c.value = v; });
    $('mpCode').addEventListener('keydown', e => { if (e.key === 'Enter') this.joinGame(); });
    $('mpJoin').onclick = () => this.joinGame();
    $('mpPick').onclick = () => { if (!g.listWorlds().length) { this.openNewWorld(true); return; } this.worldsHost = true; this.renderWorlds(); this.openSub('worlds'); };
    $('mpNew').onclick = () => this.openNewWorld(true);
    $('mpBack').onclick = () => { if (!this._busy) this.closeSub(); };
    $('onStart').onclick = () => this.startHosting();
    $('onCopy').onclick = () => { if (g.net) this.copyText(g.net.code, 'Code kopiert!'); };
    $('onLink').onclick = () => { const l = g.net && g.net.shareLink(); if (l) this.copyText(l, 'Link kopiert!'); };
    $('onStop').onclick = () => { g.netStop(); this.renderOnline(); };
    $('onBack').onclick = () => this.closeSub();
  }
  openNewWorld(online) {
    const g = this.g;
    this.openSub('newWorld');
    $('nwName').value = (online ? 'Online-Welt ' : 'Welt ') + (g.listWorlds().length + 1); $('nwSeed').value = '';
    $('nwOnline').checked = !!online;
  }
  ensureName() {
    const g = this.g;
    if (!netCleanText(g.settings.pname, 16)) { g.settings.pname = FUN_NAMES[(Math.random() * FUN_NAMES.length) | 0] + ((Math.random() * 90 + 10) | 0); g.saveSettings(); }
  }
  saveName(id) { const g = this.g, v = netCleanText($(id).value, 16); if (v) { g.settings.pname = v; g.saveSettings(); } }
  fillProfile(nameId, colId) {
    const g = this.g;
    this.ensureName();
    $(nameId).value = g.settings.pname;
    const box = $(colId); box.textContent = '';
    NET_COLORS.forEach((c, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.style.background = c; b.title = 'Farbe ' + (i + 1); b.setAttribute('aria-label', 'Farbe ' + (i + 1));
      b.classList.toggle('on', i === (g.settings.pcolor | 0) % 8);
      b.onclick = () => { g.settings.pcolor = i; g.saveSettings(); for (const x of box.children) x.classList.toggle('on', x === b); };
      box.appendChild(b);
    });
  }
  openMulti(code) {
    this.fillProfile('mpName', 'mpColors');
    $('mpStatus').textContent = ''; $('mpStatus').classList.remove('err');
    if (code) $('mpCode').value = netCleanCode(code);
    this.openSub('multi');
  }
  async joinGame() {
    const g = this.g;
    if (this._busy) return;
    const st = $('mpStatus'), code = netCleanCode($('mpCode').value);
    st.classList.remove('err');
    if (code.length < 4) { st.textContent = 'Bitte gib den Spiel-Code deines Freundes ein.'; st.classList.add('err'); return; }
    this.saveName('mpName'); this.ensureName();
    this._busy = true; $('mpJoin').disabled = true;
    try {
      await g.netJoin(code, t => { st.textContent = t; });
      st.textContent = '';
    } catch (e) {
      st.textContent = (e && e.message) || 'Beitreten hat nicht geklappt.'; st.classList.add('err');
    } finally { this._busy = false; $('mpJoin').disabled = false; }
  }
  openOnline(autoStart) {
    const g = this.g;
    if (!g.world || !g.meta) return;
    if (g.state === 'play') g.pause();
    this.fillProfile('onName', 'onColors');
    $('onStatus').textContent = ''; $('onStatus').classList.remove('err');
    this._netKey = null;
    this.renderOnline();
    const top = this.subStack && this.subStack[this.subStack.length - 1];
    if (!top || top.id !== 'online') this.openSub('online');
    if (autoStart && !(g.net && g.net.active)) this.startHosting();
  }
  async startHosting() {
    const g = this.g;
    if (this._busy || (g.net && g.net.active)) return;
    this.saveName('onName'); this.ensureName();
    const st = $('onStatus'); st.classList.remove('err');
    this._busy = true; $('onStart').disabled = true;
    try {
      await g.netHost(t => { st.textContent = t; });
      st.textContent = '';
      this.g.audio.play('craft');
    } catch (e) {
      st.textContent = (e && e.message) || 'Das hat nicht geklappt.'; st.classList.add('err');
    } finally { this._busy = false; $('onStart').disabled = false; this._netKey = null; this.renderOnline(); this.onPause(); }
    if (g.net && g.net.active && netIsLocal() && await netCheckSite()) this.renderOnline();
  }
  renderOnline() {
    const g = this.g, n = g.net, live = !!(n && n.active);
    $('onIdle').classList.toggle('hide', live);
    $('onLive').classList.toggle('hide', !live);
    if (!live) return;
    $('onCode').textContent = n.code;
    $('onLink').classList.toggle('hide', !n.shareLink());
    $('onStop').textContent = n.isHost ? 'Online beenden' : 'Spiel verlassen';
    const ul = $('onPlayers'); ul.textContent = '';
    const add = (name, col, dev, note) => {
      const li = document.createElement('li');
      const i = document.createElement('i'); i.style.background = NET_COLORS[col] || '#fff'; li.appendChild(i);
      const s = document.createElement('span'); s.textContent = name; li.appendChild(s);
      if (dev) { const d = document.createElement('span'); d.className = 'dv'; d.textContent = 'DEV'; li.appendChild(d); }
      if (note) { const e = document.createElement('em'); e.textContent = note; li.appendChild(e); }
      ul.appendChild(li);
    };
    add(n.myName(), (g.settings.pcolor | 0) % 8, g.dev, n.isHost ? 'du · Gastgeber' : 'du');
    for (const R of n.byU.values()) if (R.hasPos) add(R.name, R.col, R.dev, R === n.hostR ? 'Gastgeber' : '');
    $('onCount').textContent = n.playerCount();
    const kind = n.be && n.be.kind;
    $('onVia').textContent = kind === 'room' ? 'Verbunden über den Raum dieser Claude-Seite – deine Freunde öffnen dieselbe Seite und geben den Code ein.'
      : kind === 'local' ? 'Test-Verbindung zwischen Tabs dieses Browsers.'
      : 'Direkte Verbindung zwischen euren Browsern. Deine Freunde öffnen das Spiel und geben unter „Mehrspieler“ den Code ein.';
  }
  onNetChange() {
    const n = this.g.net;
    let key = '-';
    if (n && n.active) { key = n.role + '|' + n.code; for (const R of n.byU.values()) key += '|' + R.u + R.name + R.col + (R.dev ? 1 : 0) + (R.hasPos ? 1 : 0); }
    if (key === this._netKey) return;
    this._netKey = key;
    this.g.updateModeTag();
    if (!$('online').classList.contains('hide')) this.renderOnline();
    if (!$('pause').classList.contains('hide')) this.onPause();
  }
  copyText(t, ok) {
    const done = () => { $('onStatus').classList.remove('err'); $('onStatus').textContent = ok; };
    const fallback = () => {
      // Code markieren, damit man ihn selbst kopieren kann
      try { const r = document.createRange(); r.selectNodeContents($('onCode')); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); } catch (e) { /* egal */ }
      $('onStatus').textContent = 'Kopieren ist hier nicht erlaubt – der Code ist markiert (Strg+C).';
    };
    try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, fallback); else fallback(); } catch (e) { fallback(); }
  }

  // ---------- Inventar ----------
  openInventory(chest) {
    this.chest = chest || null;
    $('chestBox').classList.toggle('hide', !chest);
    const crea = this.g.mode === 'creative';
    $('craftCol').classList.toggle('hide', crea || !!chest);
    $('paletteCol').classList.toggle('hide', !crea || !!chest);
    $('invMode').textContent = crea ? 'Kreativmodus' : '';
    $('inv').classList.remove('hide');
    this.invOpen = true;
    this.renderInventory();
    if (crea) this.renderPalette();
  }
  closeInventory() {
    if (this.cursor) { const rest = this.g.inv.add(this.cursor.id, this.cursor.n, this.cursor.d); if (rest > 0) this.g.dropStack({ id: this.cursor.id, n: rest, d: this.cursor.d }); this.cursor = null; this.renderCursor(); }
    $('inv').classList.add('hide'); $('tip').classList.add('hide');
    this.invOpen = false;
    if (this.chest) { this.g.closeChest(this.chest); this.chest = null; }
  }
  stackAt(c, i) {
    if (c === 'inv') return this.g.inv.slots[i];
    if (c === 'chest') return this.chest ? this.chest.slots[i] : null;
    return null;
  }
  setStack(c, i, st) {
    if (c === 'inv') this.g.inv.slots[i] = st;
    else if (c === 'chest' && this.chest) this.chest.slots[i] = st;
  }
  slotClick(c, i, button, shift) {
    const g = this.g;
    let st = this.stackAt(c, i);
    if (shift && st && !this.cursor) {
      // schnell verschieben
      if (c === 'chest') { const rest = g.inv.add(st.id, st.n, st.d); if (rest <= 0) this.setStack(c, i, null); else st.n = rest; }
      else if (this.chest) { const rest = this.chest.add(st.id, st.n, st.d); if (rest <= 0) this.setStack(c, i, null); else st.n = rest; }
      else {
        const hot = i < 9;
        const range = hot ? [9, 36] : [0, 9];
        let n = st.n;
        const ms = S.ITEMS[st.id].stack;
        for (let k = range[0]; k < range[1] && n > 0; k++) { const o = g.inv.slots[k]; if (o && o.id === st.id && o.n < ms) { const m = Math.min(ms - o.n, n); o.n += m; n -= m; } }
        for (let k = range[0]; k < range[1] && n > 0; k++) if (!g.inv.slots[k]) { g.inv.slots[k] = { id: st.id, n, d: st.d }; n = 0; }
        if (n <= 0) this.setStack(c, i, null); else st.n = n;
      }
      g.audio.play('click');
      this.afterChange();
      return;
    }
    const cur = this.cursor;
    if (button === 2) {
      if (!cur && st) { const h = Math.ceil(st.n / 2); this.cursor = { id: st.id, n: h, d: st.d }; st.n -= h; if (st.n <= 0) this.setStack(c, i, null); }
      else if (cur && !st) { this.setStack(c, i, { id: cur.id, n: 1, d: cur.d }); cur.n--; if (cur.n <= 0) this.cursor = null; }
      else if (cur && st && st.id === cur.id && st.n < S.ITEMS[st.id].stack) { st.n++; cur.n--; if (cur.n <= 0) this.cursor = null; }
    } else {
      if (!cur && st) { this.cursor = st; this.setStack(c, i, null); }
      else if (cur && !st) { this.setStack(c, i, cur); this.cursor = null; }
      else if (cur && st) {
        const ms = S.ITEMS[st.id].stack;
        if (st.id === cur.id && ms > 1) { const m = Math.min(ms - st.n, cur.n); st.n += m; cur.n -= m; if (cur.n <= 0) this.cursor = null; }
        else { this.setStack(c, i, cur); this.cursor = st; }
      }
    }
    g.audio.play('click', null, 0.5);
    this.afterChange();
  }
  afterChange() { this.g.inv.changed(); if (this.chest) this.chest.changed(); this.renderCursor(); this.showTip(this.hoverSlot ? this.stackAt(...this.hoverSlot) : null); }
  dropCursor() { if (!this.cursor) return; this.g.dropStack(this.cursor); this.cursor = null; this.renderCursor(); }
  renderCursor() {
    const c = $('cursorItem');
    if (!this.cursor) { c.classList.add('hide'); return; }
    c.classList.remove('hide');
    c.style.backgroundImage = `url(${this.icon(this.cursor.id)})`;
    c.querySelector('.n').textContent = this.cursor.n > 1 ? this.cursor.n : '';
  }
  renderInventory() {
    for (const el of document.querySelectorAll('#invGrid .slot, #hotGrid .slot')) this.renderSlot(el, this.g.inv.slots[+el.dataset.i]);
    if (this.chest) for (const el of document.querySelectorAll('#chestGrid .slot')) this.renderSlot(el, this.chest.slots[+el.dataset.i]);
    if (this.g.mode !== 'creative' && !this.chest) this.renderRecipes();
  }
  renderRecipes() {
    const g = this.g, inv = g.inv;
    const st = { werkbank: g.nearStation('werkbank'), ofen: g.nearStation('ofen') };
    $('stationInfo').textContent = [st.werkbank ? 'Werkbank ✓' : '', st.ofen ? 'Schmelzofen ✓' : ''].filter(Boolean).join(' · ') || 'Tipp: Werkbank in der Nähe = mehr Rezepte';
    const rows = RECIPES.map((r, idx) => ({ r, idx, ok: !r.st || st[r.st], can: (!r.st || st[r.st]) && inv.canCraft(r) }));
    rows.sort((a, b) => (b.can - a.can) || (b.ok - a.ok) || a.idx - b.idx);
    const list = rows.filter(x => this.craftFilter === 'all' || x.can);
    const ic = (id, n, miss) => `<div class="ic${miss ? ' miss' : ''}" style="background-image:url(${this.icon(id)})"><span class="n">${n > 1 || miss ? n : ''}</span></div>`;
    const ingIcon = (ing, n) => {
      const id = typeof ing === 'string' ? GROUPS[ing][((g.time * 0.7) | 0) % GROUPS[ing].length] : ing;
      return ic(id, n, inv.countIng(ing) < n);
    };
    $('recipes').innerHTML = list.length ? list.map(x => `<div class="rec${x.can ? '' : ' no'}" data-r="${x.idx}">${ic(x.r.out, x.r.n)}<div class="nm">${itemName(x.r.out)}${x.r.st ? `<small>${x.ok ? '' : 'braucht '}${STATION_NAMES[x.r.st]}</small>` : ''}</div><div class="ings">${x.r.in.map(([i, n]) => ingIcon(i, n)).join('')}</div></div>`).join('') : '<div style="color:var(--dim)">Noch nichts machbar – sammle Holz!</div>';
    if (!this._recBound) {
      this._recBound = true;
      $('recipes').addEventListener('mousedown', e => {
        const el = e.target.closest('.rec'); if (!el || el.classList.contains('no')) return;
        e.preventDefault();
        const r = RECIPES[+el.dataset.r];
        let times = e.shiftKey ? 16 : 1, made = 0;
        while (times-- > 0 && this.g.inv.canCraft(r)) { const rest = this.g.inv.craft(r); if (rest > 0) this.g.dropStack({ id: r.out, n: rest, d: 0 }); made++; }
        if (made) { this.g.audio.play('craft'); this.g.onCrafted(r.out); }
        this.renderInventory();
      });
    }
  }
  renderPalette() {
    const q = $('palSearch').value;
    const ids = paletteItems(this.palCat, q, this.g.dev);
    $('palGrid').innerHTML = ids.map(id => `<div class="slot" data-id="${id}" style="background-image:url(${this.icon(id)})"><span class="n"></span></div>`).join('');
    if (!this._palBound) {
      this._palBound = true;
      $('palGrid').addEventListener('mousedown', e => {
        const el = e.target.closest('.slot'); if (!el) return;
        e.preventDefault();
        const id = +el.dataset.id, ms = S.ITEMS[id].stack;
        if (this.cursor) { this.cursor = null; }
        else if (e.shiftKey) { this.g.inv.add(id, ms); }
        else this.cursor = { id, n: e.button === 2 ? 1 : ms, d: 0 };
        this.g.audio.play('click', null, 0.5);
        this.afterChange();
      });
      $('palGrid').addEventListener('mouseover', e => { const el = e.target.closest('.slot'); if (el) this.showTip({ id: +el.dataset.id, n: 1 }); });
      $('palGrid').addEventListener('mouseleave', () => $('tip').classList.add('hide'));
    }
  }

  // ---------- HUD ----------
  renderHotbar() {
    const els = $('hotbar').children;
    for (let i = 0; i < 9; i++) { this.renderSlot(els[i], this.g.inv.slots[i]); els[i].classList.toggle('sel', i === this.g.sel); }
  }
  showItemName() {
    const st = this.g.inv.slots[this.g.sel];
    $('itemName').textContent = st ? S.ITEMS[st.id].name : '';
    $('itemName').style.opacity = st ? 1 : 0;
    this.nameT = 2;
  }
  msg(text) {
    const d = document.createElement('div'); d.textContent = text;
    $('msgs').appendChild(d);
    this.msgList.push({ d, t: 9 });
    while (this.msgList.length > 7) { const m = this.msgList.shift(); m.d.remove(); }
  }
  toast(text, dur) {
    const t = $('toast'); t.textContent = text; t.classList.add('on');
    clearTimeout(this._toastT); this._toastT = setTimeout(() => t.classList.remove('on'), dur || 2600);
  }
  onPickup(id, n) { /* Platz für Effekte */ }
  frame(dt) {
    const g = this.g, p = g.player;
    if (this.dirty) {
      this.dirty = false;
      this.renderHotbar();
      if (this.invOpen) this.renderInventory();
    }
    if (this.nameT > 0) { this.nameT -= dt; if (this.nameT <= 0) $('itemName').style.opacity = 0; }
    for (const m of this.msgList) { if (this.chatOpen) { m.t = Math.max(m.t, 3); m.d.style.opacity = 1; continue; } m.t -= dt; if (m.t < 1) m.d.style.opacity = Math.max(0, m.t); }
    while (this.msgList.length && this.msgList[0].t <= 0) this.msgList.shift().d.remove();
    // Herzen
    const surv = g.mode === 'survival';
    $('stats').style.visibility = surv ? 'visible' : 'hidden';
    if (surv) {
      const hk = p.hp + '|' + Math.ceil(p.air) + '|' + (p.headIn === 1);
      if (hk !== this._hk) {
        this._hk = hk;
        const hs = $('hearts').children;
        for (let i = 0; i < 10; i++) { const v = p.hp - i * 2; hs[i].style.backgroundImage = `url(${this.heartImg[v >= 2 ? 2 : v === 1 ? 1 : 0]})`; }
        const bs = $('bubbles').children, show = p.air < 9.99;
        for (let i = 0; i < 10; i++) { bs[9 - i].style.backgroundImage = show && p.air > i ? `url(${this.bubImg})` : ''; }
      }
      if (p.hurtT > 0.45) $('hearts').style.transform = `translateY(${(Math.random() - 0.5) * 4}px)`; else $('hearts').style.transform = '';
    }
    // Treibstoff
    const jet = surv && g.inv.has(I.jetpack) && (p.jetFuel < 0.999 || p.jetting);
    $('fuel').classList.toggle('hide', !jet);
    if (jet) $('fuel').firstChild.style.width = (p.jetFuel * 100) + '%';
  }
}
