// Road network of one player: planning a road and measuring the longest one. No drawing, no costs.
import { findRoute, routeLength } from '../map/path.js';

/**
 * Road from the player's network (`starts`: cells of own roads and settlements) to `target` -> { cells, length } or null.
 * `blocked(i)`: cells no road may use. `foreign`: cells of other players' roads; crossing them is fine, following them is not.
 */
export function planRoad(map, starts, target, { blocked = () => false, foreign = new Set(), from = null } = {}) {
  if (starts.has(target)) return null;
  const near = from != null ? [from] : [...starts].map((i) => [map.grid.distance(i, target), i]).sort((a, b) => a[0] - b[0]).slice(0, 3).map((x) => x[1]);
  const follows = (way) => way.cells.some((c, k) => k && foreign.has(c) && foreign.has(way.cells[k - 1]));
  let best = null;
  for (const s of near) {
    let way = findRoute(map, s, target, (i) => i !== s && blocked(i));
    if (way && follows(way)) way = findRoute(map, s, target, (i) => i !== s && (blocked(i) || foreign.has(i)));
    if (!way) continue;
    let k = way.cells.length - 1; while (k > 0 && !starts.has(way.cells[k])) k--; // only the part beyond the own network is new
    const cells = way.cells.slice(k), length = routeLength(map, cells);
    if (!best || length < best.length) best = { cells, length };
  }
  return best;
}

const DETOUR = 4; // squares: whoever gets from one to the other in fewer steps along the roads needs no link
/**
 * Two squares of the own network lie side by side, but no road leads from one to the other (two road ends, say): the link from such a neighbour to `target` -> { cells, length } or null.
 * `roads`: the player's roads. Where the network is in two pieces that comes first, then the longest way round.
 */
export function joinRoad(map, roads, starts, target, { blocked = () => false, foreign = new Set() } = {}) {
  const links = new Map(), link = (a, b) => { if (!links.has(a)) links.set(a, []); links.get(a).push(b); }, steps = new Map([[target, 0]]), open = [target];
  for (const r of roads) for (let k = 1; k < r.cells.length; k++) { link(r.cells[k - 1], r.cells[k]); link(r.cells[k], r.cells[k - 1]); }
  for (const i of open) for (const j of links.get(i) ?? []) if (!steps.has(j)) { steps.set(j, steps.get(i) + 1); open.push(j); }
  const far = (i) => steps.get(i) ?? Infinity, long = (i) => map.grid.distance(i, target);
  const next = map.grid.touching(target).filter((i) => starts.has(i) && far(i) >= DETOUR && !(foreign.has(i) && foreign.has(target))).sort((a, b) => (far(a) === far(b) ? long(a) - long(b) : far(b) - far(a)));
  for (const i of next) { const way = findRoute(map, i, target, (c) => c !== i && c !== target && blocked(c)); if (way?.cells.length === 2) return way; }
  return null;
}

/** Length of the longest continuous road, using every stretch at most once. */
export function longestRoad(map, roads) {
  const uses = new Map(); // cells where roads end or meet
  for (const r of roads) r.cells.forEach((c, k) => uses.set(c, (uses.get(c) ?? 0) + (k === 0 || k === r.cells.length - 1 ? 2 : 1)));
  const edges = [], at = new Map();
  for (const r of roads) for (let a = 0, k = 1; k < r.cells.length; k++) {
    if (uses.get(r.cells[k]) < 2) continue;
    const e = { a: r.cells[a], b: r.cells[k], length: routeLength(map, r.cells.slice(a, k + 1)), used: false };
    edges.push(e); a = k;
    for (const v of [e.a, e.b]) at.set(v, [...(at.get(v) ?? []), e]);
  }
  let best = 0;
  const walk = (v, len) => { best = Math.max(best, len); for (const e of at.get(v)) if (!e.used) { e.used = true; walk(e.a === v ? e.b : e.a, len + e.length); e.used = false; } };
  for (const v of at.keys()) walk(v, 0);
  return best;
}
