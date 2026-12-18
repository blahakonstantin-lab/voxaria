/* VOXARIA – prozeduraler Klang: Effekte, Umgebung und generative Musik (WebAudio, keine Dateien) */
'use strict';
class VoxAudio {
  constructor() {
    this.ctx = null;
    this.vol = { master: 0.8, sfx: 0.9, music: 0.45 };
    this.listener = { x: 0, y: 0, z: 0, yaw: 0 };
    this.loops = {};
    this.musicOn = true;
    this.underwater = false;
  }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    let ctx;
    try { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; ctx = new AC(); } catch (e) { return; }
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    this.lp = ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 20000;
    this.master = ctx.createGain(); this.master.gain.value = this.vol.master;
    this.sfx = ctx.createGain(); this.sfx.gain.value = this.vol.sfx;
    this.mus = ctx.createGain(); this.mus.gain.value = this.vol.music;
    this.sfx.connect(this.lp); this.mus.connect(this.master); this.lp.connect(this.master);
    this.master.connect(comp); comp.connect(ctx.destination);
    // Rauschen
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // Hall
    const rl = ctx.sampleRate * 2.8;
    const ir = ctx.createBuffer(2, rl, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const a = ir.getChannelData(c); for (let i = 0; i < rl; i++) a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / rl, 2.6); }
    this.rev = ctx.createConvolver(); this.rev.buffer = ir;
    this.revGain = ctx.createGain(); this.revGain.gain.value = 0.5;
    this.rev.connect(this.revGain); this.revGain.connect(this.master);
    this.musRev = ctx.createGain(); this.musRev.gain.value = 0.9; this.musRev.connect(this.rev);
    this.mus.connect(this.musRev);
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    this._musicStart();
  }
  setVolume(k, v) {
    this.vol[k] = v;
    if (!this.ctx) return;
    if (k === 'master') this.master.gain.value = v;
    if (k === 'sfx') this.sfx.gain.value = v;
    if (k === 'music') this.mus.gain.value = v;
  }
  setUnderwater(u) {
    if (!this.ctx || u === this.underwater) return;
    this.underwater = u;
    this.lp.frequency.setTargetAtTime(u ? 600 : 20000, this.ctx.currentTime, 0.08);
  }
  // ---- Bausteine ----
  _out(pos, gain) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    let vol = gain === undefined ? 1 : gain;
    let node = g;
    if (pos) {
      const L = this.listener;
      const dx = pos.x - L.x, dy = pos.y - L.y, dz = pos.z - L.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > 48) return null;
      vol *= 1 / (1 + dist * 0.09) * Math.max(0, 1 - dist / 48);
      if (ctx.createStereoPanner) {
        const p = ctx.createStereoPanner();
        // Rechts-Vektor der Kamera
        const rx = Math.cos(L.yaw), rz = -Math.sin(L.yaw);
        p.pan.value = dist > 0.5 ? Math.max(-0.85, Math.min(0.85, (dx * rx + dz * rz) / dist)) : 0;
        g.connect(p); p.connect(this.sfx);
      } else g.connect(this.sfx);
    } else g.connect(this.sfx);
    g.gain.value = vol;
    return node;
  }
  _noise(dest, t, dur, ftype, f0, f1, q, g0, attack) {
    const ctx = this.ctx;
    const s = ctx.createBufferSource(); s.buffer = this.noise;
    s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter(); f.type = ftype; f.frequency.setValueAtTime(f0, t); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(g0, t + (attack || 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }
  _tone(dest, t, dur, type, f0, f1, g0, attack) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(g0, t + (attack || 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + dur + 0.05);
    return o;
  }
  // ---- Materialklänge ----
  material(mat, kind, pos) {
    if (!this.ctx) return;
    const v = kind === 'step' ? 0.25 : kind === 'hit' ? 0.35 : 0.8;
    const out = this._out(pos, v); if (!out) return;
    const t = this.ctx.currentTime;
    const dur = kind === 'step' ? 0.09 : kind === 'hit' ? 0.07 : 0.16;
    const N = (a, b, c, d, e) => this._noise(out, t, dur * (e || 1), a, b, c, d, 0.6);
    switch (mat) {
      case 'stone': N('bandpass', 1300, 700, 1.1); this._tone(out, t, 0.06, 'sine', 140, 70, 0.4); break;
      case 'dirt': N('lowpass', 700, 300, 0.7); break;
      case 'grass': N('bandpass', 2600, 1400, 0.7); N('lowpass', 500, 300, 0.5); break;
      case 'sand': N('highpass', 2200, 1800, 0.5, 1.2); break;
      case 'gravel': for (let i = 0; i < 3; i++) this._noise(out, t + i * 0.025, 0.06, 'bandpass', 900 + i * 200, 600, 0.8, 0.5); break;
      case 'snow': N('lowpass', 1600, 700, 0.6, 1.2); break;
      case 'wood': N('bandpass', 520, 380, 2.5); this._tone(out, t, 0.1, 'triangle', 190, 150, 0.35); break;
      case 'leaves': N('highpass', 3200, 2500, 0.6); break;
      case 'glass':
        if (kind === 'break') { for (let i = 0; i < 4; i++) this._tone(out, t + i * 0.03, 0.25, 'sine', 1800 + Math.random() * 1800, 0, 0.15); N('highpass', 4000, 3000, 0.5, 1.5); }
        else this._tone(out, t, 0.12, 'sine', 2400, 0, 0.2);
        break;
      case 'metal': for (const f of [520, 1340, 2110]) this._tone(out, t, kind === 'step' ? 0.1 : 0.45, 'sine', f * (0.97 + Math.random() * 0.06), 0, 0.12); break;
      case 'wool': N('lowpass', 420, 300, 0.5); break;
      case 'crystal': { const sc = [1046, 1174, 1396, 1568, 1760, 2093]; for (let i = 0; i < (kind === 'step' ? 1 : 3); i++) this._tone(out, t + i * 0.05, 0.6, 'sine', sc[(Math.random() * sc.length) | 0], 0, 0.14); break; }
      case 'water': N('bandpass', 500, 1400, 2, 1.3); break;
      default: N('bandpass', 1000, 600, 1);
    }
  }
  // ---- benannte Effekte ----
  play(name, pos, vol) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const out = this._out(pos, vol === undefined ? 1 : vol); if (!out) return;
    switch (name) {
      case 'jump': this._noise(out, t, 0.08, 'lowpass', 900, 500, 0.6, 0.25); break;
      case 'land': this._noise(out, t, 0.12, 'lowpass', 500, 120, 0.6, 0.6); this._tone(out, t, 0.1, 'sine', 90, 50, 0.5); break;
      case 'hurt': this._tone(out, t, 0.22, 'sawtooth', 260, 110, 0.25); this._noise(out, t, 0.15, 'lowpass', 1500, 300, 0.7, 0.4); break;
      case 'pop': this._tone(out, t, 0.08, 'sine', 700, 1400, 0.25); break;
      case 'click': this._tone(out, t, 0.04, 'square', 1200, 900, 0.06); break;
      case 'craft': [523, 659, 784, 1046].forEach((f, i) => this._tone(out, t + i * 0.06, 0.3, 'triangle', f, 0, 0.18)); break;
      case 'eat': for (let i = 0; i < 4; i++) this._noise(out, t + i * 0.09, 0.07, 'bandpass', 1400, 900, 1.2, 0.5); break;
      case 'explode': {
        this._noise(out, t, 1.6, 'lowpass', 3500, 60, 0.7, 1.4, 0.01);
        this._tone(out, t, 0.7, 'sine', 70, 28, 1.0, 0.01);
        const r = ctx.createGain(); r.gain.value = 0.6; out.connect(r); r.connect(this.rev);
        break;
      }
      case 'fuse': this._noise(out, t, 0.35, 'highpass', 5000, 3000, 0.5, 0.25); break;
      case 'zap': this._tone(out, t, 0.22, 'sawtooth', 1600, 180, 0.18); this._noise(out, t, 0.15, 'bandpass', 3000, 800, 2, 0.2); break;
      case 'hook': this._noise(out, t, 0.25, 'bandpass', 300, 2400, 2, 0.4); break;
      case 'hookhit': this._tone(out, t, 0.05, 'square', 900, 600, 0.15); this._tone(out, t, 0.15, 'sine', 1800, 0, 0.1); break;
      case 'boing': { const o = this._tone(out, t, 0.35, 'sine', 170, 560, 0.45); const l = ctx.createOscillator(); const lg = ctx.createGain(); l.frequency.value = 18; lg.gain.value = 25; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + 0.4); break; }
      case 'boost': this._noise(out, t, 0.5, 'bandpass', 400, 3200, 1.5, 0.6); this._tone(out, t, 0.4, 'sawtooth', 120, 480, 0.12); break;
      case 'portal': for (let i = 0; i < 5; i++) this._tone(out, t + i * 0.07, 0.9, 'sine', 300 * Math.pow(1.26, i), 900 * Math.pow(1.26, i), 0.12, 0.05); break;
      case 'splash': this._noise(out, t, 0.4, 'bandpass', 700, 300, 0.8, 0.5); for (let i = 0; i < 4; i++) this._tone(out, t + 0.05 + Math.random() * 0.2, 0.06, 'sine', 500 + Math.random() * 600, 1400, 0.08); break;
      case 'thunder': {
        this._noise(out, t, 3.5, 'lowpass', 800, 60, 0.4, 0.9, 0.05);
        this._noise(out, t + 0.3, 2.5, 'lowpass', 300, 50, 0.5, 0.7, 0.2);
        const r = ctx.createGain(); r.gain.value = 0.8; out.connect(r); r.connect(this.rev);
        break;
      }
      case 'flausch': this._tone(out, t, 0.08, 'sine', 900, 1500, 0.2); this._tone(out, t + 0.09, 0.1, 'sine', 1400, 1100, 0.18); break;
      case 'flausch_hurt': this._tone(out, t, 0.2, 'sine', 1400, 600, 0.25); break;
      case 'schattling': {
        const o = this._tone(out, t, 0.7, 'sawtooth', 85, 60, 0.22, 0.08);
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500;
        o.disconnect(); const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
        o.connect(f); f.connect(g); g.connect(out);
        break;
      }
      case 'schattling_hurt': this._tone(out, t, 0.25, 'sawtooth', 160, 70, 0.25); break;
      case 'poof': this._noise(out, t, 0.4, 'bandpass', 600, 2000, 1, 0.4); break;
      case 'rochen': { const o = this._tone(out, t, 1.6, 'sine', 260, 420, 0.12, 0.4); o.frequency.exponentialRampToValueAtTime(240, t + 1.6); break; }
      case 'break_tool': this._noise(out, t, 0.2, 'highpass', 2500, 1500, 1, 0.6); this._tone(out, t, 0.2, 'square', 600, 200, 0.12); break;
      case 'death': [440, 370, 311, 262].forEach((f, i) => this._tone(out, t + i * 0.18, 0.4, 'triangle', f, f * 0.98, 0.2)); break;
      case 'select': this._tone(out, t, 0.03, 'sine', 1500, 0, 0.04); break;
      case 'ignite': this._noise(out, t, 0.25, 'bandpass', 2500, 5000, 3, 0.4); this._tone(out, t, 0.25, 'sine', 600, 1800, 0.1); break;
      case 'glide': this._noise(out, t, 0.5, 'bandpass', 600, 900, 1, 0.3, 0.1); break;
      // ---- Natur ----
      case 'bird': {
        const kind = (Math.random() * 4) | 0, b = 0.85 + Math.random() * 0.3;
        if (kind === 0) { const n = 2 + ((Math.random() * 4) | 0); for (let i = 0; i < n; i++) this._tone(out, t + i * 0.11, 0.07, 'sine', 3000 * b, 4300 * b, 0.07, 0.008); }
        else if (kind === 1) { for (let i = 0; i < 7; i++) this._tone(out, t + i * 0.065, 0.05, 'sine', (4600 - i * 190) * b, (4100 - i * 190) * b, 0.05, 0.005); }
        else if (kind === 2) { this._tone(out, t, 0.22, 'sine', 2100 * b, 2900 * b, 0.07, 0.03); this._tone(out, t + 0.28, 0.3, 'sine', 2700 * b, 1900 * b, 0.07, 0.03); }
        else { for (let i = 0; i < 3; i++) { this._tone(out, t + i * 0.18, 0.12, 'sine', 3600 * b, 2500 * b, 0.06, 0.01); this._tone(out, t + i * 0.18 + 0.05, 0.05, 'sine', 5200 * b, 4800 * b, 0.03, 0.005); } }
        break;
      }
      case 'cricket': {
        const f = 4300 + Math.random() * 500, n = 2 + ((Math.random() * 3) | 0);
        for (let k = 0; k < n; k++) for (let i = 0; i < 3; i++) this._tone(out, t + k * 0.32 + i * 0.045, 0.03, 'sine', f, f * 0.98, 0.035, 0.004);
        break;
      }
      case 'owl': {
        const f = 330 + Math.random() * 40;
        this._tone(out, t, 0.45, 'sine', f, f * 0.93, 0.18, 0.12);
        this._tone(out, t + 0.62, 0.7, 'sine', f * 1.02, f * 0.9, 0.16, 0.15);
        const r = ctx.createGain(); r.gain.value = 0.4; out.connect(r); r.connect(this.rev);
        break;
      }
      case 'drip': {
        const f = 1300 + Math.random() * 1500;
        this._tone(out, t, 0.12, 'sine', f, f * 0.55, 0.12, 0.002);
        const r = ctx.createGain(); r.gain.value = 1.2; out.connect(r); r.connect(this.rev);
        break;
      }
      case 'bubble': this._tone(out, t, 0.09, 'sine', 160 + Math.random() * 120, 420, 0.25, 0.01); break;
    }
  }
  // ---- Dauergeräusche ----
  loop(name, level) {
    if (!this.ctx) return;
    let L = this.loops[name];
    if (!L) {
      if (level <= 0.001) return;
      const ctx = this.ctx;
      const s = ctx.createBufferSource(); s.buffer = this.noise; s.loop = true;
      const f = ctx.createBiquadFilter();
      const g = ctx.createGain(); g.gain.value = 0;
      if (name === 'rain') { f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 0.4; }
      else if (name === 'wind') { f.type = 'lowpass'; f.frequency.value = 380; }
      else if (name === 'jet') { f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 0.7; }
      else if (name === 'lava') { f.type = 'lowpass'; f.frequency.value = 250; }
      else if (name === 'waves') { f.type = 'lowpass'; f.frequency.value = 520; f.Q.value = 0.4; }
      else if (name === 'gust') { f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.6; }
      else { f.type = 'lowpass'; f.frequency.value = 1000; }
      s.connect(f); f.connect(g); g.connect(this.sfx);
      s.start();
      L = this.loops[name] = { s, f, g };
    }
    L.g.gain.setTargetAtTime(Math.max(0, level), this.ctx.currentTime, 0.15);
  }
  // Filter eines Dauergeräuschs sanft verschieben (z. B. Wellen, Böen)
  loopTone(name, freq) { const L = this.loops[name]; if (L && this.ctx) L.f.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.4); }
  stopLoops() { for (const k in this.loops) this.loop(k, 0); }
  // ---- generative Musik ----
  _musicStart() {
    this.mNext = this.ctx.currentTime + 4;
    this.mBar = 0;
    this.mPlaying = true;
    this.mPhaseEnd = this.ctx.currentTime + 150;
    this.night = 0;
    this._mt = setInterval(() => this._musicTick(), 300);
  }
  _musicTick() {
    const ctx = this.ctx; if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (now > this.mPhaseEnd) { this.mPlaying = !this.mPlaying; this.mPhaseEnd = now + (this.mPlaying ? 120 + Math.random() * 90 : 50 + Math.random() * 60); }
    if (!this.musicOn || this.vol.music <= 0.001) { this.mNext = Math.max(this.mNext, now + 1); return; }
    while (this.mNext < now + 1.2) {
      if (this.mPlaying) this._bar(this.mNext);
      this.mNext += 4.8;
      this.mBar++;
    }
  }
  _bar(t) {
    const night = this.night > 0.5;
    // Akkorde (Halbtöne relativ zu A2)
    const DAY = [[0, 7, 12, 16, 19], [-4, 3, 12, 15, 19], [3, 10, 15, 19, 22], [-2, 5, 14, 17, 21]];
    const NIGHT = [[0, 7, 10, 15, 19], [-7, 0, 7, 10, 14], [-4, 3, 10, 14, 17], [-5, 2, 9, 12, 17]];
    const prog = night ? NIGHT : DAY;
    const ch = prog[this.mBar % prog.length];
    const base = 110;
    const hz = s => base * Math.pow(2, s / 12);
    const ctx = this.ctx;
    const pad = ctx.createGain(); pad.gain.value = 0.05;
    const flt = ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = night ? 900 : 1400;
    pad.connect(flt); flt.connect(this.mus);
    for (const s of ch.slice(0, 4)) for (const det of [-4, 4]) {
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = hz(s); o.detune.value = det;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 1.8); g.gain.setValueAtTime(0.5, t + 3.6); g.gain.exponentialRampToValueAtTime(0.0001, t + 5.6);
      o.connect(g); g.connect(pad); o.start(t); o.stop(t + 5.8);
    }
    // Melodie: Pentatonik
    const scale = night ? [0, 3, 5, 7, 10, 12, 15, 17] : [0, 2, 4, 7, 9, 12, 14, 16];
    const notes = 2 + ((Math.random() * 4) | 0);
    for (let i = 0; i < notes; i++) {
      if (Math.random() < 0.3) continue;
      const tt = t + i * (4.8 / notes) + (Math.random() < 0.3 ? 0.3 : 0);
      const s = 24 + scale[(Math.random() * scale.length) | 0];
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = hz(s);
      const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = hz(s) * 2.01;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(0.06, tt + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, tt + 2.2);
      const g2 = ctx.createGain(); g2.gain.value = 0.25;
      o.connect(g); o2.connect(g2); g2.connect(g); g.connect(this.mus);
      o.start(tt); o.stop(tt + 2.3); o2.start(tt); o2.stop(tt + 2.3);
    }
  }
}
