// Cliffs: stretches of coast where the land breaks off into the sea instead of running out in a beach. Only on maps made with { cliffs: true }.
// planCliffs() chooses the stretches, raiseCliffs() shapes them. (Only + - * / and square roots, as in relief.js.)
import { mulberry32, createNoise2D, fbm, clamp, smoothstep } from '../core/noise.js';
import { distanceTo, blur, refine, sample } from './fields.js';
import { WATER, HILLS, MOUNTAINS, FOREST } from './mapData.js';
import { riverDistance } from './rivers.js';
import { seaHarborAllowed } from './shore.js';
import { roadAllowed } from './path.js';

export const CLIFF = {
  share: 0.42,            // part of every coast that is cliff, at most
  low: 0.15, high: 0.27,  // height of the edge above the sea
  mouth: 0.9,             // rivers reach the sea at least this far from a cliff
  pass: 0.62,             // where the land between the coast and the mountains (or the next coast) is narrower than this, roads need it: no cliff
  run: 7, gap: 7,         // shorter cliffs and shorter beaches than this many squares don't occur
  beach: 0.45, atLeast: 8, // this part of an island's places for a harbor stays beach, and at least so many of them
};

/** Groups of cells that lie next to each other along the coast. */
function runs(grid, cells) {
  const left = new Set(cells), out = [], near = []; for (const s of cells) { if (!left.delete(s)) continue; const run = [s]; for (const c of run) for (const j of grid.touching(c, near)) if (left.delete(j)) run.push(j); out.push(run); } return out;
}

/** Chooses the cliffs -> map.cliff: Uint8Array, 1 = land cell at a cliff. careful: leave the way free for roads (maps made with rocks: true). Needs map.buildable and map.steep as they are without cliffs. */
export function planCliffs(map, careful = false) {
  const { grid, terrain, island } = map, noise = createNoise2D(mulberry32(map.seed * 97 + 41)), river = riverDistance(map), near = [], cliff = (map.cliff = new Uint8Array(grid.count));
  for (const I of map.islands) {
    const coast = []; for (let i = 0; i < grid.count; i++) if (terrain[i] !== WATER && island[i] === I.id && grid.neighbours(i, near).some((j) => terrain[j] === WATER)) coast.push(i);
    const worth = new Map(coast.map((i) => {
      const x = grid.centerX(i), z = grid.centerZ(i), round = grid.within(i, 0.5), part = (...t) => round.filter((j) => t.includes(terrain[j])).length / round.length;
      return [i, noise(x * 0.62, z * 0.62) + part(HILLS, MOUNTAINS) * 0.9 + part(FOREST) * 0.25]; // high land likes to end in cliffs
    }));
    const can = new Set(coast.filter((i) => { // away from rivers, and never where it would close the way for roads
      if (river[i] <= CLIFF.mouth) return false; if (!careful || !roadAllowed(map, i)) return true; let dx = 0, dz = 0; const x = grid.centerX(i), z = grid.centerZ(i); for (const j of grid.within(i, 0.4)) if (terrain[j] === WATER) { dx += x - grid.centerX(j); dz += z - grid.centerZ(j); }
      const l = Math.sqrt(dx * dx + dz * dz) || 1; for (let u = 0.125; u <= CLIFF.pass; u += 0.0625) for (const v of [-0.6, 0, 0.6]) if (!roadAllowed(map, grid.cellAt(x + (dx - dz * v) / l * u, z + (dz + dx * v) / l * u))) return false; return true;
    }));
    const order = coast.filter((i) => can.has(i)).sort((a, b) => worth.get(b) - worth.get(a) || a - b), ports = coast.filter((i) => seaHarborAllowed(map, i)), keep = Math.min(ports.length, Math.max(CLIFF.atLeast, Math.ceil(ports.length * CLIFF.beach)));
    for (let share = CLIFF.share; share > 0.04; share -= 0.05) {
      let on = new Set(order.slice(0, Math.round(coast.length * share)));
      for (let t = 0; t < 3; t++) on = new Set(coast.filter((i) => { if (!can.has(i)) return false; const round = grid.within(i, 0.36).filter((j) => worth.has(j)); return round.filter((j) => on.has(j)).length * 2 > round.length; }));
      for (const r of runs(grid, coast.filter((i) => !on.has(i)))) if (r.length < CLIFF.gap && r.every((i) => can.has(i))) for (const i of r) on.add(i);
      for (const r of runs(grid, coast.filter((i) => on.has(i)))) if (r.length < CLIFF.run) for (const i of r) on.delete(i);
      if (ports.filter((i) => !on.has(i)).length < keep) continue;
      for (const i of on) cliff[i] = 1; break;
    }
  }
}

/** Lifts the land behind the cliffs and lets it break off. Adds R.cliff: 0 … 1 at every point, how much of a cliff the coast is there. */
export function raiseCliffs(map, R) {
  const { grid, terrain, cliff } = map, { n, step, shore, height } = R, w = grid.cols, near = [], noise = createNoise2D(mulberry32(map.seed * 89 + 7)); if (!cliff.some(Boolean)) return;
  const beach = new Uint8Array(grid.count); for (let i = 0; i < grid.count; i++) if (terrain[i] !== WATER && !cliff[i] && grid.neighbours(i, near).some((j) => terrain[j] === WATER)) beach[i] = 1;
  const a = distanceTo((i) => cliff[i], w, grid.rows), b = distanceTo((i) => beach[i], w, grid.rows), side = new Float32Array(grid.count); for (let i = 0; i < side.length; i++) side[i] = a[i] < b[i] ? 1 : 0;
  const c = refine(blur(side, w, w, 2, 2), w, (n - 1) / w); R.cliff = new Float32Array(n * n);
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) {
    const s = shore[k]; if (s < -0.2 || s > 1.3 || c[k] < 0.4) continue;
    const q = smoothstep(0.42, 0.95, c[k]) * (R.river ? smoothstep(0.1, 0.45, R.river[k]) : 1); if (q <= 0) continue;
    const x = i * step, z = j * step, crag = noise(x * 6, z * 6) * 0.014 + noise(x * 14, z * 14) * 0.008, top = CLIFF.low + (CLIFF.high - CLIFF.low) * clamp(0.5 + fbm(noise, x * 0.9, z * 0.9, 2) * 0.9, 0, 1);
    R.cliff[k] = q; const e = s + crag; if (e <= -0.075) continue;
    // up within a narrow strip at the waterline, then level into the land behind
    const rise = smoothstep(-0.075, 0.012, e), land = Math.max(height[k], s < 0 ? s * 0.45 : 0), back = 1 - smoothstep(0.2, 1.2, s); height[k] = Math.max(height[k], (s < 0 ? height[k] : land) + (top * q * back - Math.min(0, height[k])) * rise);
  }
  for (let i = 0; i < grid.count; i++) if (cliff[i] && sample(R.cliff, n, n, (grid.centerX(i) - R.x0) / step, (grid.centerZ(i) - R.z0) / step) < 0.2) cliff[i] = 0; // where it runs out it is a beach
}
