// The smooth surface over the cells: heights, soft terrain borders and coast.
// Worked out from the map data and its seed alone, so it never has to be saved
// or sent. (Only + - * / and square roots here: those give the same result in every browser.)

import { mulberry32, createNoise2D, fbm, clamp, smoothstep } from '../core/noise.js';
import { erode } from '../core/erosion.js';
import { distanceTo, blur, refine, sample } from './fields.js';
import { CELL } from './grid.js';
import { carveRivers } from './rivers.js';
import { raiseCliffs } from './cliffs.js';
import { FOREST, PASTURE, FIELD, HILLS, MOUNTAINS } from './mapData.js';

export const SUB = 4; // surface points per cell side
// softness of the borders (in cells), height of the summits, and how much each mountain range differs from that (0.35 = up to 35%)
export const LOOK = { blend: 3, peaks: 1.1, vary: 0.35 };

/** One random height factor per mountain range, as a smooth layer. */
function rangeHeights(map, vary, spread, sub) {
  const { cols, count } = map.grid, rand = mulberry32(map.seed * 53 + 31), f = new Float32Array(count), m = new Float32Array(count), nb = [];
  for (let s = 0; s < count; s++) {
    if (map.terrain[s] !== MOUNTAINS || m[s]) continue;
    const k = 1 + (rand() * 2 - 1) * vary, range = [s]; m[s] = 1;
    for (let q = 0; q < range.length; q++) { f[range[q]] = k; for (const j of map.grid.neighbours(range[q], nb)) if (map.terrain[j] === MOUNTAINS && !m[j]) { m[j] = 1; range.push(j); } }
  }
  const F = refine(blur(f, cols, cols, spread, 2), cols, sub), M = refine(blur(m, cols, cols, spread, 2), cols, sub);
  for (let k = 0; k < F.length; k++) F[k] = M[k] > 1e-4 ? F[k] / M[k] : 1;
  return F;
}

/**
 * -> { n, step, x0, z0, height, shore, weight[1..5], fertile, wear, deposit, heightAt(x, z), weightAt(t, x, z) }
 * sub: points per side of a cell; fewer give a rough relief quickly, for the small map of the start screen. The game itself always takes SUB.
 * n × n points; height 0 = sea level; shore = distance to the coast (negative in the sea).
 */
export function buildRelief(map, look = LOOK, sub = SUB) {
  const { cols, x0, z0 } = map.grid, n = cols * sub + 1, N = n * n, step = CELL / sub;
  const rand = mulberry32(map.seed * 13 + 5), n1 = createNoise2D(rand), n2 = createNoise2D(rand), n3 = createNoise2D(rand);

  // Cell layer -> smooth fine layer
  const smooth = (test, r) => {
    const a = new Float32Array(cols * cols);
    for (let i = 0; i < a.length; i++) a[i] = test(i) ? 1 : 0;
    return refine(r > 0 ? blur(a, cols, cols, r, 2) : a, cols, sub);
  };

  // Coast: rounded cell outline with a little noise, then the distance to it
  const land = smooth((i) => map.terrain[i] > 0, 1);
  const isLand = new Uint8Array(N);
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) {
    const v = land[k]; if (v < 0.2) continue;
    isLand[k] = v + (v < 0.8 ? fbm(n1, i * step * 3.1, j * step * 3.1, 2) * 0.16 : 0) > 0.5 ? 1 : 0;
  }
  const out = distanceTo((k) => isLand[k], n, n), inn = distanceTo((k) => !isLand[k], n, n);
  let shore = new Float32Array(N);
  for (let k = 0; k < N; k++) shore[k] = (isLand[k] ? inn[k] - 0.5 : 0.5 - out[k]) * step;
  shore = blur(shore, n, n, 2, 2);

  // Terrain: share of each type at every point. Sea cells take the land next to them.
  const weight = [null], sum = new Float32Array(N);
  for (let t = 1; t <= 5; t++) { weight[t] = smooth((i) => map.terrain[i] === t, look.blend); for (let k = 0; k < N; k++) sum[k] += weight[t][k]; }
  for (let t = 1; t <= 5; t++) for (let k = 0; k < N; k++) weight[t][k] = sum[k] > 1e-4 ? weight[t][k] / sum[k] : 0;

  // Mountains: how far inside the range, plus wide foothills around it
  const isM = new Uint8Array(N), pts = [];
  for (let k = 0; k < N; k++) if (weight[MOUNTAINS][k] > 0.5) { isM[k] = 1; pts.push(k); }
  const inside = distanceTo((k) => !isM[k], n, n);
  const foot = smooth((i) => map.terrain[i] === MOUNTAINS, 5);
  const rock = new Float32Array(N), { spines } = map; // spines: points along ranges that stand side by side, see worlds.js; with them every range keeps its own crest, and valleys lie between them
  let top = 1e-6;
  if (pts.length) for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) {
    if (weight[MOUNTAINS][k] < 0.02 || shore[k] < 0) continue;
    const x = i * step, z = j * step;
    const wx = x + fbm(n3, x * 1.8, z * 1.8, 3) * 0.22, wz = z + fbm(n3, x * 1.8 + 9, z * 1.8 - 3, 3) * 0.22;
    let ridge = 0, amp = 0.55, f = 1.5, prev = 1;
    for (let o = 0; o < 5; o++) {
      let v = 1 - Math.abs(n1(wx * f + o * 17, wz * f - o * 11)); v = v * Math.sqrt(v);
      ridge += v * amp * prev; prev = clamp(v * 1.2, 0, 1); amp *= 0.47; f *= 2.03;
    }
    let crest = 0, core = smoothstep(-0.05, spines ? 0.8 : 1.05, inside[k] * step + fbm(n2, x * 2.5, z * 2.5, 2) * 0.2);
    if (spines) { let d = 9, high = 1; for (const p of spines) { const e = (p.x - x0 - wx) ** 2 + (p.z - z0 - wz) ** 2; if (e < d) { d = e; high = p.high; } } crest = Math.max(0, 1 - Math.sqrt(d) / 0.44) * high; core *= 0.4 + 0.72 * crest; }
    const v = (0.12 * weight[MOUNTAINS][k] + core) * (spines ? 0.2 + crest * 0.42 + ridge * ridge * 0.6 + ridge * 0.2 : 0.12 + ridge * ridge * 0.9 + ridge * 0.25) * smoothstep(0, 0.5, shore[k]);
    rock[k] = v; if (v > top) top = v;
  }
  let wear = null, deposit = null;
  if (pts.length) {
    for (let k = 0; k < N; k++) rock[k] /= top;
    // rain falls on the mountains only; the rest of the map costs nothing
    let next = 0;
    const drops = () => { // erode() asks for x, then y
      if (next >= 0 && !(next & 1)) { drops.k = pts[Math.floor(rand() * pts.length)]; next++; return (drops.k % n + rand()) / (n - 2); }
      next++; return (Math.floor(drops.k / n) + rand()) / (n - 2);
    };
    const e = erode(rock, n, drops, { droplets: Math.round(pts.length * 1.6), radius: 2 });
    const soft = blur(rock, n, n, 1, 1);
    for (let k = 0; k < N; k++) rock[k] = rock[k] * 0.5 + soft[k] * 0.5;
    const norm = (a) => { let m = 1e-6; for (const v of a) if (v > m) m = v; for (let k = 0; k < N; k++) a[k] /= m; return a; };
    wear = norm(blur(e.wear, n, n, 1, 1)); deposit = norm(blur(e.deposit, n, n, 1, 1));
  }

  const fertile = smooth((i) => map.fertility[i] > 0, 1); // 0..1, soft edges

  const tall = rangeHeights(map, look.vary, look.blend + 1, sub);
  const height = new Float32Array(N), up = map.upland ? refine(map.upland, cols, sub) : null; // up: how high the plateaus lie, see worlds.js
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) {
    const s = shore[k];
    if (s < 0) { height[k] = Math.max(-0.25, s * 0.45); continue; }
    const x = i * step, z = j * step;
    const roll = fbm(n2, x * 0.9 + 3, z * 0.9, 4) * 0.5 + 0.5, bump = fbm(n1, x * 2.6, z * 2.6 + 5, 3) * 0.5 + 0.5;
    const w = (t) => weight[t][k];
    const soft = w(FOREST) * (0.04 + roll * 0.16) + w(PASTURE) * (0.03 + roll * 0.13) + w(FIELD) * (0.03 + roll * 0.05)
      + w(HILLS) * (0.05 + roll * 0.16 + bump * bump * 0.36) + w(MOUNTAINS) * (0.05 + roll * 0.1) + foot[k] * 0.16;
    // beach first, then up to the land behind it
    height[k] = Math.min(s, 0.1) * 0.3 + soft * smoothstep(0.05, 0.55, s) + rock[k] * look.peaks * tall[k] + (up ? up[k] : 0);
  }

  const at = (a, x, z) => sample(a, n, n, (x - x0) / step, (z - z0) / step);
  const R = { n, step, x0, z0, height, shore, weight, fertile, wear, deposit, fertileAt: (x, z) => at(fertile, x, z), heightAt: (x, z) => at(height, x, z), shoreAt: (x, z) => at(shore, x, z), weightAt: (t, x, z) => at(weight[t], x, z),
    river: null, riverAt: (x, z) => (R.river ? at(R.river, x, z) : 1), waterAt: (x, z) => at(R.water, x, z), up, upAt: (x, z) => (up ? at(up, x, z) : 0), bridges: [], standAt: (x, z) => standAt(R, x, z) };
  if (map.rivers) carveRivers(map, R);
  if (map.cliff) raiseCliffs(map, R);
  return R;
}

/** Height at which somebody stands: on a bridge (R.bridges, laid by roads.js: { p: [[x, z, y]], x, z, r }), in shallow river water, or on the ground. */
function standAt(R, x, z) {
  const h = R.heightAt(x, z); if (!R.river || R.riverAt(x, z) > 0.07) return h;
  for (const b of R.bridges) { if ((b.x - x) ** 2 + (b.z - z) ** 2 > b.r * b.r) continue; let near = 0.045 ** 2, y = null; for (const p of b.p) { const d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < near) { near = d; y = p[2]; } } if (y != null) return Math.max(h, y); }
  return R.riverAt(x, z) < 0 ? Math.max(h, R.waterAt(x, z) - 0.004) : h;
}

/** Steepness of each cell (rise over run, measured across the whole cell). */
/** How high the middle of every square lies; water is 0. */
export const cellHeights = (map, R) => Float32Array.from({ length: map.grid.count }, (_, i) => (map.terrain[i] ? Math.max(0, R.heightAt(map.grid.centerX(i), map.grid.centerZ(i))) : 0));
export function cellSlopes(map, { height, n }) {
  const { cols, count } = map.grid, out = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    if (!map.terrain[i]) continue;
    const c = i % cols, r = (i - c) / cols, k = (r * n + c) * SUB, a = height[k], b = height[k + SUB], d = height[k + SUB * n], e = height[k + SUB * n + SUB];
    const gx = (b + e - a - d) / 2 / CELL, gz = (d + e - a - b) / 2 / CELL;
    out[i] = Math.sqrt(gx * gx + gz * gz);
  }
  return out;
}
