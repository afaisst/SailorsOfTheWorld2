// Worlds with more daring shapes, in three kinds, see KINDS. Everything after the shape and the terrain (relief, rivers, cliffs, rocks, fish) is done by the same code as the first kind of map (mapgen.js).
// Saved games make their map again from its number: any change here that moves a single random number changes every map. src/map/check.mjs finds that out.
import { mulberry32, createNoise2D, fbm, clamp, smoothstep } from '../core/noise.js';
import { CELL, createGrid } from './grid.js';
import { distanceTo, blur } from './fields.js';
import { WATER, FOREST, PASTURE, FIELD, HILLS, MOUNTAINS, NO_ISLAND, NAME_COUNT, ALL_NAMES } from './mapData.js';
import { layTerrain, markSheer } from './mapgen.js';
import { buildRelief, cellSlopes, cellHeights } from './relief.js';
import { layFertility } from './fertility.js';
import { planRivers, carveRivers } from './rivers.js';
import { planCliffs, raiseCliffs, CLIFF } from './cliffs.js';
import { planRocks } from './rocks.js';
import { layFish } from './shore.js';
import { roadAllowed } from './path.js';

export const DEEP = 10; // water this many squares from any land is deep ocean
const HEX = 166, OCEAN_GAP = [2.72, 3.3], STEEP = 0.35, ROCKY = 0.12, ROAD_STEEP = 0.4, BLOCK = 24, MARGIN = 2.2;
/** The two sliders, 0 … 1; 0.5 gives KINDS as they are. isles: how many islands lie beyond deep ocean. water: how broken up the continent is, from one land mass to many with narrow
    straits; its land stays about the same. low / high: [main, rough, isles close by, how many beyond deep ocean]. The main island never gets smaller than four starting towns need. */
const ENDS = {
  islands: { low: [33, 1.2, [[0, 2.4, 3.6], [1, 0.8, 1.8], [2, 0.22, 0.6]], 2], high: [16.5, 1.85, [[4, 2.4, 3.8], [9, 0.8, 1.8], [13, 0.22, 0.6]], 9] },
  continent: { low: [49, 0.75, [[0, 0.3, 0.7]], 0], high: [29, 1.35, [[4, 3, 5.5], [5, 0.8, 2], [6, 0.22, 0.6]], 5] },
  mixed: { low: [42, 1.05, [[0, 2.2, 3.4], [1, 0.8, 1.8], [2, 0.22, 0.6]], 2], high: [28, 1.4, [[4, 2.2, 4], [7, 0.8, 1.8], [10, 0.22, 0.6]], 8] },
};
/** great: larger mountain ranges (newer games). One long main range, with room for passes, and more of the land is mountains. */
const GREAT = { islands: { ranges: [4.4, 1.6, 1.1], share: 3.7 }, continent: { ranges: [10, 5, 2.4], share: 5 }, mixed: { ranges: [8, 3.6, 1.8], share: 5.2 } };
/** upland: high plateaus on the main island (newest games). shares: how much of its land without the mountains; high: from and to; edge: how wide their sides are, from steep to gentle; coast: how far from the sea they begin. */
const UPLAND = { shares: { islands: [0.3], continent: [0.26, 0.15], mixed: [0.25] }, high: [0.4, 0.52], edge: [0.6, 1.6], coast: 0.35 };
/** Lifts large regions of the main island, most of them leaning on mountains -> map.upland: how much higher every square lies. What grows there stays as it is. much: the slider "High plateaus", up to 1 = all of UPLAND; with less they are smaller, a little lower, and the second one goes. */
function planUpland(map, much = 1) {
  const { grid, terrain, island, seed } = map, W = grid.cols, rand = mulberry32(seed * 61 + 19), main = []; for (let i = 0; i < grid.count; i++) if (island[i] === 0) main.push(i); const flat = main.filter((i) => terrain[i] !== MOUNTAINS).length;
  const inland = distanceTo((i) => island[i] !== 0, W, W), rock = distanceTo((i) => terrain[i] === MOUNTAINS, W, W), taken = new Uint8Array(grid.count), mids = [], up = (map.upland = new Float32Array(grid.count));
  for (const full of UPLAND.shares[map.kind]) {
    const share = full * much; if (mids.length && share < 0.06) continue;
    const want = Math.round(flat * share), r = root(want * grid.cellArea / PI); let c = -1, top = -9;
    for (let t = 0; t < 400; t++) { const i = main[Math.floor(rand() * main.length)]; if (terrain[i] === MOUNTAINS || taken[i]) continue;
      const v = Math.min(1, inland[i] * CELL / r) * 2.2 - Math.abs(rock[i] * CELL / r - 0.75) * 1.1 + mids.reduce((m, o) => Math.min(m, grid.distance(o, i) / r), 2.4) * 0.8 + rand() * 0.35; if (v > top) { top = v; c = i; } }
    if (c < 0) continue; mids.push(c); const n = createNoise2D(rand), n2 = createNoise2D(rand), a = rand() * 3.1416, e = cos(a), o = sin(a), st = 1 + rand() * 0.3, x0 = grid.centerX(c), z0 = grid.centerZ(c), high = (UPLAND.high[0] + rand() * (UPLAND.high[1] - UPLAND.high[0])) * (0.65 + 0.35 * much);
    const spread = (many) => grow(grid, c, many, (x, z) => { const i = grid.cellAt(x, z); x -= x0; z -= z0; const u = (x * e + z * o) / st, v = (z * e - x * o) * st; return 1 - root(u * u + v * v) / r + fbm(n, x * 1.3 / r + 3, z * 1.3 / r, 3) * 0.6 + (terrain[i] === MOUNTAINS ? 0.1 : 0); }, (i) => inland[i] * CELL > UPLAND.coast && !taken[i]);
    let cells = spread(want); for (let q = 0; q < 2 && cells.length; q++) cells = spread(Math.round(Math.min(want * 1.8, cells.length * want / Math.max(1, cells.filter((i) => terrain[i] !== MOUNTAINS).length)))); // (the mountains on it come on top)
    if (cells.length < want * 0.5) continue; const on = new Uint8Array(grid.count); for (const i of cells) on[i] = 1; const deep = distanceTo((i) => !on[i], W, W), near = distanceTo((i) => on[i], W, W);
    for (const i of cells) { const wide = UPLAND.edge[0] + (UPLAND.edge[1] - UPLAND.edge[0]) * smoothstep(-0.3, 0.35, fbm(n2, grid.centerX(i) * 0.5, grid.centerZ(i) * 0.5, 2)); const v = clamp(deep[i] * CELL / Math.min(wide, r * 0.75), 0, 1); up[i] = high * (0.75 * v + 0.25 * smoothstep(0, 1, v)); }
    for (let i = 0; i < grid.count; i++) if (near[i] * CELL < 0.5) taken[i] = 1;
  }
  map.upland = blur(up, W, W, 2, 2); return map;
}
/** great = 2: ranges stand side by side, so the mountains are wider: every range gets one or two shorter ones next to it. great = 3: also, rivers come out of a cave at the foot of the mountains. */
const WIDE = { islands: { ranges: [3.2, 1.4], share: 4.6 }, continent: { ranges: [8, 4, 1.8], share: 7 }, mixed: { ranges: [5, 2.6, 1.3], share: 6 } };
/** The slider "Mountainous" (newest games), 0 … 1: from short, narrow ranges over KINDS as they are (0.5) to those of GREAT (1). With it, rivers come out of caves. */
const LOW = { ranges: 0.45, share: 0.5 };
function mountainous(kind, t) {
  const K = KINDS[kind], G = GREAT[kind], many = K.parts[4], u = Math.abs(t - 0.5) * 2, to = (a, b) => a + (b - a) * u;
  return { ...K, caves: true, ranges: K.ranges.map((l, k) => to(l, t < 0.5 ? l * LOW.ranges : G.ranges[k])), parts: [...K.parts.slice(0, 4), to(many, t < 0.5 ? many * LOW.share : G.share)] };
}
function settings(kind, isles, water, great = false, upland = false, mountains = null) {
  const K = mountains != null ? mountainous(kind, mountains) : great ? { ...KINDS[kind], great, caves: great >= 3, ranges: (great >= 2 ? WIDE : GREAT)[kind].ranges, parts: [...KINDS[kind].parts.slice(0, 4), (great >= 2 ? WIDE : GREAT)[kind].share] } : KINDS[kind], E = ENDS[kind], span = (a, b, t) => a + (b - a) * t, count = (n) => (n?.length ? (n[0] + n[1]) / 2 : n ?? 0), out = { ...K, upland };
  if (water !== 0.5) { const [main, rough, near] = water < 0.5 ? E.low : E.high, t = Math.abs(water - 0.5) * 2; out.main = span(K.main, main, t); out.rough = span(K.rough, rough, t);
    const lists = Math.max(near.length, K.isles.length); out.isles = Array.from({ length: lists }, (_, k) => { const a = K.isles[k + K.isles.length - lists], b = near[k + near.length - lists], size = a ?? b; return [Math.round(span(count(a?.[0]), count(b?.[0]), t)), size[1], size[2]]; }); }
  if (out.main < K.main) { const f = out.main / K.main; out.ranges = K.ranges.map((l) => l * f); out.lakes = K.lakes?.map((l) => l * f * f); } // mountains and lakes shrink with it
  if (isles !== 0.5) { const n = (isles < 0.5 ? E.low : E.high)[3]; out.ocean = [Math.round(span(count(K.ocean[0]), n, Math.abs(isles - 0.5) * 2)), K.ocean[1], K.ocean[2]]; }
  return out;
}
/** main: land of the main island, 20 = today; shape: how it is put together; rough: how ragged its coast is; isles: [how many, from, to] in the same unit as main, close to other land (gap: width of the straits); ocean: the same for islands beyond deep ocean, each on its own; ranges: lengths of the mountain ranges; cliffs: at most this part of the coast */
export const KINDS = {
  islands: { main: 21, shape: 'chain', rough: 1.75, isles: [[2, 2.4, 3.6], [5, 0.8, 1.8], [9, 0.22, 0.6]], gap: [0.52, 0.85], ocean: [5, 1.9, 3.8], fine: 0.72, ranges: [1.7, 1.3, 0.9], lakes: null, cliffs: 0.2, parts: [5, 4, 4, 3, 2.4] },
  continent: { main: 48, shape: 'arms', rough: 1.0, isles: [[[0, 2], 0.3, 0.7]], gap: [0.6, 1.2], ocean: [[0, 2], 1.8, 3.2], fine: 0.52, ranges: [6, 3, 1.8], lakes: null, cliffs: 0.42, parts: [4, 4, 4, 3, 3] },
  mixed: { main: 36, shape: 'both', rough: 1.35, isles: [[1, 2.2, 3.4], [3, 0.8, 1.8], [6, 0.22, 0.6]], gap: [0.52, 0.95], ocean: [4, 1.9, 3.8], fine: 0.58, ranges: [5, 2.4, 1.4], lakes: [3.4, 1.3, 0.6], cliffs: 0.34, parts: [4, 4, 4, 3, 3.6] },
};
const shuffle = (a, rand) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }, root = Math.sqrt;
// Only + - * / and square roots give the same result in every browser, so angles are worked out here.
const PI = 3.141592653589793, sin = (x) => { x -= Math.round(x / (2 * PI)) * 2 * PI; let t = x, s = x; for (let k = 1; k < 13; k++) { t *= -x * x / ((2 * k) * (2 * k + 1)); s += t; } return s; }, cos = (x) => sin(x + PI / 2);

/** Grows from the start cell, always taking the best cell on the rim, until there are `want`; then rounds off single cells and fills holes. score(x, z) in map units. */
function grow(grid, start, want, score, allowed) {
  const S = new Float64Array(grid.count).fill(9e9), at = (i) => (S[i] > 8e9 ? (S[i] = allowed(i) ? score(grid.centerX(i), grid.centerZ(i)) : -1e9) : S[i]);
  const heap = [], better = (p, q) => S[p] > S[q], nb = [], state = new Uint8Array(grid.count);
  const push = (v) => { let k = heap.push(v) - 1; while (k) { const p = (k - 1) >> 1; if (!better(heap[k], heap[p])) break; [heap[k], heap[p]] = [heap[p], heap[k]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && better(heap[c + 1], heap[c])) c++; if (!better(heap[c], heap[k])) break; [heap[k], heap[c]] = [heap[c], heap[k]]; k = c; } } return top; };
  if (at(start) < -1e8) return []; push(start); state[start] = 1; let n = 0;
  while (heap.length && n < want) { const i = pop(); state[i] = 2; n++; for (const j of grid.neighbours(i, nb)) if (!state[j] && at(j) > -1e8) { state[j] = 1; push(j); } }
  // only the part of the world around the new land is looked at: w × h cells from (c0, r0)
  const W = grid.cols; let c0 = W, c1 = 0, r0 = grid.rows, r1 = 0; for (let i = 0; i < grid.count; i++) if (state[i] === 2) { const c = i % W, r = (i - c) / W; if (c < c0) c0 = c; if (c > c1) c1 = c; if (r < r0) r0 = r; if (r > r1) r1 = r; }
  c0 = Math.max(0, c0 - 6); r0 = Math.max(0, r0 - 6); const w = Math.min(W - 1, c1 + 6) - c0 + 1, h = Math.min(grid.rows - 1, r1 + 6) - r0 + 1, cell = (k) => (r0 + Math.floor(k / w)) * W + c0 + k % w;
  const soft = blur(Float32Array.from({ length: w * h }, (_, k) => (state[cell(k)] === 2 ? 1 : 0)), w, h, 1, 2), on = new Uint8Array(w * h); let first = -1, b = 1e9;
  for (let k = 0; k < on.length; k++) on[k] = soft[k] > 0.5 && at(cell(k)) > -1e8 ? 1 : 0;
  for (let k = 0; k < on.length; k++) if (on[k]) { const d = grid.distance(cell(k), start); if (d < b) { b = d; first = k; } } if (first < 0) return [];
  const beside = (k) => { nb.length = 0; const c = k % w; if (c) nb.push(k - 1); if (c < w - 1) nb.push(k + 1); if (k >= w) nb.push(k - w); if (k + w < on.length) nb.push(k + w); return nb; };
  const sea = new Uint8Array(w * h), todo = []; for (let k = 0; k < on.length; k++) if (!on[k] && (k < w || k >= on.length - w || k % w === 0 || k % w === w - 1)) { sea[k] = 1; todo.push(k); }
  while (todo.length) for (const j of beside(todo.pop())) if (!sea[j] && !on[j]) { sea[j] = 1; todo.push(j); }
  const seen = new Uint8Array(w * h), out = [first]; seen[first] = 1; for (const c of out) for (const j of beside(c)) if (!seen[j] && !sea[j]) { seen[j] = 1; out.push(j); } return out.map(cell);
}
/** New land came: brings `far`, the distance to the nearest land, up to date. Only 64 squares around it are done, nothing asks for more. */
function nearer(far, grid, cells) {
  const W = grid.cols; let c0 = W, c1 = 0, r0 = W, r1 = 0; for (const i of cells) { const c = i % W, r = (i - c) / W; c0 = Math.min(c0, c); c1 = Math.max(c1, c); r0 = Math.min(r0, r); r1 = Math.max(r1, r); }
  c0 = Math.max(0, c0 - 64); r0 = Math.max(0, r0 - 64); const w = Math.min(W - 1, c1 + 64) - c0 + 1, h = Math.min(W - 1, r1 + 64) - r0 + 1, on = new Uint8Array(w * h); for (const i of cells) { const c = i % W; on[((i - c) / W - r0) * w + c - c0] = 1; }
  const d = distanceTo((k) => on[k], w, h); for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) { const i = (r + r0) * W + c + c0, v = d[r * w + c]; if (v < far[i]) far[i] = v; }
}
/** Main islands are made of round pieces [x, z, radius], which are then bent and torn by noise. */
function pieces(shape, R, rand) {
  const out = [], walk = (x, z, a, steps, r0, r1, step) => { for (let k = 0; k < steps; k++) { const f = steps > 1 ? k / (steps - 1) : 0; out.push([x, z, R * (r0 + (r1 - r0) * f)]); a += (rand() - 0.5) * 1.1; x += cos(a) * R * step; z += sin(a) * R * step; } };
  const a = rand() * 6.283;
  if (shape === 'chain') { walk(0, 0, a, 4, 0.42, 0.3, 0.58); walk(0, 0, a + 2 + rand() * 2.2, 4, 0.42, 0.28, 0.58); if (rand() < 0.75) walk(0, 0, a + 1.1 + rand() * 0.7, 3, 0.32, 0.26, 0.55); }
  else {
    const arms = shape === 'arms' ? 5 : 4, body = shape === 'arms' ? 0.62 : 0.47, st = 0.3 + rand() * 0.25; for (const e of [-1, 0, 1]) out.push([cos(a) * R * st * e, sin(a) * R * st * e, R * body * (e ? 0.85 + rand() * 0.2 : 1)]);
    for (let k = 0; k < arms; k++) { const b = a + (k + (rand() - 0.5) * 0.6) / arms * 6.283, d = R * (body + 0.12); walk(cos(b) * d, sin(b) * d, b, 3 + Math.floor(rand() * 3), 0.24, 0.11, 0.2); }
  }
  return out;
}
/** A mountain range: a bending line that stays on the land. */
function range(grid, coast, x, z, length, rand, room = 0.3) {
  const turn = rand() * 6.283; let best = null; for (let t = 0; t < 14; t++) {
    const pts = []; let good = 0; for (const s of [1, -1]) { let a = turn + t * 0.4488 + (s < 0 ? PI : 0), bend = (rand() - 0.5) * 0.9, px = x, pz = z; for (let l = 0; l < length / 2; l += 0.15) { const i = grid.cellAt(px, pz); if (i < 0 || coast[i] * CELL < room) break; good += Math.min(1, coast[i] * CELL); pts.push({ x: px, z: pz, l: l * s, nx: -sin(a) * s, nz: cos(a) * s }); px += cos(a) * 0.15; pz += sin(a) * 0.15; a += bend * 0.15; } }
    if (!best || good > best.good) best = { good, pts };
  } return best.pts;
}
/** One or two shorter ranges beside a range, at a distance that leaves a valley in between. */
function beside(grid, coast, pts, rand) {
  const out = [], half = pts.reduce((m, p) => Math.max(m, Math.abs(p.l)), 0), first = rand() < 0.5 ? 1 : -1, many = half > 1.1 || rand() < 0.4 ? 2 : 1;
  for (let k = 0; k < many; k++) { const side = k ? -first : first, off = 0.66 + rand() * 0.16, mid = (rand() - 0.5) * half * 0.5, long = half * (0.62 + rand() * 0.25), n = createNoise2D(rand), high = 0.72 + rand() * 0.24, l = [];
    for (const p of pts) { if (Math.abs(p.l - mid) > long) continue; const d = side * (off + n(p.l * 0.8, 3.1) * 0.14), x = p.x + p.nx * d, z = p.z + p.nz * d, i = grid.cellAt(x, z); if (i >= 0 && coast[i] * CELL > 1) l.push({ x, z, high }); }
    if (l.length > 4) out.push(l); }
  return out;
}
/** How many starting towns find forest, hills and corn land around them, however unluckily the players choose? reach: border of a starting town */
export function startingRoom(map, { reach = 1.31, clear = 0.36, need = 9, tries = 12 } = {}) {
  const { grid, terrain, island } = map, W = grid.cols, rand = mulberry32(map.seed + 99), all = [], n0 = Math.floor(reach / CELL), use = new Uint8Array(grid.count), dc = [], dr = [], near = [], k = new Int32Array(6); for (let b = -n0; b <= n0; b++) for (let a = -n0; a <= n0; a++) if (a * a + b * b <= (reach / CELL) ** 2) { dc.push(a); dr.push(b); near.push(root(a * a + b * b) * CELL <= clear); } for (let i = 0; i < grid.count; i++) if (island[i] === 0 && map.buildable[i]) { all.push(i); use[i] = 1; } let worst = 99;
  for (let t = 0; t < tries; t++) {
    const taken = new Uint8Array(grid.count); let n = 0; for (const c of shuffle([...all], rand)) { if (n >= 8) break; if (taken[c] || terrain[c] === MOUNTAINS) continue; k.fill(0); const x = c % W, z = (c - x) / W, rows = grid.rows; for (let q = 0; q < dc.length; q++) { const a = x + dc[q], b = z + dr[q]; if (a < 0 || b < 0 || a >= W || b >= rows) continue; const i = b * W + a; if (use[i] && !taken[i] && !near[q]) k[terrain[i]]++; } if (k[FOREST] < need || k[HILLS] < need || k[FIELD] < need) continue; n++; for (let q = 0; q < dc.length; q++) { const a = x + dc[q], b = z + dr[q]; if (a >= 0 && b >= 0 && a < W && b < rows) taken[b * W + a] = 1; } }
    worst = Math.min(worst, n);
  } return worst;
}
/** Shares out the terrain of these islands. */
function layLand({ K, W, grid, owner, terrain, rand }, list) {
  const coast = distanceTo((i) => owner[i] === NO_ISLAND, W, W);
  for (const I of list) {
    let x = 0, z = 0; for (const i of I.cells) { x += grid.centerX(i); z += grid.centerZ(i); } I.x = x / I.cells.length; I.z = z / I.cells.length; const all = [FOREST, PASTURE, FIELD, HILLS, MOUNTAINS], parts = {}, spines = [];
    const inside = (min, away) => { const o = I.cells.filter((i) => coast[i] * CELL > min); let best = null; for (let t = 0; t < 40 && o.length; t++) { const i = o[Math.floor(rand() * o.length)], px = grid.centerX(i), pz = grid.centerZ(i); let d = 9; for (const s of spines) for (const p of s) d = Math.min(d, root((p.x - px) ** 2 + (p.z - pz) ** 2)); const v = Math.min(d, away) + coast[i] * CELL * 0.4; if (!best || v > best[2]) best = [px, pz, v]; } return best; };
    if (I.id === 0) { all.forEach((t, k) => (parts[t] = K.parts[k])); for (const len of K.ranges) { const p = inside(0.95, 3.2) ?? inside(0.6, 3.2) ?? inside(0.2, 3.2); if (p) spines.push(range(grid, coast, p[0], p[1], len, rand, 0.8)); /* room for a road between the mountains and the water */ } if (K.great >= 2) { for (const s of [...spines]) spines.push(...beside(grid, coast, s, rand)); I.spines = spines.flat(); } }
    else if (I.hexes < 0.6) parts[rand() < 0.6 ? FOREST : PASTURE] = 1;
    else { const mix = shuffle([...all], rand), many = Math.max(I.alone ? 3 : 1, Math.min(5, Math.round(I.hexes))); for (let k = 0; k < many; k++) parts[mix[k]] = 1; if (parts[MOUNTAINS]) { const p = inside(0.3, 1); if (p) spines.push(range(grid, coast, p[0], p[1], 0.8, rand)); } }
    layTerrain(grid, I.cells, parts, terrain, coast, spines, rand, K.fine);
  }
}
/** The islands around the main one. */
function addIslands(L) {
  const { K, W, grid, owner, info, rand } = L;
  const names = shuffle([...Array(NAME_COUNT).keys()], rand).concat(shuffle(Array.from({ length: ALL_NAMES - NAME_COUNT }, (_, k) => k + NAME_COUNT), mulberry32(L.no + info[0].cells.length))), edge = Math.round(MARGIN / CELL), far = distanceTo((i) => owner[i] !== NO_ISLAND, W, W);
  for (const [many, lo, hi, alone] of [...K.isles, [...K.ocean, true]]) for (let k = 0, count = many.length ? many[0] + Math.floor(rand() * (many[1] - many[0] + 1)) : many; k < count; k++) {
    const hexes = lo + rand() * (hi - lo), want = Math.round(hexes * HEX), r = root(want / PI) * CELL, [g0, g1] = alone ? OCEAN_GAP : K.gap, gap = g0 + rand() * (g1 - g0);
    let best = null; for (let t = 0; t < 3000; t++) { // close to other land, but rather near the middle of the world
      const i = Math.floor(rand() * grid.count), d = far[i] * CELL; if (d < r * 1.1 + gap || d > r * 1.1 + gap + 0.5) continue; const x = grid.centerX(i), z = grid.centerZ(i), pull = hexes < 0.7 ? -0.8 : alone ? 9 : 2.2, v = root(x * x + z * z) * (0.35 + rand() * 0.9) + rand() * 1.5 + info.slice(1).reduce((s, o) => s + pull / (0.5 + (o.x - x) ** 2 + (o.z - z) ** 2), 0); if (!best || v < best.v) best = { v, i, x, z };
    }
    if (!best) continue; const n = createNoise2D(rand), a = rand() * 3.1416, c = cos(a), s = sin(a), st = 1.05 + rand() * 0.4;
    const cells = grow(grid, best.i, want, (x, z) => { x -= best.x; z -= best.z; const u = (x * c + z * s) / st, v = (z * c - x * s) * st; return 1 - root(u * u + v * v) / r + fbm(n, x * 1.1 / r + 7, z * 1.1 / r, 4) * 1.15; }, (i) => { const q = i % W, p = (i - q) / W; return far[i] * CELL > gap && q > edge && p > edge && q < W - edge && p < W - edge; });
    if (cells.length < want * 0.6) continue; const id = info.length; for (const i of cells) owner[i] = id; nearer(far, grid, cells); info.push({ id, nameNo: names[(id - 1) % names.length], cells, hexes, alone: !!alone, x: best.x, z: best.z });
  }
}
/** The main island with its lakes and terrain, without heights. */
function layout(K, seed) {
  const rand = mulberry32(seed), W = 384, grid = createGrid(W, W), owner = new Uint8Array(grid.count).fill(NO_ISLAND), info = [], lakes = [];
  const R = root(K.main * HEX * CELL * CELL / PI), P = pieces(K.shape, R, rand), n1 = createNoise2D(rand), n2 = createNoise2D(rand), n3 = createNoise2D(rand);
  const score = (x, z) => { // how far inside the nearest piece, after bending the plane
    const u = x + fbm(n1, x * 0.33, z * 0.33, 3) * 1.5, v = z + fbm(n2, x * 0.33 + 5, z * 0.33, 3) * 1.5; let s = -9; for (const [a, b, r] of P) s = Math.max(s, (r - root((u - a) ** 2 + (v - b) ** 2)) / R); return s + fbm(n3, x * 0.62, z * 0.62, 5, 2.1, 0.55) * 0.42 * K.rough;
  };
  const main = grow(grid, grid.cellAt(P[0][0], P[0][1]) , Math.round(K.main * HEX), score, () => true); for (const i of main) owner[i] = 0; info.push({ id: 0, nameNo: null, cells: main, hexes: K.main });
  // lakes lie well inside the main island, away from each other
  if (K.lakes) { let inland = distanceTo((i) => owner[i] !== 0, W, W); const mid = []; for (const size of K.lakes) {
    const spots = info[0].cells.filter((i) => inland[i] * CELL > (size > 2 ? 1.05 : 0.8)); if (!spots.length) continue; let c = -1, far = -1; for (let t = 0; t < 12; t++) { const i = spots[Math.floor(rand() * spots.length)], d = mid.reduce((m, o) => Math.min(m, grid.distance(o, i)), 5) + rand() + inland[i] * CELL * 0.5; if (d > far) { far = d; c = i; } }
    const n = createNoise2D(rand), a = rand() * 3.1416, e = cos(a), o = sin(a), st = 1.25 + rand() * 0.45, x0 = grid.centerX(c), z0 = grid.centerZ(c), want = Math.round(size * (0.8 + rand() * 0.4) * HEX), r = root(want / PI) * CELL;
    const cells = grow(grid, c, want, (x, z) => { x -= x0; z -= z0; const u = (x * e + z * o) / st, v = (z * e - x * o) * st; return 1 - root(u * u + v * v) / r + fbm(n, x * 1.2 / r, z * 1.2 / r, 4) * 1.5; }, (i) => inland[i] * CELL > 0.42); if (cells.length < 40) continue;
    mid.push(c); for (const i of cells) owner[i] = NO_ISLAND; const wet = new Set(cells); info[0].cells = info[0].cells.filter((i) => !wet.has(i)); lakes.push(cells); inland = distanceTo((i) => owner[i] !== 0, W, W);
  } }
  const L = { K, W, grid, owner, terrain: new Uint8Array(grid.count), info, lakes, rand }; layLand(L, info); return L;
}
/** Is a layout worth playing? Room for `towns` starting towns and one piece of land for roads. 1 = yes, less = how close. */
function worth({ grid, owner, terrain, info }, seed, towns = 4) {
  const rocky = (i) => terrain[i] === MOUNTAINS || grid.within(i, 0.27).some((j) => terrain[j] === MOUNTAINS), buildable = new Uint8Array(grid.count); let all = 0; for (const i of info[0].cells) if (!rocky(i)) { buildable[i] = 1; all++; }
  const seen = new Uint8Array(grid.count), nb = []; let big = 0; for (const s of info[0].cells) { if (!buildable[s] || seen[s]) continue; const l = [s]; seen[s] = 1; for (const c of l) for (const j of grid.touching(c, nb)) if (buildable[j] && !seen[j]) { seen[j] = 1; l.push(j); } big = Math.max(big, l.length); }
  return Math.min(1, big / all / 0.93) * Math.min(1, startingRoom({ grid, terrain, island: owner, buildable, seed }, { need: 13, tries: 8 }) / towns);
}
/** Islands that count for winning: deep ocean lies between them and all other land -> Set of ids. */
export function oceanIslands(map, deep = DEEP) {
  const { grid, terrain, island } = map, coast = distanceTo((i) => terrain[i] !== WATER, grid.cols, grid.rows), seen = new Uint8Array(grid.count), nb = [], out = new Set();
  for (let s = 0; s < grid.count; s++) { if (!terrain[s] || seen[s]) continue; const l = [s], ids = new Set(); seen[s] = 1; for (const c of l) { if (terrain[c]) ids.add(island[c]); for (const j of grid.touching(c, nb)) if (!seen[j] && coast[j] < deep) { seen[j] = 1; l.push(j); } } if (ids.size === 1 && !ids.has(0)) out.add([...ids][0]); }
  return out;
}
/** Part of the main island that one road network can reach. */
export function roadShare(map) {
  const { grid, island } = map, seen = new Uint8Array(grid.count), nb = [], ok = (i) => island[i] === 0 && roadAllowed(map, i); let all = 0, big = 0;
  for (let s = 0; s < grid.count; s++) { if (!ok(s) || seen[s]) continue; const l = [s]; seen[s] = 1; for (const c of l) for (const j of grid.touching(c, nb)) if (ok(j) && !seen[j]) { seen[j] = 1; l.push(j); } all += l.length; big = Math.max(big, l.length); } return big / all;
}
/** The coasts of a world: everything that is decided before the terrain of the small islands and the heights. L.no: which layout it is; give it as `no` to skip the search. */
function coasts(seed, kind, { isles = 0.5, water = 0.5, great = false, upland = false, mountains = null } = {}, no = -1) {
  const K = settings(kind, isles, water, great, upland, mountains), first = (t) => seed * 7919 + kind.length * 31 + t * 104729; let L = null, top = -1;
  if (no >= 0) { L = layout(K, first(no)); L.no = no; } else for (let t = 0; t < 20 && top < 1; t++) { const next = layout(K, first(t)), v = worth(next, first(t)); if (v > top) { top = v; L = next; L.no = t; } }
  addIslands(L); return L;
}
/** Only the coasts of a world, for a quick picture (drawChart with relief null) while somebody moves a slider -> map with land (all of it pasture), islands and lakes. The finished map has the same coasts, but its rivers widen where they reach the sea. */
export function outlineWorld(seed, kind = 'islands', sliders) { return bare(cut(seed, kind, coasts(seed, kind, sliders))); }
const bare = (map) => { map.terrain = map.island.map((v) => (v === NO_ISLAND ? WATER : PASTURE)); return map; };
/** kind: one of KINDS; isles, water: the sliders, see ENDS; mountains: the slider "Mountainous", null in older games, which may have great instead: larger mountain ranges; upland: the slider "High plateaus", 0 or false: none, 1 or true: all (a game has to save them all like the sliders). Returns { map, relief, attempt } like generateMap; map.lakes: [cells], map.kind.
 * attempt: which of the many tries was good enough. Whoever gives it back, with the same seed, kind and sliders, gets the same world without the search.
 * watch: { coasts(map), terrain(map) } for a picture meanwhile: the map as soon as its coasts are known (like outlineWorld), and again with the terrain that will most likely be taken, still without heights. */
export function generateWorld(seed, kind = 'islands', { attempt = null, ...sliders } = {}, watch = {}) {
  const L = coasts(seed, kind, sliders, attempt == null ? -1 : Math.floor(attempt / 100)); watch.coasts?.(bare(cut(seed, kind, L))); const main = L.info[0], first = main.cells.map((i) => L.terrain[i]), { spines } = main; layLand(L, L.info.slice(1));
  // terrain number no of the main island: 0 = as it came with the layout, others are laid out anew; the coasts stay
  const lay = (no) => { if (no) layLand({ ...L, rand: mulberry32(seed * 7919 + kind.length * 31 + 15485863 + no * 104729) }, [main]); else main.cells.forEach((i, k) => { L.terrain[i] = first[k]; }), main.spines = spines; return L; };
  if (attempt != null) { const W = build(seed, kind, lay(attempt % 100)); delete W.map.judged; return { ...W, attempt }; }
  // heights are slow: guess first, then check the finished map, because mountains may leave too little room or cut the island in two for roads
  let best = null, no = 0; const guess = (n) => playable(guessSteep(lift(cut(seed, kind, lay(n)), L.K)));
  for (let built = 0, most = L.K.caves ? 7 : 4; built < most && !(best?.v >= 1); built++) {
    let pick = 0; if (built || guess(0) < 0.72) for (let q = 0, top = -1; q < 14 && top < 1; q++) { const v = guess(++no); if (v > top) { top = v; pick = no; } }
    if (!built) watch.terrain?.(lift(cut(seed, kind, lay(pick)), L.K));
    const W = build(seed, kind, lay(pick), 0.7), v = W.v ?? playable(W.map); if (!best || v > best.v) best = { ...W, v, no: pick };
  }
  if (!best.map) Object.assign(best, build(seed, kind, lay(best.no)));
  delete best.map.judged; return { map: best.map, relief: best.relief, attempt: L.no * 100 + best.no };
}
const lift = (map, K) => (K.upland ? planUpland(map, +K.upland) : map); // (upland: true in games from before the slider, the same as 1)
/** Cuts the square around all land out of the big sheet: the map with terrain and islands. */
function cut(seed, kind, { W, grid, owner, terrain, info, lakes }) {
  // cut out a square around everything
  let x0 = W, x1 = 0, z0 = W, z1 = 0; for (let i = 0; i < grid.count; i++) if (owner[i] !== NO_ISLAND) { const c = i % W, r = (i - c) / W; x0 = Math.min(x0, c); x1 = Math.max(x1, c); z0 = Math.min(z0, r); z1 = Math.max(z1, r); }
  const side = Math.ceil((Math.max(x1 - x0, z1 - z0) + 1 + 2 * MARGIN / CELL) / BLOCK / 2) * BLOCK * 2, cx = Math.round((x0 + x1 - side) / 2), cz = Math.round((z0 + z1 - side) / 2), g = createGrid(side, side), map = { seed, kind, grid: g, terrain: new Uint8Array(g.count), island: new Uint8Array(g.count).fill(NO_ISLAND), buildable: new Uint8Array(g.count), islands: [] };
  for (let r = 0; r < side; r++) for (let c = 0; c < side; c++) { const a = c + cx, b = r + cz; if (a < 0 || b < 0 || a >= W || b >= W) continue; map.terrain[r * side + c] = terrain[b * W + a]; map.island[r * side + c] = owner[b * W + a]; }
  const move = (i) => (Math.floor(i / W) - cz) * side + (i % W) - cx, sx = (W / 2 - cx - side / 2) * CELL, sz = (W / 2 - cz - side / 2) * CELL;
  map.lakes = lakes.map((l) => l.map(move)); map.islands = info.map(({ id, nameNo, x, z, cells }) => ({ id, nameNo, x: x + sx, z: z + sz, size: cells.length })); if (info[0].spines) map.spines = info[0].spines.map(({ x, z, high = 1 }) => ({ x: x + sx, z: z + sz, high })); return map;
}
/** Guesses where the main island gets too steep for buildings and roads, without working out its heights: the same hills as in relief.js, but only at the corners of the squares and without the
    mountains themselves. Fills map.buildable and map.steep. Takes a few hundredths of the time, so a bad terrain is found before the slow part. */
function guessSteep(map) {
  const { grid, terrain, island, seed } = map, W = grid.cols, rand = mulberry32(seed * 13 + 5), n1 = createNoise2D(rand), n2 = createNoise2D(rand), n = W + 1, H = new Float32Array(n * n).fill(-1);
  const soft = (t, r) => { const a = new Float32Array(terrain.length); for (let i = 0; i < a.length; i++) if (t ? terrain[i] === t : terrain[i]) a[i] = 1; return blur(a, W, W, r, 2); }, all = soft(0, 3), part = [null, 1, 2, 3, 4, 5].map((t) => t && soft(t, 3)), foot = soft(MOUNTAINS, 5), shore = distanceTo((i) => !terrain[i], W, W);
  const { upland } = map, height = (c, r) => { const k = r * n + c; if (H[k] >= 0) return H[k]; const q = r * W + c, mid = (a) => (a[q] + a[q - 1] + a[q - W] + a[q - W - 1]) / 4, x = c * CELL, z = r * CELL, w = (t) => mid(part[t]) / Math.max(1e-4, mid(all)), s = Math.max(0, mid(shore) - 0.5) * CELL;
    const roll = fbm(n2, x * 0.9 + 3, z * 0.9, 4) * 0.5 + 0.5, bump = fbm(n1, x * 2.6, z * 2.6 + 5, 3) * 0.5 + 0.5, e = clamp((s - 0.05) / 0.5, 0, 1);
    return H[k] = Math.min(s, 0.1) * 0.3 + e * e * (3 - 2 * e) * (w(FOREST) * (0.04 + roll * 0.16) + w(PASTURE) * (0.03 + roll * 0.13) + w(FIELD) * (0.03 + roll * 0.05) + w(HILLS) * (0.05 + roll * 0.16 + bump * bump * 0.36) + w(MOUNTAINS) * (0.05 + roll * 0.1) + mid(foot) * 0.16) + (upland ? mid(upland) : 0); };
  map.steep = new Uint8Array(grid.count); for (let i = 0; i < grid.count; i++) { map.buildable[i] = 0; if (island[i] !== 0) continue; const c = i % W, r = (i - c) / W, a = height(c, r), b = height(c + 1, r), d = height(c, r + 1), e = height(c + 1, r + 1), gx = (b + e - a - d) / 2 / CELL, gz = (d + e - a - b) / 2 / CELL, v = root(gx * gx + gz * gz), rocky = terrain[i] === MOUNTAINS || part[MOUNTAINS][i] > ROCKY; map.buildable[i] = !rocky && v < STEEP ? 1 : 0; map.steep[i] = rocky || v >= roadLimit(map, i) ? 1 : 0; }
  return map;
}
/** Judging a map: the sides of a plateau don't stop a road, unless they are steep (see markSheer). */
const roadLimit = (map, i) => (map.upland?.[i] > 0.01 && map.terrain[i] !== MOUNTAINS ? 1.2 : ROAD_STEEP);
/** Room for four starting towns and one road network? 1 = yes, less = how close. */
const playable = (map) => { const { sheer, steep } = map; map.sheer = null; if (map.judged) map.steep = map.judged; // judged by map.steep, as always, so that the same numbers keep choosing the same maps
  const road = Math.min(1, roadShare(map) / 0.85), v = road < 0.6 ? road * 0.5 : road * Math.min(1, startingRoom(map) / 4); map.sheer = sheer; map.steep = steep; delete map.judged; return v; };
/** Heights and everything after them, as in mapgen.js. */
function build(seed, kind, L, stop = 0) {
  const { K, lakes } = L, map = lift(cut(seed, kind, L), K), g = map.grid;
  map.fertility = layFertility(map); const relief = buildRelief(map); let slope = cellSlopes(map, relief);
  if (stop) { for (let i = 0; i < g.count; i++) { map.buildable[i] = map.terrain[i] && slope[i] < STEEP ? 1 : 0; } map.steep = slope.map((v, i) => (v >= roadLimit(map, i) ? 1 : 0)); const v = playable(map); if (v < stop) return { v }; map.steep = null; } // hopeless already: don't bother with rivers and cliffs
  const land = map.terrain.slice(); planRivers(map, relief, true, K.caves); carveRivers(map, relief); slope = slope.map((s, i) => (land[i] ? s : 0));
  const { fish, grounds } = layFish(map); map.fish = fish; map.fishGrounds = grounds; map.steep = new Uint8Array(g.count);
  for (const l of map.lakes) { let x = 0, z = 0; for (const i of l) { x += g.centerX(i) / l.length; z += g.centerZ(i) / l.length; } const r = 0.3 * root(l.length / 100); grounds.push({ x, z, r }); for (const i of l) if (root((g.centerX(i) - x) ** 2 + (g.centerZ(i) - z) ** 2) < r) fish[i] = 1; }
  for (let i = 0; i < g.count; i++) { map.buildable[i] = map.terrain[i] && slope[i] < STEEP && !map.river[i] ? 1 : 0; map.steep[i] = map.terrain[i] && slope[i] >= ROAD_STEEP ? 1 : 0; }
  const share = CLIFF.share; CLIFF.share = K.cliffs; try { planCliffs(map, true); } finally { CLIFF.share = share; }
  if (lakes.length) { const wet = new Uint8Array(g.count), near = []; for (const l of map.lakes) for (const i of l) wet[i] = 1; for (let i = 0; i < g.count; i++) if (map.cliff[i] && g.touching(i, near).some((j) => wet[j])) map.cliff[i] = 0; }
  raiseCliffs(map, relief); const over = new Map(), now = cellSlopes(map, relief), { n, step, cliff } = relief;
  if (cliff) for (let i = 0; i < g.count; i++) { if (!map.terrain[i] || relief.riverAt(g.centerX(i), g.centerZ(i)) < 0.15 || !cliff[Math.round((g.centerZ(i) - relief.z0) / step) * n + Math.round((g.centerX(i) - relief.x0) / step)]) continue; map.buildable[i] = now[i] < STEEP && !map.river[i] ? 1 : 0; map.steep[i] = now[i] >= ROAD_STEEP ? 1 : 0; over.set(i, now[i]); }
  planRocks(map); markSheer(map, slope, over, relief); map.high = cellHeights(map, relief); if (map.upland) map.judged = map.steep.map((s, i) => (s && (over.get(i) ?? slope[i]) >= roadLimit(map, i) ? 1 : 0)); return { map, relief };
}
