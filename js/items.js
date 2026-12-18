/* VOXARIA – Gegenstände: Rezepte, Abbau, Beute, Kreativ-Palette */
'use strict';
const ITEMS = S.ITEMS;
const I = Object.create(null);
for (const it of ITEMS) if (it) I[it.key] = it.id;

const GROUPS = {
  planks: [B.oak_planks, B.spruce_planks, B.birch_planks, B.cherry_planks],
  log: [B.oak_log, B.spruce_log, B.birch_log, B.cherry_log],
  ore_iron: [B.iron_ore],
};
const GROUP_NAMES = { planks: 'Bretter (beliebig)', log: 'Stamm (beliebig)' };

function itemName(id) { const it = ITEMS[id]; return it ? it.name : '?'; }
function maxStack(id) { const it = ITEMS[id]; return it ? it.stack : 64; }
function isBlockItem(id) { return id > 0 && id < 256; }

// ---------- Rezepte ----------
const RECIPES = [];
function R(out, n, inp, st) { RECIPES.push({ out, n, in: inp, st: st || null }); }
// Hand
[[B.oak_log, B.oak_planks], [B.spruce_log, B.spruce_planks], [B.birch_log, B.birch_planks], [B.cherry_log, B.cherry_planks]].forEach(([l, p]) => R(p, 4, [[l, 1]]));
R(I.stick, 4, [['planks', 2]]);
R(B.workbench, 1, [['planks', 4]]);
R(B.torch, 4, [[I.coal, 1], [I.stick, 1]]);
R(B.wool_white, 1, [[I.fluff, 4]]);
R(B.hay, 1, [[I.fiber, 6]]);
R(I.fiber, 2, [[B.tall_grass, 1]]);
// Werkbank: Werkzeuge
const TOOLMAT = [['wood', 'planks'], ['stone', B.cobble], ['iron', I.iron_ingot], ['crystal', I.azurite]];
for (const [m, mat] of TOOLMAT) {
  R(I[m + '_pick'], 1, [[mat, 3], [I.stick, 2]], 'werkbank');
  R(I[m + '_axe'], 1, [[mat, 3], [I.stick, 2]], 'werkbank');
  R(I[m + '_shovel'], 1, [[mat, 1], [I.stick, 2]], 'werkbank');
  R(I[m + '_sword'], 1, [[mat, 2], [I.stick, 1]], 'werkbank');
}
R(B.furnace, 1, [[B.cobble, 8]], 'werkbank');
R(B.chest, 1, [['planks', 8]], 'werkbank');
R(B.stone_bricks, 4, [[B.stone, 4]], 'werkbank');
R(B.stone_slab, 6, [[B.stone_bricks, 3]], 'werkbank');
R(B.plank_slab, 6, [['planks', 3]], 'werkbank');
R(B.sandstone, 1, [[B.sand, 4]], 'werkbank');
R(B.bookshelf, 1, [['planks', 6], [I.fiber, 3]], 'werkbank');
R(B.pumpkin_lamp, 1, [[B.hay, 1], [B.torch, 1]], 'werkbank');
R(B.lamp, 2, [[B.glass, 1], [I.crystal_shard, 2]], 'werkbank');
R(B.chiseled, 4, [[B.stone_bricks, 4], [I.crystal_shard, 1]], 'werkbank');
R(B.mossy_cobble, 1, [[B.cobble, 1], [I.fiber, 1]], 'werkbank');
R(B.packed_ice, 1, [[B.ice, 4]], 'werkbank');
R(B.cloud, 2, [[I.fluff, 2], [I.feather, 1]], 'werkbank');
R(B.gold_block, 1, [[I.gold_ingot, 9]], 'werkbank');
R(B.iron_block, 1, [[I.iron_ingot, 9]], 'werkbank');
R(B.azure_block, 1, [[I.azurite, 9]], 'werkbank');
R(I.gold_ingot, 9, [[B.gold_block, 1]], 'werkbank');
R(I.iron_ingot, 9, [[B.iron_block, 1]], 'werkbank');
const NEONSRC = [['neon_pink', B.flower_red], ['neon_cyan', B.flower_blue], ['neon_lime', I.fiber], ['neon_orange', B.flower_yellow], ['neon_violet', B.flower_purple], ['neon_white', I.fluff]];
for (const [k, src] of NEONSRC) R(B[k], 2, [[B.glass, 1], [I.crystal_shard, 1], [src, 1]], 'werkbank');
const COLSRC = { white: I.fluff, lightgray: B.snow, black: I.coal, red: B.flower_red, orange: I.glowberry, yellow: B.flower_yellow, lime: I.fiber, green: B.oak_leaves, cyan: B.moss, blue: B.flower_blue, purple: B.flower_purple, pink: B.cherry_leaves };
for (const c in COLSRC) R(B['color_' + c], 4, [[B.stone, 4], [COLSRC[c], 1]], 'werkbank');
R(B.bomb, 2, [[B.sand, 4], [I.coal, 2], [I.crystal_shard, 1]], 'werkbank');
R(B.trampoline, 1, [[I.fluff, 3], [I.iron_ingot, 2]], 'werkbank');
R(B.boost, 1, [[I.iron_ingot, 2], [I.azurite, 1], [I.crystal_shard, 2]], 'werkbank');
R(B.galaxy, 4, [[B.obsidian, 4], [I.shadow, 1]], 'werkbank');
R(B.portal_stone, 2, [[B.obsidian, 4], [I.shadow, 2], [I.azurite, 1]], 'werkbank');
R(I.grapple, 1, [[I.iron_ingot, 3], [I.fiber, 4]], 'werkbank');
R(I.jetpack, 1, [[I.iron_ingot, 4], [I.azurite, 2], [I.coal, 4]], 'werkbank');
R(I.glider, 1, [[I.feather, 6], [I.stick, 3], [I.fluff, 2]], 'werkbank');
R(I.drill, 1, [[I.crystal_pick, 1], [I.iron_ingot, 3], [I.azurite, 2]], 'werkbank');
R(I.blaster, 1, [[I.iron_ingot, 4], [I.azurite, 3], [I.crystal_shard, 3], [I.shadow, 1]], 'werkbank');
R(I.wand, 1, [[I.gold_ingot, 1], [I.stick, 2], [I.crystal_shard, 2]], 'werkbank');
// Schmelzofen
R(I.iron_ingot, 2, [[B.iron_ore, 2], [I.coal, 1]], 'ofen');
R(I.gold_ingot, 2, [[B.gold_ore, 2], [I.coal, 1]], 'ofen');
R(B.glass, 4, [[B.sand, 4], [I.coal, 1]], 'ofen');
R(B.bricks, 4, [[B.clay, 4], [I.coal, 1]], 'ofen');
R(B.stone, 4, [[B.cobble, 4], [I.coal, 1]], 'ofen');
R(I.coal, 1, [['log', 1]], 'ofen');

const STATION_NAMES = { werkbank: 'Werkbank', ofen: 'Schmelzofen' };

// ---------- Inventar ----------
class Inventory {
  constructor(n) { this.slots = new Array(n).fill(null); this.onChange = null; }
  changed() { if (this.onChange) this.onChange(); }
  count(id) { let c = 0; for (const s of this.slots) if (s && s.id === id) c += s.n; return c; }
  countIng(ing) {
    if (typeof ing === 'string') { let c = 0; for (const id of GROUPS[ing]) c += this.count(id); return c; }
    return this.count(ing);
  }
  has(id) { return this.count(id) > 0; }
  // gibt Rest zurück, der nicht passte
  add(id, n, d) {
    if (!S.ITEMS[id]) return 0;
    const ms = maxStack(id);
    if (ms > 1) for (const s of this.slots) {
      if (n <= 0) break;
      if (s && s.id === id && s.n < ms) { const k = Math.min(ms - s.n, n); s.n += k; n -= k; }
    }
    for (let i = 0; i < this.slots.length && n > 0; i++) {
      if (!this.slots[i]) { const k = Math.min(ms, n); this.slots[i] = { id, n: k, d: d || 0 }; n -= k; }
    }
    this.changed();
    return n;
  }
  remove(id, n) {
    for (let i = this.slots.length - 1; i >= 0 && n > 0; i--) {
      const s = this.slots[i];
      if (s && s.id === id) { const k = Math.min(s.n, n); s.n -= k; n -= k; if (s.n <= 0) this.slots[i] = null; }
    }
    this.changed();
    return n === 0;
  }
  removeIng(ing, n) {
    if (typeof ing !== 'string') return this.remove(ing, n);
    for (const id of GROUPS[ing]) { const c = Math.min(this.count(id), n); if (c) { this.remove(id, c); n -= c; } if (n <= 0) break; }
    return n <= 0;
  }
  canCraft(r) { for (const [ing, n] of r.in) if (this.countIng(ing) < n) return false; return true; }
  craft(r) {
    if (!this.canCraft(r)) return false;
    for (const [ing, n] of r.in) this.removeIng(ing, n);
    const rest = this.add(r.out, r.n);
    return rest;
  }
  toJSON() { return this.slots.map(s => s ? [s.id, s.n, s.d || 0] : 0); }
  load(a) { if (!Array.isArray(a)) return; for (let i = 0; i < this.slots.length; i++) { const v = a[i]; this.slots[i] = v && ITEMS[v[0]] ? { id: v[0], n: v[1], d: v[2] || 0 } : null; } this.changed(); }
}

// ---------- Abbauen ----------
function toolOf(stack) { if (!stack) return null; const it = ITEMS[stack.id]; return it && it.tool ? it : null; }
function canHarvest(bid, stack) {
  const d = S.BLOCKS[bid];
  if (!d || d.hard < 0) return false;
  if (!d.tier) return true;
  const t = toolOf(stack);
  return !!t && t.tool === d.tool && t.tier >= d.tier;
}
function breakTime(bid, stack) {
  const d = S.BLOCKS[bid];
  if (!d) return 1;
  if (d.hard < 0) return Infinity;
  if (d.hard === 0) return 0.05;
  const t = toolOf(stack);
  const right = t && t.tool === d.tool;
  let time = d.hard * (canHarvest(bid, stack) ? 1.5 : 5);
  if (right) time /= t.speed;
  else if (t && t.tool === 'sword' && d.leaves) time /= 3;
  return Math.max(0.05, time);
}
function dropsFor(bid, stack, rnd) {
  const d = S.BLOCKS[bid];
  if (!d || !canHarvest(bid, stack)) return [];
  if (d.leaves) {
    const out = [];
    if (bid === B.oak_leaves && rnd() < 0.08) out.push([I.apple, 1]);
    if (rnd() < 0.06) out.push([I.stick, 1]);
    if (bid === B.cherry_leaves && rnd() < 0.05) out.push([I.glowberry, 1]);
    return out;
  }
  if (d.drop === 'grass') return rnd() < 0.35 ? [[I.fiber, 1]] : [];
  if (bid === B.glow_shroom) return rnd() < 0.5 ? [[I.glowberry, 1]] : [[B.glow_shroom, 1]];
  if (d.key.startsWith('cluster')) return [[I.crystal_shard, 1 + (rnd() < 0.5 ? 1 : 0)]];
  if (d.key.startsWith('crystal_')) return [[bid, 1], [I.crystal_shard, rnd() < 0.5 ? 1 : 0]].filter(e => e[1]);
  if (bid === B.coal_ore) return [[I.coal, 1 + (rnd() < 0.25 ? 1 : 0)]];
  if (bid === B.azure_ore) return [[I.azurite, 1 + (rnd() < 0.3 ? 1 : 0)]];
  if (d.drop !== undefined) return [[d.drop, 1]];
  return [[bid, 1]];
}

// ---------- Kreativ-Palette ----------
const PALETTE_CATS = [
  ['natur', 'Natur'], ['bau', 'Bauen'], ['licht', 'Licht'], ['deko', 'Deko'], ['spezial', 'Spezial'], ['werkzeug', 'Werkzeuge'], ['material', 'Material'],
];
function paletteItems(cat, q, dev) {
  const out = [];
  q = (q || '').trim().toLowerCase();
  for (const it of ITEMS) {
    if (!it || it.hidden) continue;
    if (it.dev && !dev) continue;
    if (it.id === B.water || it.id === B.lava) { if (cat !== 'natur' && !q) continue; }
    if (q) { if (!it.name.toLowerCase().includes(q)) continue; }
    else {
      const c = it.cat === 'essen' ? 'material' : it.cat;
      if (c !== cat) continue;
    }
    out.push(it.id);
  }
  return out;
}

// Name -> Item-ID (für /gib)
function findItem(q) {
  q = q.toLowerCase().replace(/_/g, ' ').trim();
  let best = null;
  for (const it of ITEMS) {
    if (!it || it.hidden) continue;
    const n = it.name.toLowerCase(), k = it.key.replace(/_/g, ' ');
    if (n === q || k === q) return it.id;
    if (!best && (n.startsWith(q) || k.startsWith(q))) best = it.id;
  }
  if (best !== null) return best;
  for (const it of ITEMS) if (it && !it.hidden && it.name.toLowerCase().includes(q)) return it.id;
  return null;
}
