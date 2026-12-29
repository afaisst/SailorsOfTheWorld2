// Sailing and exploring. No drawing. `seen`: Uint8Array per cell, 1 = explored. Ships only know what has been explored.
import { WATER } from '../map/mapData.js';
import { distanceTo } from '../map/fields.js';
import { SAIL, SIGHT, SHIP_SIGHT, FOG_START, SURF } from './constants.js';

const nb = [], lakes = new WeakMap();
/** Does this cell belong to a lake (map.lakes: lists of cells)? Lakes have no link to the sea: no high waves, tornados, pirates or merchants, and ships built there stay there. */
export function inLake(map, cell) { if (!map.lakes?.length) return false; if (!lakes.has(map)) lakes.set(map, new Set(map.lakes.flat())); return lakes.get(map).has(cell); }
/** Can a ship or a boat be here? Sea with sea all around, so that it keeps off the shore, and no rock. */
export const sailable = (map, i) => i >= 0 && map.terrain[i] === WATER && !map.rock?.[i] && map.grid.touching(i, nb).length === 8 && nb.every((j) => map.terrain[j] === WATER);

/** The way over open sea from `start` to every cell within `reach` by water: a Map cell → distance. */
export function watersAround(map, start, reach) {
  const { grid } = map, dist = new Map(), next = []; if (!sailable(map, start)) return dist;
  dist.set(start, 0); const open = new Set([start]);
  for (const i of open) { open.delete(i); for (const j of grid.touching(i, next)) { const d = dist.get(i) + grid.distance(i, j); if (d <= reach && d < (dist.get(j) ?? Infinity) - 1e-9 && sailable(map, j)) { dist.set(j, d); open.add(j); } } }
  return dist;
}

const coasts = new WeakMap();
/**
 * High waves that roll from the deep sea onto the shore near `cell` (a sea cell) -> { sea: [cells], beach: [land cells that they flood], from: the cell far out where they begin }.
 * They come from the side where the open sea reaches furthest. Cliffs stay dry.
 */
export function surf(map, cell) {
  const { grid, terrain } = map, water = (i) => i >= 0 && terrain[i] === WATER && !inLake(map, i), near = [], sand = (i) => terrain[i] !== WATER && !map.cliff?.[i] && !map.river?.[i] && grid.touching(i, near).some(water);
  if (!coasts.has(map)) coasts.set(map, distanceTo((i) => terrain[i] !== WATER, grid.cols, grid.rows)); const coast = coasts.get(map);
  const byLand = grid.within(cell, SURF.land).filter((i) => water(i) && grid.neighbours(i, near).some((j) => terrain[j] !== WATER)).map((i) => [i, grid.distance(i, cell) + (grid.touching(i, []).some(sand) ? 0 : 1)]).sort((a, b) => a[1] - b[1]);
  const shore = byLand[0]?.[0] ?? cell, x0 = grid.centerX(shore), z0 = grid.centerZ(shore); let best = null;
  for (let k = 0; k < 24; k++) {
    const dx = Math.cos(k * Math.PI / 12), dz = Math.sin(k * Math.PI / 12); let far = 0, end = shore;
    for (let d = grid.cell; d <= SURF.length + 1e-6; d += grid.cell) { const i = grid.cellAt(x0 + dx * d, z0 + dz * d); if (!water(i)) break; far = d; end = i; }
    const worth = far + coast[end] * grid.cell; if (!best || worth > best.worth + 1e-9) best = { worth, dx, dz, far, end };
  }
  const inside = (i) => { const x = grid.centerX(i) - x0, z = grid.centerZ(i) - z0, u = x * best.dx + z * best.dz; return u > -SURF.width && u <= best.far + 1e-6 && Math.abs(x * best.dz - z * best.dx) <= SURF.width; };
  const sea = [shore], known = new Set(sea), beach = new Set(), nb = [];
  for (const i of sea) for (const j of grid.touching(i, nb)) if (!known.has(j) && inside(j)) { if (water(j)) { known.add(j); sea.push(j); } else if (!beach.has(j) && terrain[j] !== WATER && !map.cliff?.[j] && !map.river?.[j]) beach.add(j); }
  return { sea, beach: [...beach], from: best.end };
}

/** What everybody knows at the start: the main island and the sea along its coast. */
export function firstSight(map) {
  const seen = new Uint8Array(map.grid.count), around = [];
  for (let i = 0; i < seen.length; i++) if (map.terrain[i] !== WATER && map.island[i] === 0) { seen[i] = 1; if (map.grid.neighbours(i, around).some((j) => map.terrain[j] === WATER)) look(map, seen, i, FOG_START); }
  return seen;
}
/** Explore everything around a cell. Returns true if something new came into sight. */
export function look(map, seen, cell, radius = SIGHT) { let found = false; for (const i of map.grid.within(cell, radius)) if (!seen[i]) { seen[i] = 1; found = true; } return found; }

/** Shortest way by sea -> { cells, length }, or null. Unexplored cells count as sea, so a way can turn out to be blocked. */
export function findPassage(map, a, b, seen) {
  const { grid } = map, open = (i) => !seen[i] || sailable(map, i);
  if (a === b || !open(b)) return null;
  const cost = new Map([[a, 0]]), from = new Map(), done = new Set(), heap = [[0, a]], next = [];
  const push = (e) => { let k = heap.push(e) - 1; while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[k][0] <= heap[c][0]) break; [heap[k], heap[c]] = [heap[c], heap[k]]; k = c; } } return top; };
  while (heap.length) {
    const i = pop()[1];
    if (i === b) { const cells = [b]; while (cells[cells.length - 1] !== a) cells.push(from.get(cells[cells.length - 1])); return { cells: cells.reverse(), length: cost.get(b) }; }
    if (done.has(i)) continue; done.add(i);
    for (const j of grid.touching(i, next)) {
      if (done.has(j) || !open(j)) continue;
      const c = cost.get(i) + grid.distance(i, j);
      if (c < (cost.get(j) ?? Infinity)) { cost.set(j, c); from.set(j, i); push([c + grid.distance(j, b), j]); }
    }
  }
  return null;
}

/** Sails up to `room` map units (a whole turn) towards `target`, exploring on the way -> { cells, arrived, blocked, spent }. A ship stops where land blocks its way for good. */
export function sail(map, start, target, seen, room = SAIL) {
  const cells = [start]; let left = room + 1e-6, spent = 0, way = findPassage(map, start, target, seen), k = 1;
  while (way) {
    const at = cells[cells.length - 1], to = way.cells[k];
    if (seen[to] && !sailable(map, to)) { way = findPassage(map, at, target, seen); k = 1; continue; } // land came into sight: find another way
    const far = map.grid.distance(at, to); left -= far; if (left < 0) return { cells, arrived: false, blocked: false, spent };
    spent += far; cells.push(to); look(map, seen, to, SHIP_SIGHT);
    if (to === target) return { cells, arrived: true, blocked: false, spent };
    k++;
  }
  return { cells, arrived: false, blocked: true, spent };
}
