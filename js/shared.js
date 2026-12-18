/* VOXARIA – gemeinsamer Kern (läuft im Hauptthread und in Web Workern).
   Alles hier muss "rein" sein: keine Verweise auf DOM oder globale Variablen,
   weil der Quelltext dieser Funktion per toString() in Worker kopiert wird. */
function VoxShared() {
  'use strict';
  const CW = 16, CH = 160, CA = 256, CV = CA * CH, SEA = 56, NSEC = CH >> 4;

  // ---------- Hashing / Zufall ----------
  function ihash(x, y, z, s) {
    let h = (s | 0) ^ Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(z | 0, 0x1b873593);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    h ^= h >>> 16;
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    return (h ^ (h >>> 12)) >>> 0;
  }
  const hrand = (x, y, z, s) => ihash(x, y, z, s) / 4294967296;
  function rng(seed) {
    let a = seed | 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- Simplex-Rauschen (2D/3D) ----------
  const GRAD3 = new Float32Array([1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1]);
  function makeSimplex(seed) {
    const r = rng(seed);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; const t = p[i]; p[i] = p[j]; p[j] = t; }
    const perm = new Uint8Array(512), pm12 = new Uint8Array(512);
    for (let i = 0; i < 512; i++) { perm[i] = p[i & 255]; pm12[i] = perm[i] % 12; }
    const F2 = 0.5 * (Math.sqrt(3) - 1), G2 = (3 - Math.sqrt(3)) / 6, F3 = 1 / 3, G3 = 1 / 6;
    function n2(xin, yin) {
      let n0 = 0, n1 = 0, n2v = 0;
      const s = (xin + yin) * F2;
      const i = Math.floor(xin + s), j = Math.floor(yin + s);
      const t = (i + j) * G2;
      const x0 = xin - (i - t), y0 = yin - (j - t);
      let i1, j1;
      if (x0 > y0) { i1 = 1; j1 = 0; } else { i1 = 0; j1 = 1; }
      const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2, x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
      const ii = i & 255, jj = j & 255;
      let t0 = 0.5 - x0 * x0 - y0 * y0;
      if (t0 >= 0) { const g = pm12[ii + perm[jj]] * 3; t0 *= t0; n0 = t0 * t0 * (GRAD3[g] * x0 + GRAD3[g + 1] * y0); }
      let t1 = 0.5 - x1 * x1 - y1 * y1;
      if (t1 >= 0) { const g = pm12[ii + i1 + perm[jj + j1]] * 3; t1 *= t1; n1 = t1 * t1 * (GRAD3[g] * x1 + GRAD3[g + 1] * y1); }
      let t2 = 0.5 - x2 * x2 - y2 * y2;
      if (t2 >= 0) { const g = pm12[ii + 1 + perm[jj + 1]] * 3; t2 *= t2; n2v = t2 * t2 * (GRAD3[g] * x2 + GRAD3[g + 1] * y2); }
      return 70 * (n0 + n1 + n2v);
    }
    function n3(xin, yin, zin) {
      let n0 = 0, n1 = 0, n2v = 0, n3v = 0;
      const s = (xin + yin + zin) * F3;
      const i = Math.floor(xin + s), j = Math.floor(yin + s), k = Math.floor(zin + s);
      const t = (i + j + k) * G3;
      const x0 = xin - (i - t), y0 = yin - (j - t), z0 = zin - (k - t);
      let i1, j1, k1, i2, j2, k2;
      if (x0 >= y0) {
        if (y0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 1; k2 = 0; }
        else if (x0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 0; k2 = 1; }
        else { i1 = 0; j1 = 0; k1 = 1; i2 = 1; j2 = 0; k2 = 1; }
      } else {
        if (y0 < z0) { i1 = 0; j1 = 0; k1 = 1; i2 = 0; j2 = 1; k2 = 1; }
        else if (x0 < z0) { i1 = 0; j1 = 1; k1 = 0; i2 = 0; j2 = 1; k2 = 1; }
        else { i1 = 0; j1 = 1; k1 = 0; i2 = 1; j2 = 1; k2 = 0; }
      }
      const x1 = x0 - i1 + G3, y1 = y0 - j1 + G3, z1 = z0 - k1 + G3;
      const x2 = x0 - i2 + 2 * G3, y2 = y0 - j2 + 2 * G3, z2 = z0 - k2 + 2 * G3;
      const x3 = x0 - 1 + 3 * G3, y3 = y0 - 1 + 3 * G3, z3 = z0 - 1 + 3 * G3;
      const ii = i & 255, jj = j & 255, kk = k & 255;
      let t0 = 0.6 - x0 * x0 - y0 * y0 - z0 * z0;
      if (t0 >= 0) { const g = pm12[ii + perm[jj + perm[kk]]] * 3; t0 *= t0; n0 = t0 * t0 * (GRAD3[g] * x0 + GRAD3[g + 1] * y0 + GRAD3[g + 2] * z0); }
      let t1 = 0.6 - x1 * x1 - y1 * y1 - z1 * z1;
      if (t1 >= 0) { const g = pm12[ii + i1 + perm[jj + j1 + perm[kk + k1]]] * 3; t1 *= t1; n1 = t1 * t1 * (GRAD3[g] * x1 + GRAD3[g + 1] * y1 + GRAD3[g + 2] * z1); }
      let t2 = 0.6 - x2 * x2 - y2 * y2 - z2 * z2;
      if (t2 >= 0) { const g = pm12[ii + i2 + perm[jj + j2 + perm[kk + k2]]] * 3; t2 *= t2; n2v = t2 * t2 * (GRAD3[g] * x2 + GRAD3[g + 1] * y2 + GRAD3[g + 2] * z2); }
      let t3 = 0.6 - x3 * x3 - y3 * y3 - z3 * z3;
      if (t3 >= 0) { const g = pm12[ii + 1 + perm[jj + 1 + perm[kk + 1]]] * 3; t3 *= t3; n3v = t3 * t3 * (GRAD3[g] * x3 + GRAD3[g + 1] * y3 + GRAD3[g + 2] * z3); }
      return 32 * (n0 + n1 + n2v + n3v);
    }
    return { n2, n3 };
  }

  // ---------- Block-Register ----------
  // Formen
  const SH_CUBE = 0, SH_CROSS = 1, SH_TORCH = 2, SH_SLAB = 3, SH_LIQUID = 4;
  // Render-Durchgang: 0 = fest, 1 = Ausschnitt (Alpha-Test), 2 = durchscheinend
  // Vertex-Flags
  const FL_LEAF = 1, FL_PLANT = 2, FL_WATER = 4, FL_LAVA = 8, FL_EMIS = 16, FL_GALAXY = 32, FL_FLOW = 64, FL_FIRE = 128;

  const TEX = Object.create(null), TEXNAMES = [];
  function tx(name) { if (!(name in TEX)) { TEX[name] = TEXNAMES.length; TEXNAMES.push(name); } return TEX[name]; }

  const BLOCKS = new Array(256).fill(null);
  const B = Object.create(null);
  const SOLID = new Uint8Array(256), OPQ = new Uint8Array(256), CULL = new Uint8Array(256), AOC = new Uint8Array(256);
  const SHAPE = new Uint8Array(256), PASS = new Uint8Array(256), LIQ = new Uint8Array(256), SKYDOWN = new Uint8Array(256);
  const DECAY = new Uint8Array(256), EMIT = new Uint16Array(256), FLAGS = new Uint8Array(256), CULLSAME = new Uint8Array(256);
  const FTEX = new Uint8Array(256 * 6), REPL = new Uint8Array(256), PLANT = new Uint8Array(256);

  function def(id, key, name, o) {
    const d = Object.assign({
      id, key, name, solid: true, opaque: true, pass: 0, shape: SH_CUBE, light: null, decay: 1, hard: 1,
      tool: null, tier: 0, snd: 'stone', emissive: false, wave: 0, replace: false, cullSame: false,
      cat: 'bau', hidden: false, liquid: 0, aoc: undefined, skydown: undefined, drop: undefined
    }, o);
    let t = d.tex || key;
    if (typeof t === 'string') t = { all: t };
    const all = t.all, side = t.side || all || t.top, top = t.top || all || side, bottom = t.bottom || top;
    const faces = [t.east || side, t.west || side, top, bottom, t.south || side, t.north || side];
    for (let f = 0; f < 6; f++) FTEX[id * 6 + f] = tx(faces[f]);
    d.texFaces = faces;
    d.icon = d.iconTex || (d.shape === SH_CUBE || d.shape === SH_SLAB || d.shape === SH_LIQUID ? null : faces[0]);
    const fullCube = d.shape === SH_CUBE;
    SOLID[id] = d.solid ? 1 : 0;
    OPQ[id] = d.opaque && fullCube ? 1 : 0;
    CULL[id] = d.opaque && fullCube && d.pass === 0 ? 1 : 0;
    AOC[id] = d.aoc !== undefined ? (d.aoc ? 1 : 0) : (d.opaque && fullCube ? 1 : 0);
    SHAPE[id] = d.shape; PASS[id] = d.pass; LIQ[id] = d.liquid;
    SKYDOWN[id] = d.skydown !== undefined ? (d.skydown ? 1 : 0) : ((d.shape === SH_CROSS || d.shape === SH_TORCH) ? 1 : 0);
    DECAY[id] = d.decay;
    if (d.light) EMIT[id] = (d.light[0] << 4) | (d.light[1] << 8) | (d.light[2] << 12);
    let fl = 0;
    if (d.wave === 1) fl |= FL_LEAF;
    if (d.wave === 2) fl |= FL_PLANT;
    if (d.liquid === 1) fl |= FL_WATER;
    if (d.liquid === 2) fl |= FL_LAVA;
    if (d.emissive) fl |= FL_EMIS;
    if (d.galaxy) fl |= FL_GALAXY;
    if (d.fire) fl |= FL_FIRE;
    FLAGS[id] = fl;
    CULLSAME[id] = d.cullSame ? 1 : 0;
    REPL[id] = d.replace ? 1 : 0;
    PLANT[id] = d.plant ? 1 : 0;
    BLOCKS[id] = d; B[key] = id;
    return d;
  }
  // Luft
  def(0, 'air', 'Luft', { solid: false, opaque: false, tex: 'stone', hidden: true, replace: true, skydown: true, aoc: false });
  SKYDOWN[0] = 1; DECAY[0] = 1;

  const NAT = 'natur', BAU = 'bau', LICHT = 'licht', SPEZ = 'spezial', DEKO = 'deko';
  def(1, 'bedrock', 'Urgestein', { hard: -1, cat: NAT });
  def(2, 'stone', 'Stein', { hard: 1.5, tool: 'pick', tier: 1, drop: 25, cat: NAT });
  def(3, 'deepstone', 'Tiefenstein', { hard: 2.2, tool: 'pick', tier: 1, cat: NAT });
  def(4, 'dirt', 'Erde', { hard: 0.5, tool: 'shovel', snd: 'dirt', cat: NAT });
  def(5, 'grass', 'Gras', { tex: { top: 'grass_top', side: 'grass_side', bottom: 'dirt' }, hard: 0.6, tool: 'shovel', snd: 'grass', drop: 4, cat: NAT });
  def(6, 'sand', 'Sand', { hard: 0.5, tool: 'shovel', snd: 'sand', fall: true, cat: NAT });
  def(7, 'gravel', 'Kies', { hard: 0.6, tool: 'shovel', snd: 'gravel', fall: true, cat: NAT });
  def(8, 'snow_grass', 'Schneegras', { tex: { top: 'snow', side: 'snow_side', bottom: 'dirt' }, hard: 0.6, tool: 'shovel', snd: 'snow', drop: 4, cat: NAT });
  def(9, 'snow', 'Schnee', { hard: 0.3, tool: 'shovel', snd: 'snow', cat: NAT });
  def(10, 'ice', 'Eis', { opaque: false, pass: 2, cullSame: true, hard: 0.5, tool: 'pick', snd: 'glass', slip: true, cat: NAT, aoc: true });
  def(11, 'water', 'Wasser', { solid: false, opaque: false, pass: 2, shape: SH_LIQUID, liquid: 1, hard: -2, replace: true, cat: NAT, snd: 'water', tex: 'water', iconTex: 'water' });
  def(12, 'lava', 'Lava', { solid: false, opaque: false, pass: 0, shape: SH_LIQUID, liquid: 2, light: [15, 9, 3], emissive: true, decay: 15, hard: -2, replace: true, damage: 4, cat: NAT, tex: 'lava', iconTex: 'lava' });
  def(13, 'oak_log', 'Eichenstamm', { tex: { top: 'oak_log_top', side: 'oak_log' }, hard: 1.8, tool: 'axe', snd: 'wood', cat: NAT });
  def(14, 'oak_leaves', 'Eichenlaub', { opaque: false, pass: 1, cullSame: true, hard: 0.25, snd: 'leaves', wave: 1, aoc: true, cat: NAT, leaves: true });
  def(15, 'spruce_log', 'Tannenstamm', { tex: { top: 'spruce_log_top', side: 'spruce_log' }, hard: 1.8, tool: 'axe', snd: 'wood', cat: NAT });
  def(16, 'spruce_leaves', 'Tannennadeln', { opaque: false, pass: 1, cullSame: true, hard: 0.25, snd: 'leaves', wave: 1, aoc: true, cat: NAT, leaves: true });
  def(17, 'birch_log', 'Birkenstamm', { tex: { top: 'birch_log_top', side: 'birch_log' }, hard: 1.8, tool: 'axe', snd: 'wood', cat: NAT });
  def(18, 'birch_leaves', 'Birkenlaub', { opaque: false, pass: 1, cullSame: true, hard: 0.25, snd: 'leaves', wave: 1, aoc: true, cat: NAT, leaves: true });
  def(19, 'cherry_log', 'Kirschstamm', { tex: { top: 'cherry_log_top', side: 'cherry_log' }, hard: 1.8, tool: 'axe', snd: 'wood', cat: NAT });
  def(20, 'cherry_leaves', 'Kirschblüten', { opaque: false, pass: 1, cullSame: true, hard: 0.25, snd: 'leaves', wave: 1, aoc: true, cat: NAT, leaves: true });
  def(21, 'oak_planks', 'Eichenbretter', { hard: 1.2, tool: 'axe', snd: 'wood', cat: BAU });
  def(22, 'spruce_planks', 'Tannenbretter', { hard: 1.2, tool: 'axe', snd: 'wood', cat: BAU });
  def(23, 'birch_planks', 'Birkenbretter', { hard: 1.2, tool: 'axe', snd: 'wood', cat: BAU });
  def(24, 'cherry_planks', 'Kirschbretter', { hard: 1.2, tool: 'axe', snd: 'wood', cat: BAU });
  def(25, 'cobble', 'Bruchstein', { hard: 1.6, tool: 'pick', tier: 1, cat: BAU });
  def(26, 'stone_bricks', 'Steinziegel', { hard: 1.6, tool: 'pick', tier: 1, cat: BAU });
  def(27, 'bricks', 'Ziegel', { hard: 1.6, tool: 'pick', tier: 1, cat: BAU });
  def(28, 'glass', 'Glas', { opaque: false, pass: 1, cullSame: true, hard: 0.3, snd: 'glass', skydown: true, cat: BAU });
  def(29, 'sandstone', 'Sandstein', { tex: { top: 'sandstone_top', side: 'sandstone', bottom: 'sandstone_top' }, hard: 0.9, tool: 'pick', tier: 1, cat: BAU });
  def(30, 'cactus', 'Kaktus', { tex: { top: 'cactus_top', side: 'cactus', bottom: 'cactus_top' }, hard: 0.4, snd: 'leaves', damage: 1, cat: NAT });
  def(31, 'coal_ore', 'Kohleerz', { hard: 1.8, tool: 'pick', tier: 1, drop: 257, xp: 1, cat: NAT });
  def(32, 'iron_ore', 'Eisenerz', { hard: 2.2, tool: 'pick', tier: 2, cat: NAT });
  def(33, 'gold_ore', 'Golderz', { hard: 2.5, tool: 'pick', tier: 3, cat: NAT });
  def(34, 'azure_ore', 'Azuriterz', { hard: 2.8, tool: 'pick', tier: 3, drop: 260, light: [0, 3, 6], cat: NAT });
  def(35, 'crystal_cyan', 'Leuchtkristall Türkis', { hard: 1.0, tool: 'pick', snd: 'crystal', light: [2, 12, 15], emissive: true, cat: LICHT });
  def(36, 'crystal_magenta', 'Leuchtkristall Magenta', { hard: 1.0, tool: 'pick', snd: 'crystal', light: [13, 3, 15], emissive: true, cat: LICHT });
  def(37, 'crystal_amber', 'Leuchtkristall Bernstein', { hard: 1.0, tool: 'pick', snd: 'crystal', light: [15, 10, 3], emissive: true, cat: LICHT });
  def(38, 'cluster_cyan', 'Kristallspross Türkis', { shape: SH_CROSS, solid: false, opaque: false, pass: 1, hard: 0.3, snd: 'crystal', light: [2, 10, 13], emissive: true, plant: true, cat: LICHT });
  def(39, 'cluster_magenta', 'Kristallspross Magenta', { shape: SH_CROSS, solid: false, opaque: false, pass: 1, hard: 0.3, snd: 'crystal', light: [11, 3, 13], emissive: true, plant: true, cat: LICHT });
  def(40, 'cluster_amber', 'Kristallspross Bernstein', { shape: SH_CROSS, solid: false, opaque: false, pass: 1, hard: 0.3, snd: 'crystal', light: [13, 9, 2], emissive: true, plant: true, cat: LICHT });
  def(41, 'torch', 'Fackel', { shape: SH_TORCH, solid: false, opaque: false, pass: 1, hard: 0, snd: 'wood', light: [15, 12, 7], emissive: true, fire: true, plant: true, cat: LICHT });
  def(42, 'flower_red', 'Feuermohn', { shape: SH_CROSS, solid: false, opaque: false, pass: 1, hard: 0, snd: 'grass', wave: 2, plant: true, cat: DEKO });
  def(43, 'flower_yellow', 'Sonnentaler', { shape: SH_CROSS, solid: false, opaque: false, pass: 1, hard: 0, snd: 'grass', wave: 2, plant: true, cat: DEKO });
  def(44, 'flower_blue', 'Eisglöckchen', { shape: SH_CROSS, solid: false, opaque: false, pass: 1, hard: 0, snd: 'grass', wave: 2, plant: true, cat: DEKO });
  def(45, 'flower_purple', 'Abendviole', { shape: SH_CROSS, solid: false, opaque: false, pass: 1, hard: 0, snd: 'grass', wave: 2, plant: true, cat: DEKO });
  def(46, 'tall_grass', 'Hohes Gras', { shape: SH_CROSS, solid: false, opaque: false, pass: 1, hard: 0, snd: 'grass', wave: 2, replace: true, plant: true, drop: 'grass', cat: DEKO });
  def(47, 'fern', 'Farn', { shape: SH_CROSS, solid: false, opaque: false, pass: 1, hard: 0, snd: 'grass', wave: 2, replace: true, plant: true, drop: 'grass', cat: DEKO });
  def(48, 'dead_bush', 'Dürrbusch', { shape: SH_CROSS, solid: false, opaque: false, pass: 1, hard: 0, snd: 'grass', wave: 2, replace: true, plant: true, drop: 256, cat: DEKO });
  def(49, 'mushroom_stem', 'Pilzstiel', { tex: { side: 'mushroom_stem', top: 'mushroom_stem_top' }, hard: 0.6, tool: 'axe', snd: 'wool', cat: NAT });
  def(50, 'glowcap', 'Leuchtpilzhut', { hard: 0.6, tool: 'axe', snd: 'wool', light: [5, 11, 14], emissive: true, cat: LICHT });
  def(51, 'glow_shroom', 'Glimmpilz', { shape: SH_CROSS, solid: false, opaque: false, pass: 1, hard: 0, snd: 'grass', light: [3, 9, 12], emissive: true, plant: true, cat: LICHT });
  def(52, 'moss', 'Leuchtmoos', { tex: { top: 'moss_top', side: 'moss_side', bottom: 'dirt' }, hard: 0.6, tool: 'shovel', snd: 'grass', drop: 4, cat: NAT });
  def(53, 'basalt', 'Basalt', { tex: { top: 'basalt_top', side: 'basalt' }, hard: 1.6, tool: 'pick', tier: 1, cat: NAT });
  def(54, 'ash', 'Asche', { hard: 0.5, tool: 'shovel', snd: 'sand', cat: NAT });
  def(55, 'magma', 'Magmagestein', { hard: 1.2, tool: 'pick', tier: 1, light: [12, 5, 1], emissive: true, damage: 1, cat: NAT });
  def(56, 'obsidian', 'Vulkanglas', { hard: 9, tool: 'pick', tier: 4, snd: 'glass', cat: BAU });
  def(57, 'workbench', 'Werkbank', { tex: { top: 'workbench_top', side: 'workbench_side', bottom: 'oak_planks' }, hard: 1.5, tool: 'axe', snd: 'wood', cat: SPEZ, station: 'werkbank' });
  def(58, 'furnace', 'Schmelzofen', { tex: { top: 'furnace_top', side: 'furnace_side', bottom: 'furnace_top' }, hard: 2.0, tool: 'pick', tier: 1, light: [9, 5, 2], cat: SPEZ, station: 'ofen' });
  def(59, 'bomb', 'Sprengkristall', { tex: { top: 'bomb_top', side: 'bomb_side', bottom: 'bomb_top' }, hard: 0.2, snd: 'metal', cat: SPEZ, bomb: true });
  def(60, 'lamp', 'Kristalllampe', { hard: 0.5, snd: 'glass', light: [15, 15, 13], emissive: true, cat: LICHT });
  const NEON = [['neon_pink', 'Neon Pink', [15, 4, 12]], ['neon_cyan', 'Neon Cyan', [3, 14, 15]], ['neon_lime', 'Neon Limette', [8, 15, 3]], ['neon_orange', 'Neon Orange', [15, 9, 2]], ['neon_violet', 'Neon Violett', [9, 4, 15]], ['neon_white', 'Neon Weiß', [14, 14, 15]]];
  NEON.forEach((n, i) => def(61 + i, n[0], n[1], { hard: 0.4, snd: 'glass', light: n[2], emissive: true, cat: LICHT }));
  const COLORS = [['white', 'Weiß'], ['lightgray', 'Hellgrau'], ['black', 'Schwarz'], ['red', 'Rot'], ['orange', 'Orange'], ['yellow', 'Gelb'], ['lime', 'Limette'], ['green', 'Grün'], ['cyan', 'Türkis'], ['blue', 'Blau'], ['purple', 'Violett'], ['pink', 'Pink']];
  COLORS.forEach((c, i) => def(67 + i, 'color_' + c[0], 'Farbstein ' + c[1], { hard: 0.8, tool: 'pick', snd: 'stone', cat: BAU }));
  def(79, 'trampoline', 'Sprungpolster', { tex: { top: 'trampoline_top', side: 'trampoline_side', bottom: 'iron_block' }, hard: 0.6, snd: 'wool', bounce: true, cat: SPEZ });
  def(80, 'boost', 'Turboplatte', { tex: { top: 'boost_top', side: 'boost_side', bottom: 'iron_block' }, hard: 0.8, snd: 'metal', boost: true, light: [4, 8, 15], cat: SPEZ });
  def(81, 'cloud', 'Wolkenblock', { opaque: false, pass: 2, cullSame: true, hard: 0.2, snd: 'wool', cat: NAT, soft: true, aoc: false });
  def(82, 'skystone', 'Himmelsstein', { hard: 1.4, tool: 'pick', tier: 1, cat: NAT });
  def(83, 'gold_block', 'Goldblock', { hard: 2.5, tool: 'pick', tier: 2, snd: 'metal', cat: BAU });
  def(84, 'iron_block', 'Eisenblock', { hard: 2.5, tool: 'pick', tier: 2, snd: 'metal', cat: BAU });
  def(85, 'azure_block', 'Azuritblock', { hard: 2.5, tool: 'pick', tier: 2, snd: 'crystal', light: [3, 8, 15], emissive: true, cat: LICHT });
  def(86, 'galaxy', 'Sternenblock', { hard: 1.0, snd: 'crystal', galaxy: true, light: [6, 4, 10], cat: SPEZ });
  def(87, 'petal_grass', 'Blütengras', { tex: { top: 'petal_grass_top', side: 'grass_side', bottom: 'dirt' }, hard: 0.6, tool: 'shovel', snd: 'grass', drop: 4, cat: NAT });
  def(88, 'stone_slab', 'Steinstufe', { shape: SH_SLAB, opaque: false, tex: 'stone_bricks', hard: 1.2, tool: 'pick', tier: 1, cat: BAU, aoc: false });
  def(89, 'plank_slab', 'Holzstufe', { shape: SH_SLAB, opaque: false, tex: 'oak_planks', hard: 1.0, tool: 'axe', snd: 'wood', cat: BAU, aoc: false });
  def(90, 'bookshelf', 'Bücherregal', { tex: { top: 'oak_planks', side: 'bookshelf' }, hard: 1.2, tool: 'axe', snd: 'wood', cat: DEKO });
  def(91, 'pumpkin_lamp', 'Kürbislaterne', { tex: { top: 'pumpkin_top', side: 'pumpkin_face', bottom: 'pumpkin_top' }, hard: 0.8, tool: 'axe', snd: 'wood', light: [15, 11, 4], cat: LICHT });
  def(92, 'mossy_cobble', 'Moosbruchstein', { hard: 1.6, tool: 'pick', tier: 1, cat: BAU });
  def(93, 'chiseled', 'Runenstein', { hard: 1.6, tool: 'pick', tier: 1, light: [3, 8, 12], cat: DEKO });
  def(94, 'packed_ice', 'Packeis', { hard: 0.6, tool: 'pick', snd: 'glass', slip: true, cat: NAT });
  def(95, 'clay', 'Ton', { hard: 0.6, tool: 'shovel', snd: 'dirt', cat: NAT });
  def(96, 'chest', 'Schatztruhe', { tex: { top: 'chest_top', side: 'chest_side', bottom: 'chest_top' }, hard: 1.2, tool: 'axe', snd: 'wood', cat: SPEZ, chest: true });
  def(97, 'hay', 'Strohballen', { tex: { top: 'hay_top', side: 'hay_side' }, hard: 0.5, snd: 'grass', cat: DEKO, soft: true });
  def(98, 'wool_white', 'Flauschblock', { hard: 0.5, snd: 'wool', cat: DEKO, soft: true });
  def(99, 'portal_stone', 'Sprungtor', { hard: 1.5, tool: 'pick', snd: 'crystal', galaxy: true, light: [10, 6, 15], cat: SPEZ, teleport: true });

  // Flüssigkeits-Fließstufen (versteckt): Wasser 100..106, Lava 107..110
  for (let l = 1; l <= 7; l++) def(99 + l, 'water_' + l, 'Wasser', { solid: false, opaque: false, pass: 2, shape: SH_LIQUID, liquid: 1, level: l, hard: -2, replace: true, hidden: true, tex: 'water', snd: 'water', iconTex: 'water' });
  for (let l = 1; l <= 3; l++) def(106 + l, 'lava_' + l, 'Lava', { solid: false, opaque: false, pass: 0, shape: SH_LIQUID, liquid: 2, level: l * 2, light: [15 - l, 8 - l, 3], emissive: true, decay: 15, hard: -2, replace: true, damage: 4, hidden: true, tex: 'lava', iconTex: 'lava' });

  // Liquid-Level-Tabelle (0 = Quelle) für Mesher/Logik
  const LLEVEL = new Uint8Array(256);
  for (let i = 0; i < 256; i++) if (BLOCKS[i] && BLOCKS[i].level) LLEVEL[i] = BLOCKS[i].level;

  // Zusätzliche Texturen, die nicht direkt an Blöcken hängen
  for (let i = 0; i < 8; i++) tx('crack_' + i);
  tx('flow_water'); tx('rope');

  // ---------- Items ----------
  // IDs < 256 sind Block-Items, IDs >= 256 reine Gegenstände.
  const ITEMS = [];
  function item(id, key, name, o) { const d = Object.assign({ id, key, name, stack: 64 }, o); ITEMS[id] = d; return d; }
  for (let i = 0; i < 256; i++) { const b = BLOCKS[i]; if (b && i > 0) ITEMS[i] = { id: i, key: b.key, name: b.name, block: i, stack: 64, cat: b.cat, hidden: b.hidden }; }
  item(256, 'stick', 'Stock', { cat: 'material' });
  item(257, 'coal', 'Kohle', { cat: 'material' });
  item(258, 'iron_ingot', 'Eisenbarren', { cat: 'material' });
  item(259, 'gold_ingot', 'Goldbarren', { cat: 'material' });
  item(260, 'azurite', 'Azurit', { cat: 'material' });
  item(261, 'fiber', 'Pflanzenfaser', { cat: 'material' });
  item(262, 'fluff', 'Flausch', { cat: 'material' });
  item(263, 'shadow', 'Schattenessenz', { cat: 'material' });
  item(264, 'apple', 'Apfel', { cat: 'essen', food: 4 });
  item(265, 'glowberry', 'Leuchtbeere', { cat: 'essen', food: 2, glow: true });
  item(266, 'crystal_shard', 'Kristallsplitter', { cat: 'material' });
  item(267, 'feather', 'Himmelsfeder', { cat: 'material' });
  const TIERS = [['wood', 'Holz', 1, 2, 60], ['stone', 'Stein', 2, 4, 132], ['iron', 'Eisen', 3, 6.5, 250], ['crystal', 'Kristall', 4, 10, 1600]];
  const TOOLS = [['pick', 'spitzhacke', 'Spitzhacke'], ['axe', 'axt', 'Axt'], ['shovel', 'schaufel', 'Schaufel'], ['sword', 'schwert', 'Schwert']];
  TIERS.forEach((t, ti) => TOOLS.forEach((tl, k) => {
    const dmg = tl[0] === 'sword' ? 4 + ti * 1.5 : tl[0] === 'axe' ? 3 + ti : 2 + ti * 0.5;
    item(270 + ti * 4 + k, t[0] + '_' + tl[0], t[1] + tl[1], {
      cat: 'werkzeug', stack: 1, tool: tl[0], tier: t[2], speed: t[3], dur: t[4], dmg, mat: t[0]
    });
  }));
  item(290, 'grapple', 'Enterhaken', { cat: 'werkzeug', stack: 1, use: 'grapple' });
  item(291, 'jetpack', 'Raketenrucksack', { cat: 'werkzeug', stack: 1, use: 'jetpack' });
  item(292, 'drill', 'Turbobohrer', { cat: 'werkzeug', stack: 1, tool: 'pick', tier: 4, speed: 14, dur: 3000, dmg: 5, drill: true, mat: 'drill' });
  item(293, 'blaster', 'Plasmawerfer', { cat: 'werkzeug', stack: 1, use: 'blaster' });
  item(294, 'glider', 'Gleitschirm', { cat: 'werkzeug', stack: 1, use: 'glider' });
  item(295, 'wand', 'Baustab', { cat: 'werkzeug', stack: 1, use: 'wand' });
  // nur mit Entwicklercode
  item(296, 'thunder_staff', 'Blitzstab', { cat: 'werkzeug', stack: 1, use: 'thunder', dev: true });
  item(297, 'shaper', 'Weltenformer', { cat: 'werkzeug', stack: 1, use: 'shaper', dev: true });
  item(298, 'crater_staff', 'Kraterstab', { cat: 'werkzeug', stack: 1, use: 'crater', dev: true });

  return {
    CW, CH, CA, CV, SEA, NSEC, ihash, hrand, rng, makeSimplex,
    SH_CUBE, SH_CROSS, SH_TORCH, SH_SLAB, SH_LIQUID,
    FL_LEAF, FL_PLANT, FL_WATER, FL_LAVA, FL_EMIS, FL_GALAXY, FL_FLOW, FL_FIRE,
    TEX, TEXNAMES, tx, BLOCKS, B, SOLID, OPQ, CULL, AOC, SHAPE, PASS, LIQ, SKYDOWN, DECAY, EMIT, FLAGS, CULLSAME,
    FTEX, REPL, PLANT, LLEVEL, ITEMS, NEON, COLORS
  };
}
if (typeof module !== 'undefined') module.exports = { VoxShared };
