// Finding a way from cell to cell. No drawing, no costs or ownership: those are up to the rules.
import { WATER, MOUNTAINS } from './mapData.js';

/** Can a road lie on this cell? Not in the sea, not on cliffs and not on really steep slopes (map.sheer, stricter in the mountains; no tunnels). Hills and gentle mountain ground don't stop a road.
    While a map is being made there is no map.sheer yet: map.steep, the stricter limit, decides then and all mountains block, so that map numbers keep giving the same maps. */
export const roadAllowed = (map, i) => i >= 0 && map.terrain[i] !== WATER && (map.sheer ? !map.sheer[i] : map.terrain[i] !== MOUNTAINS && !map.steep?.[i]);
/** Ground for towns and what belongs to them: where a road can go, but not in the mountains. */
export const siteAllowed = (map, i) => roadAllowed(map, i) && map.terrain[i] !== MOUNTAINS;

const MINE_REACH = 0.3; // how deep in the mountains a mine may lie, measured from the nearest place for a road outside them
/** Can a mine stand on this cell? Only at the foot of the mountains, where it isn't steep and a road can get there. */
export const mineAllowed = (map, i) => i >= 0 && map.terrain[i] === MOUNTAINS && !!map.buildable[i] && map.grid.within(i, MINE_REACH).some((j) => siteAllowed(map, j));

/** Length of a chain of cells in map units. */
export function routeLength(map, cells) { let l = 0; for (let k = 1; k < cells.length; k++) l += map.grid.distance(cells[k - 1], cells[k]); return l; }

/**
 * Shortest way from a to b over touching cells -> { cells, length } (both ends included, length in map units), or null. Rivers (map.river) can be crossed.
 * blocked(i), optional: further cells the way must avoid (rival towns, unexplored land, …).
 */
export function findRoute(map, a, b, blocked = null) {
  const { grid } = map, allowed = (i) => roadAllowed(map, i) && !blocked?.(i);
  const old = map.sheer && map.terrain[a] === MOUNTAINS && !blocked?.(a); // (a road built under a looser limit can still be continued)
  if (!(allowed(a) || old) || !allowed(b)) return null;
  const cost = new Map([[a, 0]]), from = new Map(), done = new Set(), heap = [[0, a]], nb = [], n1 = [], n2 = [];
  // a step across a corner needs room beside it: no slipping through between two blocked cells
  const squeezed = (i, j) => { grid.neighbours(i, n1); if (n1.includes(j)) return false; grid.neighbours(j, n2); return !n1.some((k) => n2.includes(k) && allowed(k)); };
  const ax = grid.centerX(a), az = grid.centerZ(a), dx = grid.centerX(b) - ax, dz = grid.centerZ(b) - az, len = Math.sqrt(dx * dx + dz * dz) || 1;
  // among equally short ways take the one closest to the straight line
  const stray = (i) => Math.abs((grid.centerX(i) - ax) * dz - (grid.centerZ(i) - az) * dx) / len * 1e-3;
  const push = (e) => { let k = heap.push(e) - 1; while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[k][0] <= heap[c][0]) break; [heap[k], heap[c]] = [heap[c], heap[k]]; k = c; } } return top; };
  while (heap.length) {
    const i = pop()[1];
    if (i === b) { const way = [b]; while (way[way.length - 1] !== a) way.push(from.get(way[way.length - 1])); way.reverse(); return { cells: way, length: routeLength(map, way) }; }
    if (done.has(i)) continue; done.add(i);
    for (const j of grid.touching(i, nb)) {
      if (done.has(j) || !allowed(j) || squeezed(i, j)) continue;
      const c = cost.get(i) + grid.distance(i, j) + stray(j) + (map.river?.[j] ? 0.3 : 0) + (map.steep?.[j] ? 0.004 : 0); // bridges cost something: cross rivers where it is short; among equally short ways take the gentler one
      if (c < (cost.get(j) ?? Infinity)) { cost.set(j, c); from.set(j, i); push([c + grid.distance(j, b), j]); }
    }
  }
  return null;
}
