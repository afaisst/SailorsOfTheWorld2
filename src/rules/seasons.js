// The seasons: a year of 4 x 6 rounds, its temperature, and what both do to food, weather and water. All numbers are here. No drawing.
//
// Every season lasts SEASON_ROUNDS rounds, for all players at once; a new game starts in spring. The temperature follows a smooth curve over the year, a little different every round.
// GOODS says how much of the usual yield a season brings on average, WEATHER_MORE how much more often each kind of bad weather comes; both move a little with the temperature.
// In winter the water freezes from the shore outward (ICE_REACH), at most to where the deep sea begins, and so do rivers and lakes; the deep sea stays open. Whoever travels over land can cross the ice, ships can't move in it.
// Snow lies from a certain height on (SNOW_FROM), the same on every map, and no corn grows under it: in winter that is much of the land, in late fall and early spring only high fields. So low, flat maps have less snow than those with plateaus and mountains.
import { WATER, FIELD } from '../map/mapData.js';
import { DEEP_SEA } from './constants.js';
import { buildRelief, cellHeights } from '../map/relief.js';

export const SEASONS = ['spring', 'summer', 'fall', 'winter'], SEASON_ROUNDS = 6, YEAR = SEASONS.length * SEASON_ROUNDS, WINTER = 3;
export const WARMEST = 8.5, MEAN_TEMP = 9, SWING_TEMP = 14, WHIMS = 1.5; // the round of the year in the middle of summer, degrees Celsius over the year, how far they go up and down, and how much a single round can differ
export const HEAT = 19.2, HEAT_ROUNDS = 3; // the heat of summer on top of that, and how many rounds before and after the middle of summer it takes to fade: every summer reaches 40 degrees
export const COLDEST = 20.5, FROST = 9, FROST_ROUNDS = 2.5; // the same for the frost in the middle of winter: every winter falls to -12 degrees or less
/** Share of the usual yield, by raw good (ore = mines, grain = fields, wool = pastures). Whatever isn't listed brings as much as always. */
export const GOODS = { spring: {}, summer: { grain: 0.7, wool: 0.8 }, fall: {}, winter: { ore: 0.3, grain: 0.2, wool: 0.2, fish: 0.5 } };
export const GOODS_DEGREE = { summer: -0.04, winter: 0.02 }; // what a degree more than usual for the season adds to that
export const HOT = 35, HOT_GOODS = { grain: -0.06, wool: -0.04 }, LEAST_HOT = 0.2; // from this temperature on heat does harm: what every degree above it adds to the share of a good, and what is left at the least
export const COLD = -8, COLD_GOODS = { grain: -0.03, wool: -0.02 }, LEAST_COLD = 0.05; // the same for frost, for every degree below it
/** How much more often than usual bad weather comes. */
export const WEATHER_MORE = {
  spring: { storm: 0.5, gale: 0.5, flood: 2 },
  summer: { storm: 0.25, fire: 1.5, rain: 0.5, flood: 0.5, gale: 0.5, drought: 1.5 },
  fall: { fire: 0.5, rain: 2, gale: 2, flood: 2 },
  winter: { storm: 2, fire: 0, disease: 0, flood: 0, gale: 0, rain: 0 }, // (no waves near the shore, because it is frozen)
};
export const WEATHER_DEGREE = { storm: -0.08, fire: 0.08, drought: 0.08 }; // what a degree more than usual for the season adds to that
export const HOT_WEATHER = { fire: 0.1, drought: 0.1 }; // and how much more often than otherwise in summer it comes for every degree above HOT
export const TORNADOS_MORE = { fall: 1.6 };
/** From this height on snow lies, for every round of the year (map units; the Height lens draws a line every 0.05). */
export const SNOW_FROM = [0.22, 0.36, 0.47, 0.56, 0.63, 0.7,  0.8, 0.9, 0.96, 0.98, 0.96, 0.92,  0.88, 0.84, 0.8, 0.72, 0.57, 0.43,  0.26, 0.18, 0.12, 0.12, 0.12, 0.13];
/** How far out the ice reaches in every round of winter: 1 = all water that isn't deep. In spring it is gone. */
export const ICE_REACH = [0.34, 0.67, 1, 1, 1, 0.5];
export const ICE_STEEP = 20; // a cliff between the land and the ice is so many times slower to climb
export const FREEZE_WARNING = 2; // so many rounds before the water freezes everybody is warned

const fair = (n) => { let h = Math.imul((n | 0) ^ (n >>> 7), 2654435761); h = Math.imul(h ^ (h >>> 15), 1597334677); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
const curve = (day) => MEAN_TEMP + SWING_TEMP * Math.cos((day - WARMEST) / YEAR * Math.PI * 2);
const heat = (day) => HEAT * Math.exp(-(((day - WARMEST) / HEAT_ROUNDS) ** 2)) - FROST * Math.exp(-(((day - COLDEST) / FROST_ROUNDS) ** 2)); // food and weather follow the smooth curve without it, except for what every degree above HOT or below COLD does
const USUAL = SEASONS.map((_, k) => Array.from({ length: SEASON_ROUNDS }, (_, i) => curve(k * SEASON_ROUNDS + i)).reduce((a, b) => a + b) / SEASON_ROUNDS);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

/** The round of the year, 0 (first of spring) to YEAR - 1. */
export const dayOf = (s) => (((s.round - 1 + (s.yearShift ?? 0)) % YEAR) + YEAR) % YEAR;
/** What the calendar says: { day, season: 0 … 3, name, left: rounds of this season that are still to come after this one, year: how much of it is over (0 … 1), temp: whole degrees, warmer: than usual for this season, without the extra heat of summer and frost of winter } */
export function calendar(game) {
  const { s } = game, day = dayOf(s), season = Math.floor(day / SEASON_ROUNDS), whim = (fair(s.round * 31 + (game.map.seed ?? 0) * 977) * 2 - 1) * WHIMS, t = curve(day) + whim, mild = Math.round(season === WINTER ? Math.min(-1, t) : Math.max(1, t)), real = t + heat(day), temp = Math.round(season === WINTER ? Math.min(-1, real) : Math.max(1, real));
  return { day, season, name: SEASONS[season], left: SEASON_ROUNDS - 1 - (day % SEASON_ROUNDS), year: day / YEAR, temp, warmer: mild - USUAL[season] };
}
const above = (c) => Math.max(0, c.temp - HOT), below = (c) => Math.max(0, COLD - c.temp); // degrees
/** Share of its usual yield that a raw good brings now, in steps of 5%. */
export function yieldShare(game, good) {
  const c = calendar(game), n = GOODS[c.name][good]; if (n === undefined) return 1; if (!n) return 0;
  const mild = clamp(n + (GOODS_DEGREE[c.name] ?? 0) * c.warmer, 0.05, 1), harm = (HOT_GOODS[good] ?? 0) * above(c) + (COLD_GOODS[good] ?? 0) * below(c), least = below(c) ? LEAST_COLD : LEAST_HOT;
  return Math.round((harm ? Math.max(Math.min(mild, least), mild + harm) : mild) * 20) / 20;
}
/** How much more often than usual this kind of bad weather comes now. */
export function weatherShare(game, kind) { const c = calendar(game), n = WEATHER_MORE[c.name][kind] ?? (kind === 'drought' ? 0 : 1); return n * clamp(1 + (WEATHER_DEGREE[kind] ?? 0) * c.warmer, 0.5, 1.5) * (1 + (HOT_WEATHER[kind] ?? 0) * above(c)); }
/** The most that weatherShare can be now, for any kind of land (rain and drought both strike fields). */
export const mostWeather = (game) => { const c = calendar(game), m = WEATHER_MORE[c.name]; return Math.max(1, ...Object.values(m), (m.rain ?? 1) + (m.drought ?? 0)) * 1.5 * (1 + Math.max(...Object.values(HOT_WEATHER)) * above(c)); };
export const tornadoShare = (game) => TORNADOS_MORE[calendar(game).name] ?? 1;

/** Snow lies in this round of the year where the land is at least this high; without a round: what it is in the middle of winter. */
export function snowLine(map, day = -1) { map.high ??= cellHeights(map, buildRelief(map)); return SNOW_FROM[day] ?? Math.min(...SNOW_FROM); }

export const iceReach = (day) => ICE_REACH[day - WINTER * SEASON_ROUNDS] ?? 0;
const frozen = new WeakMap(); // map → reach → what iceMap says
/** The map as it is in winter: the water near land is ice (reach: see ICE_REACH; left out: that of this round, all of it outside of winter), so it counts as land (ice[i] = 1), and islands that ice joins count as one. Ice around rocks can't be crossed. */
export function iceMap(game, reach = iceReach(dayOf(game.s)) || 1) {
  const { map } = game; if (!frozen.has(map)) frozen.set(map, new Map()); const known = frozen.get(map); if (known.has(reach)) return known.get(reach);
  const { grid } = map, n = grid.count, ice = new Uint8Array(n), terrain = map.terrain.slice(), island = Int32Array.from(map.island), done = new Uint8Array(n), nb = [];
  for (let i = 0; i < n; i++) if (map.terrain[i] === WATER && !game.isDeep(i) && (reach >= 1 || game.offLand(i) < reach * DEEP_SEA)) { ice[i] = 1; if (!map.rock?.[i]) terrain[i] = FIELD; }
  for (let i = 0; i < n; i++) if (terrain[i] !== WATER && !done[i]) { // every piece of land with the ice around it gets one number: that of the first land in it
    const all = [i]; done[i] = 1; for (const c of all) for (const j of grid.touching(c, nb)) if (terrain[j] !== WATER && !done[j]) { done[j] = 1; all.push(j); }
    const id = map.island[all.find((c) => map.terrain[c] !== WATER)] ?? -1; for (const c of all) island[c] = id;
  }
  const out = { ...map, terrain, island, ice, river: null }; known.set(reach, out); return out;
}

/** The nearest cell of land to a cell, or the cell itself. */
export function ashore(map, cell) {
  if (map.terrain[cell] !== WATER) return cell; const { grid } = map; let best = cell, far = Infinity;
  for (const r of [0.5, 1.5, 4]) { for (const i of grid.within(cell, r)) if (map.terrain[i] !== WATER) { const d = grid.distance(i, cell); if (d < far) { far = d; best = i; } } if (far < Infinity) return best; }
  for (let i = 0; i < grid.count; i++) if (map.terrain[i] !== WATER) { const d = grid.distance(i, cell); if (d < far) { far = d; best = i; } } return best;
}

/**
 * What a new round does to seasons and ice. Call it right after the round (or yearShift) has changed; was: the round of the year before it (dayOf).
 * Water freezes: ships there that don't lie at an own harbor or town are stuck, and so are fishing boats. Boats that are still beyond the ice stay out and fish (w.out), because their jetty is frozen, until it gets to them.
 * It thaws: whatever is still stuck there sinks, and everybody who stood on that ice gets to the nearest shore.
 * Returns null if nothing happened, or { from, to: seasons, the same if only the ice changed, stuck: [{ id, player, cell, boat }], sunk: as in endTurn, ashore: [{ id, player, from, cell }], gone: merchants who turned around on their way (those in port stay, see icebound in game.js) }.
 */
export function turnSeason(game, was) {
  const { s, map } = game, day = dayOf(s), from = Math.floor(was / SEASON_ROUNDS), to = Math.floor(day / SEASON_ROUNDS), r0 = iceReach(was), r1 = iceReach(day); if (to === from && r0 === r1) return null;
  const out = { from, to, stuck: [], sunk: [], ashore: [], gone: [] }, old = r0 ? iceMap(game, r0).ice : null, ice = r1 ? iceMap(game, r1).ice : null, melted = (c) => !!old?.[c] && !ice?.[c];
  if (to !== from && to === WINTER) {
    for (const w of s.workers) if (w.trade === 'fish') { if (w.working && !w.boat && !w.damaged && !w.bell && !w.paused && !game.lake(w.ground)) w.out = w.cell; w.bell = false; } // (a boat that is home is safe, and its fisher walks onto the ice)
    for (const w of s.weather) if (w.kind === 'flood') s.lush.push(game.richSoil(w.cell)); s.weather = s.weather.filter((w) => w.kind === 'storm' || w.kind === 'quake'); s.brew = [];
    out.gone = s.merchants.filter((m) => !m.stay); s.merchants = s.merchants.filter((m) => m.stay);
  } else if (to !== from && from !== WINTER && to !== 1) s.weather = s.weather.filter((w) => w.kind !== 'drought');
  if (old) {
    for (const x of s.ships) if (x.stuck && !ice?.[x.cell]) { if (game.dock(x.id)) delete x.stuck; else out.sunk.push({ id: x.id, player: x.player, cell: x.cell, cargo: { ...x.cargo }, by: 'ice' }); }
    s.ships = s.ships.filter((x) => !(x.stuck && !ice?.[x.cell]));
    for (const w of s.workers) if (w.iced != null && !ice?.[w.iced]) { out.sunk.push({ id: w.id, player: w.player, cell: w.iced, cargo: {}, boat: true, by: 'ice' }); w.boat = -1; delete w.iced; }
    for (const x of [...s.workers, ...s.riders]) {
      if (melted(x.cell) && map.terrain[x.cell] === WATER) { const cell = x.cell; x.cell = ashore(map, cell); out.ashore.push({ id: x.id, player: x.player, from: cell, cell: x.cell }); }
      if (x.target != null && melted(x.target) && game.maps[x.player][x.target]) x.target = null;
    }
  }
  if (ice) {
    for (const x of s.ships) if (!x.stuck && ice[x.cell] && !game.dock(x.id)) { x.stuck = true; out.stuck.push({ id: x.id, player: x.player, cell: x.cell }); }
    for (const w of s.workers) if (w.out != null) { if (w.out !== w.cell || w.boat) delete w.out; else if (ice[w.ground]) { w.iced = w.ground; delete w.out; out.stuck.push({ id: w.id, player: w.player, cell: w.ground, boat: true }); } }
    s.pirates = s.pirates.filter((q) => !ice[q.cell]);
  } else for (const w of s.workers) delete w.out;
  return to !== from || out.stuck.length || out.sunk.length || out.ashore.length ? out : null;
}

/** Games saved when all the ice was there from the first round of winter on: what is stuck where the water is open now comes free, and nobody stands on it. */
export function fitIce(game) {
  if (!game.winter) return; const { s, map } = game;
  for (const x of s.ships) if (x.stuck && !game.frozen(x.cell)) delete x.stuck;
  for (const w of s.workers) if (w.iced != null && !game.frozen(w.iced)) { delete w.iced; if (w.working && !w.boat) w.out = w.cell; }
  if (!s.apart) for (const x of [...s.workers, ...s.riders]) if (map.terrain[x.cell] === WATER && !game.frozen(x.cell)) x.cell = ashore(map, x.cell); // (between islands that lie apart people go by boat)
}
