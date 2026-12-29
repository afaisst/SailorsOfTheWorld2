// The shore: where a harbor or a fishing house can stand, and where the sea is rich in fish. Plain data for rules and drawing alike.
import { WATER } from './mapData.js';
import { siteAllowed } from './path.js';
import { distanceTo } from './fields.js';
import { mulberry32 } from '../core/noise.js';

export const FISH = {
  patch: 0.42,       // radius of a rich fishing ground in map units
  near: 0.4, far: 0.95, // its middle lies this far from the coast
  main: 4, small: 1, // how many lie around the main island and around each smaller one
  apart: 1.7,        // from middle to middle
  moreMain: 6, moreSmall: 2, closer: 1.2, // then so many more, which may lie closer together
};
export const QUAY = {
  harbor: { jetty: 0.42, room: 0.24 },  // reach of the jetty from the cell's middle; open water needed around its end (ships are 0.2 long)
  fishing: { jetty: 0.3, room: 0.12 },
};

export const LAKE_LEAST = 24; // cells of open water that a lake needs for a harbor, so that a ship has somewhere to go

const seas = new WeakMap(), boats = new WeakMap(), bodies = new WeakMap(), nb = [];
/** Cells where ships can sail and reach the open sea from: 1, otherwise 0. */
export function openSea(map) {
  if (seas.has(map)) return seas.get(map);
  const { grid, terrain, rock } = map, deep = (i) => terrain[i] === WATER && !rock?.[i] && grid.touching(i, nb).length === 8 && nb.every((j) => terrain[j] === WATER);
  const ok = new Uint8Array(grid.count), out = new Uint8Array(grid.count), next = []; for (let i = 0; i < grid.count; i++) ok[i] = deep(i) ? 1 : 0;
  const line = [ok.indexOf(1)]; if (line[0] >= 0) out[line[0]] = 1; for (const i of line) if (i >= 0) for (const j of grid.touching(i, next)) if (ok[j] && !out[j]) { out[j] = 1; line.push(j); }
  seas.set(map, out); return out;
}
/** Cells where fishing boats can go: the open sea and the lakes (map.lakes: [[cells]], only on newer maps). */
export function boatWater(map) {
  if (!map.lakes?.length) return openSea(map); if (boats.has(map)) return boats.get(map);
  const { grid, terrain } = map, out = openSea(map).slice(); for (const l of map.lakes) for (const i of l) if (terrain[i] === WATER && grid.touching(i, nb).length === 8 && nb.every((j) => terrain[j] === WATER)) out[i] = 1;
  boats.set(map, out); return out;
}
/** Which water a ship on this cell sails: 0 = the sea, 1, 2, … = a lake, -1 = none that ships can sail. Two cells with the same number (not -1) are connected by water. */
export function waterOf(map, cell) { return cell >= 0 ? waters(map).at[cell] : -1; }
function waters(map) {
  if (bodies.has(map)) return bodies.get(map);
  const { grid } = map, sea = openSea(map), open = boatWater(map), at = new Int16Array(grid.count).fill(-1), size = [0], next = [];
  for (let s = 0; s < grid.count; s++) { if (sea[s]) at[s] = 0; else if (open[s] && at[s] < 0) { const l = [s], no = size.length; at[s] = no; for (const i of l) for (const j of grid.touching(i, next)) if (open[j] && !sea[j] && at[j] < 0) { at[j] = no; l.push(j); } size.push(l.length); } }
  const out = { at, size }; bodies.set(map, out); return out;
}
/** Can ships sail here, on the sea or on a lake that is large enough for a harbor? */
const portWater = (map, cell) => { const { at, size } = waters(map), no = cell >= 0 ? at[cell] : -1; return no === 0 || (no > 0 && size[no] >= LAKE_LEAST); };
export const forgetSea = (map) => { seas.delete(map); boats.delete(map); bodies.delete(map); }; // after rocks were laid

/**
 * How a harbor or a fishing house (kind: 'harbor' | 'fishing') would stand on this shore cell: { dir: [x, z] towards the sea, sea: cell where ships or boats lie, jetty }, or null
 * if it can't: the shore must be a beach (map.cliff: 1 = cliff), the land flat enough for a road, touch the water, and have open water in front: the sea, or a lake.
 */
export function quayAt(map, cell, kind = 'harbor') {
  const { grid, terrain } = map, { jetty, room } = QUAY[kind];
  if (map.cliff?.[cell]) return null; // no jetty at a cliff
  if (!siteAllowed(map, cell) || !map.buildable[cell] || !grid.neighbours(cell, nb).some((j) => terrain[j] === WATER)) return null;
  const x = grid.centerX(cell), z = grid.centerZ(cell); let dx = 0, dz = 0;
  for (const j of grid.within(cell, 0.4)) if (terrain[j] === WATER) { dx += grid.centerX(j) - x; dz += grid.centerZ(j) - z; }
  const l = Math.hypot(dx, dz); if (l < 1e-6) return null; dx /= l; dz /= l;
  for (let d = 0.14; d <= jetty + 0.01; d += 0.05) { const i = grid.cellAt(x + dx * d, z + dz * d); if (i < 0 || terrain[i] !== WATER) return null; }
  const boats = kind === 'fishing' ? boatWater(map) : null, open = (i) => (boats ? boats[i] : portWater(map, i)); let sea = -1;
  for (let d = jetty; d < jetty + (kind === 'fishing' ? 0.2 : 0.01) && !open(sea); d += 0.05) sea = grid.cellAt(x + dx * d, z + dz * d); // small boats may lie a little further out
  if (!open(sea) || grid.within(sea, room).some((j) => terrain[j] !== WATER || map.rock?.[j])) return null;
  return { dir: [dx, dz], sea, jetty };
}
export const harborAllowed = (map, cell) => cell >= 0 && !!quayAt(map, cell, 'harbor');
/** Only at the sea. The cliffs are laid out with this, so it must stay as it is: otherwise the worlds of saved games change. */
export const seaHarborAllowed = (map, cell) => { const q = cell >= 0 ? quayAt(map, cell, 'harbor') : null; return !!q && waterOf(map, q.sea) === 0; };
export const fishingAllowed = (map, cell) => cell >= 0 && !!quayAt(map, cell, 'fishing');

/** Can a lighthouse stand on this land cell? { dir: [x, z] towards the sea }, or null. Right at the sea, on a beach or a cliff, but not on a river or a steep mountain. */
export function lighthouseAt(map, cell) {
  const { grid, terrain } = map; if (cell < 0 || terrain[cell] === WATER || map.river?.[cell] || !(map.buildable[cell] || map.cliff?.[cell]) || !grid.touching(cell, nb).some((j) => terrain[j] === WATER)) return null;
  const x = grid.centerX(cell), z = grid.centerZ(cell); let dx = 0, dz = 0; for (const j of grid.within(cell, 0.4)) if (terrain[j] === WATER) { dx += grid.centerX(j) - x; dz += grid.centerZ(j) - z; }
  const l = Math.hypot(dx, dz); return l < 1e-6 ? null : { dir: [dx / l, dz / l] };
}

/** Rich fishing grounds -> { fish: Uint8Array, 1 = rich, grounds: [{ x, z, r }] }. Own random numbers, so islands stay as they are. */
export function layFish(map) {
  const { grid, terrain, island } = map, rand = mulberry32(map.seed * 53 + 37), coast = distanceTo((i) => terrain[i] !== WATER, grid.cols, grid.rows), open = openSea(map);
  const fish = new Uint8Array(grid.count), grounds = [];
  for (const more of [false, true]) for (const I of map.islands) { // (the second round leaves the grounds of the first where they are)
    const land = []; for (let i = 0; i < grid.count; i++) if (terrain[i] && island[i] === I.id && grid.neighbours(i, nb).some((j) => terrain[j] === WATER)) land.push(i);
    const spots = new Set(land.flatMap((i) => grid.within(i, FISH.far).filter((j) => open[j] && coast[j] * grid.cell >= FISH.near))); const list = [...spots].sort((a, b) => a - b);
    for (let k = 0; k < (I.id === 0 ? (more ? FISH.moreMain : FISH.main) : more ? FISH.moreSmall : FISH.small); k++) for (let t = 0; t < (more ? 150 : 60) && list.length; t++) {
      const c = list[Math.floor(rand() * list.length)], x = grid.centerX(c), z = grid.centerZ(c); if (grounds.some((g) => Math.hypot(g.x - x, g.z - z) < (more ? FISH.closer : FISH.apart))) continue;
      const r = FISH.patch * (0.85 + rand() * 0.3); grounds.push({ x, z, r }); for (const j of grid.within(c, r)) if (terrain[j] === WATER) fish[j] = 1; break;
    }
  }
  return { fish, grounds };
}

/** Shortest way over open water between two cells of the sea or of one lake -> [cells], or null if it is longer than `reach` map units. */
export function seaRoute(map, a, b, reach = 3) {
  const { grid } = map, open = boatWater(map); if (!open[a] || !open[b]) return null; // (lakes and the sea never touch)
  const cost = new Map([[a, 0]]), from = new Map(), todo = new Set([a]), next = [], done = new Set();
  while (todo.size) {
    let i = -1, low = Infinity; for (const j of todo) { const c = cost.get(j) + grid.distance(j, b); if (c < low) { low = c; i = j; } }
    if (i === b) { const way = [b]; while (way[0] !== a) way.unshift(from.get(way[0])); return way; }
    if (low > reach) return null; todo.delete(i); done.add(i);
    for (const j of grid.touching(i, next)) { if (!open[j] || done.has(j)) continue; const c = cost.get(i) + grid.distance(i, j); if (c < (cost.get(j) ?? Infinity)) { cost.set(j, c); from.set(j, i); todo.add(j); } }
  }
  return null;
}
