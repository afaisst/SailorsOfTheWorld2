// Creates a world: one large main island with a natural coast and smaller
// islands around it. Returns plain map data (docs/MAP_FORMAT.md).
//
// Same amounts as version 1: the main island has the land of about 19 old
// hexes, shared out 4 forest : 4 pasture : 4 field : 3 hills : 3 mountains plus
// one extra; other islands have 3 to 6 hexes' worth, each with its own mix.

import { mulberry32, createNoise2D, fbm, clamp } from '../core/noise.js';
import { CELL, createGrid } from './grid.js';
import { distanceTo } from './fields.js';
import { FOREST, PASTURE, FIELD, HILLS, MOUNTAINS, NO_ISLAND, NAME_COUNT } from './mapData.js';
import { buildRelief, cellSlopes, cellHeights } from './relief.js';
import { layFertility } from './fertility.js';
import { planRivers, carveRivers } from './rivers.js';
import { planCliffs, raiseCliffs } from './cliffs.js';
import { planRocks } from './rocks.js';
import { layFish } from './shore.js';

export const ISLAND_SIZES = { small: [3, 3], medium: [3, 5], large: [3, 6] };
const HEX_CELLS = Math.round(2.598 / (CELL * CELL)); // cells in one old hex
const WORK_CELLS = 240;      // working grid; cropped at the end
const BLOCK = 24;        // map sides are multiples of this (= one drawing chunk)
const SEA_GAP = 1.7;     // open water between islands
const SEA_MARGIN = 2.6;  // sea beyond the outermost land
const STEEP = 0.35;      // steeper cells can't be built on
const ROAD_STEEP = 0.4;  // steep ground, see map.steep
const SHEER = 1.5, SHEER_MOUNTAIN = 0.5; // roads have to go around cells steeper than this (56 degrees, in the mountains 27: only the feet and low passes)
/** Where no road can go -> map.sheer. Hills are fine, the squares at the edge of a cliff (map.cliff, with the old limit) aren't; over: the slope of the squares that the cliffs have changed. Comes last: making a map must not depend on it. */
export function markSheer(map, slope, over, relief) {
  const now = cellSlopes(map, relief); // (with the valleys that rivers have cut into the mountains; elsewhere river banks don't count)
  map.sheer = map.steep.map((s, i) => (map.terrain[i] === MOUNTAINS ? (map.cliff?.[i] || (map.river?.[i] ? slope[i] : Math.max(slope[i], now[i])) >= SHEER_MOUNTAIN ? 1 : 0) : s && (map.cliff?.[i] || (over.get(i) ?? slope[i]) >= SHEER) ? 1 : 0));
}

const shuffle = (a, rand) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** Cells of one island: the `want` best cells of a noisy, stretched disc, in one piece and without holes. */
function growIsland(grid, cx, cz, want, rand, allowed) {
  const noise = createNoise2D(rand), R = Math.sqrt(want * CELL * CELL / Math.PI);
  const a = rand() * Math.PI, ca = Math.cos(a), sa = Math.sin(a), st = 1.05 + rand() * 0.25, f = 1.15 / R;
  const score = new Float32Array(grid.count).fill(-1e9), cand = [];
  for (let i = 0; i < grid.count; i++) {
    const x = grid.centerX(i) - cx, z = grid.centerZ(i) - cz;
    if (x * x + z * z > R * R * 5 || !allowed(i)) continue;
    const u = (x * ca + z * sa) / st, v = (z * ca - x * sa) * st;
    score[i] = 1 - Math.sqrt(u * u + v * v) / R + fbm(noise, x * f + 7, z * f - 3, 4, 2.1, 0.5) * 0.95;
    cand.push(i);
  }
  // grow outwards from the centre, always taking the best cell on the rim (binary heap)
  const heap = [], better = (p, q) => score[p] > score[q];
  const push = (v) => { let k = heap.push(v) - 1; while (k) { const p = (k - 1) >> 1; if (!better(heap[k], heap[p])) break; [heap[k], heap[p]] = [heap[p], heap[k]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && better(heap[c + 1], heap[c])) c++; if (!better(heap[c], heap[k])) break; [heap[k], heap[c]] = [heap[c], heap[k]]; k = c; } } return top; };
  const state = new Uint8Array(grid.count), nb = [], cells = [];
  let start = -1, bd = 1e9;
  for (const i of cand) { const d = (grid.centerX(i) - cx) ** 2 + (grid.centerZ(i) - cz) ** 2; if (d < bd) { bd = d; start = i; } }
  if (start < 0) return [];
  push(start); state[start] = 1;
  while (heap.length && cells.length < want) {
    const i = pop(); state[i] = 2; cells.push(i);
    for (const n of grid.neighbours(i, nb)) if (!state[n] && score[n] > -1e8) { state[n] = 1; push(n); }
  }
  // fill lakes: whatever the sea can't reach becomes land
  const sea = new Uint8Array(grid.count), todo = [0]; sea[0] = 1;
  while (todo.length) for (const n of grid.neighbours(todo.pop(), nb)) if (!sea[n] && state[n] !== 2) { sea[n] = 1; todo.push(n); }
  for (let i = 0; i < grid.count; i++) if (!sea[i] && state[i] !== 2) cells.push(i);
  return cells;
}

/** Share out terrain so that each type gets its part of the land and borders follow smooth fields. */
export function layTerrain(grid, cells, parts, terrain, coast, spines, rand, fine = 0.52) { // fine: larger = smaller patches
  const types = Object.keys(parts).map(Number), T = types.length, n = cells.length;
  const total = types.reduce((s, t) => s + parts[t], 0);
  const noises = types.map(() => createNoise2D(rand)), rough = createNoise2D(rand);
  const S = types.map(() => new Float32Array(n));
  for (let k = 0; k < n; k++) {
    const i = cells[k], x = grid.centerX(i), z = grid.centerZ(i);
    let d = 9; for (const s of spines) for (const p of s) d = Math.min(d, Math.sqrt((p.x - x) ** 2 + (p.z - z) ** 2));
    const shore = clamp(1 - coast[i] * CELL / 0.6, 0, 1), r = fbm(rough, x * 1.6, z * 1.6, 3);
    for (let t = 0; t < T; t++) {
      const v = fbm(noises[t], x * fine + t * 9, z * fine, 2) * 1.15;
      const near = (at) => Math.max(0, 1 - Math.abs(d - at) / 0.9);
      S[t][k] =
        types[t] === MOUNTAINS ? 1.5 - d * 1.9 + r * 0.55 - shore * 0.9 :
        types[t] === HILLS ? v + near(1.0) * 0.4 + r * 0.12 :
        types[t] === FOREST ? v + near(1.2) * 0.25 - r * 0.15 :
        types[t] === FIELD ? v - near(0.3) * 0.7 - shore * 0.25 :
        v - near(0.3) * 0.3;
    }
  }
  const goal = types.map((t) => parts[t] / total), aim = [...goal], bias = new Float64Array(T), pick = new Uint8Array(n), nb = [];
  for (let again = 0; again < 5; again++) {
    // raise or lower each type until everyone has its share
    for (let round = 0; round < 40; round++) {
      const count = new Float64Array(T);
      for (let k = 0; k < n; k++) { let b = 0; for (let t = 1; t < T; t++) if (S[t][k] + bias[t] > S[b][k] + bias[b]) b = t; pick[k] = b; count[b]++; }
      for (let t = 0; t < T; t++) bias[t] += (aim[t] - count[t] / n) * 3 / (1 + round * 0.08);
    }
    for (let k = 0; k < n; k++) terrain[cells[k]] = types[pick[k]];
    // dissolve scraps into the land around them
    for (let pass = 0; pass < 2; pass++) {
      const seen = new Set();
      for (const s of cells) {
        if (seen.has(s)) continue;
        const t = terrain[s], comp = [s], around = {}; seen.add(s);
        for (let q = 0; q < comp.length; q++) for (const j of grid.neighbours(comp[q], nb)) {
          if (terrain[j] === t) { if (!seen.has(j)) { seen.add(j); comp.push(j); } } else if (terrain[j]) around[terrain[j]] = (around[terrain[j]] ?? 0) + 1;
        }
        const to = Object.keys(around).sort((a, b) => around[b] - around[a])[0];
        if (comp.length < 45 && to) for (const j of comp) terrain[j] = +to;
      }
    }
    // that shifted the shares a little: aim off by as much and repeat
    const have = new Float64Array(T); let off = 0;
    for (const i of cells) have[types.indexOf(terrain[i])]++;
    for (let t = 0; t < T; t++) { const d = goal[t] - have[t] / n; off = Math.max(off, Math.abs(d)); aim[t] += d; }
    if (off < 0.012) break;
  }
}

/** A gently bending line for a mountain range. */
function spine(x, z, length, rand) {
  let a = rand() * Math.PI * 2; const bend = (rand() - 0.5) * 0.5, pts = [], step = 0.15;
  x -= Math.cos(a) * length / 2; z -= Math.sin(a) * length / 2;
  for (let l = 0; l <= length; l += step) { pts.push({ x, z }); x += Math.cos(a) * step; z += Math.sin(a) * step; a += bend * step; }
  return pts;
}

/** islands: how many in all; size: of the smaller ones; mainSize: land of the main island, 1 = as in version 1 (a 19-hex board), 1.5 = half as much again; rivers: 2 adds rivers with a broad mouth, true the ones of older games with a delta (everything else stays in its place, apart from the mouths); cliffs: true turns stretches of the coast into cliffs; rocks: true lays rocks in the sea and keeps the cliffs from closing the way for roads (without it the cliffs are those of the first games that had them). */
export function generateMap(seed, { islands = 1, size = 'medium', mainSize = 1, rivers = false, cliffs = false, rocks = false } = {}) {
  const wide = Math.sqrt(mainSize), WORK = WORK_CELLS + Math.max(0, Math.ceil((wide - 1) * 8.2 / CELL / BLOCK / 2)) * BLOCK * 2; // a larger island needs a larger sea
  const rand = mulberry32(seed), grid = createGrid(WORK, WORK);
  const owner = new Uint8Array(grid.count).fill(NO_ISLAND), info = [];
  const main = growIsland(grid, 0, 0, Math.round(20 * HEX_CELLS * mainSize), rand, () => true);
  for (const i of main) owner[i] = 0;
  info.push({ id: 0, nameNo: null, cells: main, hexes: Math.round(19 * mainSize) });

  const extra = clamp(islands - 1, 0, 5), [lo, hi] = ISLAND_SIZES[size] ?? ISLAND_SIZES.medium;
  const names = shuffle([...Array(NAME_COUNT).keys()], rand), turn = rand() * Math.PI * 2;
  for (let k = 0; k < extra; k++) {
    const hexes = lo + Math.floor(rand() * (hi - lo + 1)), want = Math.round(hexes * HEX_CELLS * 1.1);
    const dist = distanceTo((i) => owner[i] !== NO_ISLAND, WORK, WORK), R = Math.sqrt(want / Math.PI) * CELL;
    const a = turn + (k / extra) * Math.PI * 2 + (rand() - 0.5) * 0.4;
    // go out from the middle until there is room
    let r = 4; const at = (q) => grid.cellAt(Math.cos(a) * q, Math.sin(a) * q);
    while (at(r) >= 0 && dist[at(r)] * CELL < R * 1.15 + SEA_GAP) r += 0.1;
    if (at(r) < 0) continue;
    const edge = (SEA_MARGIN / CELL) | 0;
    const cells = growIsland(grid, Math.cos(a) * r, Math.sin(a) * r, want, rand, (i) => {
      const c = i % WORK, q = (i - c) / WORK;
      return dist[i] * CELL > SEA_GAP && c > edge && q > edge && c < WORK - edge && q < WORK - edge;
    });
    if (cells.length < want * 0.7) continue;
    const id = info.length;
    for (const i of cells) owner[i] = id;
    info.push({ id, nameNo: names[k], cells, hexes });
  }

  const terrain = new Uint8Array(grid.count), coast = distanceTo((i) => owner[i] === NO_ISLAND, WORK, WORK);
  for (const I of info) {
    let x = 0, z = 0; for (const i of I.cells) { x += grid.centerX(i); z += grid.centerZ(i); }
    I.x = x / I.cells.length; I.z = z / I.cells.length;
    const parts = {}, spines = [], all = [FOREST, PASTURE, FIELD, HILLS, MOUNTAINS];
    if (I.id === 0) {
      Object.assign(parts, { [FOREST]: 4, [PASTURE]: 4, [FIELD]: 4, [HILLS]: 3, [MOUNTAINS]: 3 });
      parts[all[Math.floor(rand() * 5)]]++;
      const a = rand() * Math.PI * 2; // two ranges on opposite sides, one longer
      for (const [s, len] of [[1, 2.6], [-1, 1.5]]) spines.push(spine(I.x + Math.cos(a) * 1.9 * wide * s, I.z + Math.sin(a) * 1.9 * wide * s, len * mainSize ** 0.8, rand));
    } else {
      const mix = shuffle([...all], rand);
      for (let k = 0; k < I.hexes; k++) parts[mix[k % 5]] = (parts[mix[k % 5]] ?? 0) + 1;
      const a = rand() * Math.PI * 2;
      if (parts[MOUNTAINS]) spines.push(spine(I.x + Math.cos(a) * 0.45, I.z + Math.sin(a) * 0.45, 0.7, rand));
    }
    layTerrain(grid, I.cells, parts, terrain, coast, spines, rand);
  }

  // crop to a square around the middle, so that its outline doesn't give away where the islands are
  let reach = 0;
  for (let i = 0; i < grid.count; i++) if (terrain[i]) reach = Math.max(reach, Math.abs(grid.centerX(i)), Math.abs(grid.centerZ(i)));
  const side = Math.min(WORK, Math.ceil((reach + SEA_MARGIN) * 2 / CELL / BLOCK / 2) * BLOCK * 2), cut = (WORK - side) / 2;
  const g = createGrid(side, side), map = { seed, grid: g, terrain: new Uint8Array(g.count), island: new Uint8Array(g.count), buildable: new Uint8Array(g.count), islands: [] };
  for (let r = 0; r < side; r++) for (let c = 0; c < side; c++) {
    const from = (r + cut) * WORK + c + cut, to = r * side + c;
    map.terrain[to] = terrain[from]; map.island[to] = owner[from];
  }
  map.islands = info.map(({ id, nameNo, x, z, cells }) => ({ id, nameNo, x, z, size: cells.length }));
  map.fertility = layFertility(map);
  const relief = buildRelief(map); let slope = cellSlopes(map, relief);
  if (rivers) { const land = map.terrain.slice(); planRivers(map, relief, rivers === 2); carveRivers(map, relief); slope = slope.map((s, i) => (land[i] ? s : 0)); } // (banks don't count as steep: roads cross on bridges)
  const { fish, grounds } = layFish(map); map.fish = fish; map.fishGrounds = grounds;
  map.steep = new Uint8Array(g.count);
  for (let i = 0; i < g.count; i++) { map.buildable[i] = map.terrain[i] && slope[i] < STEEP && !map.river?.[i] ? 1 : 0; map.steep[i] = map.terrain[i] && slope[i] >= ROAD_STEEP ? 1 : 0; }
  const over = new Map();
  if (cliffs) {
    planCliffs(map, rocks); raiseCliffs(map, relief); const now = cellSlopes(map, relief), { n, step, cliff } = relief;
    if (cliff) for (let i = 0; i < g.count; i++) { if (!map.terrain[i] || relief.riverAt(g.centerX(i), g.centerZ(i)) < 0.15 || !cliff[Math.round((g.centerZ(i) - relief.z0) / step) * n + Math.round((g.centerX(i) - relief.x0) / step)]) continue; map.buildable[i] = now[i] < STEEP && !map.river?.[i] ? 1 : 0; map.steep[i] = now[i] >= ROAD_STEEP ? 1 : 0; over.set(i, now[i]); }
  }
  if (rocks) planRocks(map); markSheer(map, slope, over, relief); map.high = cellHeights(map, relief);
  return { map, relief };
}
