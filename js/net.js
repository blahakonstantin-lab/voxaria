/* VOXARIA – Online-Mehrspieler
   Verbindung über einen von drei Wegen (gleiche Spiellogik für alle):
   - PeerJS (WebRTC, direkt von Browser zu Browser; der Gastgeber verteilt alles)
   - den Mehrspieler-Raum von Claude (wenn das Spiel als Claude-Artefakt läuft)
   - einen Browser-Kanal (zwei Tabs im selben Browser, zum Testen: ?net=local)
   Jeder Spieler hat einen "Zustand" (Position, Name, Farbe …), den alle sehen.
   Aktionen (Blöcke, Explosionen, Chat …) laufen als nummerierte Liste mit Bestätigung,
   damit auch bei begrenzter Nachrichtengröße nichts verloren geht. */
'use strict';
const NET_V = 1;
const NET_CODE_CH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const NET_COLORS = ['#f2762e', '#3f6fe8', '#4cb84a', '#9a5ad8', '#d93a3e', '#f0c531', '#f47fb0', '#d9dde4'];
const NET_OP = { SET: 1, EXPL: 2, PRIME: 3, MULTI: 4, CHAT: 5, HIT: 6, DMG: 7, BOLT: 8, REQ: 9 };
const NET_MOBS = ['flausch', 'schattling', 'rochen'];
const NET_CAUSES = ['Schattling', 'Explosion'];
const NET_WEATHER = ['klar', 'regen', 'gewitter'];

function netRandom(n, alphabet) {
  const a = new Uint32Array(n);
  try { crypto.getRandomValues(a); } catch (e) { for (let i = 0; i < n; i++) a[i] = Math.floor(Math.random() * 4294967296); }
  let s = ''; for (let i = 0; i < n; i++) s += alphabet[a[i] % alphabet.length];
  return s;
}
const netNewCode = () => netRandom(6, NET_CODE_CH);
const netCleanCode = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
// Steuer- und unsichtbare Zeichen entfernen; Anzeige immer nur über textContent
const netCleanText = (t, max) => String(t == null ? '' : t).replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u115f\u1160\u17b4\u17b5\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0\ufff0-\ufffb]/g, '').trim().slice(0, max || 120);
const netInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const netNum = (v, lim) => typeof v === 'number' && isFinite(v) && Math.abs(v) <= lim;
// Größe in Bytes (Umlaute und Emojis zählen doppelt bis vierfach)
const NET_ENC = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
const netBytes = o => { const j = JSON.stringify(o); return NET_ENC ? NET_ENC.encode(j).length : j.length * 2; };
function netB64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s); }
function netUnB64(str) { const s = atob(str); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; }
function netLoadScript(src) {
  return new Promise((res, rej) => {
    if (document.querySelector('script[data-src="' + src + '"]')) { res(); return; }
    const s = document.createElement('script'); s.src = src; s.dataset.src = src; s.async = true;
    s.onload = () => res(); s.onerror = () => rej(new Error('Die Mehrspieler-Bibliothek konnte nicht geladen werden.'));
    document.head.appendChild(s);
  });
}

// Adresse des Spiels im Netz. Wer lokal spielt (Doppelklick oder eigener Webserver), kann Freunden keinen
// Link auf den eigenen Rechner schicken – dann zeigt der Einladungslink auf die Webseite (nur wenn sie läuft).
const NET_SITE = 'https://blahakonstantin-lab.github.io/voxaria/';
let NET_SITE_OK = false;
function netIsLocal() {
  const h = location.hostname;
  return location.protocol === 'file:' || h === 'localhost' || h === '[::1]' || h.endsWith('.local') || /^(127|10)\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\./.test(h);
}
async function netCheckSite() {
  if (!NET_SITE_OK) try { NET_SITE_OK = (await fetch(NET_SITE, { method: 'HEAD', cache: 'no-store' })).ok; } catch (e) { NET_SITE_OK = false; }
  return NET_SITE_OK;
}

// Claude-Raum (nur wenn das Spiel als Artefakt läuft); wird beim Start angefragt
let NET_ROOM = null, NET_ROOM_STATE = 'none';
(() => {
  try {
    if (typeof window.claude === 'object' && window.claude && typeof window.claude.use === 'function') {
      NET_ROOM_STATE = 'pending';
      window.claude.use('room').then(ns => { NET_ROOM = ns || null; NET_ROOM_STATE = ns ? 'ok' : 'none'; }, () => { NET_ROOM_STATE = 'none'; });
    }
  } catch (e) { NET_ROOM_STATE = 'none'; }
})();
const netWait = ms => new Promise(r => setTimeout(r, ms));

// ---------- Verbindungswege ----------
// Gemeinsame Schnittstelle: start(h) · presence(patch) · direct(id, msg) · close() · myId · budget
// h: { presence(id, obj), leave(id), direct(id, msg), closed(reason) }
class NetLocal {
  constructor(code) { this.kind = 'local'; this.budget = 60000; this.limit = 1e9; this.name = 'voxaria-net-' + code; this.myId = 'L' + netRandom(10, 'abcdefghijklmnopqrstuvwxyz0123456789'); this.mine = {}; this.others = new Map(); }
  async start(h) {
    if (typeof BroadcastChannel === 'undefined') throw new Error('Dieser Browser kann keine Tabs verbinden.');
    this.h = h; this.ch = new BroadcastChannel(this.name);
    this.ch.onmessage = e => this._msg(e.data);
    this._post({ t: 'hello', pres: this.mine });
    this.hb = setInterval(() => {
      this._post({ t: 'hb' });
      const now = Date.now();
      for (const [id, o] of this.others) if (now - o.seen > 6000) { this.others.delete(id); this.h.leave(id); }
    }, 1500);
    this._bye = () => this.close();
    addEventListener('pagehide', this._bye);
  }
  _post(m) { try { m.id = this.myId; this.ch.postMessage(m); } catch (e) { /* zu: egal */ } }
  _msg(m) {
    if (!m || typeof m !== 'object' || typeof m.id !== 'string' || m.id === this.myId) return;
    let o = this.others.get(m.id);
    if (m.t === 'bye') { if (o) { this.others.delete(m.id); this.h.leave(m.id); } return; }
    if (!o) { o = { pres: {}, seen: Date.now() }; this.others.set(m.id, o); }
    o.seen = Date.now();
    if (m.t === 'hello') { this._post({ t: 'full', pres: this.mine }); if (m.pres && typeof m.pres === 'object') Object.assign(o.pres, m.pres); this.h.presence(m.id, o.pres); }
    else if (m.t === 'full') { if (m.pres && typeof m.pres === 'object') o.pres = Object.assign({}, m.pres); this.h.presence(m.id, o.pres); }
    else if (m.t === 'p' && m.patch && typeof m.patch === 'object') { for (const k in m.patch) { if (m.patch[k] === null) delete o.pres[k]; else o.pres[k] = m.patch[k]; } this.h.presence(m.id, o.pres); }
    else if (m.t === 'd' && m.to === this.myId) this.h.direct(m.id, m.msg);
  }
  presence(patch) { for (const k in patch) { if (patch[k] === null) delete this.mine[k]; else this.mine[k] = patch[k]; } this._post({ t: 'p', patch }); }
  direct(to, msg) { this._post({ t: 'd', to, msg }); return true; }
  close() {
    if (this.closed) return; this.closed = true;
    clearInterval(this.hb); this._post({ t: 'bye' });
    try { this.ch.close(); } catch (e) { /* egal */ }
    removeEventListener('pagehide', this._bye);
  }
}

class NetPeer {
  constructor(code, isHost) { this.kind = 'peer'; this.budget = 60000; this.limit = 1e9; this.code = code; this.isHost = isHost; this.mine = {}; this.conns = new Map(); this.pres = new Map(); }
  cfg() {
    const c = { debug: 0 };
    const q = new URLSearchParams(location.search).get('peer'); // nur zum Testen mit eigenem Server: ?peer=host:port
    if (q && /^[a-z0-9.-]+:\d+$/i.test(q)) { const [host, port] = q.split(':'); c.host = host; c.port = +port; c.path = '/'; c.secure = location.protocol === 'https:'; }
    return c;
  }
  hostId() { return 'voxaria-' + this.code.toLowerCase(); }
  async start(h) {
    this.h = h;
    if (typeof Peer === 'undefined') await netLoadScript('js/vendor/peerjs.min.js');
    if (typeof Peer === 'undefined') throw new Error('Die Mehrspieler-Bibliothek fehlt.');
    const errText = e => {
      const t = e && e.type;
      if (t === 'peer-unavailable') return 'Kein offenes Spiel mit diesem Code gefunden.';
      if (t === 'unavailable-id') return 'Dieser Spiel-Code ist schon vergeben.';
      if (t === 'browser-incompatible') return 'Dieser Browser kann keine direkten Verbindungen (WebRTC).';
      if (t === 'network' || t === 'socket-error' || t === 'server-error') return 'Keine Verbindung zum Vermittlungsserver – bist du online?';
      return 'Verbindung fehlgeschlagen' + (t ? ' (' + t + ')' : '') + '.';
    };
    await new Promise((resolve, reject) => {
      let done = false;
      const fin = (err) => { if (done) return; done = true; clearTimeout(to); err ? reject(err) : resolve(); };
      const to = setTimeout(() => fin(new Error('Zeitüberschreitung beim Verbinden.')), 20000);
      const peer = this.isHost ? new Peer(this.hostId(), this.cfg()) : new Peer(this.cfg());
      this.peer = peer;
      peer.on('error', e => { if (!done) fin(new Error(errText(e))); else if (!this.isHost && e && e.type === 'peer-unavailable') this.h.closed(errText(e)); });
      peer.on('open', id => {
        this.myId = id;
        if (this.isHost) { peer.on('connection', c => this._addConn(c)); fin(); return; }
        const c = peer.connect(this.hostId(), { reliable: true, serialization: 'json' });
        this.hostConn = c;
        c.on('open', () => { this._wire(c, this.hostId()); fin(); });
        c.on('error', () => fin(new Error('Verbindung zum Gastgeber fehlgeschlagen.')));
      });
      peer.on('disconnected', () => { if (this.isHost && !this.closed) setTimeout(() => { try { if (!this.closed && peer.disconnected && !peer.destroyed) peer.reconnect(); } catch (e) { /* egal */ } }, 2000); });
    });
  }
  _addConn(c) {
    c.on('open', () => {
      if (this.conns.size >= 15) { try { c.close(); } catch (e) { /* voll */ } return; }
      this.conns.set(c.peer, c); this.pres.set(c.peer, {});
      const all = { [this.myId]: this.mine };
      for (const [id, p] of this.pres) if (id !== c.peer) all[id] = p;
      c.send({ t: 'all', peers: all });
      this._wire(c, c.peer);
    });
  }
  _wire(c, id) {
    c.on('data', m => this._data(id, m));
    c.on('close', () => this._gone(id));
    c.on('error', () => this._gone(id));
  }
  _gone(id) {
    if (this.isHost) {
      if (!this.conns.has(id)) return;
      this.conns.delete(id); this.pres.delete(id);
      for (const c of this.conns.values()) this._send(c, { t: 'l', id });
      this.h.leave(id);
    } else if (!this.closed) { this.closed = true; this.h.closed('Die Verbindung zum Gastgeber wurde getrennt.'); }
  }
  _send(c, m) { try { if (c.open) c.send(m); } catch (e) { /* weg */ } }
  _merge(o, patch) { for (const k in patch) { if (patch[k] === null) delete o[k]; else o[k] = patch[k]; } }
  _data(from, m) {
    if (!m || typeof m !== 'object') return;
    if (this.isHost) {
      const o = this.pres.get(from); if (!o) return;
      if (m.t === 'p' && m.patch && typeof m.patch === 'object') {
        this._merge(o, m.patch);
        this.h.presence(from, o);
        for (const [id, c] of this.conns) if (id !== from) this._send(c, { t: 'p', id: from, patch: m.patch });
      } else if (m.t === 'd') this.h.direct(from, m.msg);
      return;
    }
    // Mitspieler: alles kommt vom Gastgeber
    if (m.t === 'all' && m.peers && typeof m.peers === 'object') {
      for (const id in m.peers) { if (id === this.myId) continue; const o = Object.assign({}, m.peers[id]); this.pres.set(id, o); this.h.presence(id, o); }
    } else if (m.t === 'p' && typeof m.id === 'string' && m.patch && typeof m.patch === 'object') {
      if (m.id === this.myId) return;
      let o = this.pres.get(m.id); if (!o) { o = {}; this.pres.set(m.id, o); }
      this._merge(o, m.patch); this.h.presence(m.id, o);
    } else if (m.t === 'l' && typeof m.id === 'string') { this.pres.delete(m.id); this.h.leave(m.id); }
    else if (m.t === 'd') this.h.direct(this.hostId(), m.msg);
    else if (m.t === 'bye' && !this.closed) { this.closed = true; this.h.closed('Der Gastgeber hat das Spiel beendet.'); }
  }
  presence(patch) {
    this._merge(this.mine, patch);
    if (this.isHost) { for (const c of this.conns.values()) this._send(c, { t: 'p', id: this.myId, patch }); }
    else if (this.hostConn) this._send(this.hostConn, { t: 'p', patch });
  }
  direct(to, msg) {
    if (this.isHost) { const c = this.conns.get(to); if (c) this._send(c, { t: 'd', msg }); }
    else if (this.hostConn) this._send(this.hostConn, { t: 'd', msg });
    return true;
  }
  close() {
    if (this.closed && !this.peer) return;
    this.closed = true;
    const peer = this.peer, conns = [...this.conns.values()], hc = this.hostConn;
    this.peer = null;
    if (this.isHost) for (const c of conns) this._send(c, { t: 'bye' });
    // kurz warten, damit die Abschiedsnachricht noch rausgeht
    setTimeout(() => {
      try { for (const c of conns) c.close(); if (hc) hc.close(); } catch (e) { /* egal */ }
      try { if (peer) peer.destroy(); } catch (e) { /* egal */ }
    }, this.isHost && conns.length ? 200 : 0);
  }
}

class NetRoom {
  constructor(ns, code) { this.kind = 'room'; this.ns = ns; this.name = 'vx-' + code.toLowerCase(); this.budget = 1250; this.limit = 3900; this.myId = null; }
  async start(h) {
    this.h = h;
    this.r = await this.ns.join(this.name);
    this.off = this.r.onPeers(ch => {
      for (const p of ch.peers) if (p.sameTab) this.myId = p.peer;
      for (const p of ch.left) if (!p.sameTab) this.h.leave(p.peer);
      for (const p of ch.joined) if (!p.sameTab && p.kind === 'viewer') this.h.presence(p.peer, p.presence || {});
      for (const p of ch.updated) if (!p.sameTab && p.kind === 'viewer') this.h.presence(p.peer, p.presence || {});
    }, e => { if (!this.closed) this.h.closed('Der Mehrspieler-Raum wurde getrennt' + (e && e.code ? ' (' + e.code + ')' : '') + '.'); });
  }
  presence(patch) {
    if (!this.r || this.closed) return;
    let pr; try { pr = this.r.presence(patch); } catch (e) { pr = Promise.reject(e); }
    Promise.resolve(pr).catch(e => { console.warn('Raum:', e && (e.code + ' ' + e.message)); if (this.h.rejected) this.h.rejected(); });
  }
  direct() { return false; }
  close() { if (this.closed) return; this.closed = true; try { if (this.off) this.off(); if (this.r) this.r.leave().catch(() => {}); } catch (e) { /* egal */ } }
}

// ---------- Spiel-Abgleich ----------
class Net {
  constructor(game) {
    this.g = game;
    this.role = null;              // 'host' | 'joining' | 'client'
    this.be = null; this.code = '';
    this.u = 'p' + netRandom(7, 'abcdefghijkmnopqrstuvwxyz23456789');
    this.peers = new Map();        // Verbindungs-ID -> Mitspieler
    this.byU = new Map();          // Spieler-Kennung -> Mitspieler
    this.seq = 0; this.mine = [];  // eigene Aktionen, bis der Gastgeber sie bestätigt
    this.gseq = 0; this.hist = []; // Gastgeber: Liste aller Aktionen
    this.lastG = 0;                // Mitspieler: zuletzt übernommene Aktion
    this.sent = {}; this.merged = {};
    this.tickT = 0; this.mobT = 0; this.lastTick = 0;
    this.snapReq = 0; this.snapRx = null; this.car = null; this.snapId = 0;
    this.recentDead = [];
    this.status = '';
  }
  get active() { return this.role === 'host' || this.role === 'client'; }
  get isHost() { return this.role === 'host'; }
  get isClient() { return this.role === 'client'; }
  remotes() { const out = []; for (const R of this.byU.values()) if (R.hasPos) out.push(R); return out; }
  playerCount() { return 1 + this.remotes().length; }
  myName() { return netCleanText(this.g.settings.pname, 16) || 'Spieler'; }
  shareLink() {
    if (this.be && this.be.kind !== 'peer') return null;
    if (netIsLocal()) return NET_SITE_OK ? NET_SITE + '?join=' + this.code : null;
    return /^https?:$/.test(location.protocol) ? location.origin + location.pathname + '?join=' + this.code : null;
  }

  // ----- Verbinden -----
  async _backend(code, isHost, setStatus) {
    if (new URLSearchParams(location.search).get('net') === 'local') return [new NetLocal(code)];
    const list = [];
    if (NET_ROOM_STATE === 'pending') {
      setStatus('Verbinde …');
      for (let i = 0; i < 40 && NET_ROOM_STATE === 'pending'; i++) await netWait(100);
    }
    if (NET_ROOM && typeof NET_ROOM.join === 'function') list.push(new NetRoom(NET_ROOM, code));
    list.push(new NetPeer(code, isHost));
    return list;
  }
  _handlers(be) {
    return {
      presence: (id, pr) => { if (this.be === be) this._presence(id, pr); },
      leave: id => { if (this.be === be) this._leave(id); },
      direct: (id, msg) => { if (this.be === be) this._direct(id, msg); },
      closed: reason => { if (this.be === be) this._closed(reason); },
      rejected: () => { if (this.be === be) this._resync = true; },
    };
  }
  async host(setStatus) {
    setStatus = setStatus || (() => {});
    this.code = netNewCode();
    const list = await this._backend(this.code, true, setStatus);
    let lastErr = null;
    for (const be of list) {
      setStatus('Spiel wird geöffnet …');
      try { this.be = be; await be.start(this._handlers(be)); lastErr = null; break; }
      catch (e) { try { be.close(); } catch (e2) { /* egal */ } this.be = null; lastErr = e; }
    }
    if (lastErr || !this.be) throw lastErr || new Error('Verbindung fehlgeschlagen.');
    this.role = 'host';
    this.startTicker();
    this._sendNow(true);
    this.g.ui.msg('Deine Welt ist jetzt online. Spiel-Code: ' + this.code);
  }
  async join(code, setStatus) {
    setStatus = setStatus || (() => {});
    this.code = netCleanCode(code);
    this.role = 'joining'; this.failReason = null;
    const list = await this._backend(this.code, false, setStatus);
    let lastErr = null;
    for (const be of list) {
      setStatus(be.kind === 'room' ? 'Suche das Spiel …' : 'Verbinde mit dem Gastgeber …');
      this.be = be; this.hostR = null;
      try {
        await be.start(this._handlers(be));
        this.snapReq = 1;
        this._sendNow(true);
        // auf den Gastgeber warten (im Claude-Raum sieht man ihn erst nach kurzer Zeit)
        const t0 = Date.now();
        while (!this.hostR && Date.now() - t0 < (be.kind === 'room' ? 7000 : 12000) && this.be === be) await netWait(100);
        if (!this.hostR) throw new Error('Kein offenes Spiel mit diesem Code gefunden.');
        this.startTicker();
        // Welt empfangen
        const t1 = Date.now();
        while (this.role === 'joining' && this.be === be && Date.now() - t1 < 90000) {
          const r = this.snapRx;
          setStatus(r && r.n > 1 ? `Welt wird übertragen … ${Math.round(r.got / r.n * 100)} %` : 'Welt wird übertragen …');
          await netWait(150);
        }
        if (this.role !== 'client') throw new Error(this.failReason || 'Die Welt konnte nicht übertragen werden.');
        return;
      } catch (e) {
        lastErr = e;
        try { be.close(); } catch (e2) { /* egal */ }
        if (this.be === be) this.be = null;
        this.peers.clear(); this.byU.clear();
      }
    }
    this.role = null;
    this.stopTicker();
    throw lastErr || new Error('Verbindung fehlgeschlagen.');
  }
  leave() {
    this.stopTicker();
    for (const R of this.byU.values()) if (R.tag) R.tag.remove();
    this.peers.clear(); this.byU.clear();
    if (this.be) { try { this.be.close(); } catch (e) { /* egal */ } }
    this.be = null; this.role = null;
    this.g.ui.onNetChange && this.g.ui.onNetChange();
  }
  // läuft auch, wenn der Tab im Hintergrund ist (dann bleibt requestAnimationFrame stehen und
  // Zeitgeber werden stark gebremst – ein kleiner Worker tickt trotzdem zuverlässig)
  startTicker() {
    if (this.timer || this.worker) return;
    const tick = () => { if (performance.now() - this.lastTick > 300) this.update(0.1, true); };
    try {
      const url = URL.createObjectURL(new Blob(['setInterval(function(){postMessage(0)},100)'], { type: 'text/javascript' }));
      this.worker = new Worker(url); URL.revokeObjectURL(url);
      this.worker.onmessage = tick;
    } catch (e) { this.worker = null; }
    if (!this.worker) this.timer = setInterval(tick, 250);
  }
  stopTicker() { clearInterval(this.timer); this.timer = null; if (this.worker) { try { this.worker.terminate(); } catch (e) { /* egal */ } this.worker = null; } }
  _closed(reason) {
    if (this.role === 'joining') { this.failReason = reason; this.role = null; return; }
    if (this.isClient) this.g.netLost(reason);
  }

  // ----- Eingehender Zustand -----
  _presence(id, pr) {
    if (!pr || typeof pr !== 'object' || pr.v !== NET_V || typeof pr.u !== 'string' || !/^p[a-z0-9]{4,12}$/.test(pr.u) || pr.u === this.u) return;
    let R = this.peers.get(id);
    if (!R) {
      const other = this.byU.get(pr.u);
      if (other && other.id !== id) { this._leave(other.id, true); }
      R = { id, u: pr.u, name: 'Spieler', col: 0, dev: false, hasPos: false, x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, yaw: 0, tyaw: 0, pitch: 0, anim: 0, held: 0, bob: 0, lastSeq: 0, ak: null, seen: Date.now(), nd: 0, ndServed: 0, announced: false };
      this.peers.set(id, R); this.byU.set(R.u, R);
    }
    R.seen = Date.now();
    R.name = netCleanText(pr.n, 16) || 'Spieler';
    R.col = netInt(pr.c, 0, 7) ? pr.c : 0;
    R.dev = pr.d === 1;
    if (Array.isArray(pr.p) && pr.p.length === 5 && pr.p.every(v => netNum(v, 1e10))) {
      R.tx = pr.p[0] / 100; R.ty = pr.p[1] / 100; R.tz = pr.p[2] / 100; R.tyaw = pr.p[3] / 1000; R.pitch = Math.max(-1.6, Math.min(1.6, pr.p[4] / 1000));
      if (!R.hasPos) { R.x = R.tx; R.y = R.ty; R.z = R.tz; R.yaw = R.tyaw; R.hasPos = true; }
    }
    R.anim = netInt(pr.a, 0, 1023) ? pr.a : 0;
    R.held = netInt(pr.hd, 0, 1023) ? pr.hd : 0;
    if (R.tag) R.tag.firstChild.textContent = R.name;
    if (!R.announced && R.hasPos && this.active && !pr.h) { R.announced = true; this.g.ui.chatLine(null, null, R.name + ' ist dabei!'); this.g.audio.play('craft', null, 0.4); }
    if (pr.h === 1 && this.role !== 'host') this._fromHost(R, pr);
    if (this.isHost) this._fromClient(R, pr);
    this.g.ui.onNetChange && this.g.ui.onNetChange();
  }
  _leave(id, silent) {
    const R = this.peers.get(id); if (!R) return;
    this.peers.delete(id);
    if (this.byU.get(R.u) === R) this.byU.delete(R.u);
    if (R.tag) R.tag.remove();
    if (!silent && this.active && R.hasPos) this.g.ui.chatLine(null, null, R.name + ' hat das Spiel verlassen.');
    if (R === this.hostR && !silent) {
      if (this.role === 'joining') { this.failReason = 'Der Gastgeber hat das Spiel beendet.'; this.role = null; }
      else if (this.isClient) this.g.netLost('Der Gastgeber hat das Spiel beendet.');
    }
    this.g.ui.onNetChange && this.g.ui.onNetChange();
  }
  _direct(id, msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.t === 'sn' && this.role !== 'host') { const R = this.peers.get(id); if (R && R === this.hostR) this._snapPage(msg); }
  }

  // ----- Mitspieler: Daten vom Gastgeber -----
  _fromHost(R, pr) {
    const first = !this.hostR;
    this.hostR = R;
    if (first) this.hostInfo = {};
    const hi = this.hostInfo;
    if (netInt(pr.sd, -2147483648, 2147483647)) hi.seed = pr.sd;
    hi.mode = pr.md === 1 ? 'creative' : 'survival';
    hi.name = netCleanText(pr.wn, 32);
    if (Array.isArray(pr.sp) && pr.sp.length === 3 && pr.sp.every(v => netNum(v, 3e7))) hi.spawn = { x: pr.sp[0], y: pr.sp[1], z: pr.sp[2] };
    if (Array.isArray(pr.t) && pr.t.length >= 2) { hi.tod = netNum(pr.t[0], 1e5) ? pr.t[0] / 10000 : 0.3; hi.weather = NET_WEATHER[pr.t[1]] || 'klar'; }
    this.hostAck = pr.ka && typeof pr.ka === 'object' && netInt(pr.ka[this.u], 0, 1e12) ? pr.ka[this.u] : (this.hostAck || 0);
    // Weltstand (im Claude-Raum reihum über den Zustand des Gastgebers)
    if (pr.sn && typeof pr.sn === 'object') this._snapPage(pr.sn);
    if (!this.isClient) return;
    const g = this.g;
    // Zeit und Wetter
    if (hi.tod !== undefined) { let d = hi.tod - g.tod; d -= Math.round(d); if (Math.abs(d) > 0.0015) g.tod = ((hi.tod % 1) + 1) % 1; }
    if (hi.weather && g.weather.type !== hi.weather) { g.weather.type = hi.weather; g.weather.nextBolt = 3; }
    if (hi.mode && g.mode !== hi.mode) g.setMode(hi.mode, true);
    // Aktionen
    if (Array.isArray(pr.g)) {
      for (const op of pr.g) {
        if (!Array.isArray(op) || !netInt(op[0], 1, 1e12)) continue;
        const gs = op[0];
        if (gs <= this.lastG) continue;
        if (gs > this.lastG + 1) { this._needSnap(); break; }
        this.lastG = gs;
        try { this._applyGlobal(op); } catch (e) { console.warn('Aktion', e); }
      }
      // der Gastgeber ist weiter, hat die fehlenden Aktionen aber nicht mehr im Fenster
      if (netInt(pr.gs, 0, 1e12) && pr.gs > this.lastG) {
        const first = pr.g.length && Array.isArray(pr.g[0]) ? pr.g[0][0] : null;
        if (first === null || first > this.lastG + 1) this._needSnap();
      }
    }
    // Kreaturen
    if (Array.isArray(pr.mb)) g.entities.syncGhosts(pr.mb);
  }
  _needSnap() { if (this.snapRx && this.snapRx.resync) return; this.snapReq++; this.snapRx = { resync: true, id: -1, n: 0, got: 0, parts: [] }; }
  _snapPage(pg) {
    if (!pg || !netInt(pg.id, 0, 1e9) || !netInt(pg.n, 1, 5000) || !netInt(pg.i, 0, 4999) || pg.i >= pg.n || typeof pg.d !== 'string' || !netInt(pg.q, 0, 1e12)) return;
    if (this.role === 'client' && !(this.snapRx && this.snapRx.resync)) return;
    let r = this.snapRx;
    if (!r || r.id !== pg.id) { r = this.snapRx = { resync: !!(r && r.resync), id: pg.id, q: pg.q, n: pg.n, got: 0, parts: new Array(pg.n) }; }
    if (r.parts[pg.i] === undefined) { r.parts[pg.i] = pg.d; r.got++; }
    if (r.got < r.n) return;
    let obj = null;
    try { obj = JSON.parse(r.parts.join('')); } catch (e) { obj = null; }
    this.snapRx = null;
    if (!obj || typeof obj !== 'object' || !obj.m || typeof obj.m !== 'object') return;
    this.snapReq = 0;
    if (this.role === 'joining') {
      this.lastG = r.q;
      this.role = 'client';
      this.g.startNetWorld(this.hostInfo, obj.m, this.hostR);
      this._sendNow(true);
      return;
    }
    // Abgleich nach einer Lücke: nur Unterschiede übernehmen
    const w = this.g.world; let n = 0;
    for (const k in obj.m) {
      const key = +k; if (!isFinite(key) || typeof obj.m[k] !== 'string') continue;
      const cx = Math.floor(key / 65536) - 32768, cz = (key % 65536) - 32768;
      let bytes; try { bytes = netUnB64(obj.m[k]); } catch (e) { continue; }
      for (let j = 0; j + 2 < bytes.length; j += 3) {
        const i = bytes[j] | (bytes[j + 1] << 8), id = bytes[j + 2];
        const x = cx * 16 + (i & 15), z = cz * 16 + ((i >> 4) & 15), y = i >> 8;
        if (w.getBlock(x, y, z) !== id && w.applyEdit(x, y, z, id)) n++;
      }
    }
    this.lastG = Math.max(this.lastG, r.q);
    if (n) w.flushNear(Math.floor(this.g.player.x), Math.floor(this.g.player.z));
  }
  _applyGlobal(op) {
    const g = this.g, origin = op[1], type = op[2], a = op.slice(3);
    const mine = origin === this.u;
    const who = this.byU.get(origin);
    switch (type) {
      case NET_OP.SET: if (!mine) this._applySet(a); break;
      case NET_OP.MULTI: if (!mine) this._applyMulti(a); break;
      case NET_OP.EXPL: if (!mine) this._applyExpl(a); break;
      case NET_OP.PRIME: if (!mine && a.length === 3 && a.every(v => netInt(v, -3e7, 3e7))) { const e = g.entities.primeBomb(a[0], a[1], a[2], 3.2); e.ghost = true; } break;
      case NET_OP.CHAT: if (!mine && typeof a[0] === 'string') g.ui.chatLine(who ? who.name : 'Spieler', who ? NET_COLORS[who.col] : null, netCleanText(a[0], 120)); break;
      case NET_OP.DMG:
        if (a[0] === this.u && netInt(a[1], 1, 40) && netNum(a[3], 1e9) && netNum(a[4], 1e9)) g.player.damage(a[1], NET_CAUSES[a[2]] || 'Schattling', a[3] / 10, a[4] / 10);
        break;
      case NET_OP.BOLT: if (!mine && netNum(a[0], 1e9) && netNum(a[1], 1e9)) g.thunderAt(a[0] / 10, a[1] / 10, false); break;
    }
  }
  _applySet(a) {
    if (a.length !== 4 || !a.every(v => netInt(v, -3e7, 3e7)) || a[1] < 0 || a[1] >= S.CH || !netInt(a[3], 0, 255) || !S.BLOCKS[a[3]]) return false;
    const w = this.g.world, old = w.getBlock(a[0], a[1], a[2]);
    if (!w.applyEdit(a[0], a[1], a[2], a[3])) return false;
    const near = (a[0] + 0.5 - this.g.player.x) ** 2 + (a[2] + 0.5 - this.g.player.z) ** 2 < 40 * 40;
    if (near) {
      const pos = { x: a[0] + 0.5, y: a[1] + 0.5, z: a[2] + 0.5 };
      if (a[3] === 0 && old) { this.g.audio.material(S.BLOCKS[old].snd, 'break', pos); this.g.blockDust(a[0], a[1], a[2], old, 10); }
      else if (a[3]) this.g.audio.material(S.BLOCKS[a[3]].snd, 'place', pos);
      w.flushNear(a[0], a[2]);
    }
    return true;
  }
  _decodeMulti(a) {
    if (a.length !== 5 || !a.slice(0, 4).every(v => netInt(v, -3e7, 3e7)) || !netInt(a[3], 0, 255) || !S.BLOCKS[a[3]] || typeof a[4] !== 'string' || a[4].length > 4000) return null;
    let bytes; try { bytes = netUnB64(a[4]); } catch (e) { return null; }
    const out = [];
    for (let j = 0; j + 2 < bytes.length; j += 3) {
      const y = a[1] + ((bytes[j + 1] << 24) >> 24);
      if (y < 0 || y >= S.CH) continue;
      out.push([a[0] + ((bytes[j] << 24) >> 24), y, a[2] + ((bytes[j + 2] << 24) >> 24), a[3]]);
    }
    return out;
  }
  _applyMulti(a) {
    const list = this._decodeMulti(a); if (!list) return false;
    const w = this.g.world;
    const loaded = [], later = [];
    for (const it of list) { const ch = w.chunkAt(it[0], it[2]); if (ch && ch.state >= 3) loaded.push(it); else later.push(it); }
    if (loaded.length) w.setMany(loaded);
    for (const it of later) w.applyEdit(it[0], it[1], it[2], it[3]);
    if (list.length) {
      const it = list[0];
      if ((it[0] - this.g.player.x) ** 2 + (it[2] - this.g.player.z) ** 2 < 48 * 48) w.flushNear(it[0], it[2]);
    }
    return true;
  }
  _applyExpl(a) {
    if (a.length < 4 || !a.every(v => netNum(v, 1e9)) || !netInt(a[3], 1, 120)) return false;
    const x = a[0] / 10, y = a[1] / 10, z = a[2] / 10;
    for (const e of this.g.entities.list) if (e.ghost && !e.dead && Math.abs(e.x - x) < 2 && Math.abs(e.z - z) < 2 && Math.abs(e.y - y) < 3) e.dead = true;
    this.g.explode(x, y, z, a[3] / 10, { remote: true, source: a[4] === 1 ? 'plasma' : 'bomb' });
    return true;
  }

  // ----- Gastgeber: Daten von Mitspielern -----
  _fromClient(R, pr) {
    R.ak = netInt(pr.ak, 0, 1e12) ? pr.ak : null;
    R.nd = netInt(pr.nd, 1, 1e9) ? pr.nd : 0;
    if (R.nd && R.nd !== R.ndServed) this._serveSnap(R);
    if (Array.isArray(pr.o)) {
      for (const op of pr.o) {
        if (!Array.isArray(op) || !netInt(op[0], 1, 1e12)) continue;
        if (op[0] <= R.lastSeq) continue;
        R.lastSeq = op[0];
        try { this._applyClient(R, op); } catch (e) { console.warn('Aktion', e); }
      }
    }
  }
  _applyClient(R, op) {
    const g = this.g, type = op[1], a = op.slice(2);
    switch (type) {
      case NET_OP.SET: if (this._applySet(a)) this._global(R.u, type, a); break;
      case NET_OP.MULTI: if (this._applyMulti(a)) this._global(R.u, type, a); break;
      case NET_OP.EXPL: if (this._applyExpl(a)) this._global(R.u, type, a); break;
      case NET_OP.PRIME: if (a.length === 3 && a.every(v => netInt(v, -3e7, 3e7))) { const e = g.entities.primeBomb(a[0], a[1], a[2], 3.2); e.ghost = true; this._global(R.u, type, a); } break;
      case NET_OP.CHAT: if (typeof a[0] === 'string') { const t = netCleanText(a[0], 120); if (t) { g.ui.chatLine(R.name, NET_COLORS[R.col], t); this._global(R.u, type, [t]); } } break;
      case NET_OP.BOLT: if (netNum(a[0], 1e9) && netNum(a[1], 1e9)) { g.thunderAt(a[0] / 10, a[1] / 10, false); this._global(R.u, type, a); } break;
      case NET_OP.HIT: {
        if (!netInt(a[0], 1, 1e12) || !netNum(a[1], 400) || !netNum(a[2], 1e9) || !netNum(a[3], 1e9) || !netNum(a[4], 400)) break;
        const e = g.entities.list.find(m => m.id === a[0] && !m.dead);
        if (e && (e.x - R.tx) ** 2 + (e.z - R.tz) ** 2 < 30 * 30) g.entities.hurt(e, Math.min(30, a[1] / 10), a[2] / 10, a[3] / 10, Math.min(20, a[4] / 10), R.u);
        break;
      }
      case NET_OP.REQ: {
        if (!R.dev) break;
        if (a[0] === 'time' && netNum(a[1], 2)) { g.tod = ((a[1] % 1) + 1) % 1; g.ui.msg(R.name + ' hat die Zeit verändert.'); }
        else if (a[0] === 'weather' && NET_WEATHER.includes(a[1])) { g.setWeather(a[1]); g.ui.msg(R.name + ' hat das Wetter verändert.'); }
        else if (a[0] === 'spawn' && Array.isArray(a[1]) && NET_MOBS.includes(a[1][0]) && [1, 2, 3].every(k => netNum(a[1][k], 3e7))) {
          if (g.entities.count('flausch') + g.entities.count('schattling') + g.entities.count('rochen') < 60) g.entities.spawnMob(a[1][0], a[1][1], a[1][2], a[1][3]);
        }
        break;
      }
    }
  }
  _global(origin, type, args) {
    const op = [++this.gseq, origin, type].concat(args);
    this.hist.push({ gs: this.gseq, op, len: JSON.stringify(op).length + 1 });
    if (this.hist.length > 5000) this.hist.splice(0, this.hist.length - 4000);
  }
  _serveSnap(R) {
    const w = this.g.world; if (!w) return;
    if (this.be.direct && this.be.kind !== 'room') {
      const txt = JSON.stringify({ m: w.serializeMods() });
      const id = ++this.snapId, size = 16000, n = Math.max(1, Math.ceil(txt.length / size));
      for (let i = 0; i < n; i++) this.be.direct(R.id, { t: 'sn', id, q: this.gseq, i, n, d: txt.slice(i * size, (i + 1) * size) });
      R.ndServed = R.nd; R.snapQ = this.gseq;
      return;
    }
    // Claude-Raum: reihum über den eigenen Zustand verteilen
    if (!this.car || Date.now() - this.car.t > 20000) {
      const txt = JSON.stringify({ m: w.serializeMods() });
      const size = 1150, n = Math.max(1, Math.ceil(txt.length / size)), pages = [];
      for (let i = 0; i < n; i++) pages.push(txt.slice(i * size, (i + 1) * size));
      this.car = { id: ++this.snapId, q: this.gseq, pages, i: 0, t: Date.now() };
    }
    R.snapQ = this.car.q;
  }

  // ----- eigene Aktionen -----
  _push(type, args) {
    if (this.isHost) { this._global(this.u, type, args); return; }
    if (!this.isClient) return;
    const op = [++this.seq, type].concat(args);
    this.mine.push({ s: this.seq, op, len: JSON.stringify(op).length + 1 });
    if (this.mine.length > 3000) this.mine.splice(0, 1000);
  }
  edit(x, y, z, id) { this._push(NET_OP.SET, [x, y, z, id]); }
  multi(list) {
    const groups = new Map();
    for (const it of list) { let gr = groups.get(it[3]); if (!gr) { gr = []; groups.set(it[3], gr); } gr.push(it); }
    for (const [id, gr] of groups) {
      for (let s = 0; s < gr.length; s += 200) {
        const part = gr.slice(s, s + 200), o = part[0];
        const bytes = [], extra = [];
        for (const it of part) {
          const dx = it[0] - o[0], dy = it[1] - o[1], dz = it[2] - o[2];
          if (dx < -128 || dx > 127 || dy < -128 || dy > 127 || dz < -128 || dz > 127) { extra.push(it); continue; }
          bytes.push(dx & 255, dy & 255, dz & 255);
        }
        this._push(NET_OP.MULTI, [o[0], o[1], o[2], id, netB64(bytes)]);
        for (const it of extra) this.edit(it[0], it[1], it[2], it[3]);
      }
    }
  }
  explode(x, y, z, r, source) { this._push(NET_OP.EXPL, [Math.round(x * 10), Math.round(y * 10), Math.round(z * 10), Math.max(1, Math.min(120, Math.round(r * 10))), source === 'plasma' ? 1 : 0]); }
  prime(x, y, z) { this._push(NET_OP.PRIME, [x, y, z]); }
  bolt(x, z) { this._push(NET_OP.BOLT, [Math.round(x * 10), Math.round(z * 10)]); }
  chat(text) {
    const t = netCleanText(text, 120); if (!t) return;
    this.g.ui.chatLine(this.myName(), NET_COLORS[this.g.settings.pcolor | 0], t);
    this._push(NET_OP.CHAT, [t]);
  }
  hitMob(e, dmg, fx, fz, kb) { this._push(NET_OP.HIT, [e.rid, Math.round(dmg * 10), Math.round(fx * 10), Math.round(fz * 10), Math.round((kb === undefined ? 6 : kb) * 10)]); }
  request(kind, val) {
    if (!this.g.dev) return;
    this._push(NET_OP.REQ, [kind, val]);
    this.g.ui.msg('Anfrage an den Gastgeber geschickt.');
  }
  damagePeer(u, dmg, cause, fx, fz) { if (this.isHost) this._global(this.u, NET_OP.DMG, [u, Math.max(1, Math.min(40, Math.round(dmg))), Math.max(0, NET_CAUSES.indexOf(cause)), Math.round(fx * 10), Math.round(fz * 10)]); }

  // ----- Senden (etwa 10× pro Sekunde) -----
  _window(list, from, budget) {
    const out = []; let size = 2;
    for (const h of list) {
      if ((h.gs || h.s) <= from) continue;
      if (out.length && size + h.len > budget) break;
      out.push(h.op); size += h.len;
    }
    return out;
  }
  _sendNow(force) {
    if (!this.be) return;
    if (this._resync) { this._resync = false; force = true; this.merged = {}; }
    const g = this.g, p = g.player;
    const patch = {};
    const put = (k, v) => { const j = v === null ? null : JSON.stringify(v); if (force || this.sent[k] !== j) { patch[k] = v; this.sent[k] = j; } };
    put('v', NET_V); put('u', this.u);
    put('n', this.myName()); put('c', (g.settings.pcolor | 0) % 8); put('d', g.dev ? 1 : 0);
    put('hb', Math.floor(performance.now() / 2500) % 100); // Lebenszeichen, auch wenn sich nichts bewegt
    const inGame = this.active && g.world && g.state !== 'menu' && g.state !== 'menuload' && g.state !== 'loading';
    if (inGame) {
      put('p', [Math.round(p.x * 100), Math.round(p.y * 100), Math.round(p.z * 100), Math.round(p.yaw * 1000), Math.round(p.pitch * 1000)]);
      const sw = g.swing > 0.4 ? 16 : 0;
      put('a', (p.sneak ? 1 : 0) | (p.flying ? 2 : 0) | (p.jetting ? 4 : 0) | (p.gliding ? 8 : 0) | sw | (p.dead ? 32 : 0) | (p.hurtT > 0.3 ? 64 : 0) | (p.sprint ? 128 : 0));
      const st = g.held(); put('hd', st ? st.id : 0);
    }
    if (this.role === 'joining' || this.isClient) {
      put('nd', this.snapReq || null);
      if (this.isClient) {
        put('ak', this.lastG);
        const ack = this.hostAck || 0;
        while (this.mine.length && this.mine[0].s <= ack) this.mine.shift();
        put('o', this._window(this.mine, ack, this.be.budget));
      }
    }
    if (this.isHost) {
      const w = g.world;
      put('h', 1); put('cd', this.code); put('sd', w.seed); put('md', g.mode === 'creative' ? 1 : 0);
      put('wn', g.meta ? netCleanText(g.meta.name, 32) : '');
      put('sp', [Math.round(g.spawn.x * 10) / 10, Math.round(g.spawn.y * 10) / 10, Math.round(g.spawn.z * 10) / 10]);
      put('t', [Math.round(g.tod * 10000), Math.max(0, NET_WEATHER.indexOf(g.weather.type))]);
      // Bestätigungen und Aktionsliste ab dem ältesten noch offenen Stand
      const ka = {}; let minAck = this.gseq;
      const oldest = this.hist.length ? this.hist[0].gs - 1 : this.gseq, now = Date.now();
      for (const R of this.byU.values()) {
        ka[R.u] = R.lastSeq;
        const a = R.ak !== null ? R.ak : R.snapQ !== undefined ? R.snapQ : null;
        if (a !== null && a >= oldest && now - R.seen < 8000) minAck = Math.min(minAck, a);
      }
      put('ka', ka); put('gs', this.gseq);
      if (this.hist.length > 200 && this.hist[0].gs < minAck - 150) { let k = 0; while (k < this.hist.length - 150 && this.hist[k].gs < minAck - 150) k++; if (k > 600) this.hist.splice(0, k); }
      put('g', this._window(this.hist, minAck, this.be.budget));
      if (this.mobT <= 0 || force) { this.mobT = 0.2; put('mb', this._mobList()); }
      // Weltstand reihum (nur im Claude-Raum)
      const needing = [...this.byU.values()].some(R => R.nd && Date.now() - R.seen < 10000);
      if (this.car && needing) { const c = this.car; put('sn', { id: c.id, q: c.q, i: c.i, n: c.pages.length, d: c.pages[c.i] }); c.i = (c.i + 1) % c.pages.length; }
      else { if (this.car && !needing) this.car = null; put('sn', null); }
    }
    // Größe begrenzen (Claude-Raum: höchstens 4 KB)
    if (this.be.limit < 1e8) {
      const m = Object.assign({}, this.merged);
      for (const k in patch) { if (patch[k] === null) delete m[k]; else m[k] = patch[k]; }
      let size = netBytes(m);
      if (size > this.be.limit && m.mb && m.mb.length) {
        // so viele Kreaturen weglassen, wie nötig
        const n = m.mb.length / 7, per = JSON.stringify(m.mb).length / Math.max(1, n);
        const keep = Math.max(0, Math.floor(n - Math.ceil((size - this.be.limit) / per) - 1)) * 7;
        patch.mb = m.mb.slice(0, keep); this.sent.mb = JSON.stringify(patch.mb); m.mb = patch.mb; size = netBytes(m);
      }
      if (size > this.be.limit && m.sn) { patch.sn = null; this.sent.sn = null; delete m.sn; size = netBytes(m); }
      if (size > this.be.limit) { for (const k in patch) delete this.sent[k]; return; } // lieber auslassen als abgelehnt werden
      this.merged = m;
    }
    if (Object.keys(patch).length) this.be.presence(patch);
  }
  _mobList() {
    const g = this.g, out = [], cl = this.remotes();
    if (!cl.length) return out;
    const now = g.time;
    this.recentDead = this.recentDead.filter(d => now - d.t < 1.2);
    const list = g.entities.list.concat(this.recentDead.map(d => d.e));
    for (const e of list) {
      const ti = NET_MOBS.indexOf(e.type);
      if (ti < 0) continue;
      if (e.dead && !this.recentDead.some(d => d.e === e)) continue;
      if (!cl.some(R => (R.x - e.x) ** 2 + (R.z - e.z) ** 2 < 80 * 80)) continue;
      const ci = e.type === 'flausch' ? Math.max(0, g.models.flauschColors.indexOf(e.color)) : 0;
      out.push(e.id, ti | (ci << 2), Math.round(e.x * 10), Math.round(e.y * 10), Math.round(e.z * 10), Math.round((e.yaw || 0) * 100), (e.hurtT > 0.2 ? 1 : 0) | (e.onGround ? 2 : 0) | (e.dead ? 4 : 0));
      if (out.length >= 7 * 24) break;
    }
    return out;
  }
  onMobKilled(e) { if (this.isHost) this.recentDead.push({ e, t: this.g.time }); }

  // ----- pro Bild -----
  update(dt, fromTimer) {
    if (!this.be) return;
    if (!fromTimer) this.lastTick = performance.now();
    this.tickT -= dt; this.mobT -= dt;
    if (this.tickT <= 0) { this.tickT = 0.1; this._sendNow(false); }
    const k = 1 - Math.exp(-dt * 12);
    for (const R of this.byU.values()) {
      if (!R.hasPos) continue;
      const ddx = R.tx - R.x, ddy = R.ty - R.y, ddz = R.tz - R.z;
      if (ddx * ddx + ddy * ddy + ddz * ddz > 64) { R.x = R.tx; R.y = R.ty; R.z = R.tz; }
      else { R.x += ddx * k; R.y += ddy * k; R.z += ddz * k; }
      let dy = R.tyaw - R.yaw; dy -= Math.round(dy / (Math.PI * 2)) * Math.PI * 2; R.yaw += dy * k;
      const sp = Math.hypot(ddx, ddz) * 10;
      R.speed = (R.speed || 0) + (Math.min(8, sp) - (R.speed || 0)) * k;
      R.bob += R.speed * dt * 1.9;
      R.swing = R.anim & 16 ? 1 : Math.max(0, (R.swing || 0) - dt * 3.5);
      if (R.anim & 4 && !fromTimer && Math.random() < 0.8) this.g.parts.emit({ x: R.x + (Math.random() - 0.5) * 0.3, y: R.y + 0.6, z: R.z + (Math.random() - 0.5) * 0.3, vx: (Math.random() - 0.5), vy: -8 - Math.random() * 4, vz: (Math.random() - 0.5), life: 0.3, size: 0.25, size1: 0.6, col: [1, 0.6, 0.2, 1], flags: 1 });
    }
  }
  draw(r, cam) {
    for (const R of this.byU.values()) {
      if (!R.hasPos || R.anim & 32) continue;
      const dx = R.x - cam.x, dz = R.z - cam.z;
      if (dx * dx + dz * dz > (this.g.far + 8) ** 2) continue;
      this.g.drawFigure(r, cam, { x: R.x, y: R.y, z: R.z, yaw: R.yaw, pitch: R.pitch, bob: R.bob, speed: R.speed || 0, swing: R.swing || 0, hurt: R.anim & 64 ? 1 : 0, glide: !!(R.anim & 8), jet: false, sneak: !!(R.anim & 1), pal: R.col, held: R.held });
    }
  }
  // Namensschilder über den Köpfen
  tags(vp, cam, W, H) {
    const box = document.getElementById('tags'); if (!box) return;
    for (const R of this.byU.values()) {
      if (!R.tag) {
        R.tag = document.createElement('div'); R.tag.className = 'tag';
        const nm = document.createElement('span'); R.tag.appendChild(nm);
        box.appendChild(R.tag);
      }
      R.tag.firstChild.textContent = R.name;
      R.tag.style.borderColor = NET_COLORS[R.col];
      R.tag.classList.toggle('dev', R.dev);
      if (!R.hasPos || R.anim & 32 || !vp) { R.tag.style.display = 'none'; continue; }
      const x = R.x - cam.x, y = R.y + (R.anim & 1 ? 1.85 : 2.15) - cam.y, z = R.z - cam.z;
      const cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
      const d = Math.hypot(x, y, z);
      if (cw < 0.1 || d > 96) { R.tag.style.display = 'none'; continue; }
      const sx = (vp[0] * x + vp[4] * y + vp[8] * z + vp[12]) / cw, sy = (vp[1] * x + vp[5] * y + vp[9] * z + vp[13]) / cw;
      R.tag.style.display = '';
      R.tag.style.transform = `translate(${((sx * 0.5 + 0.5) * W).toFixed(1)}px,${((0.5 - sy * 0.5) * H).toFixed(1)}px) translate(-50%,-100%) scale(${Math.max(0.6, Math.min(1, 14 / d)).toFixed(2)})`;
    }
  }
}
