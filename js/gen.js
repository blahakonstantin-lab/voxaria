/* VOXARIA – Weltgenerator (rein, läuft auch im Worker) */
function VoxGen(S) {
  'use strict';
  const { CH, CA, CV, SEA, B, makeSimplex, ihash, rng, REPL, LIQ, BLOCKS } = S;
  const BI = { OCEAN: 0, BEACH: 1, PLAINS: 2, FOREST: 3, TAIGA: 4, SNOW: 5, DESERT: 6, CHERRY: 7, MUSHROOM: 8, VOLCANO: 9, PEAKS: 10, FROZEN_OCEAN: 11, RIVER: 12 };
  const BIOME_NAMES = ['Ozean', 'Strand', 'Wiese', 'Wald', 'Tannenwald', 'Schneeland', 'Wüste', 'Kirschblütenhain', 'Leuchtpilzwald', 'Vulkanland', 'Gipfel', 'Eismeer', 'Fluss'];
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  function smooth(a, b, x) { let t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); }

  const AIR = 0, BEDROCK = B.bedrock, STONE = B.stone, DEEP = B.deepstone, DIRT = B.dirt, GRASS = B.grass, SAND = B.sand,
    GRAVEL = B.gravel, SNOWG = B.snow_grass, SNOW = B.snow, ICE = B.ice, WATER = B.water, LAVA = B.lava, SANDSTONE = B.sandstone,
    CLAY = B.clay, MOSS = B.moss, BASALT = B.basalt, ASH = B.ash, MAGMA = B.magma, PETAL = B.petal_grass, SKY = B.skystone,
    CLOUD = B.cloud, PICE = B.packed_ice, MCOBBLE = B.mossy_cobble, COBBLE = B.cobble;
  const LEAFSET = new Uint8Array(256);
  for (let i = 0; i < 256; i++) if (BLOCKS[i] && BLOCKS[i].leaves) LEAFSET[i] = 1;
  const GROUNDSET = new Uint8Array(256);
  [GRASS, DIRT, SNOWG, PETAL, MOSS, SAND, ASH, BASALT, SNOW].forEach(b => GROUNDSET[b] = 1);

  function makeGen(seed) {
    seed |= 0;
    const N = k => makeSimplex((seed ^ Math.imul(k + 1, 0x9E3779B1)) | 0);
    const nCont = N(1), nEro = N(2), nPeak = N(3), nDet = N(4), nTemp = N(5), nHum = N(6), nWeird = N(7), nRiv = N(8),
      nC1 = N(9), nC2 = N(10), nC3 = N(11), nIsl = N(12), nIsl2 = N(13), nMisc = N(14), nCry = N(15), nHill = N(16), nIsl3 = N(17);

    function fbm(n, x, z, oct) {
      let s = 0, a = 1, f = 1, nr = 0;
      for (let i = 0; i < oct; i++) { s += a * n.n2(x * f, z * f); nr += a; a *= 0.5; f *= 2.03; }
      return s / nr;
    }
    function ridged(n, x, z, oct) {
      let s = 0, a = 1, f = 1, nr = 0;
      for (let i = 0; i < oct; i++) { let v = 1 - Math.abs(n.n2(x * f, z * f)); v *= v; s += a * v; nr += a; a *= 0.5; f *= 2.1; }
      return s / nr;
    }

    // ---------- Säulen-Info: Höhe & Biom ----------
    function column(x, z, o) {
      const c = fbm(nCont, x * 0.0011, z * 0.0011, 5) * 1.15 + 0.1;
      const e = fbm(nEro, x * 0.0021, z * 0.0021, 4);
      const det = fbm(nDet, x * 0.011, z * 0.011, 4);
      const hill = fbm(nHill, x * 0.0045, z * 0.0045, 4);
      const land = smooth(-0.2, -0.04, c);
      const mm = smooth(0.1, 0.6, c * 0.6 - e * 0.8 + 0.08);
      const pk = mm > 0.001 ? ridged(nPeak, x * 0.0036, z * 0.0036, 5) : 0;
      const landH = SEA + 2.5 + 14 * clamp(c, 0, 1) + hill * (7 + 7 * (1 - mm)) + det * 3.2 + mm * (pk * pk * 84 + 4);
      const oceanH = SEA - 4 - 24 * smooth(-0.2, -0.65, c) + det * 3;
      let h = lerp(oceanH, landH, land);
      const rvn = Math.abs(fbm(nRiv, x * 0.0014, z * 0.0014, 4));
      const rf = (1 - smooth(0.0, 0.032, rvn)) * land * (1 - smooth(0.15, 0.55, mm));
      if (rf > 0.001) h = lerp(h, Math.min(h, SEA - 2.6 + det * 1.2), rf);
      h = clamp(h, 6, CH - 26);
      const hi = Math.floor(h);
      const t = fbm(nTemp, x * 0.0019, z * 0.0019, 3) * 1.25 - Math.max(0, hi - SEA - 22) * 0.007;
      const m = fbm(nHum, x * 0.0019, z * 0.0019, 3) * 1.25;
      const w = fbm(nWeird, x * 0.0015, z * 0.0015, 3) * 1.35;
      let b;
      if (hi < SEA - 1) b = t < -0.45 ? BI.FROZEN_OCEAN : BI.OCEAN;
      else if (rf > 0.5 && hi < SEA + 1) b = BI.RIVER;
      else if (hi <= SEA + 2 && land < 0.98 && mm < 0.3) b = t < -0.42 ? BI.SNOW : BI.BEACH;
      else if (hi > SEA + 60) b = BI.PEAKS;
      else if (w > 0.4 && m > 0.02) b = BI.MUSHROOM;
      else if (w > 0.4 && t > 0.0) b = BI.VOLCANO;
      else if (t < -0.4) b = BI.SNOW;
      else if (t < -0.14) b = BI.TAIGA;
      else if (t > 0.34 && m < 0.08) b = BI.DESERT;
      else if (m > 0.26 && t > -0.12 && t < 0.36) b = BI.CHERRY;
      else if (m > -0.06) b = BI.FOREST;
      else b = BI.PLAINS;
      o.h = hi; o.b = b; o.t = t; o.m = m; o.rf = rf; o.mm = mm; o.land = land;
      return o;
    }

    // ---------- Höhlen ----------
    const CF1 = 0.021, CFY = 0.033, CF3 = 0.0115, CF3Y = 0.021;
    function caveVals(wx, wy, wz, out, k) {
      out[k] = nC1.n3(wx * CF1, wy * CFY, wz * CF1);
      out[k + 1] = nC2.n3(wx * CF1 + 31.4, wy * CFY, wz * CF1 - 17.2);
      out[k + 2] = nC3.n3(wx * CF3, wy * CF3Y, wz * CF3);
    }
    function carves(v1, v2, v3, y, h, watery) {
      if (y < 1 || y > h) return false;
      if (watery && y > h - 6) return false;
      const depth = h - y;
      const thr = 0.0042 + 0.0035 * smooth(0, 60, depth);
      if (v1 * v1 + v2 * v2 < thr) return true;
      if (depth > 10 && v3 > 0.6 - 0.08 * smooth(40, 8, y)) return true;
      return false;
    }
    // trilineare Interpolation – identisch für Chunk-Erzeugung und Einzelabfrage
    function tri(g, o000, o100, o010, o110, o001, o101, o011, o111, fx, fy, fz) {
      const a = lerp(g[o000], g[o100], fx), bq = lerp(g[o010], g[o110], fx);
      const cq = lerp(g[o001], g[o101], fx), d = lerp(g[o011], g[o111], fx);
      return lerp(lerp(a, bq, fz), lerp(cq, d, fz), fy);
    }
    const tmpC = new Float32Array(24);
    function caveAt(x, y, z, h, watery) {
      if (y < 1 || y > h) return false;
      const x0 = x & ~3, y0 = y & ~3, z0 = z & ~3;
      let k = 0;
      for (let dy = 0; dy < 2; dy++) for (let dz = 0; dz < 2; dz++) for (let dx = 0; dx < 2; dx++) { caveVals(x0 + dx * 4, y0 + dy * 4, z0 + dz * 4, tmpC, k); k += 3; }
      const fx = (x & 3) / 4, fy = (y & 3) / 4, fz = (z & 3) / 4;
      const v0 = tri(tmpC, 0, 3, 6, 9, 12, 15, 18, 21, fx, fy, fz);
      const v1 = tri(tmpC, 1, 4, 7, 10, 13, 16, 19, 22, fx, fy, fz);
      const v2 = tri(tmpC, 2, 5, 8, 11, 14, 17, 20, 23, fx, fy, fz);
      return carves(v0, v1, v2, y, h, watery);
    }

    function lavaPool(x, z) { return nMisc.n2(x * 0.045, z * 0.045) > 0.56; }

    // ---------- Himmelsinseln ----------
    function island(x, z, o) {
      const m = fbm(nIsl, x * 0.0042, z * 0.0042, 3);
      if (m < 0.37) return false;
      const s = Math.min(1, (m - 0.37) / 0.2);
      const cy = 114 + Math.floor(12 * nIsl2.n2(x * 0.0035, z * 0.0035));
      const top = cy + Math.floor(1 + 2.5 * s);
      const depth = Math.floor((3 + 30 * s * s) * (0.7 + 0.3 * nIsl2.n2(x * 0.06, z * 0.06)));
      o.top = top; o.bot = top - Math.max(2, depth); o.s = s;
      return true;
    }

    // ---------- Chunk erzeugen ----------
    function generate(cx, cz) {
      const blocks = new Uint8Array(CV);
      const biomes = new Uint8Array(CA);
      const heights = new Int16Array(CA);
      const bx = cx << 4, bz = cz << 4;
      const col = {};
      const r = rng(ihash(cx, 99, cz, seed ^ 0x5bd1e995));
      let maxH = 0;
      const watery = new Uint8Array(CA);

      // 1) Gelände
      for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
        const ci = lx | (lz << 4), x = bx + lx, z = bz + lz;
        column(x, z, col);
        const h = col.h, bio = col.b;
        heights[ci] = h; biomes[ci] = bio;
        if (h > maxH) maxH = h;
        watery[ci] = h < SEA + 3 ? 1 : 0;
        const hr = ihash(x, 7, z, seed);
        let top = GRASS, fill = DIRT, fillD = 3 + (hr & 1), under = 0, underD = 0;
        switch (bio) {
          case BI.OCEAN: case BI.FROZEN_OCEAN: {
            const v = nMisc.n2(x * 0.03, z * 0.03);
            top = fill = v > 0.45 ? CLAY : (h < SEA - 14 || v < -0.4) ? GRAVEL : SAND; break;
          }
          case BI.RIVER: top = fill = ((hr >> 3) & 3) === 0 ? GRAVEL : SAND; break;
          case BI.BEACH: top = fill = SAND; fillD = 4; under = SANDSTONE; underD = 2; break;
          case BI.DESERT: top = fill = SAND; fillD = 4; under = SANDSTONE; underD = 5; break;
          case BI.SNOW: top = SNOWG; break;
          case BI.TAIGA: top = h > SEA + 34 ? SNOWG : GRASS; break;
          case BI.MUSHROOM: top = MOSS; break;
          case BI.VOLCANO: {
            const v = nMisc.n2(x * 0.045, z * 0.045);
            top = v > 0.42 ? MAGMA : (nMisc.n2(x * 0.11 + 9, z * 0.11) > 0.1 ? ASH : BASALT); fill = BASALT; fillD = 5; break;
          }
          case BI.PEAKS: top = h > SEA + 72 ? SNOW : STONE; fill = h > SEA + 72 ? SNOW : STONE; fillD = h > SEA + 72 ? 2 : 1; break;
          case BI.CHERRY: top = PETAL; break;
          default: top = GRASS;
        }
        if (bio !== BI.PEAKS && col.mm > 0.55 && h > SEA + 40) { top = h > SEA + 66 ? SNOW : STONE; fill = STONE; }
        if (h < SEA && top !== SAND && top !== GRAVEL && top !== CLAY) { top = (hr & 4) ? SAND : GRAVEL; fill = top === GRAVEL ? GRAVEL : SAND; }
        const deepLv = 18 + ((hr >> 5) & 3);
        blocks[ci] = BEDROCK;
        for (let y = 1; y <= h; y++) {
          let id;
          if (y <= 3 && ((hr >>> (8 + y * 2)) & 3) < (4 - y)) id = BEDROCK;
          else if (y < h - fillD - underD) id = y < deepLv ? DEEP : STONE;
          else if (y < h - fillD) id = under;
          else if (y < h) id = fill;
          else id = top;
          blocks[ci | (y << 8)] = id;
        }
        if (h < SEA) {
          for (let y = h + 1; y <= SEA; y++) blocks[ci | (y << 8)] = WATER;
          if (bio === BI.FROZEN_OCEAN || (col.t < -0.42)) blocks[ci | (SEA << 8)] = ICE;
        }
      }

      // 2) Höhlen (3D-Rauschen auf 4er-Gitter, trilinear interpoliert)
      const GY = Math.min(CH >> 2, (maxH >> 2) + 2) + 1;
      const grid = new Float32Array(5 * 5 * GY * 3);
      for (let gy = 0; gy < GY; gy++) for (let gz = 0; gz < 5; gz++) for (let gx = 0; gx < 5; gx++)
        caveVals(bx + gx * 4, gy * 4, bz + gz * 4, grid, ((gy * 5 + gz) * 5 + gx) * 3);
      const yMax = Math.min(CH - 1, (GY - 1) * 4 - 1);
      for (let gy = 0; gy < GY - 1; gy++) for (let gz = 0; gz < 4; gz++) for (let gx = 0; gx < 4; gx++) {
        const c000 = ((gy * 5 + gz) * 5 + gx) * 3;
        const c100 = c000 + 3, c010 = c000 + 15, c110 = c010 + 3;
        const c001 = c000 + 75, c101 = c001 + 3, c011 = c001 + 15, c111 = c011 + 3;
        for (let dy = 0; dy < 4; dy++) {
          const y = gy * 4 + dy; if (y > yMax || y < 1) continue;
          const fy = dy / 4;
          for (let dz = 0; dz < 4; dz++) {
            const fz = dz / 4;
            for (let dx = 0; dx < 4; dx++) {
              const lx = gx * 4 + dx, lz = gz * 4 + dz, ci = lx | (lz << 4);
              const h = heights[ci];
              if (y > h) continue;
              const fx = dx / 4;
              const v0 = tri(grid, c000, c100, c010, c110, c001, c101, c011, c111, fx, fy, fz);
              const v1 = tri(grid, c000 + 1, c100 + 1, c010 + 1, c110 + 1, c001 + 1, c101 + 1, c011 + 1, c111 + 1, fx, fy, fz);
              const v2 = tri(grid, c000 + 2, c100 + 2, c010 + 2, c110 + 2, c001 + 2, c101 + 2, c011 + 2, c111 + 2, fx, fy, fz);
              if (carves(v0, v1, v2, y, h, watery[ci])) {
                const i = ci | (y << 8);
                if (blocks[i] !== BEDROCK) blocks[i] = y <= 9 ? LAVA : AIR;
              }
            }
          }
        }
      }
      // Gras unter Höhlendecke bleibt; Oberfläche über Höhleneingang: Erde -> Gras
      for (let ci = 0; ci < CA; ci++) {
        const h = heights[ci];
        if (h > 2 && h < CH - 1 && blocks[ci | (h << 8)] === AIR) {
          const below = ci | ((h - 1) << 8);
          if (blocks[below] === DIRT) blocks[below] = GRASS;
        }
      }

      // 3) Erze
      function vein(id, count, ymin, ymax, smin, smax) {
        for (let k = 0; k < count; k++) {
          let x = (r() * 16) | 0, y = ymin + ((r() * (ymax - ymin)) | 0), z = (r() * 16) | 0;
          const n = smin + ((r() * (smax - smin + 1)) | 0);
          for (let s = 0; s < n; s++) {
            if (x >= 0 && x < 16 && z >= 0 && z < 16 && y > 0 && y < CH) {
              const i = x | (z << 4) | (y << 8); const bb = blocks[i];
              if (bb === STONE || bb === DEEP) blocks[i] = id;
            }
            const d = (r() * 6) | 0;
            if (d === 0) x++; else if (d === 1) x--; else if (d === 2) y++; else if (d === 3) y--; else if (d === 4) z++; else z--;
          }
        }
      }
      vein(B.coal_ore, 16, 8, 110, 5, 12);
      vein(B.iron_ore, 11, 4, 72, 4, 8);
      vein(B.gold_ore, 3, 4, 34, 3, 7);
      vein(B.azure_ore, 3, 2, 22, 2, 5);
      vein(GRAVEL, 3, 6, 90, 10, 18);
      vein(DIRT, 3, 30, 100, 10, 18);
      vein(CLAY, 1, 30, 60, 8, 14);

      // 4) Kristalle in Höhlen
      const cryReg = nCry.n2(bx * 0.004, bz * 0.004);
      for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
        const ci = lx | (lz << 4), x = bx + lx, z = bz + lz;
        const h = heights[ci];
        const reg = nCry.n2(x * 0.012, z * 0.012) * 0.6 + cryReg * 0.4;
        const p = reg > 0.32 ? 0.16 : reg > 0.15 ? 0.03 : 0.006;
        for (let y = 4; y < h - 3; y++) {
          const i = ci | (y << 8);
          if (blocks[i] !== AIR) continue;
          const below = blocks[i - 256], above = blocks[i + 256];
          const hr = ihash(x, y, z, seed ^ 0x3c6ef372);
          const roll = (hr & 0xffff) / 65536;
          if (roll >= p) continue;
          const colr = nCry.n2(x * 0.02 + 100, z * 0.02 - y * 0.03);
          const sel = colr > 0.25 ? 1 : colr < -0.25 ? 2 : 0;
          const cl = [B.cluster_cyan, B.cluster_magenta, B.cluster_amber][sel];
          const cb = [B.crystal_cyan, B.crystal_magenta, B.crystal_amber][sel];
          if ((below === STONE || below === DEEP) && y > 10) {
            if ((hr >>> 16) % 5 === 0) blocks[i - 256] = cb;
            else blocks[i] = cl;
          } else if ((above === STONE || above === DEEP) && (hr >>> 20) % 3 === 0) {
            blocks[i] = cl;
          } else if (below === STONE && (hr >>> 18) % 7 === 0) {
            blocks[i] = B.glow_shroom;
          }
        }
      }

      // 5) Oberflächen-Deko (einzelne Säulen)
      for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
        const ci = lx | (lz << 4), x = bx + lx, z = bz + lz;
        const h = heights[ci], bio = biomes[ci];
        if (h < SEA || h >= CH - 2) continue;
        const ti = ci | (h << 8), ai = ti + 256;
        const topB = blocks[ti];
        if (blocks[ai] !== AIR) continue;
        const hr = ihash(x, 3, z, seed ^ 0x1234567);
        const roll = (hr & 0xffff) / 65536;
        const patch = nMisc.n2(x * 0.07, z * 0.07);
        if (bio === BI.VOLCANO) {
          if (lavaPool(x, z)) { blocks[ti] = LAVA; if (nMisc.n2(x * 0.045, z * 0.045) > 0.64 && blocks[ti - 256] !== AIR) blocks[ti - 256] = LAVA; continue; }
          if (roll < 0.02) blocks[ai] = B.dead_bush;
          continue;
        }
        if (!GROUNDSET[topB]) continue;
        if (bio === BI.DESERT) {
          if (topB === SAND) {
            if (roll < 0.012) blocks[ai] = B.dead_bush;
            else if (roll < 0.02) { const ch = 1 + ((hr >>> 16) % 3); for (let k = 1; k <= ch; k++) blocks[ti + k * 256] = B.cactus; }
          }
          continue;
        }
        if (topB === SAND || topB === SNOW) continue;
        let deco = 0;
        switch (bio) {
          case BI.PLAINS:
            if (roll < 0.28) deco = B.tall_grass;
            else if (roll < 0.36) deco = patch > 0.3 ? B.flower_yellow : patch > -0.1 ? B.flower_red : patch > -0.4 ? B.flower_blue : B.flower_purple;
            break;
          case BI.FOREST:
            if (roll < 0.18) deco = B.tall_grass; else if (roll < 0.23) deco = B.fern; else if (roll < 0.25) deco = patch > 0 ? B.flower_red : B.flower_purple;
            break;
          case BI.TAIGA: if (roll < 0.14) deco = B.fern; else if (roll < 0.18) deco = B.tall_grass; else if (roll < 0.19) deco = B.flower_blue; break;
          case BI.SNOW: if (roll < 0.03) deco = B.fern; else if (roll < 0.04) deco = B.flower_blue; break;
          case BI.CHERRY: if (roll < 0.2) deco = B.tall_grass; else if (roll < 0.26) deco = patch > 0 ? B.flower_purple : B.flower_red; break;
          case BI.MUSHROOM: if (roll < 0.07) deco = B.glow_shroom; else if (roll < 0.12) deco = B.fern; break;
          case BI.BEACH: case BI.RIVER: break;
          default: if (roll < 0.1) deco = B.tall_grass;
        }
        if (deco) blocks[ai] = deco;
      }

      // ---------- Feature-Platzierung (Chunkgrenzen-sicher) ----------
      function put(x, y, z, id, force) {
        const lx = x - bx, lz = z - bz;
        if (lx < 0 || lx > 15 || lz < 0 || lz > 15 || y < 1 || y >= CH) return;
        const i = lx | (lz << 4) | (y << 8);
        const cur = blocks[i];
        if (force) { if (cur !== BEDROCK) blocks[i] = id; return; }
        if (cur === AIR || (REPL[cur] && !LIQ[cur])) blocks[i] = id;
        else if (LEAFSET[cur] && !LEAFSET[id] && id !== AIR) blocks[i] = id;
      }
      const putIf = (x, y, z, id, onlyOn) => {
        const lx = x - bx, lz = z - bz;
        if (lx < 0 || lx > 15 || lz < 0 || lz > 15 || y < 1 || y >= CH) return;
        const i = lx | (lz << 4) | (y << 8);
        if (onlyOn[blocks[i]]) blocks[i] = id;
      };

      function blob(x, y, z, rx, ry, rz, id, t, rough) {
        for (let dy = -ry; dy <= ry; dy++) for (let dz = -rz; dz <= rz; dz++) for (let dx = -rx; dx <= rx; dx++) {
          const d = (dx * dx) / (rx * rx + 0.3) + (dy * dy) / (ry * ry + 0.3) + (dz * dz) / (rz * rz + 0.3);
          if (d <= 1 - (rough ? t() * rough : 0)) put(x + dx, y + dy, z + dz, id, false);
        }
      }
      function trunk(x, y, z, h, id) { for (let i = 0; i < h; i++) put(x, y + i, z, id, true); }

      function oakTree(x, y, z, t, big) {
        const h = big ? 7 + ((t() * 5) | 0) : 4 + ((t() * 3) | 0);
        trunk(x, y, z, h, B.oak_log);
        const top = y + h;
        if (big) {
          for (let k = 0; k < 4; k++) {
            const ang = t() * Math.PI * 2, len = 2 + ((t() * 2) | 0), by = y + h - 3 - ((t() * 3) | 0);
            let ex = x, ez = z;
            for (let s = 1; s <= len; s++) { ex = x + Math.round(Math.cos(ang) * s); ez = z + Math.round(Math.sin(ang) * s); put(ex, by + (s >> 1), ez, B.oak_log, true); }
            blob(ex, by + (len >> 1) + 1, ez, 2, 2, 2, B.oak_leaves, t, 0.35);
          }
          blob(x, top, z, 3, 2, 3, B.oak_leaves, t, 0.3);
        } else {
          blob(x, top - 1, z, 2, 2, 2, B.oak_leaves, t, 0.45);
          put(x, top + 1, z, B.oak_leaves, false);
        }
      }
      function birchTree(x, y, z, t) {
        const h = 5 + ((t() * 3) | 0);
        trunk(x, y, z, h, B.birch_log);
        const top = y + h;
        for (let dy = -3; dy <= 1; dy++) {
          const rr = dy >= 0 ? 1 : 2;
          for (let dz = -rr; dz <= rr; dz++) for (let dx = -rr; dx <= rr; dx++) {
            if (Math.abs(dx) === rr && Math.abs(dz) === rr && t() < 0.7) continue;
            put(x + dx, top + dy, z + dz, B.birch_leaves, false);
          }
        }
      }
      function spruceTree(x, y, z, t, tall) {
        const h = tall ? 10 + ((t() * 5) | 0) : 6 + ((t() * 4) | 0);
        trunk(x, y, z, h, B.spruce_log);
        const top = y + h;
        put(x, top, z, B.spruce_leaves, false); put(x, top + 1, z, B.spruce_leaves, false);
        let rr = 0;
        for (let yy = top - 1; yy >= y + 2; yy--) {
          const step = (top - yy);
          rr = (step % 2 === 0) ? Math.min(3, 1 + (step >> 2)) : Math.max(1, Math.min(3, (step >> 2)));
          for (let dz = -rr; dz <= rr; dz++) for (let dx = -rr; dx <= rr; dx++) {
            if (dx * dx + dz * dz > rr * rr + 0.5) continue;
            if (dx === 0 && dz === 0) continue;
            put(x + dx, yy, z + dz, B.spruce_leaves, false);
          }
        }
      }
      function cherryTree(x, y, z, t) {
        const h = 4 + ((t() * 3) | 0);
        const dir = (t() * 4) | 0, ox = [1, -1, 0, 0][dir], oz = [0, 0, 1, -1][dir];
        let cx2 = x, cz2 = z;
        for (let i = 0; i < h; i++) {
          if (i === h - 2) { cx2 += ox; cz2 += oz; }
          put(cx2, y + i, cz2, B.cherry_log, true);
        }
        const top = y + h;
        for (let dy = -1; dy <= 1; dy++) {
          const rr = dy === 1 ? 2 : 3;
          for (let dz = -rr; dz <= rr; dz++) for (let dx = -rr; dx <= rr; dx++) {
            const d = dx * dx + dz * dz;
            if (d > rr * rr + 1 || (d > rr * rr - 2 && t() < 0.35)) continue;
            put(cx2 + dx, top + dy, cz2 + dz, B.cherry_leaves, false);
          }
        }
        // hängende Blüten
        for (let k = 0; k < 6; k++) {
          const dx = ((t() * 7) | 0) - 3, dz = ((t() * 7) | 0) - 3;
          if (dx * dx + dz * dz <= 9) put(cx2 + dx, top - 2, cz2 + dz, B.cherry_leaves, false);
        }
      }
      function palmTree(x, y, z, t) {
        const h = 5 + ((t() * 3) | 0);
        const dir = (t() * 4) | 0, ox = [1, -1, 0, 0][dir], oz = [0, 0, 1, -1][dir];
        let cx2 = x, cz2 = z;
        for (let i = 0; i < h; i++) { if (i === 2 || i === h - 1) { cx2 += ox; cz2 += oz; } put(cx2, y + i, cz2, B.oak_log, true); }
        const top = y + h;
        put(cx2, top, cz2, B.oak_leaves, false);
        for (let a = 0; a < 8; a++) {
          const dx = [1, -1, 0, 0, 1, -1, 1, -1][a], dz = [0, 0, 1, -1, 1, 1, -1, -1][a];
          const len = a < 4 ? 3 : 2;
          for (let s = 1; s <= len; s++) put(cx2 + dx * s, top - (s === len ? 1 : 0), cz2 + dz * s, B.oak_leaves, false);
        }
      }
      function giantMushroom(x, y, z, t) {
        const h = 4 + ((t() * 4) | 0);
        trunk(x, y, z, h, B.mushroom_stem);
        const top = y + h, rr = 2 + ((t() * 2) | 0);
        for (let dz = -rr; dz <= rr; dz++) for (let dx = -rr; dx <= rr; dx++) {
          const d = dx * dx + dz * dz;
          if (d > rr * rr + 1) continue;
          put(x + dx, top, z + dz, B.glowcap, false);
          if (d >= rr * rr - 1) put(x + dx, top - 1, z + dz, B.glowcap, false);
        }
        put(x, top + 1, z, B.glowcap, false);
      }
      function deadTree(x, y, z, t) {
        const h = 3 + ((t() * 4) | 0);
        trunk(x, y, z, h, B.spruce_log);
        for (let k = 0; k < 2; k++) { const dx = t() < 0.5 ? 1 : -1; if (t() < 0.5) put(x + dx, y + h - 1 - k, z, B.spruce_log, true); else put(x, y + h - 1 - k, z + dx, B.spruce_log, true); }
      }
      function boulder(x, y, z, t) {
        const rr = 1 + ((t() * 2) | 0);
        for (let dy = -1; dy <= rr; dy++) for (let dz = -rr; dz <= rr; dz++) for (let dx = -rr; dx <= rr; dx++) {
          if (dx * dx + dy * dy * 1.3 + dz * dz > rr * rr + 0.6 - t() * 0.8) continue;
          put(x + dx, y + dy, z + dz, t() < 0.4 ? MCOBBLE : COBBLE, false);
        }
      }
      function iceSpike(x, y, z, t) {
        const h = 6 + ((t() * 12) | 0);
        for (let i = 0; i < h; i++) {
          const rr = i < h * 0.3 ? 1 : 0;
          for (let dz = -rr; dz <= rr; dz++) for (let dx = -rr; dx <= rr; dx++) if (Math.abs(dx) + Math.abs(dz) <= rr) put(x + dx, y + i, z + dz, PICE, false);
        }
      }

      // 6) Himmelsinseln (vor den Bäumen, damit Laub nicht in Inseln steckt)
      const ic = {};
      for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
        const x = bx + lx, z = bz + lz, ci = lx | (lz << 4);
        if (!island(x, z, ic)) continue;
        const top = ic.top, bot = ic.bot;
        const petal = nTemp.n2(x * 0.0019, z * 0.0019) > 0.15;
        for (let y = bot; y <= top; y++) {
          if (y < 1 || y >= CH) continue;
          if (y < top - 2) {
            const er = nIsl3.n3(x * 0.07, y * 0.07, z * 0.07);
            const frac = (top - 2 - y) / Math.max(1, top - 2 - bot);
            if (er > 0.55 - frac * 0.35) continue;
          }
          const i = ci | (y << 8);
          if (blocks[i] !== AIR) continue;
          blocks[i] = y === top ? (petal ? PETAL : GRASS) : y >= top - 2 ? DIRT : SKY;
        }
        const hr = ihash(x, 5, z, seed ^ 0x2545F491);
        const ai = ci | ((top + 1) << 8);
        if (top + 1 < CH && blocks[ai] === AIR) {
          const rr = (hr & 0xffff) / 65536;
          if (rr < 0.12) blocks[ai] = B.tall_grass; else if (rr < 0.16) blocks[ai] = petal ? B.flower_purple : B.flower_yellow;
        }
        if (bot - 1 > 1 && ((hr >>> 16) % 23) === 0 && blocks[ci | ((bot - 1) << 8)] === AIR && blocks[ci | (bot << 8)] === SKY) blocks[ci | ((bot - 1) << 8)] = B.cluster_cyan;
        // Wasserfall am Inselrand
        if (ic.s < 0.22 && ic.s > 0.05 && ((hr >>> 8) % 211) === 0) {
          const ground = Math.max(heights[ci], SEA);
          for (let y = top; y > ground; y--) {
            const i = ci | (y << 8);
            const bb = blocks[i];
            if (bb === AIR || bb === GRASS || bb === PETAL || bb === DIRT || bb === SKY || REPL[bb] || LEAFSET[bb]) blocks[i] = WATER;
            else break;
          }
        }
      }

      // Baumdichte pro 4x4-Zelle
      const DENS = [0, 0.035, 0.05, 0.75, 0.55, 0.07, 0, 0.42, 0.22, 0.06, 0, 0, 0];
      const ROCK = [0, 0, 0.03, 0.01, 0.04, 0.02, 0, 0.02, 0, 0, 0.02, 0, 0];
      const R = 6, CELL = 4;
      for (let gz = Math.floor((bz - R) / CELL); gz <= Math.floor((bz + 15 + R) / CELL); gz++) {
        for (let gx = Math.floor((bx - R) / CELL); gx <= Math.floor((bx + 15 + R) / CELL); gx++) {
          const hsh = ihash(gx, 11, gz, seed);
          const fx = gx * CELL + (hsh & 3), fz = gz * CELL + ((hsh >>> 2) & 3);
          if (fx < bx - R || fx > bx + 15 + R || fz < bz - R || fz > bz + 15 + R) continue;
          const roll = ((hsh >>> 8) & 0xffff) / 65536;
          const t = rng(hsh ^ 0x7f4a7c15);
          // Himmelsinsel-Bäume
          if (island(fx, fz, ic) && ic.s > 0.25 && roll < 0.3) {
            if (((hsh >>> 24) & 3) === 0) cherryTree(fx, ic.top + 1, fz, t); else oakTree(fx, ic.top + 1, fz, t, false);
            continue;
          }
          column(fx, fz, col);
          const bio = col.b, h = col.h;
          if (h < SEA || h > CH - 30) continue;
          const dens = DENS[bio];
          if (roll < dens) {
            if (caveAt(fx, h, fz, h, h < SEA + 3)) continue;
            if (bio === BI.VOLCANO && lavaPool(fx, fz)) continue;
            const y = h + 1, v = (hsh >>> 24) / 256;
            switch (bio) {
              case BI.PLAINS: oakTree(fx, y, fz, t, v < 0.15); break;
              case BI.FOREST: if (v < 0.28) birchTree(fx, y, fz, t); else oakTree(fx, y, fz, t, v > 0.93); break;
              case BI.TAIGA: spruceTree(fx, y, fz, t, v > 0.8); break;
              case BI.SNOW: if (v < 0.4) iceSpike(fx, y, fz, t); else spruceTree(fx, y, fz, t, false); break;
              case BI.CHERRY: cherryTree(fx, y, fz, t); break;
              case BI.MUSHROOM: if (v < 0.75) giantMushroom(fx, y, fz, t); else oakTree(fx, y, fz, t, false); break;
              case BI.VOLCANO: deadTree(fx, y, fz, t); break;
              case BI.BEACH: if (col.t > 0.1) palmTree(fx, y, fz, t); break;
            }
          } else if (roll < dens + ROCK[bio]) {
            if (!caveAt(fx, h, fz, h, h < SEA + 3)) boulder(fx, h + 1, fz, t);
          }
        }
      }

      // Geoden (große Zellen)
      const GC = 40, GR = 7;
      for (let gz = Math.floor((bz - GR) / GC); gz <= Math.floor((bz + 15 + GR) / GC); gz++) {
        for (let gx = Math.floor((bx - GR) / GC); gx <= Math.floor((bx + 15 + GR) / GC); gx++) {
          const hsh = ihash(gx, 23, gz, seed);
          if ((hsh & 0xff) > 90) continue;
          const t = rng(hsh);
          const ox = gx * GC + 7 + ((t() * (GC - 14)) | 0), oz = gz * GC + 7 + ((t() * (GC - 14)) | 0);
          const oy = 10 + ((t() * 30) | 0);
          const rad = 4.2 + t() * 2.3;
          if (ox + GR < bx || ox - GR > bx + 15 || oz + GR < bz || oz - GR > bz + 15) continue;
          column(ox, oz, col);
          if (oy + rad > col.h - 4) continue;
          const lining = t() < 0.5 ? B.crystal_magenta : B.crystal_cyan;
          const cluster = lining === B.crystal_magenta ? B.cluster_magenta : B.cluster_cyan;
          const ir = Math.ceil(rad);
          for (let dy = -ir; dy <= ir; dy++) for (let dz = -ir; dz <= ir; dz++) for (let dx = -ir; dx <= ir; dx++) {
            const x = ox + dx, y = oy + dy, z = oz + dz;
            const lx = x - bx, lz = z - bz;
            if (lx < 0 || lx > 15 || lz < 0 || lz > 15 || y < 2) continue;
            const d = Math.sqrt(dx * dx + dy * dy * 1.15 + dz * dz);
            if (d > rad) continue;
            const i = lx | (lz << 4) | (y << 8);
            if (d > rad - 1.1) blocks[i] = BASALT;
            else if (d > rad - 2.0) blocks[i] = (ihash(x, y, z, seed) & 7) === 0 ? B.obsidian : lining;
            else blocks[i] = AIR;
          }
          for (let dy = -ir; dy <= ir; dy++) for (let dz = -ir; dz <= ir; dz++) for (let dx = -ir; dx <= ir; dx++) {
            const x = ox + dx, y = oy + dy, z = oz + dz;
            const lx = x - bx, lz = z - bz;
            if (lx < 0 || lx > 15 || lz < 0 || lz > 15 || y < 3) continue;
            const i = lx | (lz << 4) | (y << 8);
            if (blocks[i] === AIR && blocks[i - 256] === lining && (ihash(x, y, z, seed ^ 99) & 3) === 0) blocks[i] = cluster;
          }
        }
      }

      // Wolkeninseln
      const WC = 36;
      for (let gz = Math.floor((bz - 8) / WC); gz <= Math.floor((bz + 23) / WC); gz++) {
        for (let gx = Math.floor((bx - 8) / WC); gx <= Math.floor((bx + 23) / WC); gx++) {
          const hsh = ihash(gx, 31, gz, seed);
          if ((hsh & 0xff) > 70) continue;
          const t = rng(hsh);
          const ox = gx * WC + ((t() * WC) | 0), oz = gz * WC + ((t() * WC) | 0), oy = 134 + ((t() * 14) | 0);
          const parts = 2 + ((t() * 3) | 0);
          for (let p = 0; p < parts; p++) {
            const px = ox + ((t() * 8) | 0) - 4, pz = oz + ((t() * 8) | 0) - 4;
            blob(px, oy + ((t() * 2) | 0), pz, 3 + ((t() * 3) | 0), 1 + ((t() * 2) | 0), 2 + ((t() * 3) | 0), CLOUD, t, 0.25);
          }
        }
      }

      return { blocks, biomes, heights };
    }

    function findSpawn() {
      const col = {};
      for (let r = 0; r < 3000; r += 12) {
        const steps = Math.max(1, Math.floor(r / 6));
        for (let s = 0; s < steps; s++) {
          const a = (s / steps) * Math.PI * 2;
          const x = Math.round(Math.cos(a) * r), z = Math.round(Math.sin(a) * r);
          column(x, z, col);
          if ((col.b === BI.PLAINS || col.b === BI.FOREST || col.b === BI.CHERRY) && col.h > SEA + 1 && col.h < SEA + 28 && !caveAt(x, col.h, z, col.h, false))
            return { x: x + 0.5, y: col.h + 1, z: z + 0.5 };
        }
      }
      return { x: 0.5, y: CH - 20, z: 0.5 };
    }

    return { column, generate, findSpawn, island, caveAt };
  }

  return { makeGen, BI, BIOME_NAMES };
}
if (typeof module !== 'undefined') module.exports = { VoxGen };
