// A storm at sea: it begins over deep water and drives high waves to the nearest coast. Plain data for rules and drawing alike.
import { distanceTo } from './fields.js';
import { WATER } from './mapData.js';

export const SURGE = { reach: 2.2, deep: 1.5, wide: 0.5, wider: 0.72 }; // a coast this far away still gets the waves; they begin at most this far out; half their width at the coast and out at sea

const known = new WeakMap(), near = [];
/** Distance of every cell from land, in map units. */
export function seaDepth(map) { if (!known.has(map)) known.set(map, distanceTo((i) => map.terrain[i] !== WATER, map.grid.cols, map.grid.rows).map((d) => d * map.grid.cell)); return known.get(map); }
/** Beach squares that the waves over these sea squares run up to. Cliffs and river mouths stay as they are. */
export function surgeBeach(map, cells) {
  const out = new Set(); for (const i of cells) for (const j of map.grid.touching(i, near)) if (map.terrain[j] !== WATER && !map.cliff?.[j] && !map.river?.[j]) out.add(j); return [...out];
}
/** The storm around a sea square -> { sea: struck sea squares, beach: flooded beach squares, deep: where it begins }. */
export function seaStorm(map, cell) {
  const { grid, terrain } = map, depth = seaDepth(map); let shore = -1, low = Infinity;
  if (depth[cell] <= SURGE.reach) for (const i of grid.within(cell, depth[cell] + grid.cell * 2)) if (terrain[i] !== WATER) { const d = grid.distance(i, cell) + (map.cliff?.[i] ? 0.4 : 0); if (d < low) { low = d; shore = i; } } // rather a beach than a cliff
  if (shore < 0) { const sea = grid.within(cell, 0.8).filter((i) => terrain[i] === WATER); return { sea, beach: [], deep: cell }; }
  let deep = cell, best = -Infinity; for (const i of grid.within(cell, 1.3)) if (terrain[i] === WATER) { const v = Math.min(depth[i], SURGE.deep) - 0.25 * grid.distance(i, cell); if (v > best) { best = v; deep = i; } }
  const ax = grid.centerX(shore), az = grid.centerZ(shore), dx = grid.centerX(deep) - ax, dz = grid.centerZ(deep) - az, l = dx * dx + dz * dz || 1, inside = new Set();
  for (const i of grid.within(cell, 3.2)) { if (terrain[i] !== WATER) continue; const x = grid.centerX(i) - ax, z = grid.centerZ(i) - az, t = Math.min(1, Math.max(0, (x * dx + z * dz) / l)), w = SURGE.wide + (SURGE.wider - SURGE.wide) * t; if ((x - dx * t) ** 2 + (z - dz * t) ** 2 <= w * w) inside.add(i); }
  const sea = [deep]; inside.delete(deep); for (const i of sea) for (const j of grid.neighbours(i, near)) if (inside.delete(j)) sea.push(j); // only what joins the deep water
  return { sea, beach: surgeBeach(map, sea), deep };
}
