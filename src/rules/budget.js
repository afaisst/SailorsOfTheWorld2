// The budget: what the start of a player's next turn brings and takes, listed one by one. Plain rules, no drawing.
// Nothing is worked out twice: loads, spoils, refineries and gifts are asked the same way as in Game.endTurn, so the budget is right as long as nothing changes until then (weather, damage, workers who arrive).
//
// To add a new factor, add a row to a list in townBudget: { kind, n, … }. The sums and the page follow by themselves; the page only needs a name for the new kind (ROW_TEXT in src/play/budget.js).
import { HAPPY_LEAST, HAPPY_MOST, RAW_OF, RESOURCES, BUILD_TURNS } from './constants.js';
import { rolled, due, route, ways } from './loads.js';
import { giftPlan, mood, moodRows, side, wants } from './loyalty.js';

const add = (to, good, n) => { to[good] = (to[good] ?? 0) + n; };
/** The next turn of a whole store, which towns share: { now, arrives, made: refineries (− raw, + refined), gifts, lost, next } goods by name, and { loads, refining, plan } behind them. */
export function storeBudget(game, p, island) {
  const at = game.store(island), loads = rolled(game, p), income = game.income(p, loads), spoils = game.spoils(p, income), refining = game.refining(p, income, spoils), arrives = income[at] ?? {}, lost = spoils[at] ?? {}, made = {}, gifts = {};
  for (const m of refining) if (m.island === at && m.amount) { add(made, RAW_OF[m.good], -m.amount); add(made, m.good, m.amount); }
  const now = { ...game.stock(p, island) }, before = Object.fromEntries(RESOURCES.map((r) => [r, (arrives[r] ?? 0) - (lost[r] ?? 0) + (made[r] ?? 0)])), plan = giftPlan(game, p, { [at]: before });
  for (const x of plan) if (x.island === at) for (const [r, n] of Object.entries(x.goods)) add(gifts, r, n);
  return { island: at, now, arrives, made, gifts, lost, before, next: Object.fromEntries(RESOURCES.map((r) => [r, now[r] + before[r] - (gifts[r] ?? 0)])), room: game.room(p, island), loads, refining, plan };
}

/** Why a workshop makes nothing right now, or null. */
function idle(game, w, way, struck) {
  if (w.build) return { why: 'build' }; if (w.damaged) return { why: 'damaged' }; if (w.paused) return { why: 'paused' }; if (w.trade === 'fish' && w.boat && !game.onIce(w)) return { why: 'boat', turns: Math.max(0, w.boat) }; if (w.bell) return { why: 'bell' };
  if (!way) return { why: 'road' }; const rate = game.yieldOf(w, struck); if (rate > 0) return game.harvest(w, struck).n ? null : { why: 'slow', rate };
  const fish = w.trade === 'fish', burnt = !fish && game.burntCells().get(w.area ?? w.cell); if (burnt) return { why: 'burnt', turns: burnt.turnsLeft };
  const sky = game.weatherAt(fish ? w.ground : w.cell) ?? (fish ? game.weatherAt(w.cell) : null); return sky ? { why: 'weather', weather: sky.kind } : game.seasonShare(w) ? { why: 'empty' } : { why: 'season' };
}

/**
 * The budget of one town. A workshop belongs to the town its goods roll to; without a road, to the town its worker lives in.
 * { goods: every good, also those without rows: [{ good, sum, rows: [{ kind: 'workshop' | 'load' | 'uses' | 'makes' | 'gift', n, … }] }], happiness: { now, least, most, sum: before least and most, rows }, offense: { sum, rows }, defense: { sum, rows }, storage: { room, silos }, store: storeBudget }
 *  workshop: { worker, makes: per turn right now, turns: on the road, later: pieces that are still on the road after the next turn, why } · load: { turns: until it arrives } · uses/makes: { refinery, why } · gift: { wanted, missing: would more of it help }
 */
export function townBudget(game, id, store = storeBudget(game, game.settlement(id).player, game.settlement(id).island)) {
  const t = game.settlement(id), p = t.player, net = ways(game, p), struck = game.struckCells(), rows = [], row = (good, x) => rows.push({ good, ...x }), mine = (x) => x.cells.at(-1) === t.cell;
  const landed = store.loads.filter((x) => mine(x) && x.at === x.cells.length - 1), later = store.loads.filter((x) => mine(x) && x.at < x.cells.length - 1), counted = new Set();
  for (const w of game.workersOf(p)) {
    if (!w.working && !w.build) continue; const cell = w.build ? w.target ?? w.cell : w.cell, way = route(game, cell, p, net); if ((way ? way.town : w.home) !== id) continue;
    const good = game.goodOf(w), own = landed.filter((x) => x.worker === w.id && x.good === good); own.forEach((x) => counted.add(x)); const off = idle(game, w, way, struck);
    row(good, { kind: 'workshop', worker: w.id, efficiency: game.efficiencyOf(w), season: game.seasonShare(w), n: own.reduce((k, x) => k + x.n, 0), makes: off ? 0 : game.harvest(w, struck).n, turns: way?.turns ?? 0, later: later.filter((x) => x.worker === w.id && x.good === good).reduce((k, x) => { counted.add(x); return k + (x.id == null ? 0 : x.n); }, 0), ...off });
  }
  for (const x of [...landed, ...later]) if (!counted.has(x)) row(x.good, x.at < x.cells.length - 1 ? { kind: 'load', n: 0, pieces: x.n, turns: 1 + due(game, x) } : { kind: 'load', n: x.n }); // its workshop moved, or delivers to another town by now
  for (const r of t.refineries) {
    if (r.good === 'silo') continue; const m = store.refining.find((x) => x.home === id && x.slot === r.slot), staff = game.staffOf(id, r.slot), n = m?.amount ?? 0, x = { refinery: r.good, slot: r.slot, efficiency: game.refineryEfficiency(id, r.slot), ...(!n && { why: r.stage < BUILD_TURNS ? 'build' : r.paused ? 'paused' : !staff ? 'worker' : !staff.inside ? 'walking' : m && !m.waits ? 'slow' : 'raw' }), ...(m && !m.waits && m.rate < 1 && { rate: m.rate, next: m.turns }) };
    row(RAW_OF[r.good], { kind: 'uses', n: -n, ...x }); row(r.good, { kind: 'makes', n, ...x });
  }
  const gift = store.plan.find((x) => x.town === id); for (const r of wants(t)) if (gift.wanted[r]) row(r, { kind: 'gift', n: -(gift.goods[r] ?? 0), wanted: gift.wanted[r], missing: gift.missing.includes(r) });
  const goods = RESOURCES.map((good) => { const list = rows.filter((x) => x.good === good); return { good, rows: list, sum: list.reduce((k, x) => k + x.n, 0) }; });
  const m = mood(game, t, gift.goods), feel = moodRows(game, t, m);
  return {
    goods,
    happiness: { now: m.happy, least: HAPPY_LEAST, most: HAPPY_MOST, rows: feel, sum: m.sum },
    offense: side(game, t, 'offense'), defense: side(game, t, 'defense'), storage: { room: store.room, silos: game.silos(t) }, store,
  };
}

/**
 * Everything on one continent, for the overview: { store: storeBudget, towns: [{ id, goods: the food it gets next turn, need, fed: workers }], shops: [workshops, as in townBudget, with good and town],
 *  refineries: [{ town, slot, good, n: pieces next turn, next: turns until the next piece, only if it makes less than one per turn, paused, staffed, why, efficiency }], road: goods that are rolling to its towns now, by name }
 */
export function storeOverview(game, p, island) {
  const store = storeBudget(game, p, island), list = game.settlementsOf(p).filter((t) => game.store(t.island) === store.island), shops = [], refineries = [], road = {};
  for (const t of list) for (const { good, rows } of townBudget(game, t.id, store).goods) for (const x of rows) {
    if (x.kind === 'workshop') shops.push({ ...x, good, town: t.id });
    if (x.kind === 'makes') refineries.push({ ...x, good, town: t.id, paused: t.refineries.find((r) => r.slot === x.slot).paused, staffed: !!game.staffOf(t.id, x.slot) });
  }
  for (const x of game.loads(p)) if (game.store(game.map.island[x.cells.at(-1)]) === store.island) add(road, x.good, x.n);
  const towns = store.plan.filter((x) => x.island === store.island).map((x) => { const t = game.settlement(x.town), m = mood(game, t, x.goods); return { id: t.id, goods: Object.fromEntries(Object.entries(x.goods).filter(([, n]) => n)), need: m.need, fed: Math.min(m.need, Math.floor(m.fed + 1e-9)) }; });
  return { store, towns, shops, refineries, road };
}
