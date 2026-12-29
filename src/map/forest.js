// How much wood stands on a square: the trees are drawn as densely as this says, and the rules can take their numbers from it.
import { mulberry32, createNoise2D, fbm } from '../core/noise.js';
import { FOREST } from './mapData.js';

const known = new WeakMap();
/**
 * -> Float32Array, one entry per cell: 0 where there is no forest or a river, otherwise 0.25 (thin) to 1 (thick). Fertile forest has 0.85 to 1, other forest at most 0.75;
 * at the edge of a forest it is thinner. Depends only on the map, so it never has to be saved.
 */
export function woodDensity(map) {
  if (known.has(map)) return known.get(map);
  const { grid, terrain, fertility } = map, out = new Float32Array(grid.count), noise = createNoise2D(mulberry32(map.seed * 61 + 5)), next = [];
  for (let i = 0; i < grid.count; i++) {
    if (terrain[i] !== FOREST || map.river?.[i]) continue;
    const n = Math.min(1, Math.max(0, 0.5 + fbm(noise, grid.centerX(i) * 1.6, grid.centerZ(i) * 1.6, 2) * 1.1)), near = grid.touching(i, next).slice(), rim = near.filter((j) => terrain[j] !== FOREST).length / (near.length || 1);
    out[i] = fertility[i] ? 0.85 + 0.15 * n : Math.max(0.25, (0.35 + 0.4 * n) * (1 - 0.45 * rim));
  }
  known.set(map, out); return out;
}
