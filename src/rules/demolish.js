// Taking things down again. Plain rules, no drawing.
//
// Half of what a thing cost comes back, every good rounded down. Upgrades go first, one per click: a story, a paid level of a silo, the stone of a road.
// ROADS go in stretches: from one junction, town, harbor or workshop to the next. Their price counts in whole packs, as they were bought. But every ROAD_PACK squares bring at least the wood of one pack, and shorter pieces add up (player.scrap): as they cost just that, building and removing can't make any.
//        A stretch that a workshop with a worker needs to get its goods to town stays until the worker is sent home. If there is another way, it can go.
//        Each free starting road (`free`) brings the wood of one pack however short it is, but only once (`spent`: some of it is gone already), so that nobody gets stuck without wood.
// WORKERS of a workshop or refinery go home and are free again. The worker on the top floor of a home moves away for good, so it has to be a free one.
// Towns stay, and so do the silo levels they came with. Everything can be undone until the turn ends.
import { WATER } from '../map/mapData.js';
import { T, M, cap, plural, listed } from '../text/index.js';
import { CORE, tileCells } from '../map/townPlan.js';
import { NOBODY, claimSea } from './borders.js';
import { ways, route, reroute } from './loads.js';
import { sendHome } from './loyalty.js';
import { BRIDGE, BRIDGE_STONE, BUILDINGS, BUILD_TURNS, COSTS, HOME_COST, PAVE_PACK, PAVE_STONE, REFINERY_NAMES, ROAD_PACK, ROAD_REACH, TRADES, UNIT, WATERS, siloCost } from './constants.js';

const back = (cost) => Object.fromEntries(Object.entries(cost).map(([r, n]) => [r, Math.floor(n / 2)]).filter(([, n]) => n > 0));
/** For roads, in whole packs: otherwise many short pieces would bring back more than they cost. */
const backPacks = (cost) => Object.fromEntries(Object.entries(cost).map(([r, n]) => [r, UNIT * Math.floor(n / UNIT / 2)]).filter(([, n]) => n > 0));
const squares = (n) => plural(n, 'square'), FLOORS = ['', '', M`second`, M`third`], link = (a, b) => (a < b ? `${a},${b}` : `${b},${a}`);

/** What a click on this cell removes: { what, text, note, tiles: cells, refund: { wood: 1, … }, warning, blocker, act }, or null if nothing of the current player stands there. text: reads well after “Remove:”; note: a sentence on what happens then, warning: one on what is lost; blocker: one on why it can't be removed. act() does it. */
function plan(game, cell) {
  const { s, map } = game, { grid } = map, p = s.current; if (!game.active || !(cell >= 0)) return null;
  const mine = (x) => x.player === p, near = (list, d) => list.filter((x) => mine(x) && (x.cell === cell || grid.distance(x.cell, cell) < d)).sort((a, b) => grid.distance(a.cell, cell) - grid.distance(b.cell, cell))[0];
  const shops = s.workers.filter((w) => w.working || (w.build && w.target == null)), beside = (d) => { // what stands on this very square first, then what is so close that its house or jetty covers it
    const shop = near(shops, d && 0.13), lamp = near(s.lighthouses, d && 0.15), port = near(s.harbors, d && 0.2) ?? (d ? s.harbors.find((h) => mine(h) && grid.distance(game.quayOf(h.id), cell) < 0.15) : null);
    return shop ? workshop(game, shop) : lamp ? site(game, 'lighthouse', lamp) : port ? site(game, 'harbor', port) : null; };
  const here = beside(0); if (here) return here;
  const towns = game.settlementsOf(p); for (const t of towns) { const x = game.works(t).find((r) => r.cells.includes(cell)); if (x) return t.refineries.includes(x) ? (x.good === 'silo' ? silo(game, t, [x], x.cells) : refinery(game, t, x)) : t.buildings.includes(x) ? building(game, t, x) : home(game, t, x); }
  for (const t of towns) { const core = tileCells(map, t.cell, CORE); if (core.includes(cell)) return silo(game, t, game.silos(t).filter((x) => !x.tiles?.length), core); }
  if (game.roadsOf(p).some((r) => r.cells.includes(cell))) return road(game, cell);
  const farm = game.fieldAt(cell); return farm && mine(farm) ? field(game, farm, cell) : beside(1);
}

function workshop(game, w) {
  const who = TRADES[game.goodOf(w)] ?? 'worker'; return { what: T`Workshop of the ${who}`, text: T`the workshop of the ${who}`, note: T`The ${who} goes home and is free again.`, tiles: [w.cell, ...(w.field ?? [])], act: () => sendHome(game, w) };
}
function field(game, w, cell) {
  const left = new Set(w.field.filter((c) => c !== cell)), who = TRADES[game.goodOf(w)], open = [w.cell], rest = left.size; for (const i of open) for (const j of game.map.grid.neighbours(i)) if (left.delete(j)) open.push(j);
  return { what: T`Field of the ${who}`, text: T`1 square of the ${who}'s field`, tiles: [cell], blocker: !rest ? T`This is the last square. Remove the workshop of the ${who} instead.` : left.size ? T`The rest of the field would fall apart.` : undefined, act: () => { w.field = w.field.filter((c) => c !== cell); } };
}
function refinery(game, t, r) {
  const w = game.staffOf(t.id, r.slot)?.worker, name = REFINERY_NAMES[r.good];
  return { what: cap(name), text: T`the ${name}`, note: w ? w.home === t.id ? T`Its worker is free again.` : T`Its worker goes home and is free again.` : T`Its place in the town is free again.`, tiles: r.cells, refund: back(COSTS.refinery), at: t.island, act: () => { if (w) sendHome(game, w); t.refineries.splice(t.refineries.indexOf(r), 1); } };
}
function building(game, t, b) {
  const def = BUILDINGS[b.kind], w = game.crewOf(b.id), up = b.rising || (b.level ?? 1) > 1; if (!up) return { what: cap(def.name), text: T`the ${def.name}`, note: w ? T`Its worker goes home and is free again.` : T`Its place in the town is free again.`, tiles: b.cells, refund: back(def.cost), at: t.island, act: () => { if (w) sendHome(game, w); t.buildings.splice(t.buildings.indexOf(b), 1); } };
  const n = (b.level ?? 1) + (b.rising ? 1 : 0); return { what: T`${cap(def.name)}, ${FLOORS[n]} story`, text: T`the ${FLOORS[n]} story of the ${def.name}`, note: b.rising ? T`The new story is not built. The rest stays.` : T`The rest stays.`, tiles: b.cells, refund: back(game.growCost(b)), at: t.island, act: () => { if (b.rising) delete b.rising; else b.level--; } };
}
function home(game, t, h) {
  const { s } = game, empty = game.beds(t) > game.residents(t), w = empty ? null : game.idle(t.player).filter((x) => x.home === t.id).at(-1), top = h.stories > 1;
  const blocker = empty ? undefined : !w ? T`Everybody in ${t.name} has work. Call a worker home first, because one worker moves away with the home.` : game.workerCount(t.player) < 2 ? T`Your last worker needs a home.` : undefined;
  return { what: top ? T`Home, ${FLOORS[h.stories]} story` : T`Home`, text: top ? T`the ${FLOORS[h.stories]} story of a home` : T`a home`, ...(empty ? { note: T`Nobody lives here now.` } : { warning: T`One free worker moves away for good.` }), tiles: h.cells, refund: back(HOME_COST[t.kind]), at: t.island, blocker,
    act: () => { if (w) s.workers.splice(s.workers.indexOf(w), 1); if (top) h.stories--; else t.homes.splice(t.homes.indexOf(h), 1); } };
}
function silo(game, t, all, tiles) {
  const x = all.filter((y) => y.level > y.given || y.stage < BUILD_TURNS).at(-1); if (!x) return { what: t.name, text: t.name, tiles, blocker: T`A ${t.kind} can't be removed.${all.length ? T` The silo it came with stays, too.` : ''}` };
  const whole = x.level < 2 || x.stage < BUILD_TURNS, refund = back(siloCost(x.level - x.given)), less = x.stage < BUILD_TURNS ? 0 : game.siloRoom(x) - (whole ? 0 : game.siloRoom({ ...x, level: x.level - 1 }));
  const over = game.stored(t.player, t.island) + Object.values(refund).reduce((a, b) => a + b, 0) - (game.room(t.player, t.island) - less);
  return { what: whole ? T`Silo` : T`Silo, level ${x.level}`, text: whole ? T`the silo` : T`level ${x.level} of the silo`, note: less ? T`The storage holds ${less} goods less.` : T`It is not finished yet.`, tiles, refund, at: t.island, ...(less && over > 0 && { warning: T`Your storage will be too full: goods that arrive will spoil.` }),
    act: () => { if (!whole) x.level--; else for (const at of [t.silos, t.refineries]) if (at.includes(x)) at.splice(at.indexOf(x), 1); } };
}
function site(game, kind, h) {
  const { s, map, owner } = game, p = h.player, lake = kind === 'harbor' && game.lakeHarbor(h), quay = kind === 'harbor' ? game.quayOf(h.id) : null, ships = kind === 'harbor' && s.ships.some((x) => x.player === p && game.moored(x, h));
  const guests = kind === 'harbor' ? s.merchants.filter((m) => m.harbor === h.id) : [];
  return { what: cap(kind), text: T`the ${kind}`, note: lake ? undefined : kind === 'harbor' ? T`The sea around it no longer belongs to you, unless another harbor of yours is near.` : T`It no longer warns you of bad weather.`, tiles: [h.cell], refund: back(COSTS[kind]), at: h.island, ...(guests.length && { warning: T`The merchant ship leaves.` }), blocker: ships ? T`There are ships in the harbor. Send them out first.` : undefined,
    act: () => {
      const all = s[`${kind}s`]; all.splice(all.indexOf(h), 1); if (kind !== 'harbor') return;
      s.merchants = s.merchants.filter((m) => m.harbor !== h.id); delete s.visits[h.id]; if (h.stage < BUILD_TURNS || lake) return;
      for (const i of map.grid.within(quay, WATERS)) if (map.terrain[i] === WATER && owner[i] === p) owner[i] = NOBODY; // other harbors nearby take what they reach, those of the same player first
      for (const x of s.harbors.filter((y) => y.stage >= BUILD_TURNS && !game.lakeHarbor(y)).sort((a, b) => (b.player === p) - (a.player === p) || a.id - b.id)) claimSea(map, owner, x.player, game.quayOf(x.id), WATERS);
      game.changed();
    } };
}

/** The stretch of road through this cell: { cells: in order, links: [[a, b, free]] }. */
function stretch(game, cell, p) {
  const next = new Map(), free = new Map(), gift = new Set(), net = ways(game, p), ends = new Set([...game.settlementsOf(p), ...[...game.s.harbors, ...game.s.lighthouses].filter((h) => h.player === p)].map((x) => x.cell)), put = (a, b) => { if (!next.has(a)) next.set(a, new Set()); next.get(a).add(b); };
  for (const r of game.roadsOf(p)) for (let k = 1; k < r.cells.length; k++) { const [a, b] = [r.cells[k - 1], r.cells[k]]; put(a, b); put(b, a); free.set(link(a, b), !!r.free); if (r.free && !r.spent) gift.add(link(a, b)); }
  for (const w of game.workersOf(p)) if (w.working || (w.build && w.target == null)) { // where the goods of a workshop come onto the road
    const gate = route(game, w.cell, p, net)?.cells[1] ?? game.map.grid.within(w.cell, ROAD_REACH).filter((c) => next.has(c)).sort((a, b) => game.map.grid.distance(a, w.cell) - game.map.grid.distance(b, w.cell))[0]; if (gate != null) ends.add(gate); }
  const stop = (c) => ends.has(c) || next.get(c).size !== 2;
  const walk = (from, to) => { const out = [from, to]; while (!stop(out.at(-1)) && out.at(-1) !== out[0]) out.push([...next.get(out.at(-1))].find((c) => c !== out.at(-2))); return out; };
  let cells; if (stop(cell)) cells = [...next.get(cell)].map((c) => walk(cell, c)).sort((a, b) => a.length - b.length)[0]; // at a crossing: the shortest one
  else { const [a, b] = next.get(cell), one = walk(cell, a); cells = one.at(-1) === cell ? one : [...one.reverse(), ...walk(cell, b).slice(1)]; }
  const links = cells.slice(1).map((c, k) => [cells[k], c, free.get(link(cells[k], c))]), used = new Map(); for (const [a, b] of links) for (const c of [a, b]) used.set(c, (used.get(c) ?? 0) + 1);
  return { cells: [...new Set(cells)], links, gift: links.some(([a, b]) => gift.has(link(a, b))), gone: [...used].filter(([c, n]) => next.get(c).size === n).map(([c]) => c) }; // gone: squares where no other road goes on
}
function road(game, cell) {
  const { s, map } = game, p = s.current, { cells, links, gone, gift } = stretch(game, cell, p), towns = new Set(s.settlements.map((t) => t.cell)), at = map.island[cell], others = new Set(s.roads.filter((r) => r.player !== p).flatMap((r) => r.cells)), river = (c) => !!map.river?.[c];
  const stone = gone.filter((c) => s.stone[c] && !others.has(c) && !towns.has(c)), tiles = gone.filter((c) => !towns.has(c)), between = cells.filter((c) => !towns.has(c)); // between: for a link so short that both its squares stay
  if (stone.length) {
    const bridges = cells.filter((c, k) => stone.includes(c) && river(c) && !(k && river(cells[k - 1]) && stone.includes(cells[k - 1]))).length, packs = Math.ceil(stone.filter((c) => !river(c)).length / PAVE_PACK);
    return { what: T`Stone road`, text: T`the stone on ${squares(stone.length)} of road`, note: T`It becomes a dirt road again.`, tiles: stone, refund: backPacks({ ore: PAVE_STONE * packs + BRIDGE_STONE * bridges }), at, act: () => { for (const c of stone) delete s.stone[c]; } };
  }
  const paid = links.filter((l) => !l[2]), wet = new Set(paid.flatMap(([a, b]) => [a, b]).filter((c) => river(c) && gone.includes(c))).size, cost = { ...COSTS.road }; for (const r in cost) cost[r] *= Math.ceil(paid.length / ROAD_PACK); for (const r in BRIDGE) cost[r] = (cost[r] ?? 0) + BRIDGE[r] * wet;
  const refund = backPacks(cost), scrap = (s.players[p].scrap ?? 0) + links.length; if (!refund.wood && (gift || scrap >= ROAD_PACK)) refund.wood = COSTS.road.wood;
  const cut = new Set(links.map(([a, b]) => link(a, b))), left = s.roads.flatMap((r) => {
    if (r.player !== p || !r.cells.some((c, k) => k && cut.has(link(r.cells[k - 1], c)))) return [r]; const parts = [[r.cells[0]]];
    for (let k = 1; k < r.cells.length; k++) if (cut.has(link(r.cells[k - 1], r.cells[k]))) parts.push([r.cells[k]]); else parts.at(-1).push(r.cells[k]);
    return parts.filter((x) => x.length > 1).map((x) => ({ ...r, cells: x, ...(r.free && { spent: true }) }));
  });
  // who loses the way to town?
  const linked = () => { const net = ways(game, p); return { net, shops: game.workersOf(p).filter((w) => (w.working || (w.build && w.target == null)) && route(game, w.cell, p, net)) }; }, was = s.roads, before = linked().shops; s.roads = left; const now = linked(); s.roads = was;
  const lost = before.filter((w) => !now.shops.includes(w)).map((w) => T`the ${TRADES[game.goodOf(w)]}`), hit = (x) => x.player === p && x.cells.some((c, k) => k > x.at && cut.has(link(x.cells[k - 1], c))), stuck = s.loads.filter((x) => hit(x) && !now.net.cost.has(x.cells[x.at])).reduce((n, x) => n + x.n, 0);
  const blocker = lost.length ? T`Send ${listed(lost)} home first. This road takes the goods to town.` : undefined, warning = stuck ? T`Goods on this road are lost: ${stuck}.` : '';
  return { what: wet ? T`Road with a bridge` : T`Road`, text: tiles.length ? T`${squares(tiles.length)} of road${wet ? T` with a bridge` : ''}` : T`the short link between two crossings`, note: refund.wood ? T`Up to the next crossing, town or workshop.` : T`Short pieces add up: every ${ROAD_PACK} squares bring back ${COSTS.road.wood} wood.`, tiles: tiles.length ? tiles : between, refund, at, blocker, ...(warning && { warning }), act: () => {
    s.players[p].scrap = refund.wood ? 0 : scrap;
    const ids = new Set(); s.roads = left.map((r) => (ids.has(r.id) ? { ...r, id: s.nextId++ } : (ids.add(r.id), r)));
    const still = new Set(s.roads.flatMap((r) => r.cells)); for (const c of cells) if (!still.has(c)) delete s.stone[c];
    const go = s.loads.filter(hit), stay = s.loads.filter((x) => !go.includes(x)); s.loads = go; reroute(game); s.loads = [...stay, ...s.loads].sort((a, b) => a.id - b.id);
    game.updateLongest();
  } };
}

const shown = ({ what, text, note, tiles, refund, warning, blocker }) => ({ what, text, ...(note && !blocker && { note }), tiles: tiles.filter((c) => c >= 0), refund: blocker ? {} : refund ?? {}, ...(warning && !blocker && { warning }), ...(blocker && { blocker }) });
export function demolishAt(game, cell) { const x = plan(game, cell); return x && shown(x); }
export function demolish(game, cell) {
  if (!plan(game, cell) || plan(game, cell).blocker) return null; game.remember(); const x = plan(game, cell), out = shown(x), p = game.s.current;
  x.act(); if (x.at != null) { const st = game.stock(p, x.at); for (const [r, n] of Object.entries(out.refund)) st[r] += n; } return out;
}
