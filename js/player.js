/* VOXARIA – Spieler: Bewegung, Fliegen, Schwimmen, Raketenrucksack, Gleitschirm, Enterhaken, Schaden */
'use strict';
const SOFT = new Uint8Array(256);
for (let i = 0; i < 256; i++) { const d = S.BLOCKS[i]; if (d && (d.soft || d.bounce)) SOFT[i] = 1; }

class Player {
  constructor(game) {
    this.game = game;
    this.w = 0.6; this.h = 1.8; this.eye = 1.62;
    this.reset(0, 80, 0);
  }
  reset(x, y, z) {
    this.x = x; this.y = y; this.z = z; this.vx = 0; this.vy = 0; this.vz = 0;
    this.yaw = this.yaw || 0; this.pitch = 0;
    this.hp = 20; this.maxHp = 20; this.air = 10; this.dead = false;
    this.flying = false; this.onGround = false; this.inWater = false; this.inLava = false; this.headIn = 0;
    this.jetFuel = 1; this.jetting = false; this.gliding = false; this.hook = null;
    this.fallTop = y; this.stepAcc = 0; this.bob = 0; this.bobAmt = 0;
    this.invul = 2; this.hurtT = 0; this.regenT = 0; this.burnT = 0; this.dmgTick = 0;
    this.boostT = 0; this.boostCD = 0; this.portalCD = 1.5; this.lastJump = 0; this.airJumpReady = false;
    this.sprint = false; this.sneak = false; this.spaceTapT = -1; this.landT = 0;
    this.eyeOff = 0; this.safeFall = false;
  }
  get eyeY() { return this.y + (this.sneak && !this.flying ? 1.45 : this.eye) + this.eyeOff; }
  blockUnder() { const w = this.game.world; const y = Math.floor(this.y - 0.05); let b = w.getBlock(Math.floor(this.x), y, Math.floor(this.z)); if (!COLH[b]) { const hw = this.w / 2 - 0.01; for (const [ox, oz] of [[-hw, -hw], [hw, -hw], [-hw, hw], [hw, hw]]) { const bb = w.getBlock(Math.floor(this.x + ox), y, Math.floor(this.z + oz)); if (COLH[bb]) { b = bb; break; } } } return b; }
  hasSupport(x, z) {
    const w = this.game.world, hw = this.w / 2 - 0.02, y = Math.floor(this.y - 0.1);
    for (const [ox, oz] of [[-hw, -hw], [hw, -hw], [-hw, hw], [hw, hw]]) if (COLH[w.getBlock(Math.floor(x + ox), y, Math.floor(z + oz))]) return true;
    return false;
  }

  update(dt, inp) {
    const g = this.game, w = g.world;
    if (this.dead) return;
    if (!w.isReady(Math.floor(this.x), Math.floor(this.z)) || !w.isReady(Math.floor(this.x + 3), Math.floor(this.z + 3)) || !w.isReady(Math.floor(this.x - 3), Math.floor(this.z - 3))) { this.vx = this.vy = this.vz = 0; return; }
    const creative = g.mode === 'creative';
    this.invul = Math.max(0, this.invul - dt); this.hurtT = Math.max(0, this.hurtT - dt);
    this.boostT = Math.max(0, this.boostT - dt); this.boostCD = Math.max(0, this.boostCD - dt); this.portalCD = Math.max(0, this.portalCD - dt);
    this.landT = Math.max(0, this.landT - dt);
    // Umgebung
    const fb = w.getBlock(Math.floor(this.x), Math.floor(this.y + 0.3), Math.floor(this.z));
    const mb = w.getBlock(Math.floor(this.x), Math.floor(this.y + 1.0), Math.floor(this.z));
    const hb = w.getBlock(Math.floor(this.x), Math.floor(this.eyeY), Math.floor(this.z));
    this.inWater = S.LIQ[fb] === 1 || S.LIQ[mb] === 1;
    this.inLava = S.LIQ[fb] === 2 || S.LIQ[mb] === 2;
    this.headIn = S.LIQ[hb];
    // Eingaben
    let fx = 0, fz = 0;
    if (inp.fwd) fz += 1; if (inp.back) fz -= 1; if (inp.left) fx -= 1; if (inp.right) fx += 1;
    if (inp.joyX || inp.joyY) { fx += inp.joyX; fz += inp.joyY; }
    const fl = Math.hypot(fx, fz); if (fl > 1) { fx /= fl; fz /= fl; }
    this.sneak = !!inp.sneak && !this.flying;
    if (inp.sprint && fz > 0.5) this.sprint = true;
    if (fz <= 0.1 || this.sneak) this.sprint = false;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const wx = -sy * fz + cy * fx, wz = -cy * fz - sy * fx;
    const dv = g.dev ? g.devOpts : null, spMul = dv ? dv.speed || 1 : 1;
    // Entwickler: Geistermodus – frei durch alles hindurch fliegen
    if (dv && dv.ghost) {
      const sp = (this.sprint || inp.sprint ? 32 : 14) * spMul;
      this.vx += (wx * sp - this.vx) * Math.min(1, 9 * dt);
      this.vz += (wz * sp - this.vz) * Math.min(1, 9 * dt);
      const ty = (inp.jump ? sp * 0.75 : 0) - (inp.sneak ? sp * 0.75 : 0);
      this.vy += (ty - this.vy) * Math.min(1, 9 * dt);
      this.x += this.vx * dt; this.y = Math.max(-30, Math.min(CH + 60, this.y + this.vy * dt)); this.z += this.vz * dt;
      this.onGround = false; this.flying = true; this.fallTop = this.y; this.air = 10; this.burnT = 0; this.hook = null;
      this.jetting = false; this.gliding = false; this.sneak = false;
      g.audio.loop('jet', 0); g.audio.loop('wind', Math.hypot(this.vx, this.vz) > 15 ? 0.3 : 0);
      return;
    }
    // Fliegen umschalten (Doppelleertaste im Kreativmodus)
    if (inp.jumpPressed) {
      if (creative && this.spaceTapT >= 0 && g.time - this.spaceTapT < 0.3) { this.flying = !this.flying; this.vy = 0; this.spaceTapT = -1; }
      else this.spaceTapT = g.time;
    }
    if (!creative) this.flying = false;
    const hasJet = !creative && g.inv.has(I.jetpack), hasGlider = !creative && g.inv.has(I.glider);
    this.jetting = false;
    const wasGliding = this.gliding; this.gliding = false;
    const vyBefore = this.vy;
    let stepH = 0;
    if (this.flying) {
      const sp = (this.sprint ? 24 : 11) * spMul;
      this.vx += (wx * sp - this.vx) * Math.min(1, 9 * dt);
      this.vz += (wz * sp - this.vz) * Math.min(1, 9 * dt);
      const ty = (inp.jump ? sp * 0.75 : 0) - (inp.sneak ? sp * 0.75 : 0);
      this.vy += (ty - this.vy) * Math.min(1, 9 * dt);
    } else if (this.inWater || this.inLava) {
      const sp = (this.inLava ? 2.0 : 3.4) * (this.sprint ? 1.5 : 1);
      this.vx += (wx * sp - this.vx) * Math.min(1, 6 * dt);
      this.vz += (wz * sp - this.vz) * Math.min(1, 6 * dt);
      this.vy -= (this.inLava ? 8 : 10) * dt;
      this.vy *= Math.max(0, 1 - 2.5 * dt);
      if (inp.jump) this.vy = Math.min(this.vy + 26 * dt, 4.2);
      if (inp.sneak) this.vy -= 10 * dt;
      stepH = 0;
    } else {
      const ub = this.onGround ? this.blockUnder() : 0;
      const slip = ub === B.ice || ub === B.packed_ice;
      let sp = (this.sneak ? 1.7 : this.sprint ? 6.4 : 4.5) * spMul;
      if (this.boostT > 0) sp = Math.max(sp, 6);
      const acc = this.onGround ? (slip ? 1.6 : 16) : (this.boostT > 0 ? 0.6 : 3.2);
      const tx = wx * sp, tz = wz * sp;
      // beim Boost/Haken nicht abbremsen
      const keep = this.boostT > 0 || this.hook;
      if (!keep || Math.hypot(tx, tz) > Math.hypot(this.vx, this.vz)) {
        this.vx += (tx - this.vx) * Math.min(1, acc * dt);
        this.vz += (tz - this.vz) * Math.min(1, acc * dt);
      }
      this.vy -= 28 * dt;
      // Springen
      if (inp.jump && this.onGround && g.time - this.lastJump > 0.25) {
        this.vy = dv && dv.jump ? 17 : 8.7; this.lastJump = g.time; this.onGround = false; this.airJumpReady = false;
        if (dv && dv.jump) this.safeFall = true;
        if (this.sprint) { this.vx += -sy * 1.6; this.vz += -cy * 1.6; }
        g.audio.play('jump', null, 0.5);
      }
      if (!this.onGround && (!inp.jump || g.time - this.lastJump > 0.32)) this.airJumpReady = true;
      // Raketenrucksack
      if (!this.onGround && inp.jump && hasJet && this.jetFuel > 0 && this.airJumpReady) {
        this.jetting = true;
        this.vy = Math.min(this.vy + 44 * dt, 10);
        this.jetFuel = Math.max(0, this.jetFuel - dt * 0.28);
        this.fallTop = this.y;
      } else if (!this.onGround && inp.jump && hasGlider && this.vy < 0 && this.airJumpReady) {
        // Gleitschirm
        this.gliding = true;
        this.vy = Math.max(this.vy, -2.4);
        const gs = 10;
        const fx2 = -sy * Math.cos(this.pitch * 0.3), fz2 = -cy * Math.cos(this.pitch * 0.3);
        this.vx += (fx2 * gs + wx * 2 - this.vx) * Math.min(1, 1.4 * dt);
        this.vz += (fz2 * gs + wz * 2 - this.vz) * Math.min(1, 1.4 * dt);
        this.fallTop = this.y;
      }
      if (this.onGround) this.jetFuel = Math.min(1, this.jetFuel + dt * 0.4);
      // Schleichen: nicht von Kanten fallen
      if (this.sneak && this.onGround) {
        if (!this.hasSupport(this.x + this.vx * dt, this.z)) this.vx = 0;
        if (!this.hasSupport(this.x, this.z + this.vz * dt)) this.vz = 0;
        if (!this.hasSupport(this.x + this.vx * dt, this.z + this.vz * dt)) { this.vx = 0; this.vz = 0; }
      }
      stepH = this.onGround ? 0.6 : 0;
    }
    // Enterhaken
    if (this.hook) {
      const hx = this.hook.x - this.x, hy = this.hook.y - (this.y + 1.2), hz = this.hook.z - this.z;
      const d = Math.hypot(hx, hy, hz);
      if (d < 1.6 || (inp.jumpPressed && !this.onGround) || this.hook.t > 4) { this.hook = null; if (d < 1.6) this.vy = Math.max(this.vy, 4); }
      else {
        this.hook.t += dt;
        const pull = 46;
        this.vx += hx / d * pull * dt; this.vy += hy / d * pull * dt + 22 * dt; this.vz += hz / d * pull * dt;
        const s = Math.hypot(this.vx, this.vy, this.vz); if (s > 26) { this.vx *= 26 / s; this.vy *= 26 / s; this.vz *= 26 / s; }
        this.fallTop = this.y;
      }
    }
    if (this.vy < -60) this.vy = -60;
    // Bewegen
    const wasGround = this.onGround;
    const r = physStep(w, this, dt, stepH);
    if (this.inWater && (r.hitX || r.hitZ) && inp.jump) this.vy = 5.5;
    // Landung
    if (this.onGround && !wasGround) {
      const ub = this.blockUnder();
      const fall = this.fallTop - this.y;
      if (ub === B.trampoline && !this.sneak && vyBefore < -3) {
        this.vy = Math.min(32, Math.max(11, -vyBefore * 0.93));
        this.onGround = false;
        g.audio.play('boing', this);
        g.burst(this.x, this.y, this.z, [1, 0.6, 0.9, 1], 12);
        this.fallTop = this.y;
      } else {
        if (fall > 3.4 && !creative && !this.inWater && !SOFT[ub] && !this.flying && !this.safeFall) this.damage(Math.floor(fall - 3), 'Sturz');
        this.safeFall = false;
        if (fall > 1.2) { g.audio.material(this.matOf(ub), 'step', this); g.audio.play('land', null, Math.min(1, fall / 8)); this.landT = 0.15; g.dust(this.x, this.y, this.z, ub, Math.min(14, 2 + fall * 1.5)); }
      }
    }
    if (this.onGround || this.inWater || this.flying) this.fallTop = this.y;
    else if (this.y > this.fallTop) this.fallTop = this.y;
    if (this.onGround && this.flying && !inp.jump) this.flying = false;
    // Spezialblöcke unter den Füßen
    if (this.onGround) {
      const ub = this.blockUnder();
      if (ub === B.boost && this.boostCD <= 0) {
        this.boostT = 1.2; this.boostCD = 0.8;
        const sp = 26;
        this.vx = -sy * sp; this.vz = -cy * sp; this.vy = 6.5; this.onGround = false;
        g.audio.play('boost', this);
        g.burst(this.x, this.y + 0.2, this.z, [0.4, 0.8, 1, 1], 20);
      }
      if (ub === B.portal_stone && this.portalCD <= 0) { this.portalCD = 3; g.usePortal(Math.floor(this.x), Math.floor(this.y - 0.05), Math.floor(this.z)); }
      if (ub === B.magma && !this.sneak && !creative) this.envDamage(dt, 1, 'Magma');
    }
    // Schaden durch Umgebung
    if (!creative) {
      if (this.inLava) { this.envDamage(dt, 4, 'Lava'); this.burnT = 4; }
      else if (this.burnT > 0) { this.burnT -= dt; if (this.inWater) this.burnT = 0; this.envDamage(dt, 1, 'Feuer'); }
      if (this.touching(B.cactus)) this.envDamage(dt, 1, 'Kaktus');
      if (this.headIn === 1) { this.air -= dt; if (this.air < 0) { this.air = 0; this.envDamage(dt, 2, 'Ertrinken'); } }
      else this.air = Math.min(10, this.air + dt * 4);
      if (this.y < -8) this.envDamage(dt, 4, 'Leere');
      // Heilung
      if (this.hp < this.maxHp && this.hurtT <= 0) { this.regenT += dt; if (this.regenT > 3.5) { this.regenT = 0; this.hp = Math.min(this.maxHp, this.hp + 1); } }
    } else { this.air = 10; this.burnT = 0; if (this.y < -30) { this.y = 140; this.vy = 0; this.flying = true; } }
    // Schritte & Kopfwippen
    const hs = Math.hypot(this.vx, this.vz);
    if (this.onGround && hs > 0.5) {
      this.stepAcc += hs * dt; this.bob += hs * dt * 1.9;
      if (this.stepAcc > (this.sprint ? 2.4 : 1.9)) { this.stepAcc = 0; const ub = this.blockUnder(); g.audio.material(this.matOf(ub), 'step', null); }
      this.bobAmt += (Math.min(1, hs / 5) - this.bobAmt) * Math.min(1, dt * 8);
    } else this.bobAmt += (0 - this.bobAmt) * Math.min(1, dt * 6);
    if (this.inWater && hs > 1 && Math.random() < dt * 2) g.audio.material('water', 'step', null);
    // Effekte
    if (this.jetting) {
      g.audio.loop('jet', 0.5);
      for (let k = 0; k < 3; k++) g.parts.emit({ x: this.x + (Math.random() - 0.5) * 0.3 + Math.cos(this.yaw) * (k % 2 ? 0.2 : -0.2), y: this.y + 0.6, z: this.z + (Math.random() - 0.5) * 0.3 - Math.sin(this.yaw) * (k % 2 ? 0.2 : -0.2), vx: this.vx * 0.3 + (Math.random() - 0.5), vy: -8 - Math.random() * 4, vz: this.vz * 0.3 + (Math.random() - 0.5), life: 0.35, size: 0.25, size1: 0.6, col: [1, 0.55 + Math.random() * 0.3, 0.15, 1], flags: 1 });
    } else g.audio.loop('jet', 0);
    if (this.gliding && !wasGliding) g.audio.play('glide', null, 0.5);
    g.audio.loop('wind', this.gliding || this.flying && hs > 15 || hs > 14 ? Math.min(0.5, hs / 40) : 0);
  }
  matOf(b) { const d = S.BLOCKS[b]; return d ? d.snd : 'stone'; }
  touching(id) {
    const w = this.game.world, hw = this.w / 2 + 0.06;
    for (let y = Math.floor(this.y); y <= Math.floor(this.y + this.h); y++)
      for (const [ox, oz] of [[-hw, 0], [hw, 0], [0, -hw], [0, hw], [0, 0]]) if (w.getBlock(Math.floor(this.x + ox), y, Math.floor(this.z + oz)) === id) return true;
    return w.getBlock(Math.floor(this.x), Math.floor(this.y - 0.05), Math.floor(this.z)) === id;
  }
  envDamage(dt, perSec, cause) {
    this.dmgTick += dt;
    if (this.dmgTick >= 0.5) { this.dmgTick = 0; this.damage(Math.max(1, Math.round(perSec * 0.5)), cause, null, null, true); }
  }
  damage(n, cause, fx, fz, env) {
    const g = this.game;
    if (this.dead || g.mode === 'creative' || n <= 0) return;
    if (g.dev && g.devOpts.god) return;
    if (this.invul > 0 && !env) return;
    this.hp -= n; this.hurtT = 0.6; this.regenT = 0;
    if (!env) this.invul = 0.5;
    g.audio.play('hurt', null, 0.8);
    g.shake = Math.min(1, g.shake + 0.4);
    if (fx !== undefined && fx !== null) { const dx = this.x - fx, dz = this.z - fz, l = Math.hypot(dx, dz) || 1; this.vx += dx / l * 7; this.vz += dz / l * 7; this.vy = Math.max(this.vy, 5); }
    if (this.hp <= 0) { this.hp = 0; this.dead = true; this.hook = null; g.onDeath(cause); }
  }
}
