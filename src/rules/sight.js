// The light fog of war on the main island. No drawing.
// Everybody knows how the main island lies, and until all have placed their first towns they also see what stands on it. From then on
// they only see what others do there where they have somebody or something to look: in their own kingdom, along their own roads, and around their riders, travelling workers,
// ships, harbors and lighthouses. The rest of the main island and its coast lies under a light fog: the land shows, what is on it doesn't.
// Farther out nothing changes: what was explored stays in sight.
import { distanceTo } from '../map/fields.js';
import { WATER } from '../map/mapData.js';
import { WALK_SIGHT, SHIP_SIGHT, LIGHT_SIGHT, BUILD_TURNS, TOWN_SIZE, FOG_START, WATERS } from './constants.js';

const COAST = Math.max(FOG_START, WATERS) + 0.4, SHALLOWS = 3; // so far out the sea belongs to the main island (map units), but not the squares right beside another one
const homes = new WeakMap(), towns = new WeakMap(), nb = []; // towns: which towns are in sight, worked out once for every view
/** One byte per cell: 1 = the main island, or sea along its coast, but for the water right beside another island. */
export function homeland(map) {
  if (!homes.has(map)) {
    const { grid, terrain, island } = map, main = (i) => terrain[i] !== WATER && island[i] === 0, near = distanceTo(main, grid.cols, grid.rows), other = distanceTo((i) => terrain[i] !== WATER && island[i] !== 0, grid.cols, grid.rows);
    homes.set(map, Uint8Array.from(near, (d, i) => (main(i) || (terrain[i] === WATER && d * grid.cell <= COAST && other[i] > SHALLOWS) ? 1 : 0)));
  }
  return homes.get(map);
}

/** Who and what of player p has a look around: [{ cell, land: how far they see on land, sea: how far on water }] */
function lookouts(game, p) {
  const { s } = game, out = [], add = (cell, land, sea = land) => out.push({ cell, land, sea }), mine = (x) => x.player === p, { ride = [], sail = [] } = s.scouted[p] ?? {};
  for (const c of ride) add(c, WALK_SIGHT); for (const c of sail) add(c, WALK_SIGHT, SHIP_SIGHT);
  for (const r of s.riders) if (mine(r)) add(r.cell, WALK_SIGHT);
  for (const x of s.ships) if (mine(x)) add(x.cell, WALK_SIGHT, SHIP_SIGHT);
  for (const w of s.workers) if (mine(w)) { if (w.target != null) add(w.cell, WALK_SIGHT); if (w.ground != null && w.working && !w.boat) add(w.ground, WALK_SIGHT); }
  for (const h of s.harbors) if (mine(h) && h.stage >= BUILD_TURNS) add(h.cell, WALK_SIGHT, SHIP_SIGHT);
  for (const h of s.lighthouses) if (mine(h) && h.stage >= BUILD_TURNS) add(h.cell, WALK_SIGHT, LIGHT_SIGHT);
  return out;
}

/** What player p sees right now, one byte per cell. It is always part of what they have explored. Until the setup is over that is all of it. Don't change it: it is kept until something moves. */
export function sightOf(game, p) {
  const known = game.maps[p]; if (game.s.phase === 'setup') return known;
  const from = lookouts(game, p), roads = game.roadsOf(p), kept = (game._sight ??= [])[p], key = `${game.land} ${roads.map((r) => `${r.id}:${r.cells.length}`)} ${from.map((x) => `${x.cell},${x.sea}`)}`;
  if (kept?.key === key && kept.known === known && kept.owner === game.owner) return kept.sight;
  const { grid, terrain } = game.map, home = homeland(game.map), sight = known.slice(), clear = (i) => { if (home[i]) sight[i] = known[i]; };
  for (let i = 0; i < sight.length; i++) if (home[i]) sight[i] = 0;
  for (let i = 0; i < sight.length; i++) if (game.owner[i] === p) { clear(i); for (const j of grid.touching(i, nb)) clear(j); }
  for (const r of roads) for (const c of r.cells) { clear(c); for (const j of grid.touching(c, nb)) clear(j); }
  const done = new Set(); for (const x of from) { const id = `${x.cell},${x.land},${x.sea}`; if (done.has(id)) continue; done.add(id); for (const i of grid.within(x.cell, Math.max(x.land, x.sea))) if (home[i] && !sight[i] && grid.distance(i, x.cell) <= (terrain[i] === WATER ? x.sea : x.land)) clear(i); }
  game._sight[p] = { key, known, owner: game.owner, sight }; return sight;
}

/** Does player p see this thing ({ player, cell })? Their own always. A town shows as soon as any part of it is in sight. */
export function seesThing(game, x, p = game.s.current, sight = sightOf(game, p)) {
  if (x.player === p || sight[x.cell]) return true;
  if (!x.homes) return false; const works = game.works(x), key = `${x.id} ${x.cell} ${works.length}`; let known = towns.get(sight); if (!known) towns.set(sight, (known = new Map()));
  if (!known.has(key)) known.set(key, game.map.grid.within(x.cell, TOWN_SIZE).some((i) => sight[i]) || works.some((r) => r.cells.some((i) => sight[i]))); return known.get(key);
}
/** The pieces of a road that player p sees: a list of { ...road, cells }. */
export function seenRoad(road, p, sight) {
  if (road.player === p || road.cells.every((c) => sight[c])) return [road]; const out = []; let run = null;
  for (const c of road.cells) { if (!sight[c]) run = null; else if (run) run.push(c); else out.push(run = [c]); }
  return out.filter((cells) => cells.length > 1).map((cells, k) => ({ ...road, cells, ...(k && { id: `${road.id}.${k}` }) }));
}
/** Remember where the riders and ships of a player have come through: it stays in sight until their next turn begins. */
export function scout(game, x, cells) { const all = (game.s.scouted[x.player] ??= {}), list = (all[x.cargo ? 'sail' : 'ride'] ??= []); for (const c of cells) if (!list.includes(c)) list.push(c); }
