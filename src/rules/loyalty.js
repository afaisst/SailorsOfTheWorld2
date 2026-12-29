// What the people of a town think of their king. Plain rules, no drawing.
//
// LOYALTY of a town has two sides. Things give them points, and every point of its happiness makes both LOYAL_SWING percent larger, or smaller below 0. They are never negative. See side.
//        In its own turn, a kingdom attacks with the lower happiness of the start of the turn (t.dawn) and now, see Game.strike: food that is only promised for a moment brings nothing.
//        OFFENSE: the crystals it was given, its statues. It is what its riders bring, and what makes ships stronger. DEFENSE: DEFENSE_BASE, its watchtowers and fortresses. It is what riders have to beat.
// HAPPINESS (HAPPY_LEAST … HAPPY_MOST) is how people feel right now. Nothing adds up over the turns: it is the sum of the food, + parks and theaters, − missing luxury, −1 as long as a building of the town is damaged.
//        What counts is what the town gets next turn as things are now, so it follows the sliders at once. t.happy keeps the number; feel works it out again after every action and every turn.
//        Every worker who lives in the town needs to be fed (FEEDS), a part of them with bread (BREAD_SHARE), which cheese and fish can't replace. Exactly enough counts 0, no food costs HUNGRY points,
//        and each time the need on top brings PLENTY more, up to FEAST. Parks and theaters add the same, however many people live there and whatever they eat.
//        The food (t.gift = pieces per turn of every good in FEEDS) is taken from the goods the town shares, turn after turn. The gift is the most that the town may take: it leaves what would change nothing, see eat. If there is not enough, it gets what is there; older towns come first.
//        LUXURY: people in a city also want pottery. Nobody goes hungry without it, but it costs up to LUXURY_LACK. It is given in the same way as the food.
//        FIREWOOD: in winter everybody also needs firewood (FIREWOOD), less in towns below the snow line. Without any it costs COLD_LACK points, with a part of it as much less. What counts is the season of the turn when the town gets it, so exactly
//        SEASON_ROUNDS turns need some. The slider is at the top from the start, because the people never take more than they burn. Older games are spared their first winter if it is close, see s.firewoodFrom.
// LEAVING: a town that got LEAVE_AT or less for LEAVE_AFTER turns in a row (t.sad) loses a random worker, but never its last one. Their home stands empty, and nobody moves in while the town is that unhappy.
//        CAPITAL: the first town a player founded (s.capitals). The others are less happy the farther away it is, in a straight line, also across the sea: FAR for every FAR_STEP squares. Who loses it rules from the oldest town that is left, for good.
// EFFICIENCY of the workers follows from the happiness of the town they live in, see Game.spirit.
// TURNING a town: riders who stand at its gate bring the offense of the towns that sent them, every town once, and their king can add crystals. Together that has to be more than
//        the defense of the town (a city counts double). The owner always has one turn between the arrival and the attempt. A player's last town can't be turned.
// BORDERS: once per round, where two kingdoms touch, a town takes one square if its offense is more than the defense of the town behind the border, and by more than the other way round, up to PUSH squares past the old border, never over buildings, roads or fields.
//        Land that was pushed off can be won back the same way.
import { WATER } from '../map/mapData.js';
import { CORE, tileCells } from '../map/townPlan.js';
import { NOBODY } from './borders.js';
import { look } from './sea.js';
import { reroute } from './loads.js';
import { dayOf, snowLine, SEASON_ROUNDS, YEAR, WINTER } from './seasons.js';
import { CRYSTAL, FIREWOOD, COLD_LACK, LEAVE_AT, LEAVE_AFTER, giftMost, WATERS, BUILDINGS, BUILD_TURNS, BREAD_SHARE, FEEDS, GIFT_STEP, HUNGRY, PLENTY, FEAST, LUXURY, LUXURY_LACK, FAR, FAR_STEP, HAPPY_LEAST, HAPPY_MOST, HAPPY_START, LOYAL_SWING, DEFENSE_BASE, PUSH, RESOURCES } from './constants.js';

const nearest = (game, cell, list) => { let best = null, d = Infinity; for (const x of list) { const k = game.map.grid.distance(x.cell, cell); if (k < d) { d = k; best = x; } } return best; };
/** The town a building of player p belongs to: the closest one on its island. */
export const townAt = (game, cell, p) => { const all = game.settlementsOf(p), here = all.filter((t) => t.island === game.map.island[cell]); return nearest(game, cell, here.length ? here : all); };

/** The capital of player p, see above; null without a town. */
export const capital = (game, p) => { const all = game.settlementsOf(p); return all.find((t) => t.id === game.s.capitals[p]) ?? all.reduce((a, t) => (a && a.id < t.id ? a : t), null); };
/** How far a town is from the capital of its king: { squares, n: happiness from it, capital: its name }. */
export function remote(game, t) { const c = capital(game, t.player), squares = c ? Math.round(game.map.grid.distance(c.cell, t.cell) / game.map.grid.cell) : 0; return { squares, n: -tenth(FAR * Math.floor(squares / FAR_STEP)) || 0, capital: c?.name }; }

/** Damaged buildings that make the people of a town unhappy. */
export const damages = (game, t) => [...game.s.workers.filter((w) => w.home === t.id && w.damaged), ...[...game.s.harbors, ...game.s.lighthouses].filter((h) => h.player === t.player && h.damaged && townAt(game, h.cell, t.player) === t)].length;
/** What food does for this many workers: { bread: is there enough of it, fed: how many it is enough for, food: happiness from it }. */
function meal(need, goods, round = tenth) {
  const loaves = (goods.bread ?? 0) * FEEDS.bread, other = Object.keys(FEEDS).reduce((k, r) => k + (r === 'bread' ? 0 : FEEDS[r] * (goods[r] ?? 0)), 0), bread = loaves >= need * BREAD_SHARE, fed = loaves + (bread ? other : Math.min(other, need * (1 - BREAD_SHARE))), share = need ? fed / need : 1;
  return { bread, fed, food: round(share < 1 ? HUNGRY * (share - 1) : Math.min(FEAST, PLENTY * (share - 1))) };
}
/** The goods that the people of a town want every turn: food, and in a city also luxury. */
export const wants = (t) => [...Object.keys(FEEDS), ...(t.kind === 'city' ? Object.keys(LUXURY) : []), 'firewood'];
/** Will snow lie on a town in the middle of winter? */
export const inSnow = (game, t) => snowLine(game.map) <= game.map.high[t.cell];
/** Firewood that a town needs per turn in winter. */
export const burns = (game, t) => tenth(game.residents(t) * FIREWOOD[inSnow(game, t) ? 'snow' : 'mild']);
/** What it really takes from the store for that: whole pieces. */
export const burnsPieces = (game, t) => Math.ceil(burns(game, t) / GIFT_STEP - 1e-9) * GIFT_STEP;
/** Rounds until player p gets goods for the people the next time. now: it is happening right now */
const ahead = (game, p, now) => (!now && p <= game.s.current ? 1 : 0);
/** Do people need firewood when player p gives them something the next time? */
export function freezing(game, p, now = false) { const k = ahead(game, p, now); return (dayOf(game.s) + k) % YEAR >= WINTER * SEASON_ROUNDS && game.s.round + k >= game.s.firewoodFrom; }
/** The firewood player p still needs for this winter, or for the next one: [{ island: store, need, have, turn: per turn, turns: that need some, wait: turns until the first of them }], one row per store. */
export function winterWood(game, p) {
  const k = ahead(game, p), day = (dayOf(game.s) + k) % YEAR, first = WINTER * SEASON_ROUNDS; let wait = Math.max(0, first - day), turns = day >= first ? YEAR - day : SEASON_ROUNDS;
  if (game.s.round + k + wait < game.s.firewoodFrom) { wait = YEAR - day + first; turns = SEASON_ROUNDS; }
  const out = new Map(); for (const t of game.settlementsOf(p)) { const at = game.store(t.island), x = out.get(at) ?? { island: at, need: 0, have: game.stock(p, t.island).firewood, turn: 0, turns, wait }; x.turn += burnsPieces(game, t); x.need = tenth(x.turn * turns); out.set(at, x); }
  return [...out.values()];
}
/** How warm a town is with these goods: { good, want, given, n: happiness from it, snow: is it one of those in the snow }. want 0 = nobody needs any now. */
function warmth(game, t, need, now, round = tenth) {
  const cold = need > 0 && freezing(game, t.player, now), want = cold ? burns(game, t) : 0, snow = cold && inSnow(game, t);
  return (goods) => { const given = goods.firewood ?? 0; return { good: 'firewood', want, given, n: want ? -round(COLD_LACK * Math.max(0, 1 - given / want)) || 0 : 0, snow }; };
}
/** How a city feels about its luxury goods: { rows: [{ good, want, given, n: happiness from it }], sum }. */
function luxury(t, need, goods, round = tenth) {
  const rows = t.kind === 'city' && need ? Object.keys(LUXURY).map((good) => { const want = tenth(need * LUXURY[good]), given = goods[good] ?? 0, n = round(LUXURY_LACK * Math.max(0, 1 - given / want)); return { good, want, given, n: -n || 0 }; }) : [];
  return { rows, sum: round(rows.reduce((k, x) => k + x.n, 0)) };
}
const exact = (n) => Math.round(1e9 * n) / 1e9;
/** What a town takes of the goods that are offered: { goods, missing: foods it was promised more of, and that would help }. It takes no more than what feeds as many workers and changes its happiness as much as all of it would (exactly, not only to the tenth, so that nobody goes without the last piece);
 *  the rest stays in the store. One piece at a time is left, always of the food there is most of (cheese and fish before bread), so what is taken looks like the sliders. */
function eat(game, t, offer, wanted, now) {
  const m = mood(game, t, offer, now), heat = warmth(game, t, m.need, now, exact), same = m.built - m.damage + m.remote.n, value = (goods) => { const x = meal(m.need, goods, exact); return [Math.min(x.fed, m.need), exact(limit(same + x.food + luxury(t, m.need, goods, exact).sum + heat(goods).n))]; };
  const all = value(offer), goods = { ...offer }, order = wants(t).reverse();
  for (let left = true; left;) {
    left = false; for (const r of order.filter((x) => goods[x] > 0).sort((a, b) => goods[b] - goods[a])) { const [fed, happy] = value({ ...goods, [r]: goods[r] - GIFT_STEP }); if (fed === all[0] && happy === all[1]) { goods[r] -= GIFT_STEP; left = true; break; } }
  }
  for (const r of order) if (!goods[r]) delete goods[r];
  return { goods, missing: wants(t).filter((r) => { if (!((offer[r] ?? 0) < wanted[r])) return false; const [fed, happy] = value({ ...offer, [r]: wanted[r] }); return fed > all[0] || happy > all[1]; }) };
}
/** What the towns of player p get next: [{ town, wanted: the most they should get, offer: how much of that there is, goods: what they take, see eat, missing: foods they lack, short: is there any, island: of the store }]. Older towns come first, and what they leave is there for the others. Nothing is taken yet.
 *  extra: goods that are still added to a store. tries: { town: other gift } to look ahead. now: they get it right now, not at the start of the next turn. */
export function giftPlan(game, p, extra = {}, tries = {}, now = false) {
  const left = {}; return game.settlementsOf(p).map((t) => {
    const at = game.store(t.island), st = (left[at] ??= Object.fromEntries(RESOURCES.map((r) => [r, game.stock(p, t.island)[r] + (extra[at]?.[r] ?? 0)]))), wanted = { ...(tries[t.id] ?? t.gift) }, offer = {}; wanted.firewood = freezing(game, p, now) ? Math.min(wanted.firewood ?? 0, burnsPieces(game, t)) : 0; // (nobody asks for more than they burn)
    for (const r of wants(t)) { const n = Math.max(0, Math.min(wanted[r] ?? 0, st[r])); if (n) offer[r] = n; }
    const { goods, missing } = eat(game, t, offer, wanted, now); for (const r in goods) st[r] -= goods[r]; return { town: t.id, wanted: { ...wanted }, offer, goods, missing, short: missing.length > 0, island: at };
  });
}
/** The buildings of a town that add something, one row for every kind: { building, count, damaged: how many have no effect for now, n }. */
export const builtRows = (game, t, what) => Object.keys(BUILDINGS).filter((k) => BUILDINGS[k][what]).map((k) => { const all = t.buildings.filter((b) => b.kind === k && b.stage >= BUILD_TURNS), n = all.reduce((sum, b) => sum + (b.damaged ? 0 : BUILDINGS[k][what] * (b.level ?? 1)), 0); return { kind: 'building', building: k, count: all.length, damaged: all.filter((b) => b.damaged).length, n: tenth(n) }; }).filter((x) => x.count);
/** 'offense' or 'defense' of a town: { rows: what gives it points, then what happiness makes of them, sum }. */
export function side(game, t, what) {
  const rows = [what === 'offense' ? { kind: 'crystals', n: t.crystals } : { kind: 'base', n: DEFENSE_BASE }, ...builtRows(game, t, what)], points = rows.reduce((k, x) => k + x.n, 0), sum = tenth(Math.max(0, points * (1 + swing(t) / 100)));
  return { rows: [...rows, { kind: 'happiness', n: tenth(sum - points), percent: swing(t) }], sum };
}
/** How much more or less the happiness of a town makes of its offense and defense, in percent. */
export const swing = (t) => Math.max(-100, Math.round(LOYAL_SWING * t.happy));
const tenth = (n) => Math.round(10 * n) / 10 || 0;
/** How a town feels that gets these goods: { need: workers to feed, fed: how many the food is enough for, bread: is there enough of it, food: happiness from it, joys: rows of buildings, built: their sum, damage, luxury, warmth and remote: see above, sum, happy: the same between HAPPY_LEAST and HAPPY_MOST }. */
export function mood(game, t, goods, now = false) {
  const need = game.residents(t), { bread, fed, food } = meal(need, goods);
  const joys = ['happiness', 'treat'].flatMap((what) => builtRows(game, t, what)), built = tenth(joys.reduce((k, x) => k + x.n, 0)), damage = damages(game, t) ? 1 : 0, lux = luxury(t, need, goods), heat = warmth(game, t, need, now)(goods), far = remote(game, t), sum = tenth(food + built - damage + lux.sum + heat.n + far.n);
  return { need, fed, bread, food, joys, built, damage, luxury: lux, warmth: heat, remote: far, sum, happy: within(sum) };
}
const limit = (n) => Math.max(HAPPY_LEAST, Math.min(HAPPY_MOST, n)), within = (n) => tenth(limit(n));
/** Everything that makes up the happiness of a town, one row each. Their sum is m.sum. m: its mood */
export const moodRows = (game, t, m) => [{ kind: 'food', n: m.food, need: m.need, fed: m.fed, bread: m.bread }, ...m.luxury.rows.map((x) => ({ kind: 'luxury', ...x })), ...(m.warmth.want ? [{ kind: 'warmth', ...m.warmth }] : []), ...m.joys, ...(m.remote.n ? [{ kind: 'remote', ...m.remote }] : []), ...(m.damage ? [{ kind: 'damage', n: -m.damage, buildings: damages(game, t) }] : [])];
/** Works out how all towns feel now. Happy workers bring more, and that can feed more people, so it looks again until nothing changes (mostly once or twice). */
export function feel(game) {
  if (game.s.phase !== 'main') return;
  game.s.players.forEach((_, p) => { const mine = game.settlementsOf(p); for (const at of new Set(mine.map((t) => game.store(t.island)))) for (let k = 0, moved = true; k < 40 && moved; k++) { moved = false; for (const x of game.storeBudget(p, at).plan) if (x.island === at) { const t = game.settlement(x.town), { happy } = mood(game, t, x.goods); if (happy !== t.happy) { t.happy = happy; moved = true; } } } });
}
/** Hand out the food of player p. Adds `mood` to every town of the plan. */
export function serve(game, p) {
  const plan = giftPlan(game, p, {}, {}, true); for (const m of plan) { const t = game.settlement(m.town), st = game.stock(p, t.island); for (const [r, n] of Object.entries(m.goods)) st[r] -= n; m.mood = mood(game, t, m.goods, true); }
  return plan;
}
/** Is this town so unhappy that people leave it, and nobody wants to move there? */
export const gloomy = (t) => t.happy <= LEAVE_AT;
/** Workers of player p who have had enough. plan: what their towns just got, see serve. Returns [{ id, player, town, cell: where they were, job: the good they made, or null }]. */
export function leave(game, p, plan) {
  const { s } = game, out = [];
  for (const m of plan) {
    const t = game.settlement(m.town); if (m.mood.happy > LEAVE_AT) { delete t.sad; continue; } t.sad = (t.sad ?? 0) + 1; if (t.sad < LEAVE_AFTER) continue; delete t.sad;
    const all = s.workers.filter((w) => w.home === t.id); if (all.length < 2) continue; const w = all[Math.floor(game.rand() * all.length)], job = game.jobOf(w)?.good ?? (w.working ? game.goodOf(w) : null);
    s.workers = s.workers.filter((x) => x !== w); out.push({ id: w.id, player: p, town: t.id, cell: w.cell, job });
  }
  return out;
}

/** Once per round: towns with enough offense push the border. Returns the cells that changed hands. */
export function pushBorders(game) {
  const { map, owner, s } = game, { grid, terrain } = map, was = owner.slice(), taken = [], nb = [], near = new Map(), pushed = (s.pushed ??= {});
  if (s.players.length < 2) return taken;
  const town = (c, p) => { const k = c * 8 + p; if (!near.has(k)) near.set(k, townAt(game, c, p)); return near.get(k); }, sideOf = (c, p, what) => { const t = town(c, p); return t ? game[what](t) : 0; }, lead = (c, p, q) => sideOf(c, p, 'offense') - sideOf(c, q, 'defense'); // how much p has over q
  let fixed = null; const firm = () => { // land that is in use
    if (fixed) return fixed; fixed = new Set([...s.roads.flatMap((r) => r.cells), ...s.workers.flatMap((w) => (w.working && w.field) || [])]);
    for (const c of [...game.houseSpots(), ...game.refineryCells(), ...s.settlements.flatMap((t) => tileCells(map, t.cell, CORE))]) for (const i of grid.within(c, grid.cell * 1.5)) fixed.add(i); return fixed; };
  for (let c = 0; c < was.length; c++) {
    const q = was[c]; if (q >= s.players.length || terrain[c] === WATER) continue; let best = null, top = 0;
    for (const p of [pushed[c] ?? NOBODY, ...grid.neighbours(c, nb).map((n) => (terrain[n] === WATER ? NOBODY : was[n]))]) { if (p === q || p >= s.players.length) continue; const k = lead(c, p, q); if (k > top && k > lead(c, q, p)) { top = k; best = p; } }
    if (best == null || firm().has(c)) continue;
    if (!grid.within(c, grid.cell * (PUSH + 0.1)).some((i) => terrain[i] !== WATER && (pushed[i] ?? was[i]) === best)) continue; // far enough past the old border
    taken.push([c, best]);
  }
  for (const [c, p] of taken) { const old = pushed[c] ?? owner[c]; if (old === p) delete pushed[c]; else pushed[c] = old; owner[c] = p; }
  if (taken.length) { for (const w of s.workers) if (w.field) w.field = w.field.filter((c) => owner[c] === w.player); game.changed(); }
  return taken.map(([c]) => c);
}

// ---------- turning towns ----------
/** The town of a rival at whose gate a rider stands, or null. */
export const gate = (game, r) => (r.target != null ? null : game.s.settlements.find((t) => t.cell === r.cell && t.player !== r.player) ?? null);
/** Riders of rivals at the gate of a town. */
export const threats = (game, t) => game.s.riders.filter((r) => gate(game, r) === t);
/** What player p needs to turn a town: { riders, power: offense they bring, against, crystals: to add, blocker }. blocker: null, 'last', 'riders', 'early' (the owner has to have a turn first), 'crystals', 'turn'. */
export function turnPlan(game, id, p = game.s.current) {
  const t = game.settlement(id), n = game.s.players.length, there = threats(game, t).filter((r) => r.player === p), riders = there.filter((r) => game.tick - r.warned >= n), against = game.resistance(t);
  const power = [...new Set((riders.length ? riders : there).map((r) => r.home))].map((h) => game.settlement(h)).filter((h) => h?.player === p).reduce((k, h) => tenth(k + game.strike(h)), 0), crystals = CRYSTAL * Math.max(0, Math.floor(tenth(against - power)) + 1); // (whole points)
  const blocker = !game.active || game.s.current !== p || t.player === p ? 'turn' : game.settlementsOf(t.player).length < 2 ? 'last' : !there.length ? 'riders' : !riders.length ? 'early' : game.crystals(p) < crystals ? 'crystals' : null;
  return { riders: (riders.length ? riders : there).map((r) => r.id), power, against, crystals, blocker };
}
/** Workers who lose their workplace walk home. */
export function sendHome(game, w) { const home = game.settlement(w.home); w.cell = game.base(w); Object.assign(w, { crew: null, target: w.cell === home.cell ? null : home.cell, working: false, build: false, stage: 0, slot: null, town: null, damaged: false, trade: null, ground: null, paused: false, field: null, area: null, rest: 0, boat: Math.min(0, w.boat ?? 0), bell: false }); }
/** The town changes sides, with its people, its buildings and the land around it. */
export function turnTown(game, id) {
  const { map, owner, s } = game, { grid, terrain } = map, plan = turnPlan(game, id); if (plan.blocker) return null;
  game.remember(); const t = game.settlement(id), p = s.current, q = t.player, others = game.settlementsOf(q).filter((x) => x !== t), nb = [];
  game.payCrystals(p, plan.crystals);
  // the land that is closer to this town than to the other towns of its old owner
  const land = new Set([t.cell]); for (const c of land) for (const i of grid.neighbours(c, nb)) if (!land.has(i) && owner[i] === q && terrain[i] !== WATER && !others.some((x) => grid.distance(x.cell, i) < grid.distance(t.cell, i))) land.add(i);
  const ports = s.harbors.filter((h) => h.player === q), lost = ports.filter((h) => land.has(h.cell)), sea = [];
  for (const h of lost) if (!game.lakeHarbor(h)) for (const i of grid.within(game.quayOf(h.id), WATERS)) if (terrain[i] === WATER && owner[i] === q && nearest(game, i, ports.filter((x) => !game.lakeHarbor(x)).map((x) => ({ h: x, cell: game.quayOf(x.id) }))).h === h) sea.push(i);
  const shared = others.some((x) => game.store(x.island) === game.store(t.island)), goods = game.stock(q, t.island);
  for (const c of [...land, ...sea]) { owner[c] = p; if (s.pushed) delete s.pushed[c]; game.maps[p][c] = 1; }
  (s.turned ??= []).push({ town: id, from: q }); t.player = p; if (s.capitals[q] === id) s.capitals[q] = capital(game, q).id; t.crystals = plan.crystals / CRYSTAL; t.happy = HAPPY_START; delete t.dawn; delete t.sad;
  for (const h of lost) h.player = p;
  for (const h of s.lighthouses) if (h.player === q && land.has(h.cell)) h.player = p;
  // people: who lives here changes sides; who loses their workplace walks home
  for (const w of s.workers) {
    if (w.home !== id && w.player !== q) continue; const mine = w.home === id, job = w.crew ? game.townOf(w.crew.post)?.id === id : w.slot != null ? (w.town ?? w.home) === id : w.working || w.build ? land.has(w.target ?? w.cell) : null; if (mine) w.player = p;
    if (job != null && job !== mine) sendHome(game, w); else if (mine && job == null && w.town != null) w.town = null;
    if (w.field) w.field = w.field.filter((c) => owner[c] === w.player);
  }
  // roads are cut at the new border
  s.roads = s.roads.flatMap((r) => {
    if (r.player !== q || !r.cells.some((c) => land.has(c))) return [r]; const parts = []; let run = null;
    for (const c of r.cells) { const who = land.has(c) ? p : q; if (run?.player === who) run.cells.push(c); else parts.push(run = { ...r, id: parts.length ? s.nextId++ : r.id, player: who, cells: [c] }); }
    return parts.filter((x) => x.cells.length > 1);
  });
  if (!shared) for (const r of RESOURCES) { const room = game.free(p, t.island), n = goods[r] <= room ? goods[r] : Math.floor(room); game.stock(p, t.island)[r] += n; goods[r] = 0; } // nobody of the old kingdom is left to use the goods here
  for (const r of s.riders) { if (r.player === q && r.home === id) r.home = others[0].id; if (r.player === q && r.target == null && r.cell === t.cell) r.warned = game.tick; }
  reroute(game, land, p); look(map, game.maps[p], t.cell); for (const h of lost) look(map, game.maps[p], h.cell);
  game.changed(); game.updateLongest(); game.checkWinner(); return { town: t, from: q, crystals: plan.crystals };
}
