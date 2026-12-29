// Firefighters: workers at a well or fountain. They walk to the squares that the player has chosen, put out the fire there with one bucket, and walk back for more water. No drawing.
// A firefighter is a worker with `crew`: { post: id of the well or fountain, spot: the chosen square or null, full: is there water in the bucket }. At their post they stand on its first square.
// They walk as fast as all workers, but at the end of their player's turn, before the fires spread: whatever is within one turn's walk still burns where the player saw it, however many players there are.
import { WATER } from '../map/mapData.js';
import { BUILDINGS, FIRE_SPEED, WALK_SIGHT } from './constants.js';
import { findWay, stepCost } from './travel.js';
import { look } from './sea.js';

const NEAR = 2 * FIRE_SPEED; // a fire so many squares outside the circle may still get there: worth waiting for
export const fights = (b) => !!BUILDINGS[b?.kind]?.douse;
const postOf = (game, w) => game.building(w.crew.post);
export const atPost = (game, w) => !!w.crew && w.cell === postOf(game, w)?.cells[0];
/** Who works at this well or fountain, or null. */
export const crewOf = (game, id) => game.s.workers.find((w) => w.crew?.post === id) ?? null;

const middle = (grid, cells) => ({ x: cells.reduce((n, c) => n + grid.centerX(c), 0) / cells.length, z: cells.reduce((n, c) => n + grid.centerZ(c), 0) / cells.length });
/** How far a well or fountain reaches: { x, z, r } in map units. */
export const circleOf = (game, b) => ({ ...middle(game.map.grid, b.cells), r: BUILDINGS[b.kind].range * game.map.grid.cell });
/** The squares that one bucket puts out: 3 x 3 around the chosen square, or 2 x 2 with it at the top left. */
export function squaresAt(game, b, cell) {
  const { grid } = game.map, n = BUILDINGS[b.kind].douse, from = -Math.floor((n - 1) / 2), out = [];
  for (let j = from; j < from + n; j++) for (let i = from; i < from + n; i++) { const c = grid.cellAt(grid.centerX(cell) + i * grid.cell, grid.centerZ(cell) + j * grid.cell); if (c >= 0) out.push(c); }
  return out;
}
const fires = (game) => game.s.weather.filter((w) => w.lit), burning = (game, c) => fires(game).some((w) => c in w.lit);
/** Does a fire burn in the circle, or close enough to get there? sight: only those that this player sees. */
export function threatened(game, b, p = null) {
  const { grid } = game.map, { x, z, r } = circleOf(game, b), far = r + NEAR * grid.cell;
  return fires(game).some((w) => (p == null || game.weatherSeen(w, p)) && Object.keys(w.lit).some((c) => Math.hypot(grid.centerX(+c) - x, grid.centerZ(+c) - z) <= far));
}
/** The best way to a place right beside these squares, out of the flames if possible: { cells, turns }, or null. */
function wayTo(game, w, from, squares) {
  const { map } = game, { grid } = map, roads = game.ownRoads(w.player), area = new Set(squares), rim = new Set(), nb = [];
  for (const c of squares) for (const i of grid.touching(c, nb)) if (!area.has(i) && map.terrain[i] !== WATER && map.island[i] === map.island[from]) rim.add(i);
  for (const list of [[...rim].filter((c) => !burning(game, c)), [...rim]]) { const best = list.map((c) => findWay(game.ground, from, c, roads, null)).reduce((a, v) => (v && (!a || v.turns < a.turns) ? v : a), null); if (best) return best; }
  return null;
}

/** Why this worker can't put out the fire at this square now: 'worker', 'fog', 'far', 'none' (no fire near), 'way', or null. */
export function spotBlocker(game, id, cell) {
  const w = game.worker(id), b = w?.crew && postOf(game, w); if (!b || w.player !== game.s.current || game.s.winner != null) return 'worker';
  if (cell < 0 || !game.seen[cell]) return 'fog'; const { grid, terrain } = game.map, at = middle(grid, squaresAt(game, b, cell)), { x, z, r } = circleOf(game, b);
  if (Math.hypot(at.x - x, at.z - z) > r + 1e-6) return 'far'; if (!threatened(game, b, w.player)) return 'none';
  return terrain[cell] !== WATER && wayTo(game, w, w.cell, squaresAt(game, b, cell)) ? null : 'way';
}
/** What sending them there would do: { squares, burns: how many of them burn, turns: until they are there }. Only for places without a blocker. */
export function spotPlan(game, id, cell) {
  const w = game.worker(id), b = postOf(game, w), squares = squaresAt(game, b, cell), roads = game.ownRoads(w.player), sight = game.sight(w.player), post = b.cells[0], dry = !w.crew.full && !(w.cell === post && game.intact(b));
  const back = dry ? findWay(game.ground, w.cell, post, roads, game.ferry())?.turns ?? 0 : 0, out = wayTo(game, w, dry ? post : w.cell, squares);
  return { squares, burns: squares.filter((c) => sight[c] && burning(game, c)).length, turns: Math.max(1, Math.ceil(back - 1e-6 + (out?.turns ?? 0))) };
}
/** Where they walk next: to the fire, or back to the well. Standing at the post without a job is no walk. */
function head(game, w) {
  const b = postOf(game, w), post = b.cells[0], way = w.crew.full && w.crew.spot != null ? wayTo(game, w, w.cell, squaresAt(game, b, w.crew.spot)) : null;
  w.target = way ? way.cells.at(-1) : w.cell === post ? null : post;
}
/** Choose the squares to put out. Works at any time, also on the way: whoever has water goes straight there, the others fetch some first. */
export function setSpot(game, id, cell) {
  if (!game.active || spotBlocker(game, id, cell)) return null; const { turns } = spotPlan(game, id, cell);
  game.remember(); const w = game.worker(id); w.crew.spot = cell; if (atPost(game, w) && game.intact(postOf(game, w))) w.crew.full = true; head(game, w); return { turns };
}
/** Why nobody can be sent to this well or fountain: 'turn', 'build', 'damaged', 'taken', or null. */
export function postBlocker(game, id) {
  const b = game.building(id), t = b && game.townOf(id); if (!game.active || !fights(b) || t.player !== game.s.current) return 'turn';
  return b.damaged ? 'damaged' : !game.intact(b) ? 'build' : crewOf(game, id) ? 'taken' : null;
}
/** Send a worker to a well or fountain. Whoever is in that town is there at once, everybody else walks. */
export function setPost(game, id, building) {
  const w = game.worker(id); if (postBlocker(game, building) || w?.player !== game.s.current) return null;
  const post = game.building(building).cells[0], town = game.townOf(building).cell, at = game.base(w), turns = at === town ? 0 : game.turnsTo(at, post); if (turns == null) return null;
  game.remember(); game.sendHome(w); Object.assign(w, turns ? { target: post } : { target: null, cell: post }); w.crew = { post: building, spot: null, full: !turns }; return { turns };
}

/** One turn of all firefighters of player p, before the fires spread. Returns { moves, doused: [{ id, player, post, cells: squares that burnt, out: does nothing burn any more }] }. */
export function fight(game, p) {
  const { map } = game, roads = game.ownRoads(p), moves = [], doused = [];
  for (const w of game.workersOf(p)) {
    if (!w.crew) continue; const b = postOf(game, w); if (!b || game.townOf(b.id).player !== p) { game.sendHome(w); continue; }
    const post = b.cells[0], { crew } = w, cells = [w.cell]; let left = 1 + 1e-6;
    /** Walks as far as this turn allows. Is the end reached? */
    const walk = (way) => { if (!way) return false; for (let k = 1; k < way.cells.length; k++) { const n = stepCost(game.ground, way.cells[k - 1], way.cells[k], roads); if (left < n) return false; left -= n; cells.push(w.cell = way.cells[k]); look(map, game.maps[p], w.cell, WALK_SIGHT); } return true; };
    for (let step = 0; step < 6; step++) {
      if (w.cell === post && game.intact(b)) crew.full = true;
      if (crew.spot != null && !threatened(game, b)) crew.spot = null; // the fire is over
      if (crew.full && crew.spot != null) {
        const squares = squaresAt(game, b, crew.spot), way = wayTo(game, w, w.cell, squares); if (!way) { crew.spot = null; continue; }
        if (!walk(way)) break; const hit = squares.filter((c) => burning(game, c)); if (!hit.length) break; // they wait there with the water
        for (const f of fires(game)) { for (const c of squares) delete f.lit[c]; f.wet = [...new Set([...(f.wet ?? []), ...squares])]; } // wet ground doesn't catch this fire again
        Object.assign(crew, { spot: null, full: false }); doused.push({ id: w.id, player: p, post: b.id, cells: hit, out: !threatened(game, b) });
      } else if (w.cell === post || !walk(findWay(game.ground, w.cell, post, roads, game.ferry())) || !game.intact(b)) break;
    }
    head(game, w); if (cells.length > 1) moves.push({ id: w.id, cells, arrived: w.target == null });
  }
  return { moves, doused };
}
