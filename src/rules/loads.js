// Roads of dirt and stone, and the goods that travel on them. Plain rules, no drawing.
//
// ROADS start as dirt. Paving costs PAVE_STONE for PAVE_PACK squares (unused squares are a voucher, `gravel`) and BRIDGE_STONE for a whole bridge. s.stone = { cell: 1 }.
// LOADS: what a workshop makes in a turn leaves as a load and rolls along the road to the town that is reached first: LOAD_SPEED squares per turn on dirt, twice as many on stone.
//        It sets off in the turn it is made, so a town up to LOAD_SPEED squares away has the goods at once. They only count as goods once they arrive. Loads don't get in each other's way.
//        s.loads = [{ id, player, good, n, cells: workshop, then road, then town; at: index of the square it has reached, from: the one a turn before, rest: time left over from the last turn }]
import { ROAD_REACH, LOAD_SPEED, STONE_FASTER, PAVE_PACK, PAVE_STONE, BRIDGE_STONE } from './constants.js';

const EPS = 1e-6;
/** Turns a load needs to get onto this square of a road. (The last step into town is as fast as the square before it.) */
export const step = (game, cell) => 1 / (LOAD_SPEED * (game.s.stone[cell] ? STONE_FASTER : 1));

/** The quickest ways to town along the roads of player p: { cost: turns from every road square, toward: the next square, towns: cell → id }. */
export function ways(game, p) {
  const links = new Map(), towns = new Map(game.settlementsOf(p).map((t) => [t.cell, t.id])), toward = new Map(), cost = new Map(), open = new Set();
  const link = (a, b) => { if (!links.has(a)) links.set(a, new Set()); links.get(a).add(b); };
  for (const r of game.roadsOf(p)) for (let k = 1; k < r.cells.length; k++) { link(r.cells[k - 1], r.cells[k]); link(r.cells[k], r.cells[k - 1]); }
  for (const c of towns.keys()) { cost.set(c, 0); open.add(c); }
  for (const i of open) { // from the settlements outwards; a square comes back whenever a quicker way from it turns up
    open.delete(i);
    for (const j of links.get(i) ?? []) { const c = cost.get(i) + step(game, towns.has(i) ? j : i); if (c >= (cost.get(j) ?? Infinity) - 1e-9) continue; cost.set(j, c); toward.set(j, i); open.add(j); }
  }
  return { cost, toward, towns };
}
const follow = (net, cell) => { const out = []; for (let i = cell; i != null; i = net.toward.get(i)) out.push(i); return out; };
/** The way goods take from a workshop on this cell: { cells, turns (rounded up), town }, or null if no road leads from there to a town. */
export function route(game, cell, p, net = ways(game, p)) {
  let gate = -1, best = Infinity; for (const i of game.map.grid.within(cell, ROAD_REACH)) if (net.cost.has(i)) { const c = net.cost.get(i) + 0.01 * game.map.grid.distance(i, cell); if (c < best) { best = c; gate = i; } }
  if (gate < 0) return null; const cells = [cell, ...follow(net, gate)]; return { cells, turns: Math.max(1, Math.ceil(net.cost.get(gate) - EPS)), town: net.towns.get(cells.at(-1)) };
}
/** Where a load is after one more turn: { at, rest }. The first step, from the workshop onto the road, takes no time. */
function roll(game, x) {
  let { at } = x, left = 1 + (x.rest ?? 0) + EPS; while (at < x.cells.length - 1) { const t = at === 0 ? 0 : step(game, x.cells[at + 2 === x.cells.length ? at : at + 1]); if (t > left) break; left -= t; at++; }
  return { at, rest: at === x.cells.length - 1 ? 0 : Math.max(0, left - EPS) };
}
/** Turns until a load arrives. */
export function due(game, x) { let n = 0, y = x; while (y.at < y.cells.length - 1 && n < 99) { y = { ...y, ...roll(game, y) }; n++; } return n; }
export const loadsOf = (game, p) => game.s.loads.filter((x) => x.player === p && x.at < x.cells.length - 1);

/** What the workshops of player p make now, each as a load at its door. */
export function made(game, p, struck = game.struckCells()) {
  const net = ways(game, p), out = [];
  for (const w of game.workersOf(p)) { if (!w.working) continue; const n = game.harvest(w, struck).n; if (n <= 0) continue; const way = route(game, w.cell, p, net); if (way) out.push({ worker: w.id, player: p, good: game.goodOf(w), n, cells: way.cells, at: 0, from: 0, rest: 0 }); }
  return out;
}
/** All loads of player p a turn later, the new ones included. Nothing changes yet. */
export const rolled = (game, p) => [...loadsOf(game, p), ...made(game, p)].map((x) => ({ ...x, from: x.at, ...roll(game, x) }));
/** The goods that arrive among these loads, by store. */
export function arriving(game, list, empty) { const out = {}; for (const x of list) if (x.at === x.cells.length - 1) (out[game.store(game.map.island[x.cells.at(-1)])] ??= empty())[x.good] += x.n; return out; }

/** Loads on the way look for a new way, after a road or a town was lost. Those that find none are lost. `land` = cells that went to player `to`. */
export function reroute(game, land = new Set(), to = null) {
  const nets = new Map(), net = (p) => { if (!nets.has(p)) nets.set(p, ways(game, p)); return nets.get(p); };
  game.s.loads = game.s.loads.flatMap((x) => {
    const here = x.cells[x.at]; if (land.has(here)) x.player = to; const n = net(x.player); if (x.at === x.cells.length - 1) return n.towns.has(here) ? [x] : [];
    if (x.at === 0) { const way = route(game, here, x.player, n); return way ? [{ ...x, cells: way.cells }] : []; }
    return n.cost.has(here) ? [{ ...x, cells: [x.cells[0], ...follow(n, here)], at: 1, from: 1, rest: 0 }] : [];
  });
}

/** Paving the road from `cell` to town: { cells: squares that become stone, squares, bridges, used: from the voucher, left, cost: { ore }, turns: [now, then] of a load from there, ok, blocker }. blocker: 'road', 'cut' (leads to no town), 'done', 'goods' or null. */
export function pavePlan(game, cell, p = game.s.current) {
  const { map, s } = game, no = (blocker) => ({ cells: [], squares: 0, bridges: 0, used: 0, left: s.players[p].gravel, cost: {}, ok: false, blocker });
  if (!game.roadsOf(p).some((r) => r.cells.includes(cell))) return no('road'); const net = ways(game, p); if (!net.cost.has(cell)) return no('cut');
  for (let k = 0; map.river?.[cell] && k < 99; k++) { const on = [...net.toward].find(([c, to]) => to === cell && map.river[c]); if (!on) break; cell = on[0]; } // a bridge is paved as a whole
  const way = follow(net, cell), cells = way.filter((c) => !s.stone[c] && !net.towns.has(c)); if (!cells.length) return no('done');
  let bridges = 0; way.forEach((c, k) => { if (cells.includes(c) && map.river?.[c] && !(k && map.river[way[k - 1]] && cells.includes(way[k - 1]))) bridges++; });
  const squares = cells.filter((c) => !map.river?.[c]).length, used = Math.min(s.players[p].gravel, squares), packs = Math.ceil((squares - used) / PAVE_PACK), n = PAVE_STONE * packs + BRIDGE_STONE * bridges, cost = n ? { ore: n } : {};
  const after = way.reduce((k, c, i) => (i === way.length - 1 ? k : k + 1 / (LOAD_SPEED * STONE_FASTER)), 0), rich = game.stock(p, map.island[cell]).ore >= n;
  return { cells, squares, bridges, used, left: s.players[p].gravel - used + packs * PAVE_PACK - (squares - used), cost, turns: [net.cost.get(cell), after].map((t) => Math.max(1, Math.ceil(t - EPS))), ok: game.active && rich, blocker: rich ? null : 'goods' };
}
export function pave(game, cell) {
  const p = game.s.current, plan = pavePlan(game, cell); if (!plan.ok) return null; game.remember();
  game.stock(p, game.map.island[cell]).ore -= plan.cost.ore ?? 0; game.s.players[p].gravel = plan.left; for (const c of plan.cells) game.s.stone[c] = 1; return plan;
}
