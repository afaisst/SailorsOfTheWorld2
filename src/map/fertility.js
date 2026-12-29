// Fertile land: patches where the soil, the woods or the rock give more.
// Uses its own random numbers, so changing these settings never changes the islands themselves.
import { mulberry32, createNoise2D, fbm } from '../core/noise.js';
import { distanceTo } from './fields.js';

export const FERTILE = {
  share: 0.2,   // part of the land that is fertile
  patch: 2.6,   // size of a patch in square map units (one old tile)
};

/** -> Uint8Array, one entry per cell: 0 normal, 1 fertile */
export function layFertility(map, { share, patch } = FERTILE) {
  const { grid, terrain, island } = map, out = new Uint8Array(grid.count), rand = mulberry32(map.seed * 41 + 23), noise = createNoise2D(rand);
  const inner = {}, used = {}, spots = [], nb = [];
  const depth = (t) => (inner[t] ??= distanceTo((i) => terrain[i] !== t, grid.cols, grid.rows)); // how far inside its region a cell lies
  for (const I of map.islands) {
    const cells = []; for (let i = 0; i < grid.count; i++) if (island[i] === I.id) cells.push(i);
    const types = [...new Set(cells.map((i) => terrain[i]))], land = cells.length * share;
    // the main island has a patch on every land type; small islands may have just one
    const n = Math.max(I.id === 0 ? types.length : 1, Math.round(land * grid.cellArea / patch)), want = Math.round(land / n), R = Math.sqrt(want * grid.cellArea / Math.PI);
    for (let p = 0; p < n; p++) {
      const order = types.map((t) => [(used[t] ?? 0) + rand() * 0.5, t]).sort((a, b) => a[0] - b[0]), t = order[0][1]; // the type that had the fewest so far
      let best = -1, score = -1e9;
      for (const i of cells) {
        if (terrain[i] !== t || out[i]) continue;
        let far = 4; for (const s of spots) far = Math.min(far, grid.distance(i, s));
        const v = Math.min(1, depth(t)[i] * grid.cell / R) + far * 0.45 + rand() * 0.15;
        if (v > score) { score = v; best = i; }
      }
      if (best < 0) continue;
      used[t] = (used[t] ?? 0) + 1; spots.push(best);
      // grow a round, slightly ragged patch that prefers to stay on its own land type
      const x0 = grid.centerX(best), z0 = grid.centerZ(best), rim = new Map([[best, 0]]);
      for (let k = 0; k < want && rim.size; k++) {
        let pick = -1, low = 1e9; for (const [i, c] of rim) if (c < low) { low = c; pick = i; }
        rim.delete(pick); out[pick] = 1;
        for (const j of grid.neighbours(pick, nb)) {
          if (out[j] || rim.has(j) || island[j] !== I.id) continue;
          const x = grid.centerX(j), z = grid.centerZ(j);
          rim.set(j, Math.sqrt((x - x0) ** 2 + (z - z0) ** 2) / R + fbm(noise, x * 1.7, z * 1.7, 2) * 0.5 + (terrain[j] === t ? 0 : 0.7));
        }
      }
    }
  }
  return out;
}
