// Rivers: from the high mountains, winding over the land, into the sea. Only on maps made with { rivers: true } (small deltas, as in older games) or { rivers: 2 } (one broad mouth).
// planRivers() finds the courses and writes them into the map; carveRivers() cuts them into the relief. (Only + - * / and square roots, as in relief.js.)
import { mulberry32, createNoise2D, clamp, smoothstep } from '../core/noise.js';
import { CELL } from './grid.js';
import { distanceTo } from './fields.js';
import { MOUNTAINS, PASTURE, WATER, NO_ISLAND } from './mapData.js';

export const RIVER = {
  from: 0.011, to: 0.042, // half width at the spring and at the coast
  way: 3.4,               // how far from the spring a river of the main island likes to reach the sea
  apart: 0.75,            // rivers keep this far from each other
  delta: 0.42,            // how far the delta reaches into the sea
  funnel: 1.15, wide: 0.4, // a broad mouth: how far inland it begins, and its half width at the coast
};
/** Good places for a river to come out of a mountain range: at its edge, with high rock behind and room in front, some way apart; the best first. */
function feet(map, R, cells) {
  const { grid, terrain } = map, near = [], all = [];
  for (const i of cells) {
    const x = grid.centerX(i), z = grid.centerZ(i); if (R.shoreAt(x, z) < 0.7 || !grid.neighbours(i, near).some((j) => terrain[j] !== MOUNTAINS && terrain[j] !== WATER)) continue;
    let ox = 0, oz = 0, open = 0; for (const j of grid.within(i, 0.6)) if (terrain[j] !== MOUNTAINS) { ox += grid.centerX(j) - x; oz += grid.centerZ(j) - z; open++; } const l = Math.sqrt(ox * ox + oz * oz); if (l < 1e-6 || open < 25) continue; ox /= l; oz /= l;
    const y = R.heightAt(x, z), h = (d) => R.heightAt(x + ox * d, z + oz * d); all.push({ i, x, z, v: Math.max(h(-0.25), h(-0.45)) - y + Math.min(0.25, (y - Math.max(h(0.3), h(0.6))) * 1.5) + Math.min(2, R.shoreAt(x, z)) * 0.12 });
  }
  all.sort((a, b) => b.v - a.v || a.i - b.i); const out = []; for (const a of all) { if (out.length > 3) break; if (out.every((b) => dist([a.x, a.z], [b.x, b.z]) > 1)) out.push(a); } return out.map((a) => a.i);
}
const STEP = 0.03, dist = (a, b) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2);

function resample(p, step = STEP) {
  const out = [p[0]]; let need = step;
  for (let k = 1; k < p.length; k++) { let a = p[k - 1]; const b = p[k]; let l = dist(a, b); while (l >= need) { a = [a[0] + (b[0] - a[0]) * need / l, a[1] + (b[1] - a[1]) * need / l]; out.push(a); l = dist(a, b); need = step; } need -= l; }
  if (dist(out[out.length - 1], p[p.length - 1]) > step * 0.3) out.push(p[p.length - 1]); return out;
}
const even = (p, times) => { for (let n = 0; n < times; n++) p = p.map((a, k) => (k && k < p.length - 1 ? [(p[k - 1][0] + 2 * a[0] + p[k + 1][0]) / 4, (p[k - 1][1] + 2 * a[1] + p[k + 1][1]) / 4] : a)); return p; };

/** The courses -> map.rivers: [{ lines: [[[x, z, half width]]], mouth: { x, z, dx, dz } }], map.river: Uint8Array, 1 = river. Land of the delta becomes pasture; with `broad` mouths, land in the mouth becomes sea.
 *  foot: rivers come out of the rock at the foot of the mountains and never run through mountains; map.caves = true tells that. Without it (older games) they begin high up. */
export function planRivers(map, R, broad = false, foot = false) {
  const { grid, terrain, island } = map, rand = mulberry32(map.seed * 71 + 11), noise = createNoise2D(rand), { n, step, height, shore } = R;
  const m = (n - 1) / 2 + 1, near = [], rivers = [], mouths = [], X = (q) => R.x0 + (q % m) * 2 * step, Z = (q) => R.z0 + Math.floor(q / m) * 2 * step, at = (q) => Math.floor(q / m) * 2 * n + (q % m) * 2;
  // mountain ranges, largest first
  const seen = new Uint8Array(grid.count), ranges = [];
  for (let s = 0; s < grid.count; s++) {
    if (terrain[s] !== MOUNTAINS || seen[s]) continue; const cells = [s]; seen[s] = 1;
    for (const c of cells) for (const j of grid.neighbours(c, near)) if (terrain[j] === MOUNTAINS && !seen[j]) { seen[j] = 1; cells.push(j); }
    if (cells.length >= 50) ranges.push(cells);
  }
  ranges.sort((a, b) => b.length - a.length);
  const perIsland = {}, taken = [], rock = foot ? distanceTo((i) => terrain[i] === MOUNTAINS, grid.cols, grid.rows) : null, dry = (x, z, sx, sz) => { const i = grid.cellAt(x, z); return i >= 0 && terrain[i] === MOUNTAINS && (x - sx) ** 2 + (z - sz) ** 2 > 0.03; };
  for (const cells of ranges) {
    const id = island[cells[0]]; if ((perIsland[id] ?? 0) >= (id === 0 ? 3 : 1)) continue;
    const y = (i) => R.heightAt(grid.centerX(i), grid.centerZ(i)), top = cells.reduce((a, b) => (y(b) > y(a) ? b : a)), high = y(top);
    const spring = cells.filter((i) => y(i) > high * 0.5 && y(i) < high * 0.78).sort((a, b) => grid.distance(a, top) - grid.distance(b, top) || a - b)[0] ?? top;
    const tries = foot ? feet(map, R, cells) : [spring]; let found = null;
    for (const source of tries) {
    const sx = grid.centerX(source), sz = grid.centerZ(source), start = Math.round((sz - R.z0) / step / 2) * m + Math.round((sx - R.x0) / step / 2);
    // cheapest ways from the spring to everywhere: downhill, along winding bands of noise, away from the coast and from other rivers
    const cost = new Float32Array(m * m).fill(1e9), from = new Int32Array(m * m).fill(-1), done = new Uint8Array(m * m), heap = [[0, start]]; cost[start] = 0;
    const push = (e) => { let k = heap.push(e) - 1; while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const pop = () => { const first = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[k][0] <= heap[c][0]) break; [heap[k], heap[c]] = [heap[c], heap[k]]; k = c; } } return first; };
    const ends = [];
    while (heap.length) {
      const q = pop()[1]; if (done[q]) continue; done[q] = 1; const c = q % m, r = (q - c) / m, h = height[at(q)];
      if (shore[at(q)] < 0.05) { ends.push(q); continue; }
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        if (!a && !b) continue; const t = (r + b) * m + c + a; if (done[t]) continue; const s = shore[at(t)]; if (s < 0) continue;
        const x = X(t), z = Z(t); if (foot && dry(x, z, sx, sz)) continue; const l = 2 * step * (a && b ? 1.4142 : 1); if (taken.some((p) => (p[0] - x) ** 2 + (p[1] - z) ** 2 < RIVER.apart ** 2)) continue;
        const band = Math.abs(noise(x * 0.9, z * 0.9)) * 3 + Math.abs(noise(x * 2.3 + 9, z * 2.3)) * 1.2;
        const v = cost[q] + l * (0.6 + band + 2.5 * clamp(1 - s / 0.5, 0, 1)) + Math.max(0, height[at(t)] - h) * 40 + (foot ? l * 14 * clamp(1 - rock[grid.cellAt(x, z)] * CELL / 0.6, 0, 1) : 0); // (and soon away from the rock)
        if (v < cost[t]) { cost[t] = v; from[t] = q; push([v, t]); }
      }
    }
    // the mouth: open sea in front, not too near to another one
    const reach = id === 0 ? RIVER.way : Math.sqrt(map.islands[id].size / 3.1416) * CELL * 1.1; let best = null;
    for (const q of ends) {
      const x = X(q), z = Z(q), e = 0.12; let dx = R.shoreAt(x - e, z) - R.shoreAt(x + e, z), dz = R.shoreAt(x, z - e) - R.shoreAt(x, z + e); const l = Math.sqrt(dx * dx + dz * dz); if (l < 1e-4) continue; dx /= l; dz /= l;
      const free = (u, v) => R.shoreAt(x + dx * u - dz * v, z + dz * u + dx * v); if (free(0.5, 0) > -0.35 || free(1, 0) > -0.7 || free(0.4, 0.5) > -0.1 || free(0.4, -0.5) > -0.1 || mouths.some((o) => dist(o, [x, z]) < 1.6)) continue;
      const bad = Math.abs(dist([x, z], [sx, sz]) - reach) + cost[q] * 0.1; if (!best || bad < best.bad) best = { bad, q, x, z, dx, dz, sx, sz, from };
    }
    if (!foot) { found = best; break; } if (!best || dist([best.x, best.z], [sx, sz]) < 0.8) continue;
    best.dug = 0; let low = 9; const way = []; for (let q = best.q; q >= 0; q = from[q]) way.push(height[at(q)]); for (const h of way.reverse()) { low = Math.min(low, h); best.dug = Math.max(best.dug, h - low); } // how deep it would have to cut into the land
    if (!found || best.dug < found.dug) found = best; if (found.dug < 0.05) break;
    }
    const best = found;
    if (!best || dist([best.x, best.z], [best.sx, best.sz]) < 0.8 || best.dug > 0.12) continue;
    let p = []; for (let q = best.q; q >= 0; q = best.from[q]) p.push([X(q), Z(q)]); p.reverse(); p = resample(even(p, 5));
    // meanders where the land is open
    const total = p.length * STEP, k0 = rand() * 50;
    p = p.map(([x, z], k) => {
      const a = p[Math.max(0, k - 2)], b = p[Math.min(p.length - 1, k + 2)], l = dist(a, b) || 1, s = k * STEP, open = (1 - R.weightAt(MOUNTAINS, x, z)) * smoothstep(0.2, 0.7, s) * smoothstep(0.45, 0.8, total - s) * smoothstep(0.15, 0.4, R.shoreAt(x, z));
      const off = clamp(noise(s * 1.9 + k0, 3.7) * 0.42, -0.17, 0.17) * open; return [x - (b[1] - a[1]) / l * off, z + (b[0] - a[0]) / l * off];
    });
    p = resample(even(p, 3)); const { x, z, dx, dz } = best, width = (f) => (foot ? 0.017 : RIVER.from) + (RIVER.to - (foot ? 0.017 : RIVER.from)) * Math.sqrt(f) * (id === 0 ? 1 : 0.8);
    if (broad) { // the river widens like a funnel and runs out into the sea
      const size = id === 0 ? 1 : 0.72, long = RIVER.funnel * size, cut = Math.max(2, p.length - 1 - Math.round(long * 0.7 / STEP)), A = p[cut], B = p[Math.max(0, cut - 5)], tl = dist(A, B) || 1, bend = long * 0.3;
      const C = [A[0] + (A[0] - B[0]) / tl * bend, A[1] + (A[1] - B[1]) / tl * bend], D = [x - dx * bend, z - dz * bend], E = [x + dx * 0.42, z + dz * 0.42], end = [];
      for (let k = 1; k <= 40; k++) { const t = k / 40, u = 1 - t; end.push([0, 1].map((e) => u * u * u * A[e] + 3 * u * u * t * C[e] + 3 * u * t * t * D[e] + t * t * t * E[e])); }
      const l = resample([...p.slice(0, cut + 1), ...end]), all = l.length - 1, line = l.map(([a, b], k) => { const o = clamp(1 - (all - k) * STEP / (long + 0.42), 0, 1); return [a, b, width(Math.min(1, k / cut)) + RIVER.wide * 1.25 * size * o * o * (0.55 + 0.45 * o)]; });
      rivers.push({ island: id, lines: [line], broad: true, mouth: { x, z, dx, dz } }); mouths.push([x, z]); taken.push(...line.filter((_, k) => k % 4 === 0)); perIsland[id] = (perIsland[id] ?? 0) + 1; continue;
    }
    // the delta: the river parts shortly before the coast
    const cut = Math.max(2, p.length - 1 - Math.round(0.34 / STEP)), A = p[cut], B = p[Math.max(0, cut - 4)], tl = dist(A, B) || 1, T = [(A[0] - B[0]) / tl, (A[1] - B[1]) / tl], w = width(1);
    const lines = [p.slice(0, cut + 1).map(([a, b], k) => [a, b, width(k / cut)])];
    for (const [side, out, part, bend] of [[0.05, 1.4, 0.72, 0.2], [0.52, 1.0, 0.6, 0.26], [-0.5, 1.08, 0.55, 0.26]]) {
      const E = [x + dx * RIVER.delta * out - dz * side, z + dz * RIVER.delta * out + dx * side], C = [A[0] + T[0] * bend + (E[0] - A[0]) * 0.12, A[1] + T[1] * bend + (E[1] - A[1]) * 0.12], arm = [], wave = rand() * 9;
      for (let k = 0; k <= 24; k++) { const t = k / 24, u = 1 - t, o = noise(t * 3.1 + wave, 8.2) * 0.13 * 4 * t * u; arm.push([u * u * A[0] + 2 * u * t * C[0] + t * t * E[0] - dz * o, u * u * A[1] + 2 * u * t * C[1] + t * t * E[1] + dx * o]); }
      const r = resample(arm); lines.push(r.map(([a, b], k) => [a, b, w * (part + (1 - part) * smoothstep(0.25, 0, k / r.length) + 0.5 * smoothstep(0.6, 1, k / r.length))]));
    }
    rivers.push({ island: id, lines, mouth: { x, z, dx, dz } }); mouths.push([x, z]); taken.push(...lines.flat().filter((_, k) => k % 4 === 0)); perIsland[id] = (perIsland[id] ?? 0) + 1;
  }
  map.rivers = rivers; if (foot) map.caves = true; map.river = new Uint8Array(grid.count);
  for (const v of rivers) if (v.broad) {
    openMouth(v, R, map.seed); for (const [a, b, w] of v.lines[0]) if (w > SEA) for (const i of grid.within(grid.cellAt(a, b), w + 0.2)) if (terrain[i] !== WATER && R.shoreAt(grid.centerX(i), grid.centerZ(i)) < 0) { terrain[i] = WATER; island[i] = NO_ISLAND; map.fertility[i] = 0; }
  } else layDelta(v, R, map.seed, (x, z) => { const i = grid.cellAt(x, z); if (i >= 0 && terrain[i] === WATER && R.shoreAt(grid.centerX(i), grid.centerZ(i)) > 0.01) { terrain[i] = PASTURE; island[i] = v.island; } });
  // every square the water runs through; joined side by side, so that no road slips through at a corner
  for (const { lines } of rivers) for (const l of lines) {
    let last = -1;
    for (let k = 1; k < l.length; k++) for (let f = 0; f < 4; f++) {
      const x = l[k - 1][0] + (l[k][0] - l[k - 1][0]) * f / 4, z = l[k - 1][1] + (l[k][1] - l[k - 1][1]) * f / 4, i = grid.cellAt(x, z); if (i === last) continue;
      if (last >= 0 && !grid.neighbours(last, near).includes(i)) { const [a, b] = grid.neighbours(last, []).filter((j) => grid.neighbours(i, near).includes(j)), d = (j) => dist([grid.centerX(j), grid.centerZ(j)], [x, z]); if (a != null) { const j = b == null || d(a) < d(b) ? a : b; if (terrain[j]) map.river[j] = 1; } }
      if (terrain[i]) map.river[i] = 1; last = i;
    }
  }
}

const SEA = 0.075; // where a broad mouth has this half width, the sea begins
/** Lets the sea into a broad mouth: the coast runs around it, with low banks. */
function openMouth({ lines: [line] }, R, seed) {
  const { n, step, shore, height } = R, noise = createNoise2D(mulberry32(seed * 7 + 3)), far = 0.6, best = new Map();
  for (let k = 1; k < line.length; k++) {
    const [ax, az, aw] = line[k - 1], [bx, bz, bw] = line[k]; if (bw < SEA) continue; const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-9, reach = far + bw;
    for (let j = Math.max(0, Math.ceil((Math.min(az, bz) - reach - R.z0) / step)); j <= Math.min(n - 1, (Math.max(az, bz) + reach - R.z0) / step); j++) for (let i = Math.max(0, Math.ceil((Math.min(ax, bx) - reach - R.x0) / step)); i <= Math.min(n - 1, (Math.max(ax, bx) + reach - R.x0) / step); i++) {
      const x = R.x0 + i * step, z = R.z0 + j * step, t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1), e = Math.sqrt((x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2) - aw - (bw - aw) * t, q = j * n + i; if (e < (best.get(q) ?? far)) best.set(q, e);
    }
  }
  for (const [q, d] of best) {
    const x = R.x0 + (q % n) * step, z = R.z0 + Math.floor(q / n) * step, e = d + noise(x * 3.7, z * 3.7) * 0.035 * smoothstep(-0.25, -0.02, d) * smoothstep(far, 0.2, d); if (e >= shore[q]) continue;
    shore[q] = e; height[q] = e < 0 ? Math.max(-0.25, e * 0.45) : Math.min(height[q], Math.min(e, 0.1) * 0.3 + e * e * 1.1);
  }
}

/** Low, sandy land in front of the mouth. */
function layDelta({ mouth: { x, z, dx, dz } }, R, seed, each = () => {}) {
  const { n, step, shore, height } = R, noise = createNoise2D(mulberry32(seed * 7 + 3)), far = 3.2, land = 1.1; // (the sea around it gets shallower too, without a step)
  for (let j = Math.max(0, Math.floor((z - far - R.z0) / step)); j <= Math.min(n - 1, (z + far - R.z0) / step); j++) for (let i = Math.max(0, Math.floor((x - far - R.x0) / step)); i <= Math.min(n - 1, (x + far - R.x0) / step); i++) {
    const px = R.x0 + i * step, pz = R.z0 + j * step, u = (px - x) * dx + (pz - z) * dz, v = (pz - z) * dx - (px - x) * dz, k = j * n + i; if (shore[k] > 0.09) continue;
    const p = u + 0.05, q = Math.sqrt((p / (p > 0 ? RIVER.delta + 0.03 : 0.3)) ** 2 + (v / 0.62) ** 2), s = q < 1 ? Math.min(0.09, (1 - q) * 0.42 + noise(px * 4.3, pz * 4.3) * 0.07) : -Math.sqrt(p * p + v * v) * (1 - 1 / q) + (q < 2 ? noise(px * 4.3, pz * 4.3) * 0.07 * (2 - q) : 0); if (s <= shore[k]) continue;
    shore[k] = s; height[k] = Math.max(height[k], s < 0 ? Math.max(-0.25, s * 0.45) : s * 0.22);
  }
  for (let a = -land; a <= land; a += CELL / 2) for (let b = -land; b <= land; b += CELL / 2) each(x + a, z + b);
}

/**
 * Cut the rivers of the map into its relief. Adds to R: river (distance to the bank at every point, negative in the water), riverAt(x, z), water (height of the water),
 * waterAt(x, z) and rivers: [[[x, z, half width, height of the water]]].
 */
export function carveRivers(map, R) {
  const { n, step, height, shore } = R, N = n * n, off = new Float32Array(N).fill(1), level = new Float32Array(N); R.rivers = [];
  for (const v of map.rivers) {
    if (v.broad) openMouth(v, R, map.seed); else layDelta(v, R, map.seed); let mouth = 1;
    v.lines.forEach((l, no) => {
      let low = no ? mouth : 9; let y = l.map(([x, z], k) => (low = Math.min(low, Math.max(0.007, R.heightAt(x, z) - 0.004), no ? 9 : 0.012 + (l.length - 1 - k) * STEP * (map.caves ? 0.6 : map.upland ? 0.26 : 0.09)))); if (!no) for (let k = y.length - 2; k >= 0; k--) y[k] = Math.max(y[k], y[k + 1]); // water never runs uphill
      for (let t = 0; t < 6; t++) y = y.map((a, k) => (k && k < y.length - 1 ? (y[k - 1] + 2 * a + y[k + 1]) / 4 : a)); if (!no) mouth = y[y.length - 1];
      if (v.broad) y = y.map((a, k) => a + (0.004 - a) * smoothstep(0.05, 0.13, l[k][2])); // level with the sea
      R.rivers.push(l.map(([x, z, w], k) => [x, z, w, y[k]]));
    });
  }
  const touched = [], best = new Float32Array(N).fill(1), half = new Float32Array(N), rock = map.caves ? new Float32Array(N) : null, REACH = 0.34; // rock: how much a bank is a wall of rock, next to and behind the cave
  R.rivers.forEach((l, no) => { for (let k = 1; k < l.length; k++) {
    const [ax, az, aw, ay] = l[k - 1], [bx, bz, bw, by] = l[k], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1e-9, far = REACH + (bw > 0.1 ? bw : 0);
    const i0 = Math.max(0, Math.ceil((Math.min(ax, bx) - far - R.x0) / step)), i1 = Math.min(n - 1, (Math.max(ax, bx) + far - R.x0) / step), j0 = Math.max(0, Math.ceil((Math.min(az, bz) - far - R.z0) / step)), j1 = Math.min(n - 1, (Math.max(az, bz) + far - R.z0) / step);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = R.x0 + i * step, z = R.z0 + j * step, t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1), w = aw + (bw - aw) * t, e = Math.sqrt((x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2) - w, q = j * n + i;
      if (e >= REACH || e >= best[q]) continue; if (best[q] === 1) touched.push(q); best[q] = e; half[q] = w; level[q] = ay + (by - ay) * t; if (rock) rock[q] = smoothstep(9, 1, k + t);
    }
  } });
  R.uncut = new Map(touched.map((q) => [q, height[q]])); // how high the ground was without the river, for the drawing of the mountains
  for (const q of touched) {
    const e = best[q], y = level[q], w = half[q]; off[q] = e; if (shore[q] < 0) continue; let h = height[q];
    if (e < 0) h = Math.max(0.0015, y - 0.003 - Math.min(0.014, w * 0.4) * Math.min(1, -e / w * 1.6));
    else { h = Math.min(h, y + 0.003 + e * 0.35 + (rock ? Math.max(0, e - 0.05) * rock[q] * 5 : 0) + e * e * 5); if (e < 0.1) h = Math.max(h, Math.min(y + 0.002, 0.05 * shore[q] + y) - Math.max(0, e - 0.03) * 0.6); }
    height[q] = h;
  }
  R.river = off; R.water = level;
}

/** The river that runs nearest to these cells -> { x, z: its spring, river: its number in map.rivers }, or null. */
export function riverSource(map, cells) {
  let best = null; for (const [no, v] of (map.rivers ?? []).entries()) for (const l of v.lines) for (let k = 0; k < l.length; k += 3) for (const c of cells) { const d = (map.grid.centerX(c) - l[k][0]) ** 2 + (map.grid.centerZ(c) - l[k][1]) ** 2; if (!best || d < best.d) best = { d, no }; }
  if (!best) return null; const [x, z] = map.rivers[best.no].lines[0][0]; return { x, z, river: best.no };
}

const known = new WeakMap();
/** Distance of every cell to the nearest river in map units (Float32Array); very far everywhere on a map without rivers. For floods: take land within about 0.5. */
export function riverDistance(map) {
  if (known.has(map)) return known.get(map); const { grid, river } = map, out = river?.some(Boolean) ? distanceTo((i) => river[i], grid.cols, grid.rows).map((d) => d * CELL) : new Float32Array(grid.count).fill(1e3); known.set(map, out); return out;
}
