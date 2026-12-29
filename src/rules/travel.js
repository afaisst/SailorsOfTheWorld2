// Travelling over land: workers in their little chariots, and riders. No drawing.
// Anyone may cross any land on the island; own roads are faster, paved ones most of all, mountains slower. The sea can't be crossed, except by workers and riders on the way to another island of the same group (`ferry`). Riders also ride into the unknown: they only go by what their player has explored.
import { WATER, MOUNTAINS, FIELD } from '../map/mapData.js';
import { SPEED } from './constants.js';
import { ICE_STEEP } from './seasons.js';
import { look, sailable } from './sea.js';

/** Turns needed to cross one map unit at this cell. */
export const slowness = (map, cell, roads) => 1 / (roads.has(cell) ? (roads.stone?.[cell] ? SPEED.stone : SPEED.road) : map.river?.[cell] ? SPEED.river : map.terrain[cell] === MOUNTAINS ? SPEED.mountains : SPEED.land);

/** Turns for one step from cell i to its neighbour j. */
export const stepCost = (map, i, j, roads) => map.grid.distance(i, j) * (map.ice && map.ice[i] !== map.ice[j] && map.cliff?.[map.ice[i] ? j : i] ? ICE_STEEP : 1) * (map.terrain[j] === WATER ? 1 / SPEED.ferry : slowness(map, j, roads));

/** Quickest way from a to b -> { cells, turns } (turns at normal speed, not rounded), or null. `roads`: cells of the traveller's own roads. `ferry`: which water a boat may cross, only used to get to another island. Boats land and set off at beaches; at a cliff only if there is no other way. */
export function findWay(map, a, b, roads, ferry = null, climb = false) {
  const { grid, terrain } = map;
  const apart = terrain[a] === WATER || map.island[a] !== map.island[b]; if (terrain[b] === WATER || (apart && !ferry)) return null;
  const cost = new Map([[a, 0]]), from = new Map(), done = new Set(), heap = [[0, a]], nb = [];
  const push = (e) => { let k = heap.push(e) - 1; while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[k][0] <= heap[c][0]) break; [heap[k], heap[c]] = [heap[c], heap[k]]; k = c; } } return top; };
  while (heap.length) {
    const i = pop()[1];
    if (i === b) { const cells = [b]; while (cells[cells.length - 1] !== a) cells.push(from.get(cells[cells.length - 1])); return { cells: cells.reverse(), turns: cost.get(b) }; }
    if (done.has(i)) continue; done.add(i);
    for (const j of grid.touching(i, nb)) {
      if (done.has(j) || (terrain[j] === WATER && !(apart && ferry(j)))) continue;
      if (apart && !climb && (terrain[i] === WATER) !== (terrain[j] === WATER) && map.cliff?.[terrain[i] === WATER ? j : i]) continue;
      const c = cost.get(i) + stepCost(map, i, j, roads);
      if (c < (cost.get(j) ?? Infinity)) { cost.set(j, c); from.set(j, i); push([c + grid.distance(j, b) / SPEED.stone, j]); }
    }
  }
  return apart && !climb && map.cliff ? findWay(map, a, b, roads, ferry, true) : null;
}

/** One turn of travel towards `target` -> the cells passed (first = start, last = where the traveller ends up). */
export function travel(map, start, target, roads, pace = 1, ferry = null) {
  const way = findWay(map, start, target, roads, ferry);
  if (!way) return [start];
  let left = pace + 1e-6, k = 1;
  for (; k < way.cells.length; k++) { left -= stepCost(map, way.cells[k - 1], way.cells[k], roads); if (left < 0) break; }
  return way.cells.slice(0, k);
}

/** The map as a player knows it: whatever they haven't explored counts as open land that belongs to no island. */
function asKnown(map, seen) {
  const n = seen.length, terrain = map.terrain.slice(), island = Int32Array.from(map.island), river = map.river && map.river.slice(), cliff = map.cliff && map.cliff.slice();
  for (let i = 0; i < n; i++) if (!seen[i]) { terrain[i] = FIELD; island[i] = -9; if (river) river[i] = 0; if (cliff) cliff[i] = 0; }
  return { ...map, terrain, island, river, cliff };
}
const dry = () => false;
/** The way a rider would take as far as their player knows -> { cells, turns } as in findWay, or null. The target may lie in the fog. */
export const findRide = (map, a, b, roads, ferry, seen) => findWay(asKnown(map, seen), a, b, roads, ferry ?? dry);

export const DETOUR = 3; // so many turns (at normal speed) longer than expected a way into the unknown may become before the rider gives up
/**
 * One turn of riding towards `target`, exploring on the way -> { cells, arrived, blocked }. Where water comes into sight the rider looks for another way. They stop for good (blocked) if there is none,
 * if the target turns out to be water, or if a place that nobody has seen yet takes longer than `due` (turns at normal speed) after all. `spent` = the turns used up.
 */
export function rideOn(map, start, target, roads, pace, ferry, seen, sight, due = Infinity) {
  const cells = [start], wet = (i) => map.terrain[i] === WATER, shut = (i) => seen[i] && wet(i) && !ferry?.(i); let left = pace + 1e-6, spent = 0, way = findRide(map, start, target, roads, ferry, seen), k = 1;
  if (way && !seen[target] && way.turns > due) way = null;
  while (way) {
    const at = cells[cells.length - 1], to = way.cells[k], cost = stepCost(map, at, to, roads); if (left < cost) return { cells, arrived: false, blocked: false, spent };
    left -= cost; spent += cost; cells.push(to); const found = look(map, seen, to, sight); k++;
    if (to === target) return { cells, arrived: true, blocked: false, spent };
    if (!found) continue; if (seen[target] && wet(target)) break;
    if (way.cells.some((c, n) => n >= k && shut(c))) {
      way = findRide(map, to, target, roads, ferry, seen); k = 1; if (way && !seen[target] && way.turns > due - spent) break;
    }
  }
  return { cells, arrived: false, blocked: true, spent };
}

/** Every cell that can be reached from `start` for at most `limit`, where step(i, j) is the cost of a step (Infinity = no way). */
function flood(grid, start, limit, step) {
  const cost = new Map([[start, 0]]), queue = [start], nb = [];
  for (const i of queue) for (const j of grid.touching(i, nb)) { const c = cost.get(i) + step(i, j); if (c <= limit + 1e-6 && c < (cost.get(j) ?? Infinity) - 1e-9) { cost.set(j, c); queue.push(j); } }
  return cost;
}
/** The cells a rider can get to within `room` turns (at normal speed), as far as their player knows. Boats are only used to get to other islands, as in findWay. */
export function rideReach(map, start, room, roads, ferry, seen) {
  const m = asKnown(map, seen), { terrain, island, grid } = m, wet = (i) => terrain[i] === WATER, out = new Set();
  if (!wet(start)) for (const c of flood(grid, start, room, (i, j) => (wet(j) ? Infinity : stepCost(m, i, j, roads))).keys()) if (island[c] === island[start]) out.add(c);
  for (const c of flood(grid, start, room, (i, j) => ((wet(j) && !ferry?.(j)) || (wet(i) !== wet(j) && m.cliff?.[wet(i) ? j : i]) ? Infinity : stepCost(m, i, j, roads))).keys()) if (!wet(c) && (wet(start) || island[c] !== island[start])) out.add(c);
  return out;
}
/** The cells a ship can get to within `room` map units, as far as its player knows. */
export const sailReach = (map, start, room, seen) => new Set(flood(map.grid, start, room, (i, j) => (seen[j] && !sailable(map, j) ? Infinity : map.grid.distance(i, j))).keys());
