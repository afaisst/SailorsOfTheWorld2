// Game state & rules of version 2. No drawing: the screen reads the state and calls the actions.
//
// SETUP  each player places 1 town (START_TOWNS) with START_WORKERS workers, then 2 short roads, all free. (Older games had two towns, in snake order.)
//        The last starting town brings 1 good for every land type inside its border.
// TURN   starts by itself: borders grow, bad weather may strike, workers bring in goods. Then build, trade and
//        manage workers in any order. End turn. First to `winPoints` wins.
// LAND   see borders.js.
// WORKERS are figures on the map. Each belongs to a hometown or city (see ROOM). Sent to a spot inside your borders,
//        they travel there at the start of your next turns, take BUILD_TURNS to build their workshop, and then bring in goods every turn:
//        1, or 2 on fertile land (farms and pastures: see FIELDS). The land decides the trade. Sent elsewhere, they leave the workshop and travel again.
// HOMES  Every worker lives in a home of their town: HOME_SIZE squares built onto it, where the player wants, one worker per story (HOME_STORIES). They take none of the SLOTS, and stand at once.
//        Paying for a home (HOME_COST) brings the worker. A home whose worker is lost stands empty until the next one moves in for free. Workers need food, see loyalty.js,
//        and bring more or less depending on the happiness of their town; what is short of a whole piece is kept for the next turn.
// WORKSHOPS can only be built where one of your roads passes by (all your roads start at your settlements). They need gentle ground;
//        mines stand at the foot of the mountains.
// FIELDS Farmers and cowherds work on up to FIELD_MAX squares beside their house. A new farm takes FIELD_START squares by itself; the player can outline others.
//        Only squares of the right land bring goods, and nothing else can stand on any of them.
// REFINERIES are built onto a town, which grows that way (SLOTS). They take BUILD_TURNS to build and need a worker of that town inside. At the start of the owner's turn,
//        after the workshops, each turns up to REFINE_RATE raw goods of the island's stock into refined ones. They can be paused to save raw goods.
// ROADS  are paid in packs of ROAD_PACK squares. There is no limit but the goods. Unused squares of a pack are a voucher for the next road, anywhere. The free starting roads give none.
//        Whoever starts a turn with no wood at all and no woodcutter has their voucher filled up to one pack.
// RIDERS ride to any place on land, also into the fog, and explore on their way. They go to the house of a rival's worker. Once there, on your next turn, you can pay crystals (the defense of the worker's town + 1)
//        and the worker leaves for your land. The owner has one turn to react.
//
// HARBORS stand on the shore of your own land, at the end of one of your roads, and take BUILD_TURNS to build. Then they claim the sea around them (WATERS), first come, first served.
//        Everybody may sail there, but only the owner may fish.
// FISHING A fishing house is a workshop on the shore. Its boat works a ground of its own in your waters and brings fish every turn, more from rich ones. A fish market makes food of it.
// SHIPS  are built at harbors. Like riders, they set off at once and go as far as they can in one turn; the rest of a longer way is stored and goes on at the start of your next turns, until it is cancelled (halt). They explore the fog and carry goods between islands,
//        where every player has a separate stock. Your first town on an island is founded beside your ship, paid from its cargo; the rest is unloaded.
//        On newer maps (`apart`), islands without deep sea between them share their goods (store), and workers and riders cross the shallow water between them by themselves.
// TOWNS  after the setup stand on your own land and on one of your roads, except the first one on a new island.
// WINNING takes the points and a settlement on a new island (NEW_ISLANDS). Newer maps (`apart`) only count islands behind the deep sea, see newLand; on a continent the points are enough.
//        The other way is to hold TOWNS_SHARE of all towns that others founded, see conquest. The game stops when somebody wins, and the players can decide to play on (playOn).
// LOYALTY (offense and defense) and happiness of towns, their food, riders who turn a town, and borders that move: loyalty.js
//
// RIVERS nothing but roads stands on river squares (map.river), and nothing is brought in there. Roads need a bridge, which costs extra. Workers wade through slowly.
//        A flood shuts the land right beside the river for a while; afterwards its fields and pastures bring LUSH times as much.
// WEATHER may strike land or waters that somebody owns, with a chance per turn (WEATHER_LEVELS). Nothing is brought in there while it lasts (WEATHER_ROUNDS). Besides:
//        a fire starts small and moves on through the trees, FIRE_SPEED squares per round, for a few rounds. Water and forest that was cut or burnt stop it. Behind it, the forest grows back square by square, the last after REGROW rounds;
//        it never takes stored goods (Andreas); a blizzard may take a miner; high waves (kind 'gale') roll from the deep sea onto a beach: ships in them lose half their cargo and WAVE_DAMAGE health per round, and nothing is brought in from the flooded beach.
// DAMAGE quakes, rain, fire, floods and high waves damage the workshops they hit, high waves also harbors and lighthouses (`damaged`). Those bring nothing until they are repaired.
//        Tornados take a ship's whole cargo and TORNADO_DAMAGE health. A ship without health sinks. It is repaired at an own harbor.
// TORNADOS roam the open sea and move once per round. Everybody sees where they go next (`next`). A ship on their way sinks with its cargo, unless it lies at an own harbor or town.
//
// MERCHANTS are foreign ships that head for a finished harbor, likelier for one that had no visit for long. They give one good for either of two others: something the owner is short of
//        for something they have. They move once per round, stay MERCHANT_STAY rounds and trade up to MERCHANT_DEALS times, only with the owner of the harbor. Tornados can sink them on the way.
//
// Not here yet: robbing ships, trade routes between players.
//
// LIGHT FOG lies over the main island once everybody has placed their first town: the land shows, but not what others have there. All about it: sight.js.
//        Whatever a player can't build because of something hidden is called 'hidden'. A road is planned by what its player knows, and ends in front of whatever turns out to be in its way.
//
// Actions return a truthy result, or null / false if they are not allowed. Each action can be undone until the turn ends, or until a rider or ship explores something new or lifts the light fog, or something of a rival's comes to light.
import { woodDensity } from '../map/forest.js';
import { TERRAIN, WATER } from '../map/mapData.js';
import { distanceTo } from '../map/fields.js';
import { roadAllowed, siteAllowed, mineAllowed, routeLength } from '../map/path.js';
import { quayAt, lighthouseAt, waterOf } from '../map/shore.js';
import { CORE, REFINERY_TILES, tileCells, extensionSpots } from '../map/townPlan.js';
import { NOBODY, BORDER, reachFor, createOwner, claimLand, claimSea, findRegions } from './borders.js';
import { findWay, travel, findRide, rideOn, rideReach, sailReach, DETOUR } from './travel.js';
import { riverDistance } from '../map/rivers.js';
import { watersAround, firstSight, look, findPassage, sail, sailable, surf, inLake } from './sea.js';
import { planRoad, joinRoad, longestRoad } from './roads.js';
import { sightOf, seesThing, scout } from './sight.js';
import { demolishAt, demolish } from './demolish.js';
import { fight, crewOf, atPost, setPost, postBlocker, setSpot, spotBlocker, spotPlan, circleOf, fights, squaresAt, threatened } from './firefighting.js';
import { ways, route, due, loadsOf, rolled, arriving, reroute, pavePlan, pave } from './loads.js';
import { suggestName, setName, setKingdom, cleanName } from './names.js';
import { storeBudget, townBudget } from './budget.js';
import { calendar, yieldShare, weatherShare, mostWeather, tornadoShare, iceMap, iceReach, snowLine, turnSeason, fitIce, SEASONS, SEASON_ROUNDS, YEAR, WINTER, dayOf } from './seasons.js';
import { capital, gate, threats, turnPlan, turnTown, serve, giftPlan, mood, damages, pushBorders, wants, feel, side, leave, sendHome, gloomy, burns, inSnow, freezing, winterWood } from './loyalty.js';
import { BUILDINGS, LEVELS, BREAKERS, MARKET, half,
  ROAD_REACH, BUILD_TURNS,
  RESOURCES, REFINED, RAW_OF, SLOTS, WOOD, WOOD_CIRCLE, WOOD_SQUARES, WOOD_RATE, WOOD_REACH, WOOD_FAR, HOLD, SILO_ROOM, SILO_FIRST, SILO_LEVELS, SILO_START, SILO_NEW, SILOS, SHIP_SIGHT, ATTACK, LOYAL_FIGHT, LOYAL_MOST, ODDS, FIGHT_DAMAGE, PIRATES, PIRATE_ROUND, PIRATE_CHANCE, PIRATE_SAIL, PIRATE_SIGHT, PIRATE_DAMAGE, PIRATE_LOOT, PIRATE_AWAY, PIRATE_CHEST, DEEP_SEA, DEEP_DAMAGE, LIGHT, LIGHT_SIGHT, WALK_SIGHT, LIGHT_PATH, WRECKERS, REPAIR, BOAT, HEALTH, WAVE_DAMAGE, TORNADO_DAMAGE, REGROW_FIRST, YOUNG, FIRE_SPEED, FIRE_START, siloCost, REFINE_RATE, START_TOWNS, START_WORKERS, START_GOODS, TERRAIN_RESOURCE, COSTS, ROAD_PACK, ROAD_PIECE, SETUP_ROADS, TOWN_DISTANCE, TOWN_SIZE, CLEARING, ROOM, HOUSE_DISTANCE, RIDER_PACE, SAIL,
  UNIT, CRYSTAL, MERCHANT_GIVES, PAVE_STONE, YIELD, FERTILE_YIELD, FIELD_GOODS, FIELD_MAX, FIELD_START, FIELD_REACH, FIELD_SHARE, HOME_SIZE, HOME_STORIES, HOME_COST, EFFICIENCY, EFFICIENCY_SAD, EFFICIENCY_LEAST, EFFICIENCY_MOST, giftMost, LOYALTY_CRYSTALS, FEEDS, GIFT_MOST, GIFT_STEP, HAPPY_START, TOWNS_SHARE, BASICS, BASICS_ROOM, WEATHER, WEATHER_LEVELS, weatherScale, WEATHER_RADIUS, RAIN_RADIUS, QUAKE_RADIUS, WEATHER_ROUNDS, BRIDGE, FLOOD_CHANCE, FLOOD_REACH, LUSH, LUSH_ROUNDS, SAFE_WORKERS, REGROW, TORNADOS, TORNADO_STEP, TORNADO_REACH, TORNADO_SHORE, MERCHANT_EVERY, MERCHANT_WAY, MERCHANT_STAY, MERCHANT_DEALS, MERCHANT_MARGIN,
  WORKER_DEATH, WIN_POINTS, LONGEST_ROAD_MIN, LONGEST_ROAD_POINTS, ISLAND_POINTS, NEW_ISLANDS, HARBOR, HARBOR_DISTANCE, WATERS, FISH_REACH, FISH_ROOM, FISH_FAR, FISH_LEAST, FISH, FISH_RATE, FISH_REST,
} from './constants.js';

const SHOP_ROOM = 0.1; // a workshop's own ground
const QUAY_ROOM = 0.2; // between a harbor and a refinery: the quay and the storehouse are wider than a square
const emptyGoods = () => Object.fromEntries(RESOURCES.map((r) => [r, 0]));
const has = (stock, cost) => Object.entries(cost).every(([r, n]) => stock[r] >= n);
const pay = (stock, cost, sign = -1) => { for (const [r, n] of Object.entries(cost)) stock[r] += sign * n; };
const times = (cost, n) => Object.fromEntries(Object.entries(cost).map(([r, k]) => [r, k * n]));
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
/** A number from 0 to 1 that is always the same for the same whole number, and looks random. */
const chance = (c) => { let h = Math.imul(c ^ (c >>> 7), 2654435761); h = Math.imul(h ^ (h >>> 15), 1597334677); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };

/** Saved games from before goods were counted in units of UNIT: whatever counts goods becomes so much larger. Only once: s.unit says that it is done. */
function enlarge(s) {
  const all = (o) => { for (const r in o ?? {}) if (Number.isFinite(o[r])) o[r] *= UNIT; }, one = (x, k) => { if (x?.[k]) x[k] *= UNIT; };
  for (const p of s.players) for (const st of Object.values(p.stock)) all(st);
  for (const t of s.settlements) { all(t.gift); for (const x of [...(t.refineries ?? []), ...(t.silos ?? [])]) { one(x, 'rest'); one(x, 'extra'); } }
  for (const w of s.workers) one(w, 'rest'); for (const x of s.loads ?? []) one(x, 'n'); for (const x of [...(s.ships ?? []), ...(s.pirates ?? [])]) all(x.cargo);
  for (const m of s.merchants ?? []) for (const x of [m.gives, ...m.wants]) one(x, 'n'); for (const x of Object.values(s.trees ?? {})) one(x, 'wood');
  s.unit = UNIT;
}

export class Game {
  constructor(map, players, { winPoints = WIN_POINTS, newIslands = NEW_ISLANDS, kind = null, apart = kind != null, weatherLevel = 'medium', startTowns = START_TOWNS, rand = Math.random } = {}) {
    this.map = map;
    this.rand = rand;
    this.owner = createOwner(map);
    const n = players.length, first = firstSight(map);
    this.maps = players.map(() => first.slice()); // what every player has explored, one byte per cell; see `seen`
    this.s = { // everything that is saved, besides `owner`
      players: players.map((p, i) => ({ name: cleanName(p.name) || `Player ${i + 1}`, color: p.color ?? null, stock: { 0: emptyGoods() }, voucher: 0, gravel: 0 })),
      settlements: [],  // { id, player, cell, island, kind, reach, refineries: [{ slot, good, stage, paused, tiles, cells }], silos: [{ level, stage, given }], buildings: [{ id, kind, stage, damaged, level, rising, tiles, cells }], homes: [{ id, stories, tiles, cells }] }: stories = workers who have a home there (no tiles: in the middle of the town, where older games had no room left for a home); kind = one of BUILDINGS, level = 1 or 2 (missing = 1), rising = turns until the next story is finished; good = what it makes; it stands once stage = BUILD_TURNS; tiles, cells = its ground, see townPlan.js
      workers: [],      // { id, player, home, cell, target, build, stage, working, slot, town, field, rest, trade, ground }: slot = the refinery where they work, town = the settlement it belongs to (null = their hometown), trade = 'fish' in a fishing house (else null, the land decides), ground = the sea cell its boat works around; field = squares of a farm or pasture, or null, rest = its goods short of a whole one, in parts of FIELD_SHARE (wood: in wood); area = the middle of a woodcutter's circle, or null; boat = turns until a sunken fishing boat is replaced; slot = the refinery at home where they work, or null; target = where they are going or null, build = will build a workshop there, stage = turns of building done, working = it stands
      riders: [],       // { id, player, cell, target, used: share of this turn's way that is behind them, due: turns the way into the unknown may still take }
      pirates: [],      // { id, cell, target, hp, cargo, trail: cells of the last round }
      lighthouses: [],  // the same, and they warn their owner, see warnings
      brew: [],         // high waves on their way: { wave, wait: turns until they are here }
      harbors: [],      // { id, player, cell, island, stage }: it stands once stage = BUILD_TURNS
      ships: [],        // { id, player, cell, target, cargo: { wood, … } }
      roads: [],        // { id, player, cells, free: laid for free in the setup }
      stone: {},        // paved squares of roads
      loads: [],        // goods on their way to town, see loads.js
      weather: [],      // { id, cell, terrain, kind, turnsLeft, turns }: turns = how long it lasts in all; a fire also has lit: { cell: turns it still burns }; high waves have sea, beach, from (see surf) and hurt: [ships]
      ash: {},          // burnt forest: cell → turns until it has grown back
      trees: {},        // forest squares where wood was cut: cell → { wood: what still stands, turnsLeft: until the square is whole again }
      lush: [],         // land that a flood left rich: { cell, turnsLeft, turns }
      waters: {},       // sea squares that were fished: cell → { left: share of the fish still there, wait: turns until it starts to fill up again }
      tornados: [],     // { id, cell, next }: next = where it will be a round later
      merchants: [],    // { id, cell, harbor, way, stay, gives: { res, n }, wants: [{ res, n }, …], deals }: way = the cells still ahead, trail = those it sailed last round, stay = rounds left in port (0 = under way), deals = how often it still trades
      visits: {},       // harbor id → round in which a merchant last chose it (or it was finished)
      scouted: {},      // where riders and ships came through since the last turn of their player began: player → { ride: [cells], sail: [cells] }, see sight.js
      phase: 'setup', setupStep: 0, setupTown: null, setupRoads: 0,
      current: 0, round: 1, nextId: 1, longest: null, winner: null, winPoints, kind, apart, newIslands: 0, weatherLevel, startTowns, freeRoads: true, farLight: true, feelsNow: true, capitals: {}, yearShift: 0, firewoodFrom: 0, unit: UNIT,
    };
    this.undoStack = [];
    this.changed();
    if (kind !== 'continent') this.s.newIslands = Math.min(newIslands, new Set(map.islands.map((_, i) => this.newLand(i, 0)).filter((k) => k != null)).size);
  }

  // ---------- save, load, undo ----------
  /** What the current player has explored. Everybody only knows what they have discovered. */
  get seen() { return this.maps[this.s.current]; }
  /** What player p sees right now, one byte per cell: what they have explored, but for what lies under the light fog. */
  sight(p = this.s.current) { return sightOf(this, p); }
  /** Does player p see this thing ({ player, cell })? */
  sees(x, p = this.s.current) { return seesThing(this, x, p); }
  /** Why something can't be built, if any of these things are in the way: `why` if the player can see that, 'hidden' if it lies under the light fog, null if there are none. */
  inWay(things, why, p = this.s.current) { return !things.length ? null : things.some((x) => this.sees(x, p)) ? why : 'hidden'; }
  /** Everything of others that player p can see on the main map, as a set of names, to notice whether something new came to light. */
  spotted(p) {
    const { s } = this, sight = this.sight(p), out = new Set(), nr = (x) => x.player !== p && this.sees(x, p) && out.add(x.id);
    this.owner.forEach((o, i) => { if (o !== NOBODY && o !== p && sight[i]) out.add(`o${i}`); }); for (const r of s.roads) if (r.player !== p) for (const c of r.cells) if (sight[c]) out.add(`r${c}`);
    for (const list of [s.settlements, s.workers, s.riders, s.ships, s.harbors, s.lighthouses]) list.forEach(nr); return out;
  }
  /** Something of a rival's that came to light can't be forgotten: then nothing before can be undone. before: what spotted() said */
  uncover(p, before) { for (const x of this.spotted(p)) if (!before.has(x)) { this.undoStack = []; return true; } return false; }
  /** The weather is saved as `sky`: pages from before goods were counted in UNITs can't open such a game then, instead of playing on with prices that are ten times too low (over WiFi they load themselves again). */
  serialize() { const { weather: sky, ...s } = structuredClone(this.s); return { ...s, sky, owner: packRuns(this.owner), seen: this.maps.map(packRuns) }; }
  static restore(map, data, options = {}) {
    const g = new Game(map, data.players, options), { owner, seen, ...s } = structuredClone(data); s.weather ??= s.sky; delete s.sky; if (s.unit !== UNIT) enlarge(s);
    s.yearShift ??= YEAR - ((s.round - 1) % YEAR); // (older games had no seasons: it is spring when they are opened, so nobody meets the winter unprepared)
    if (s.firewoodFrom == null) { const day = dayOf(s); s.firewoodFrom = day > (WINTER - 1) * SEASON_ROUNDS ? s.round + YEAR - day : 0; } // (older games had no firewood: whoever has less than a whole season left to prepare is spared until spring)
    s.kind ??= null; s.apart ??= false; s.startTowns ??= 2; s.ships ??= []; s.harbors ??= []; s.lighthouses ??= []; s.brew ??= []; s.tornados ??= []; s.ash ??= {}; s.trees ??= {}; s.waters ??= {}; s.lush ??= []; s.merchants ??= []; s.pirates ??= []; s.stone ??= {}; s.scouted ??= {}; s.loads ??= []; s.visits ??= {}; for (const w of s.weather) { w.id ??= s.nextId++; w.turns ??= Math.max(w.turnsLeft, 3 * s.players.length); } s.newIslands ??= 0; for (const x of s.ships) x.cargo = { ...emptyGoods(), ...x.cargo }; for (const w of s.workers) { w.trade ??= null; w.ground ??= null; }
    for (const p of s.players) { p.color ??= null; p.gravel ??= 0; delete p.supply; for (const i in p.stock) p.stock[i] = { ...emptyGoods(), ...p.stock[i] }; if (p.voucher == null) { p.voucher = Math.min(ROAD_PACK - 1, Math.round((p.roadLeft ?? 0) / map.grid.cell)); delete p.roadLeft; } } // (older saved games)
    for (const t of s.settlements) t.name ??= suggestName(s.settlements, t);
    const homeless = s.settlements.filter((t) => !t.homes); for (const t of s.settlements) { t.refineries ??= []; t.buildings ??= []; t.homes ??= []; for (const r of g.works(t)) r.cells = tileCells(map, t.cell, r.tiles); } // (towns of older games were larger)
    g.s = s; g.owner = unpackRuns(owner, map.grid.count); if (seen) g.maps = s.players.map((_, p) => unpackRuns(Array.isArray(seen[0]) ? seen[p] : seen, map.grid.count)); g.changed(); // (in older games all players shared one map: everybody keeps it)
    for (const b of s.burnt ?? []) for (const i of g.patch({ cell: b.cell, terrain: 'forest' })) { const left = g.regrowth(i) - (b.turns - b.turnsLeft); if (left > (s.ash[i] ?? 0)) s.ash[i] = left; } // (fires of older games struck a whole patch at once)
    delete s.burnt; for (const w of s.weather) if (w.kind === 'fire' && !w.lit) { const all = g.patch(w); Object.assign(w, { calm: true, lit: Object.fromEntries(all.map((i) => [i, w.turnsLeft])) }); for (const i of all) delete s.ash[i]; }
    for (const x of [...s.ships, ...s.riders]) x.hp ??= HEALTH;
    s.players.forEach((me, p) => { // in older games a kingdom had one loyalty for all: its oldest town keeps it
      const mine = s.settlements.filter((t) => t.player === p).sort((a, b) => a.id - b.id); if (mine.length) me.from ??= mine[0].island; for (const t of mine) { if (!t.gift) { const st = g.stock(p, t.island), fish = t.meal === 'feast' && st.smokedfish > st.cheese; t.gift = { bread: t.meal === 'simple' || t.meal === 'feast' ? (t.kind === 'city' ? 2 : 1) * UNIT : 0, cheese: t.meal === 'feast' && !fish ? UNIT : 0, smokedfish: fish ? UNIT : 0 }; delete t.meal; } // (once there were three meals to choose from)
      t.crystals ??= t === mine[0] ? Math.ceil((me.chest ?? 0) / LOYALTY_CRYSTALS) : 0; }
      for (const t of mine) t.gift.firewood ??= giftMost('firewood'); delete me.chest; for (const r of s.riders) if (r.player === p) { r.home ??= mine[0]?.id; r.warned ??= g.tick; }
    });
    for (const w of s.workers) { w.damaged ??= false; w.bell ??= false; w.rest ??= 0; w.boat ??= 0; w.town ??= null; w.crew ??= null; }
    for (const t of s.settlements) { // in older games a town stored 20 goods without a silo, and a silo came on top of that
      t.silos ??= []; const x = g.silos(t)[0]; if (!x) t.silos.push({ level: 2, stage: BUILD_TURNS, given: 2 }); else if (x.given == null) Object.assign(x, { level: x.level + 2, given: 2, stage: BUILD_TURNS });
      for (const y of t.refineries.filter((q) => q.good === 'silo' && !q.tiles.length)) { t.refineries.splice(t.refineries.indexOf(y), 1); t.silos.push({ level: y.level, stage: y.stage, given: y.given }); }
    }
    for (const t of [...s.settlements].sort((a, b) => a.id - b.id).slice(0, s.players.length)) g.silos(t)[0].extra ??= SILO_FIRST; // (every player founds one town before anybody founds another; in older games their silos were not larger)
    if (!s.freeRoads) { for (const r of [...s.roads].sort((a, b) => a.id - b.id).slice(0, s.players.length * s.startTowns * SETUP_ROADS)) r.free = true; s.freeRoads = true; } // (older games didn't note which roads were free)
    if (!s.farLight) { for (const h of s.lighthouses) if (h.stage >= BUILD_TURNS) look(map, g.maps[h.player], h.cell, LIGHT_SIGHT); s.farLight = true; } // (in older games lighthouses cleared the fog only half as far)
    for (const w of s.workers) w.area ??= w.working && !w.trade && g.goodAt(w.cell) === 'wood' ? w.cell : null;
    for (const w of s.workers) if (w.field === undefined) { w.field = null; w.rest = 0; if (w.working) g.startField(w); }
    s.players.forEach((me, p) => { // in older games workers had no homes and cost food, which was collected in a basket
      if (me.food) { const t = g.settlementsOf(p)[0]; if (t) { const st = g.stock(p, t.island); st.bread += UNIT * (me.staple ?? 0); st.cheese += UNIT * Math.floor(Math.max(0, me.food - (me.staple ?? 0)) / 2); } }
      delete me.food; delete me.staple; delete me.luxury;
    });
    if (s.settlements.some((t) => t.founder == null)) { // older games didn't note who founded a town: the first ones follow from the order of the setup, the others count for who holds them now
      const order = g.setupOrder; [...s.settlements].sort((a, b) => a.id - b.id).forEach((t, k) => { t.founder ??= order[k] ?? t.player; });
    }
    const noCapitals = !s.capitals; if (noCapitals) { s.capitals = {}; s.players.forEach((_, p) => { const mine = g.settlementsOf(p).sort((a, b) => a.id - b.id), c = mine.find((t) => t.founder === p) ?? mine[0]; if (c) s.capitals[p] = c.id; }); } // (in older games there was no capital; everything about happiness below needs it)
    if (s.winner != null && !g.canWin(s.winner)) s.winner = null; // (won by a rule that has changed since)
    for (const t of homeless) { while (g.beds(t) < g.residents(t)) g.raiseHome(t); while (g.mood(t).food < 0 && t.gift.bread < GIFT_MOST) t.gift.bread++; }
    if (!s.feelsNow) { s.feelsNow = true; for (const t of s.settlements) t.happy = HAPPY_START; g.feel(); } else if (noCapitals || homeless.length) g.feel(); // (in older games happiness added up over the turns)
    fitIce(g); return g;
  }
  remember() { this.undoStack.push({ s: structuredClone(this.s), owner: this.owner.slice(), maps: this.maps.map((m) => m.slice()) }); }
  undo() {
    const last = this.undoStack.pop();
    if (!last) return false;
    this.s = last.s; this.owner = last.owner; this.maps = last.maps; this.changed();
    return true;
  }
  /** Whose turn it is in each step of the setup: snake order. */
  get setupOrder() { const row = [...this.s.players.keys()]; return Array.from({ length: this.s.startTowns }, (_, k) => (k % 2 ? [...row].reverse() : row)).flat(); }
  /** Forget what was worked out from the land, after borders changed. */
  changed() { this._regions = null; this.land = (this.land ?? 0) + 1; }

  // ---------- seasons ----------
  // All about them: seasons.js
  /** { day, season: 0 … 3, name, left: rounds of it after this one, year: 0 … 1, temp, warmer } */
  get calendar() { return calendar(this); }
  get winter() { return this.calendar.season === WINTER; }
  /** Share of its usual yield that a raw good brings in this season. */
  yieldShare(good) { return yieldShare(this, good); }
  /** Does snow lie on this land now? */
  snowed(cell) { return this.map.terrain[cell] !== WATER && snowLine(this.map, dayOf(this.s)) <= this.map.high[cell]; }
  /** The squares of a field that something can grow on in this season: no corn under the snow. */
  openField(w) { return this.goodAt(w.cell) === 'grain' ? w.field.filter((c) => !this.snowed(c)) : w.field; }
  /** Share of its usual yield that this workshop brings in this season, with the snow on its field. */
  seasonShare(w) { const n = this.yieldShare(this.goodOf(w)); if (!w.field?.length) return n; const good = this.goodAt(w.cell), all = this.fieldParts(good, w.field); return all ? n * this.fieldParts(good, this.openField(w)) / all : n; }
  /** The map that travellers and ships have to do with: in winter with ice instead of shallow water. */
  get ground() { return this.winter ? iceMap(this) : this.map; }
  /** Is this water frozen now? */
  frozen(cell) { return this.winter && !!iceMap(this).ice[cell]; }
  /** Is this water open now and frozen in the next round? */
  freezing(cell) { const next = iceReach((this.calendar.day + 1) % YEAR); return next > 0 && !this.frozen(cell) && !!iceMap(this, next).ice[cell]; }
  /** Is the boat of this fisher out in open water in winter? It can't get home, because its jetty is frozen. */
  outside(w) { return this.winter && w.out === w.cell && !w.boat; }
  /** Does this fisher walk onto the ice instead of sailing out? */
  onIce(w) { return this.winter && !this.outside(w); }
  /** Where they fish on the ice: at their ground, or as close to it as the ice gets. */
  iceSpot(w) {
    if (this.frozen(w.ground)) return w.ground; const { grid } = this.map, { ice, terrain } = iceMap(this), edge = iceReach(this.calendar.day) * DEEP_SEA - 0.12; let best = w.ground, far = Infinity;
    for (const i of grid.within(w.cell, grid.distance(w.cell, w.ground))) if (ice[i] && terrain[i] !== WATER && this.offLand(i) < edge) { const d = grid.distance(i, w.ground); if (d < far) { far = d; best = i; } } return best;
  }
  lake(cell) { return inLake(this.map, cell); }
  /** For testing: a season (0 … 3) begins now with its first round, or with a later one (at: 0 … SEASON_ROUNDS - 1), for everybody. It can't be undone. Returns what turnSeason does. */
  setSeason(k, at = 0) {
    if (this.s.phase !== 'main' || !SEASONS[k] || !(Number.isInteger(at) && at >= 0 && at < SEASON_ROUNDS)) return null; const was = dayOf(this.s), from = this.calendar.season; this.undoStack = []; this.s.firewoodFrom = 0;
    this.s.yearShift = (this.s.yearShift + k * SEASON_ROUNDS + at - dayOf(this.s) + YEAR) % YEAR; const out = turnSeason(this, was) ?? { from, to: k, stuck: [], sunk: [], ashore: [], gone: [] }; this.feel(); return out;
  }

  // ---------- looking things up ----------
  get player() { return this.s.players[this.s.current]; }
  get active() { return this.s.phase === 'main' && this.s.winner == null; }
  /** Where the goods of an island are kept: on newer maps (`apart`) islands without deep sea between them share one store, under the lowest number of the group; otherwise every island has its own. */
  store(island) { return this.s.apart ? this.islandGroups().indexOf(this.islandGroups()[island]) : island; }
  /** Islands that share one store with this one, itself included. */
  sharing(island) { return this.map.islands.map((_, i) => i).filter((i) => this.store(i) === this.store(island)); }
  stock(p = this.s.current, island = 0) { return (this.s.players[p].stock[this.store(island)] ??= emptyGoods()); }
  settlement(id) { return this.s.settlements.find((t) => t.id === id); }
  settlementsOf(p) { return this.s.settlements.filter((t) => t.player === p); }
  worker(id) { return this.s.workers.find((w) => w.id === id); }
  workersOf(p) { return this.s.workers.filter((w) => w.player === p); }
  residents(t) { return this.s.workers.filter((w) => w.home === t.id).length; }
  roadsOf(p) { return this.s.roads.filter((r) => r.player === p); }
  workerCount(p) { return this.workersOf(p).length; }
  /** What its riders bring: crystals and statues, more or less with its happiness. All about both sides: loyalty.js */
  offense(t) { return side(this, t, 'offense').sum; }
  /** The offense that riders and ships can use right now. In the turn of their player happiness counts only as far as it was there when the turn began. */
  strike(t) { return this.offense(t.player === this.s.current && t.dawn < t.happy ? { ...t, happy: t.dawn } : t); }
  /** What rivals have to beat: defensive buildings, more or less with its happiness. */
  defense(t) { return side(this, t, 'defense').sum; }
  /** 'offense', 'defense' or 'strike' of a whole kingdom: that of its towns on average. */
  average(p, what) { const all = this.settlementsOf(p); return all.length ? all.reduce((n, t) => n + this[what](t), 0) / all.length : 0; }
  /** What riders have to beat to turn a town. */
  resistance(t) { return this.defense(t) * (t.kind === 'city' ? 2 : 1); }
  /** Crystals it takes to win over this worker: more than the defense of their town. */
  workerPrice(w) { return CRYSTAL * (Math.floor(this.defense(this.settlement(w.home))) + 1); }
  crystals(p = this.s.current) { return sum(Object.values(this.s.players[p].stock).map((st) => st.crystal)); }
  payCrystals(p, due) { for (const st of Object.values(this.s.players[p].stock)) { const n = Math.min(due, st.crystal); st.crystal -= n; due -= n; } }
  setName(id, name) { return setName(this, id, name); }
  /** The current player's kingdom gets another name. */
  setKingdom(name) { return setKingdom(this, name); }
  /** What the next turn brings and takes, for a store or a town. All about it: budget.js */
  storeBudget(p, island) { return storeBudget(this, p, island); }
  townBudget(id) { return townBudget(this, id); }
  giftPlan(p = this.s.current, extra, tries) { return giftPlan(this, p, extra, tries); }
  /** Works out how the people of all towns feel. Call it after every action. */
  feel() { feel(this); }
  /** The capital of player p: the town they founded first, or the oldest they have left. */
  capital(p = this.s.current) { return capital(this, p); }
  /** The goods that the people of a town want. */
  wants(t) { return wants(t); }
  mood(t, goods = t.gift) { return mood(this, t, goods); }
  /** How much more or less the workers who live in a town bring, in percent: 0 = as usual. Unhappiness counts twice as much as happiness. */
  spirit(t) { return Math.max(EFFICIENCY_LEAST, Math.round(10 * (t.happy < 0 ? EFFICIENCY_SAD : EFFICIENCY) * t.happy) / 10); }
  /** The same for a worker in their workshop. */
  efficiencyOf(w) { const t = this.settlement(w.home); return t ? this.spirit(t) : 0; }
  /** The same for a refinery: the happiness of the town its worker comes from, and the schools of its own town. */
  refineryEfficiency(id, slot) { const t = this.settlement(id), home = this.settlement(this.staffOf(id, slot)?.worker?.home) ?? t; return Math.min(EFFICIENCY_MOST, Math.round(10 * (this.spirit(home) + this.effect(t, 'lessons'))) / 10); }
  damages(t) { return damages(this, t); }
  /** So many pieces of a good (see wants) are given to a town every turn. */
  setGift(id, good, n) { const t = this.settlement(id); if (!this.active || t?.player !== this.s.current || !wants(t).includes(good) || !Number.isInteger(n / GIFT_STEP) || n < 0 || n > giftMost(good) || (t.gift[good] ?? 0) === n) return false; this.remember(); t.gift[good] = n; this.feel(); return true; }
  /** Is this town so unhappy that people leave it? See leave in loyalty.js. */
  gloomy(t) { return gloomy(t); }
  /** Firewood a town needs per turn in winter, and whether it is one of those in the snow, which need twice as much. */
  burns(t) { return burns(this, t); }
  inSnow(t) { return inSnow(this, t); }
  /** Do the people of the current player need firewood next turn? */
  needsFirewood(p = this.s.current) { return freezing(this, p); }
  winterWood(p = this.s.current) { return winterWood(this, p); }
  gate(r) { return gate(this, r); }
  threats(t) { return threats(this, t); }
  turnPlan(id, p) { return turnPlan(this, id, p); }
  turnTown(id) { return turnTown(this, id); }

  /** Joined borders: [{ player, cells, settlements: [id] }] */
  regions() {
    if (this._regions) return this._regions;
    const { regions, at } = findRegions(this.map, this.owner);
    for (const r of regions) r.settlements = [];
    for (const t of this.s.settlements) regions[at[t.cell]].settlements.push(t.id);
    return (this._regions = regions);
  }
  goodAt(cell) { return this.map.river?.[cell] ? undefined : TERRAIN_RESOURCE[TERRAIN[this.map.terrain[cell]]]; }
  /** The raw good a worker brings from their workshop, or will bring from the one they are sent to. */
  goodOf(w) { return w.trade ?? this.goodAt(w.target ?? w.cell); }
  /** Does a road of its owner pass by this workshop, so that the goods get to town? */
  connected(cell, p = this.s.current, network = this.network(p)) { return this.map.grid.within(cell, ROAD_REACH).some((i) => network.has(i)); }
  /**
   * The way every delivering workshop's goods take to the closest settlement of its owner, for drawing:
   * [{ id: worker, player, good: 'wood' | …, amount, home: settlement id, cells }], cells = workshop first, then along the roads, settlement last.
   */
  deliveries() {
    const struck = this.struckCells();
    return this.s.players.flatMap((_, p) => { const net = ways(this, p); return this.workersOf(p).filter((w) => w.working && this.yieldOf(w, struck)).flatMap((w) => { const way = route(this, w.cell, p, net); return way ? [{ id: w.id, player: p, good: this.goodOf(w), amount: Math.max(1, Math.round(this.yieldOf(w, struck))), home: way.town, cells: way.cells }] : []; }); });
  }
  /** The way goods take from a workshop on this cell to town: { cells, turns, town }, or null. All about it: loads.js */
  route(cell, p = this.s.current) { return route(this, cell, p); }
  /** Goods on their way of player p: [{ id, good, n, cells, at, turns: until they arrive }] */
  loads(p = this.s.current) { return loadsOf(this, p).map((x) => ({ ...x, turns: due(this, x) })); }
  pavePlan(cell, p) { return pavePlan(this, cell, p); }
  pave(cell) { return pave(this, cell); }
  canPave(p = this.s.current, island = null) { const me = this.s.players[p]; return this.active && this.payers(p, island).some((t) => me.gravel > 0 || this.stock(p, t.island).ore >= PAVE_STONE) && this.roadsOf(p).some((r) => r.cells.some((c) => !this.s.stone[c])); }
  // ---------- fields and pastures ----------
  hasField(cell) { return FIELD_GOODS.includes(this.goodAt(cell)); }
  /** The worker whose field covers this cell, or null. */
  fieldAt(cell, except = null) { return this.s.workers.find((w) => w.id !== except && w.working && w.field?.includes(cell)) ?? null; }
  /** What a field of these squares brings per turn, in parts of FIELD_SHARE. */
  fieldParts(good, cells, struck = null) { return cells.reduce((n, c) => n + (this.goodAt(c) === good && !struck?.has(c) ? this.yieldAt(c) : 0), 0); }
  /** Why this square can't be part of the field of a house of player p on cell `house` (null = it can). The wrong kind of land is allowed, but brings nothing. */
  squareBlocker(house, cell, p = this.s.current, id = null) {
    const { map, s } = this;
    if (cell < 0 || !map.terrain[cell]) return 'sea';
    if (map.river?.[cell]) return 'river';
    if (this.owner[cell] !== p) return 'border';
    if (map.grid.distance(house, cell) > FIELD_REACH) return 'far';
    if (cell === house || this.houseSpots(id).includes(cell)) return 'house';
    if (s.settlements.some((t) => map.grid.distance(t.cell, cell) < 0.5 && (tileCells(map, t.cell, CORE).includes(cell) || this.works(t).some((r) => r.cells.includes(cell))))) return 'settlement';
    if (s.roads.some((r) => r.cells.includes(cell))) return 'road';
    return this.fieldAt(cell, id) ? 'field' : null;
  }
  /** Why a farmer or cowherd can't take these squares: 'worker', 'none', 'size', 'apart' or what squareBlocker says. null = they can. */
  fieldBlocker(id, cells) {
    const w = this.worker(id); if (!w || w.player !== this.s.current || !w.working || w.trade || !this.hasField(w.cell) || this.s.winner != null) return 'worker';
    if (!cells.length) return 'none';
    if (cells.length > FIELD_MAX) return 'size';
    for (const c of cells) { const b = this.squareBlocker(w.cell, c, w.player, id); if (b) return b; }
    const left = new Set(cells), open = [w.cell]; for (const i of open) for (const j of this.map.grid.neighbours(i)) if (left.delete(j)) open.push(j); // one piece, starting at the house
    return left.size ? 'apart' : null;
  }
  /** Give a farmer or cowherd these squares to work on. */
  setField(id, cells) {
    cells = [...new Set(cells)]; if (this.fieldBlocker(id, cells)) return false;
    this.remember(); this.worker(id).field = cells; return true;
  }
  /** Good squares for a house on this cell, taken one after the other: the best one that touches the house or the field so far. */
  suggestField(house, size = FIELD_START, p = this.s.current, id = null) {
    const { grid } = this.map, good = this.goodAt(house), field = [];
    while (field.length < size) {
      let best = null, most = 0;
      for (const i of [house, ...field]) for (const c of grid.neighbours(i)) {
        if (field.includes(c) || this.goodAt(c) !== good || this.squareBlocker(house, c, p, id)) continue;
        const v = this.yieldAt(c) - 0.1 * grid.distance(c, house); if (v > most) { most = v; best = c; }
      }
      if (best == null) break; field.push(best);
    }
    return field;
  }
  startField(w) { w.rest = 0; w.paused = false; w.damaged = false; w.bell = false; if (w.boat > 0) w.boat = 0; w.area = !w.trade && this.goodAt(w.cell) === 'wood' ? w.cell : null; w.field = !w.trade && this.hasField(w.cell) ? this.suggestField(w.cell, FIELD_START, w.player, w.id) : null; }
  /** What a finished workshop brings per turn on average, with the efficiency of its worker. It can have fractions. */
  yieldOf(w, struck = this.struckCells()) { return this.fullYield(w, struck) * (1 + this.efficiencyOf(w) / 100); }
  /** ... and without it, but with what the season makes of it. */
  fullYield(w, struck = this.struckCells()) { return this.yieldShare(this.goodOf(w)) * this.usualYield(w, struck, w.field && this.openField(w)); }
  /** ... and without both. */
  usualYield(w, struck = this.struckCells(), field = w.field) { return w.paused || w.damaged || w.bell ? 0 : w.trade === 'fish' ? ((w.boat && !this.onIce(w)) || struck.has(w.ground) || struck.has(w.cell) ? 0 : this.catchRate(w.cell, w.ground, w.player)) : w.area != null ? this.cutRate(w.cell, w.area, w.player, this.standing(struck)) : w.field ? this.fieldParts(this.goodAt(w.cell), field, struck) / FIELD_SHARE : struck.has(w.cell) ? 0 : this.yieldAt(w.cell); }
  /** What it brings on the owner's next turn: { n: whole goods, rest: what it keeps for later: a part of a piece, on fields in parts of FIELD_SHARE }. */
  harvest(w, struck = this.struckCells()) {
    if (w.paused || w.damaged || w.bell || (w.trade === 'fish' && w.boat && !this.onIce(w))) return { n: 0, rest: w.rest };
    const unit = w.field ? FIELD_SHARE : 1, all = w.rest + (w.field ? this.yieldShare(this.goodAt(w.cell)) * this.fieldParts(this.goodAt(w.cell), this.openField(w), struck) * (1 + this.efficiencyOf(w) / 100) : this.yieldOf(w, struck)), n = Math.floor(all / unit + 1e-9); return { n, rest: Math.max(0, Math.round(1e9 * (all - n * unit)) / 1e9) };
  }
  // ---------- woodcutters ----------
  /** The wood on a square when nothing has been cut there. */
  woodFull(cell) { return WOOD * woodDensity(this.map)[cell]; }
  /** cell => the wood that can be cut there now: none in bad weather, where it burnt and the young trees are still small, under roads, houses and fields, or where a town cleared the forest. */
  standing(struck = this.struckCells()) {
    if (struck.standing) return struck.standing; // (worked out once for each list of struck squares)
    const known = new Map(), burnt = this.burntCells(), bare = new Set([...this.houseSpots(), ...this.refineryCells(), ...this.s.roads.flatMap((r) => r.cells), ...this.s.workers.flatMap((w) => (w.working && w.field) || [])]);
    const wood = (c) => (this.goodAt(c) !== 'wood' || bare.has(c) || struck.has(c) || this.cleared(c) ? 0 : this.s.trees[c]?.wood ?? this.woodFull(c) * (!burnt.has(c) ? 1 : burnt.get(c).grown >= YOUNG ? burnt.get(c).grown : 0));
    return (struck.standing = (c) => { let n = known.get(c); if (n === undefined) known.set(c, (n = wood(c))); return n; });
  }
  /** Squares of a woodcutter's circle around `middle` that belong to player p. */
  woodCells(middle, p) { return this.map.grid.within(middle, WOOD_CIRCLE).filter((c) => this.owner[c] === p && this.goodAt(c) === 'wood'); }
  woodIn(middle, p = this.s.current, standing = this.standing()) { return this.woodCells(middle, p).reduce((n, c) => n + standing(c), 0); }
  /** Wood per turn for a hut on `house` with its circle around `middle`: the more trees stand there, and the closer they are, the more. */
  cutRate(house, middle, p = this.s.current, standing = this.standing()) { return WOOD_RATE * this.woodIn(middle, p, standing) / (WOOD * WOOD_SQUARES) * (1 - (1 - WOOD_FAR) * Math.min(1, this.map.grid.distance(house, middle) / WOOD_REACH)); }
  /** Why a woodcutter or fisher can't work around this cell: 'worker', 'far', 'none' (no wood of theirs there), for fishers also 'land', 'fog', 'rival', 'boat', 'ice' (the boat is out and can't get there); or null. */
  areaBlocker(id, cell, standing = null) {
    const w = this.worker(id); if (!w || w.player !== this.s.current || !w.working || (w.area == null && w.trade !== 'fish') || this.s.winner != null) return 'worker';
    if (w.trade === 'fish') return this.watersBlocker(w, cell); standing ??= this.standing();
    return cell < 0 || this.map.island[cell] !== this.map.island[w.cell] || this.map.grid.distance(w.cell, cell) > WOOD_REACH ? 'far' : this.woodIn(cell, w.player, standing) > 0 ? null : 'none';
  }
  setArea(id, cell) { if (this.areaBlocker(id, cell)) return false; this.remember(); const w = this.worker(id); if (w.trade === 'fish') w.ground = cell; else w.area = cell; return true; }
  /** Cut `amount` wood in the circle of a woodcutter: first where they have begun, then close to the hut, young trees last. */
  fell(w, amount, standing = this.standing()) {
    const { s, map } = this, burnt = this.burntCells(), order = (c) => (s.trees[c] ? 0 : burnt.has(c) ? 20 : 10) + map.grid.distance(w.cell, c);
    for (const c of this.woodCells(w.area, w.player).filter((x) => standing(x) > 0).sort((a, b) => order(a) - order(b))) {
      if (amount < 1e-9) break; const there = standing(c), cut = Math.min(there, amount); amount -= cut;
      s.trees[c] = { wood: there - cut < WOOD / 150 ? 0 : there - cut, turnsLeft: REGROW * s.players.length };
    }
  }
  /** Squares that aren't whole, for drawing: [{ cell, wood: share that stands, young: how far the rest has grown back }] */
  cutForest() { const all = REGROW * this.s.players.length; return Object.entries(this.s.trees).map(([c, t]) => ({ cell: +c, wood: t.wood / this.woodFull(+c), young: 1 - t.turnsLeft / all })); }

  /** All fields and pastures, for drawing: [{ id, player, good, house, cells, useful }] */
  fields() { return this.s.workers.filter((w) => w.working && w.field?.length).map((w) => { const good = this.goodAt(w.cell); return { id: w.id, player: w.player, good, house: w.cell, cells: w.field, useful: w.field.map((c) => this.goodAt(c) === good) }; }); }

  /** What one worker brings per turn on this cell, and FIELD_SHARE squares like it in a field. */
  yieldAt(cell) { return (this.map.fertility[cell] ? FERTILE_YIELD : YIELD) * (this.s.lush.some((l) => this.lushFrom(l, cell)) ? LUSH : 1); }
  /** What arrives in town at the start of a player's next turn, by store: { 0: { wood: 2, … } } */
  income(p = this.s.current, loads = rolled(this, p)) { return arriving(this, loads, emptyGoods); }

  // ---------- storage ----------
  /** How many goods a player can store on an island and those that share with it. */
  room(p = this.s.current, island = 0) { return this.settlementsOf(p).filter((t) => this.store(t.island) === this.store(island)).flatMap((t) => this.silos(t)).reduce((n, x) => n + (x.stage >= BUILD_TURNS ? this.siloRoom(x) : 0), 0); }
  stored(p = this.s.current, island = 0) { return sum(this.stock(p, island)); }
  /** Room that is left; 0 also when an older game holds more than fits. */
  free(p = this.s.current, island = 0) { return Math.max(0, this.room(p, island) - this.stored(p, island)); }
  /** What spoils when `goods` come in: { wood: 2, … }. What there is most of goes first, so that something scarce always finds a place; an odd half comes from food that is already cut. Goods beyond the limit from older games stay until something new comes in for them. */
  spoiling(p, island, goods) {
    const st = { ...this.stock(p, island) }, limit = Math.max(this.room(p, island), sum(st)), out = {}; for (const [r, n] of Object.entries(goods)) st[r] += n;
    for (let over = sum(st) - limit; over > 0;) {
      const last = Math.min(...RESOURCES.filter((r) => st[r] > 0).map((r) => this.keeping(p, island, r))), all = RESOURCES.filter((r) => st[r] > 0 && this.keeping(p, island, r) === last), cut = over % 1 ? all.filter((r) => st[r] % 1) : [];
      const r = (cut.length ? cut : all).reduce((a, b) => (st[b] > st[a] ? b : a)), n = Math.min(st[r], (cut.length && over % 1) || 1);
      st[r] -= n; out[r] = (out[r] ?? 0) + n; over -= n;
    }
    return out;
  }
  /** How much a player wants to keep a good when a store is full: 0 = if there is room, so it spoils first, 1 = at all cost, 2 = the same for food, which spoils last. */
  keeping(p, island, good) { return !this.s.players[p].keep?.[this.store(island)]?.includes(good) ? 0 : good in FEEDS ? 2 : 1; }
  /** Keep a good at all cost in the store of an island, or only if there is room. */
  setKeep(island, good, on, p = this.s.current) {
    if (!this.active || !RESOURCES.includes(good) || (this.keeping(p, island, good) > 0) === !!on) return false; this.remember();
    const at = this.store(island), keep = (this.s.players[p].keep ??= {}), list = (keep[at] ?? []).filter((r) => r !== good); if (on) list.push(good); if (list.length) keep[at] = list; else delete keep[at]; this.feel(); return true;
  }
  /** What spoils at the start of the player's next turn, by store: { 0: { wood: 2 } }; stores without a loss are left out. */
  spoils(p = this.s.current, income = this.income(p)) { const out = {}; for (const [island, goods] of Object.entries(income)) { const lost = this.spoiling(p, +island, goods); if (sum(lost)) out[island] = lost; } return out; }
  /** The silos of a settlement: { level, stage, given: levels that came for free }. In some older games they stand beside the town, among its refineries. */
  silos(t) { return [...t.refineries.filter((r) => r.good === 'silo'), ...t.silos]; }
  /** How many goods fit into a finished silo. extra: the silo of a player's first town is larger. */
  siloRoom(x) { return SILO_ROOM * x.level + (x.extra ?? 0); }
  /** What the next level of a silo costs. */
  raiseCost(x) { return siloCost(x.level - x.given + 1); }
  /** k = which of the silos of the settlement. */
  canRaise(id, k = 0) { const t = this.settlement(id), x = t && this.silos(t)[k]; return this.active && !!x && t.player === this.s.current && x.stage >= BUILD_TURNS && x.level < SILO_LEVELS && has(this.stock(t.player, t.island), this.raiseCost(x)); }
  /** Make a silo of a settlement one level higher. */
  raiseSilo(id, k = 0) { if (!this.canRaise(id, k)) return null; this.remember(); const t = this.settlement(id), x = this.silos(t)[k]; pay(this.stock(t.player, t.island), this.raiseCost(x)); x.level++; return x; }
  canSilo(id) { const t = this.settlement(id); return this.active && !!t && t.player === this.s.current && this.silos(t).length < SILOS[t.kind] && has(this.stock(t.player, t.island), siloCost(1)); }
  /** Build another silo inside a settlement. */
  buildSilo(id) { if (!this.canSilo(id)) return null; this.remember(); const t = this.settlement(id), x = { level: 1, stage: 0, given: 0 }; pay(this.stock(t.player, t.island), siloCost(1)); t.silos.push(x); return x; }
  nextSlot(t) { let slot = 0; while (t.refineries.some((r) => r.slot === slot)) slot++; return slot; }

  /** What every refinery with a worker makes on the player's next turn: [{ home, slot, good, amount, island: its store, rest: the part of a piece it keeps for later, rate: pieces per turn on average, waits: is there nothing to work with, turns: until the next piece is ready }]. A slow refinery needs some turns for a piece. They work in order and share the raw goods. */
  refining(p = this.s.current, income = this.income(p), lost = this.spoils(p, income)) {
    const out = [], left = {};
    for (const t of this.settlementsOf(p)) for (const r of t.refineries) {
      if (r.good === 'silo' || r.paused || r.stage < BUILD_TURNS || !this.staffOf(t.id, r.slot)?.inside) continue;
      const raw = RAW_OF[r.good], at = this.store(t.island), st = (left[at] ??= { ...this.stock(p, at) });
      if (!st.ready) { st.ready = true; for (const [k, n] of Object.entries(income[at] ?? {})) st[k] += n; for (const [k, n] of Object.entries(lost[at] ?? {})) st[k] -= n; }
      const rate = REFINE_RATE * (1 + this.refineryEfficiency(t.id, r.slot) / 100), can = (r.rest ?? 0) + rate, whole = Math.floor(can + 1e-9), amount = Math.min(whole, Math.max(0, st[raw])), waits = st[raw] < 1; st[raw] -= amount;
      out.push({ home: t.id, slot: r.slot, good: r.good, amount, island: at, rate, waits, turns: whole ? 1 : 1 + Math.ceil((1 - can) / rate - 1e-9), rest: waits ? r.rest ?? 0 : Math.max(0, Math.round(1e9 * (can - whole)) / 1e9) });
    }
    return out;
  }

  /** Is this forest that a settlement has cut down? */
  cleared(cell) { return this.goodAt(cell) === 'wood' && this.s.settlements.some((t) => this.map.grid.distance(t.cell, cell) < CLEARING); }
  /** ... by one that the current player can see? */
  clearedInSight(cell) { return this.goodAt(cell) === 'wood' && this.s.settlements.some((t) => this.map.grid.distance(t.cell, cell) < CLEARING && this.sees(t)); }

  /** Can the ground here carry a workshop? 'river', 'steep', 'foot' (a mine that isn't at the foot of the mountains) or null. */
  groundBlocker(cell) {
    const { map } = this;
    if (map.river?.[cell]) return 'river';
    if (!map.buildable[cell]) return 'steep';
    return this.goodAt(cell) === 'ore' && !mineAllowed(map, cell) ? 'foot' : null;
  }

  // ---------- workers ----------
  /** Spots where a workshop or harbor stands or will stand. */
  // (harbors and lighthouses count as houses)
  houseSpots(except = null) { return this.houses(except).map((x) => x.cell); }
  /** ... with their owners: [{ player, cell }] */
  houses(except = null) { return [...this.s.workers.filter((w) => w.id !== except && (w.working || w.build)).map((w) => ({ player: w.player, cell: w.target ?? w.cell })), ...[...this.s.harbors, ...this.s.lighthouses].map(({ player, cell }) => ({ player, cell }))]; }
  /** Settlements that leave no room for a building on this cell. room: how far it has to keep from what is built onto a town */
  townsNear(cell, room) { const { grid } = this.map; return this.s.settlements.filter((t) => grid.distance(t.cell, cell) < TOWN_SIZE || this.works(t).some((r) => r.cells.some((c) => grid.distance(c, cell) < room))); }
  /** 'house' or 'hidden' if another house stands too close, else null. */
  houseNear(cell, except = null, p = this.s.current) { return this.inWay(this.houses(except).filter((x) => this.map.grid.distance(x.cell, cell) < HOUSE_DISTANCE), 'house', p); }
  /** Why worker `id` can't build a house on this cell (null = they can). trade 'fish': a fishing house, otherwise the workshop that fits the land. */
  houseBlocker(id, cell, trade = null) {
    const w = this.worker(id), { map, s } = this;
    if (!w || w.player !== s.current || s.winner != null) return 'worker';
    if (cell < 0 || this.owner[cell] !== w.player || !this.inReach(w, cell)) return 'border';
    if (trade === 'fish') { if (!quayAt(map, cell, 'fishing')) return 'shore'; } else { const ground = this.groundBlocker(cell); if (ground) return ground; }
    let why = this.inWay(this.townsNear(cell, SHOP_ROOM), 'settlement'); if (why) return why;
    if (!trade && this.cleared(cell)) return this.clearedInSight(cell) ? 'cleared' : 'hidden';
    if (s.roads.some((r) => r.cells.includes(cell))) return 'road';
    if (this.fieldAt(cell, id)) return 'field';
    if ((why = this.houseNear(cell, id))) return why;
    if (!this.connected(cell, w.player)) return 'roadless';
    return trade === 'fish' && this.groundFor(cell, w.player, id) == null ? 'waters' : null;
  }
  /** Can this worker get to the cell's island: their own one, or on newer maps any that shares its goods with their hometown? */
  inReach(w, cell) { const { island } = this.map; return island[cell] === island[w.cell] || (this.s.apart && this.store(island[cell]) === this.store(this.settlement(w.home).island)); }
  ownRoads(p) { return Object.assign(new Set(this.roadsOf(p).flatMap((r) => r.cells)), { stone: this.s.stone }); }
  /** Which water workers and riders cross by boat: on newer maps the shallow sea between islands that share their goods. */
  ferry() { return this.s.apart ? (this._ferry ??= (c) => !this.map.terrain[c] && !this.map.rock?.[c] && !this.isDeep(c) && !inLake(this.map, c)) : null; }
  /** Turns until a worker of player p (or whoever travels at this pace) gets from a to b (at least 1), or null. */
  turnsTo(a, b, p = this.s.current, pace = 1) { const way = findWay(this.ground, a, b, this.ownRoads(p), this.ferry()); return way && Math.max(1, Math.ceil(way.turns / pace)); }
  /** Send a worker to a spot, where they build a workshop and take up the trade that fits the land, or a fishing house (trade 'fish'). In the setup it stands at once. */
  deploy(id, cell, trade = null) {
    if (this.houseBlocker(id, cell, trade) || (this.worker(id).working && this.worker(id).cell === cell && this.worker(id).trade === trade) || this.turnsTo(this.worker(id).cell, cell) == null) return null;
    this.remember();
    const w = this.worker(id), turns = this.turnsTo(w.cell, cell);
    Object.assign(w, { slot: null, town: null, crew: null, trade, ground: trade === 'fish' ? this.groundFor(cell, w.player, id) : null });
    if (this.s.phase === 'setup') { Object.assign(w, { cell, target: null, stage: 0, build: false, working: true }); this.startField(w); return { good: this.goodOf(w), turns: 0 }; }
    Object.assign(w, cell === w.cell ? { target: null, working: false, build: true, stage: 0, bell: false } : { target: cell, working: false, build: true, stage: 0, bell: false });
    return { good: this.goodOf(w), turns };
  }

  addWorker(home, cell = home.cell) { const w = { id: this.s.nextId++, player: home.player, home: home.id, cell, target: null, build: false, stage: 0, working: false, slot: null, town: null, crew: null, field: null, area: null, rest: 0, trade: null, ground: null, boat: 0, damaged: false, bell: false }; this.s.workers.push(w); return w; }

  // ---------- harbors and fishing ----------
  /** The fish in a square of water when nobody has fished there. */
  fishFull(cell) { return this.map.fish?.[cell] ? FISH.rich : FISH.plain; }
  /** Squares of water in the circle around `middle` where player p may fish: everywhere but in the waters of others. */
  fishCells(middle, p) { return this.map.grid.within(middle, WOOD_CIRCLE).filter((c) => !this.map.terrain[c] && (this.owner[c] === p || this.owner[c] === NOBODY)); }
  fishIn(middle, p = this.s.current) { return this.fishCells(middle, p).reduce((n, c) => n + this.fishFull(c) * (this.s.waters[c]?.left ?? 1), 0); }
  /** How far it is by water from a fishing house to every cell its boat can reach: a Map cell → distance. */
  fishWays(house) { const all = (this._ways ??= new Map()); if (!all.has(house)) { const quay = quayAt(this.map, house, 'fishing'); all.set(house, quay ? watersAround(this.map, quay.sea, FISH_FAR) : new Map()); } return all.get(house); }
  /** Fish per turn for a house with its circle around `middle`: the more fish are left there, and the closer they are, the more. */
  catchRate(house, middle, p = this.s.current) { return FISH_RATE * this.fishIn(middle, p) / (FISH.rich * WOOD_SQUARES) * (1 - (1 - FISH_LEAST) * (this.fishWays(house).get(middle) ?? FISH_FAR) / FISH_FAR); }
  watersBlocker(w, cell) {
    const { map } = this; if (cell < 0 || map.terrain[cell]) return 'land'; if (!this.seen[cell]) return 'fog';
    if (this.owner[cell] !== w.player && this.owner[cell] !== NOBODY) return this.sight()[cell] ? 'rival' : 'hidden'; if (!this.fishWays(w.cell).has(cell)) return 'far'; if (this.outside(w) && this.frozen(cell)) return 'ice';
    return this.inWay(this.s.workers.filter((x) => x.id !== w.id && x.ground != null && map.grid.distance(x.ground, cell) < FISH_ROOM).map((x) => ({ player: x.player, cell: x.ground })), 'boat');
  }
  /** Take `amount` fish from a circle, evenly from all of its squares. */
  net(w, amount) {
    const cells = this.fishCells(w.ground, w.player), share = 1 - amount / (this.fishIn(w.ground, w.player) || 1);
    for (const c of cells) this.s.waters[c] = { left: Math.max(0, (this.s.waters[c]?.left ?? 1) * share), wait: this.s.players.length };
  }
  /** (In winter fishers walk onto the ice instead, unless their boat is still out.) Is this boat out fishing, where tornados and high waves can sink it? */
  atSea(w) { return !this.onIce(w) && w.trade === 'fish' && w.working && !w.boat && !w.damaged && !w.bell; }
  /** Fishing boats at sea that `lost` holds for sink. Their fishers stay ashore with `boat` -1 until rebuildBoat, also if they move to another house. (Above 0, in older games: so many turns until a free new one is ready.) */
  sinkBoats(lost) { const down = this.s.workers.filter((w) => this.atSea(w) && !w.paused && lost(w.ground)); for (const w of down) w.boat = -1; return down.map((w) => ({ id: w.id, player: w.player, cell: w.ground, cargo: emptyGoods(), boat: true })); }
  /** The best free fishing ground for a house on this shore cell, or null. At sea it has to lie in the waters of player p. Lakes belong to nobody and need no harbor: whoever owns a piece of the shore can fish there. */
  groundFor(cell, p = this.s.current, id = null) {
    const { map } = this, quay = quayAt(map, cell, 'fishing'), lake = !!quay && inLake(map, quay.sea); if (!quay || (!lake && !this.s.harbors.some((h) => h.player === p && h.stage >= BUILD_TURNS && !this.lakeHarbor(h)))) return null;
    const others = this.s.workers.filter((w) => w.id !== id && w.ground != null).map((w) => w.ground); let best = null, most = -Infinity;
    for (const [i, d] of watersAround(map, quay.sea, FISH_REACH)) {
      if ((this.owner[i] !== p && !(lake && this.owner[i] === NOBODY)) || others.some((c) => map.grid.distance(c, i) < FISH_ROOM)) continue;
      const v = this.fishIn(i, p) / FISH.plain / WOOD_SQUARES * 2 - Math.abs(d - 0.5); if (v > most) { most = v; best = i; } // rich water first, then one a little way out
    }
    return best;
  }
  /** All fishing boats, for drawing: [{ id: worker, player, house, ground }] */
  fishing() { return this.s.workers.filter((w) => w.working && w.trade === 'fish').map((w) => ({ id: w.id, player: w.player, house: w.cell, ground: this.onIce(w) ? this.iceSpot(w) : w.ground, boat: !w.boat && !w.paused, ...(w.bell && { home: true }), ...(this.outside(w) && { stay: true }), ...(this.onIce(w) && { ice: true, works: !w.paused && !w.damaged, stuck: w.iced != null }) })); }
  /** Waters that aren't full, for drawing: [{ cell, fish: share that is left }] */
  fishStock() { return Object.entries(this.s.waters).map(([c, x]) => ({ cell: +c, fish: x.left })); }
  harbor(id) { return this.s.harbors.find((h) => h.id === id); }
  harborsOf(p) { return this.s.harbors.filter((h) => h.player === p); }
  /** Why no harbor can stand on this cell (null = it can). Doesn't look at the price. 'road' = one of your roads still has to be built up to it. */
  harborBlocker(cell, p = this.s.current) {
    const { map, s } = this;
    if (cell < 0 || !this.seen[cell]) return 'fog';
    if (map.cliff?.[cell]) return 'cliff'; // harbors need a beach
    const quay = quayAt(map, cell, 'harbor'); if (!quay) return 'shore';
    if (this.owner[cell] !== p) return this.owner[cell] === NOBODY || !this.sight(p)[cell] ? 'border' : 'rival land';
    if (![NOBODY, p].includes(this.owner[quay.sea])) return this.sight(p)[quay.sea] ? 'rival waters' : 'hidden';
    const why = this.inWay(this.townsNear(cell, QUAY_ROOM), 'settlement', p) ?? this.inWay(s.harbors.filter((h) => map.grid.distance(h.cell, cell) < HARBOR_DISTANCE), 'harbor', p) ?? this.houseNear(cell, null, p); if (why) return why;
    if (this.fieldAt(cell)) return 'field';
    const here = s.roads.filter((r) => r.cells.includes(cell)); if (!here.length) return 'road';
    return here.length === 1 && here[0].player === p && here[0].cells.at(-1) === cell ? null : 'crossing'; // it stands where a road ends
  }
  /** All that a harbor on this cell takes: { blocker, road, cost, ok }, as in townPlan. */
  harborPlan(cell, p = this.s.current) { return this.sitePlan('harbor', this.harborBlocker(cell, p), cell, p); }
  sitePlan(kind, blocker, cell, p) {
    let road = null;
    if (blocker === 'road') {
      road = kind === 'lighthouse' && this.onEdge(cell) ? this.map.grid.within(cell, LIGHT_PATH).filter((c) => roadAllowed(this.map, c)).filter((c) => !this.network(p).has(c)).map((c) => this.roadTo(c)).filter(Boolean).sort((a, b) => a.squares - b.squares)[0] ?? null : this.roadTo(cell); if (road) blocker = null;
    }
    if (blocker) return { blocker, road: null, cost: null, ok: false };
    const cost = { ...COSTS[kind] }; if (road) for (const [r, n] of Object.entries(road.cost)) cost[r] = (cost[r] ?? 0) + n;
    return { blocker, road, cost, ok: this.active && has(this.stock(p, this.map.island[cell]), cost) };
  }
  /** The towns whose goods count: all of player p, or only those that share the goods of `island`. */
  payers(p, island) { return this.settlementsOf(p).filter((t) => island == null || this.store(t.island) === this.store(island)); }
  canHarbor(p = this.s.current, island = null) { return this.active && this.payers(p, island).some((t) => has(this.stock(p, t.island), COSTS.harbor)); }
  /** Build a harbor, and first the road to it if there is none yet. One undo takes back both. */
  buildHarbor(cell) { return this.buildSite('harbor', this.harborPlan(cell), cell); }
  buildSite(kind, plan, cell) {
    const p = this.s.current; if (!plan.ok) return null;
    if (plan.road) { const road = this.buildRoad(plan.road.cells.at(-1)); if (road.stopped) return { road, stopped: true }; if (this.s.winner != null) return { road: plan.road }; } else this.remember();
    const island = this.map.island[cell], site = { id: this.s.nextId++, player: p, cell, island, stage: 0 };
    pay(this.stock(p, island), COSTS[kind]);
    this.s[`${kind}s`].push(site);
    return { [kind]: site, road: plan.road };
  }
  lighthouse(id) { return this.s.lighthouses.find((h) => h.id === id); }
  /** Why no lighthouse can stand on this cell, as in harborBlocker. It may stand on a cliff. */
  lighthouseBlocker(cell, p = this.s.current) {
    const { map, s } = this; if (cell < 0 || !this.seen[cell]) return 'fog'; if (!lighthouseAt(map, cell) || !map.grid.touching(cell, []).some((i) => map.terrain[i] === WATER && !inLake(map, i))) return 'shore'; // (at the sea, not at a lake)
    if (this.owner[cell] !== p) return this.owner[cell] === NOBODY || !this.sight(p)[cell] ? 'border' : 'rival land';
    const why = this.inWay(this.townsNear(cell, SHOP_ROOM), 'settlement', p) ?? this.houseNear(cell, null, p); if (why) return why; if (this.fieldAt(cell)) return 'field';
    if (this.onEdge(cell)) return s.roads.some((r) => r.player === p && r.cells.some((c) => map.grid.distance(c, cell) <= LIGHT_PATH)) ? null : 'road';
    const here = s.roads.filter((r) => r.cells.includes(cell)); if (!here.length) return 'road'; return here.length === 1 && here[0].player === p && here[0].cells.at(-1) === cell ? null : 'crossing';
  }
  /** Is this the edge of a cliff, where no road gets? A lighthouse there only needs a road close by. */
  onEdge(cell) { return !!this.map.cliff?.[cell] && !roadAllowed(this.map, cell); }
  lighthousePlan(cell, p = this.s.current) { return this.sitePlan('lighthouse', this.lighthouseBlocker(cell, p), cell, p); }
  canLighthouse(p = this.s.current, island = null) { return this.active && this.payers(p, island).some((t) => has(this.stock(p, t.island), COSTS.lighthouse)); }
  /** Build a lighthouse, and first the road to it, as buildHarbor. */
  buildLighthouse(cell) { return this.buildSite('lighthouse', this.lighthousePlan(cell), cell); }
  growLighthouses(p) { const done = this.s.lighthouses.filter((h) => h.player === p && h.stage < BUILD_TURNS && ++h.stage >= BUILD_TURNS); for (const h of done) look(this.map, this.maps[p], h.cell, LIGHT_SIGHT); return done; } // (its light also explores what lies around it)
  /** Why this fisher can't get a new boat now: 'whole' (it didn't sink), 'goods', 'turn', or null. */
  boatBlocker(id) {
    const w = this.worker(id); if (!this.active || w?.player !== this.s.current) return 'turn'; if (w.trade !== 'fish' || !w.working || !(w.boat < 0)) return 'whole';
    return has(this.stock(w.player, this.map.island[w.cell]), BOAT) ? null : 'goods';
  }
  /** A new boat for a fisher whose boat sank. It is out at once and brings fish from the next turn. The house may still need a repair of its own. */
  rebuildBoat(id) { if (this.boatBlocker(id)) return false; this.remember(); const w = this.worker(id); pay(this.stock(w.player, this.map.island[w.cell]), BOAT); w.boat = 0; return true; }
  /** Ring the bell of one fisher: the boat comes home at once. It stays there, turn after turn, until releaseBoat: safe, but without any fish. On lakes it is the same: no waves or tornados get there, but the ice does. */
  ringBell(id) {
    const w = this.worker(id); if (!this.active || w?.player !== this.s.current || this.winter || !this.atSea(w) || w.paused) return false;
    this.remember(); this.worker(id).bell = true; return true;
  }
  /** The boat that the bell called home sails out and fishes again. */
  releaseBoat(id) { const w = this.worker(id); if (!this.active || w?.player !== this.s.current || !w.bell) return false; this.remember(); this.worker(id).bell = false; return true; }
  /** Where new ships of this harbor float. */
  quayOf(id) { return quayAt(this.map, this.harbor(id).cell, 'harbor').sea; }
  /** Does this harbor lie at a lake? Then its ships stay on that lake, no merchants come, and it claims no water: lakes belong to nobody. */
  lakeHarbor(h) { return this.waterAt(h) > 0; }
  /** The water at a harbor: 0 = the sea, 1, 2, … = a lake. Harbors with the same number are connected by water, whoever owns them. */
  waterAt(h) { return waterOf(this.map, quayAt(this.map, h.cell, 'harbor')?.sea ?? -1); }
  /** Does a ship lie at this harbor? Not if only a strip of land lies between them. */
  moored(x, h) { if (this.map.grid.distance(h.cell, x.cell) > HARBOR) return false; const w = this.waterAt(h); return w < 0 || w === waterOf(this.map, x.cell); }
  /** At the start of their owner's turn, harbors go on being built. A finished one at the sea claims its waters. Returns the harbors that were finished. */
  growHarbors(p) {
    const done = this.harborsOf(p).filter((h) => h.stage < BUILD_TURNS && ++h.stage >= BUILD_TURNS);
    for (const h of done) { if (!this.lakeHarbor(h)) claimSea(this.map, this.owner, p, this.quayOf(h.id), WATERS); look(this.map, this.maps[p], h.cell); this.changed(); }
    return done;
  }

  // ---------- refineries ----------
  refinery(home, slot) { return this.settlement(home)?.refineries.find((r) => r.slot === slot) ?? null; }
  /** Who works in a refinery: { worker, inside }, or null. inside = false while they are still on the way. */
  staffOf(town, slot) { const w = this.s.workers.find((x) => x.slot === slot && (x.town ?? x.home) === town); return w ? { worker: w, inside: this.inTown(w, town) } : null; }
  /** The refinery where a worker works or is going to work, or null. */
  jobOf(w) { return w.slot == null ? null : this.refinery(w.town ?? w.home, w.slot); }
  /** The free worker who gets to this settlement first, from any town on the island: { worker, turns }, or null. */
  helper(id) {
    const t = this.settlement(id); let best = null;
    for (const w of this.idle(t.player)) { const turns = w.cell === t.cell ? 0 : this.turnsTo(w.cell, t.cell, t.player); if (turns != null && (!best || turns < best.turns)) best = { worker: w, turns }; }
    return best;
  }
  /** Is this worker in their hometown (or another one), not on the way? */
  inTown(w, town = w.home) { return w.target == null && !w.working && !w.build && w.cell === this.settlement(town)?.cell; }
  /** Workers without any work. */
  idle(p = this.s.current) { return this.workersOf(p).filter((w) => !w.working && !w.build && w.slot == null && !w.crew); }
  freeSlots(t) { return SLOTS[t.kind] - t.buildings.length - t.refineries.filter((r) => r.good !== 'silo').length; }
  /** Everything that is built onto a settlement: refineries, other buildings and homes. */
  works(t) { return [...t.refineries, ...t.buildings, ...(t.homes ?? [])]; }
  /** Is there a place, and are there goods, for a refinery? */
  canRefinery(id) { const t = this.settlement(id); return this.active && !!t && t.player === this.s.current && this.freeSlots(t) > 0 && has(this.stock(t.player, t.island), COSTS.refinery); }
  /** Cells under the refineries and other buildings of all settlements. No road can cross them. */
  refineryCells() { return new Set(this.s.settlements.flatMap((t) => this.works(t).flatMap((r) => r.cells))); }
  /** Where a refinery for `good`, one of BUILDINGS by its kind, or a 'home', can be built onto a settlement: [{ tiles, cells }], the most natural place first. */
  refinerySpots(id, good) {
    const t = this.settlement(id), { map, s } = this; if (!t || !(RAW_OF[good] || BUILDINGS[good] || good === 'home')) return [];
    const roads = new Set(s.roads.flatMap((r) => r.cells)), other = this.refineryCells(), shops = this.houseSpots(), own = new Set(this.works(t).flatMap((r) => r.cells)); // (tiles next to each other share cells)
    const towns = s.settlements.filter((x) => x !== t).map((x) => x.cell);
    const free = (c) => this.owner[c] === t.player && map.buildable[c] && siteAllowed(map, c) && !roads.has(c) && !this.fieldAt(c) && !shops.some((h) => map.grid.distance(h, c) < SHOP_ROOM) && !s.harbors.some((h) => map.grid.distance(h.cell, c) < QUAY_ROOM) && (!other.has(c) || own.has(c)) && !towns.some((x) => map.grid.distance(x, c) < 0.35);
    return extensionSpots(map, t.cell, good === 'home' ? HOME_SIZE : good, this.works(t).flatMap((r) => r.tiles), free);
  }
  /** Add a refinery that makes `good` ('timber', …) to a settlement, on `spot` (one of refinerySpots). A free worker who rests there takes the job. */
  buildRefinery(id, good, spot = null) {
    if (!RAW_OF[good] || !this.canRefinery(id)) return null;
    const spots = this.refinerySpots(id, good); spot = spot ? spots.find((a) => String(a.tiles) === String(spot.tiles)) : spots[0]; if (!spot) return null;
    this.remember();
    const t = this.settlement(id), slot = this.nextSlot(t);
    pay(this.stock(t.player, t.island), COSTS.refinery);
    const r = { slot, good, stage: 0, paused: false, ...spot }; t.refineries.push(r);
    const w = this.idle(t.player).find((x) => x.target == null && x.cell === t.cell); if (w) Object.assign(w, { slot, town: t.id === w.home ? null : t.id });
    return { refinery: r, worker: w ?? null };
  }
  // ---------- other buildings of towns ----------
  building(id) { for (const t of this.s.settlements) for (const b of t.buildings) if (b.id === id) return b; return null; }
  /** The town where a building stands. */
  townOf(id) { return this.s.settlements.find((t) => t.buildings.some((b) => b.id === id)); }
  /** Is this building finished and whole? */
  intact(b) { return b.stage >= BUILD_TURNS && !b.damaged; }
  /** What the buildings of a town add together to 'offense', 'happiness', … (see BUILDINGS). */
  effect(t, what) { return sum(t.buildings.map((b) => (this.intact(b) && BUILDINGS[b.kind][what] * (b.level ?? 1)) || 0)); }
  /** Another story costs as much as the building, with timber and pottery instead of wood and bricks, and UNIT crystals on top. */
  growCost(b) { const out = {}; for (const [r, n] of [...Object.entries(BUILDINGS[b.kind].cost), ['crystal', UNIT]]) { const k = { wood: 'timber', brick: 'pottery' }[r] ?? r; out[k] = (out[k] ?? 0) + n; } return out; }
  /** Why a building can't get another story now: 'turn', 'never' (this kind stays as it is), 'top', 'city' (only cities do that), 'busy', 'damaged', 'goods', or null. */
  growBlocker(id) {
    const b = this.building(id), t = b && this.townOf(id); if (!this.active || !b || t.player !== this.s.current) return 'turn'; if (!BUILDINGS[b.kind].grows) return 'never'; if ((b.level ?? 1) >= LEVELS) return 'top';
    return t.kind !== 'city' ? 'city' : b.rising || b.stage < BUILD_TURNS ? 'busy' : b.damaged ? 'damaged' : has(this.stock(t.player, t.island), this.growCost(b)) ? null : 'goods';
  }
  /** Add a story. The building goes on working meanwhile. */
  growBuilding(id) { if (this.growBlocker(id)) return null; this.remember(); const b = this.building(id), t = this.townOf(id); pay(this.stock(t.player, t.island), this.growCost(b)); b.rising = BUILD_TURNS; return b; }
  /** The finished harbor that the markets of a town bring merchants to: the closest own one at the sea on islands that share goods, or null. */
  marketHarbor(t) { return this.s.harbors.filter((h) => h.player === t.player && h.stage >= BUILD_TURNS && !this.lakeHarbor(h) && this.store(h.island) === this.store(t.island)).reduce((a, b) => (a && this.map.grid.distance(a.cell, t.cell) <= this.map.grid.distance(b.cell, t.cell) ? a : b), null); }
  /** Do wells or fountains keep fire from damaging what stands on this cell? */
  guarded(cell) { return this.s.settlements.some((t) => t.buildings.some((b) => BUILDINGS[b.kind].guard && this.intact(b) && b.cells.some((c) => this.map.grid.distance(c, cell) <= (BUILDINGS[b.kind].guard + 0.5) * this.map.grid.cell))); }
  /** Why a building of this kind can't be added now: 'turn', 'city' (only cities have it), 'full', 'goods', or null. Whether it fits on the ground: see refinerySpots. */
  buildingBlocker(id, kind) {
    const t = this.settlement(id), b = BUILDINGS[kind]; if (!this.active || !b || t?.player !== this.s.current) return 'turn';
    return b.needs && b.needs !== t.kind ? 'city' : this.freeSlots(t) < 1 ? 'full' : has(this.stock(t.player, t.island), b.cost) ? null : 'goods';
  }
  // ---------- firefighters: workers at a well or fountain, see firefighting.js ----------
  /** The worker at this well or fountain, or null. */
  crewOf(id) { return crewOf(this, id); }
  atPost(w) { return atPost(this, w); }
  /** Where a worker sets off: whoever stands at a well is in that town. */
  base(w) { return this.atPost(w) ? this.townOf(w.crew.post).cell : w.cell; }
  /** Takes a worker out of whatever they do. They walk home. */
  sendHome(w) { sendHome(this, w); }
  postBlocker(id) { return postBlocker(this, id); }
  setPost(worker, id) { return setPost(this, worker, id); }
  spotBlocker(worker, cell) { return spotBlocker(this, worker, cell); }
  spotPlan(worker, cell) { return spotPlan(this, worker, cell); }
  setSpot(worker, cell) { return setSpot(this, worker, cell); }
  /** { x, z, r }: how far a well or fountain reaches. */
  circleOf(b) { return circleOf(this, b); }
  /** The squares a firefighter has chosen to put out next. */
  spotOf(w) { const b = w.crew?.spot != null && this.building(w.crew.post); return b ? squaresAt(this, b, w.crew.spot) : []; }
  squaresAt(b, cell) { return squaresAt(this, b, cell); }
  /** The finished wells and fountains of player p that a fire they see burns close to. */
  alarms(p = this.s.current) { return this.settlementsOf(p).flatMap((t) => t.buildings.filter((b) => fights(b) && this.intact(b) && threatened(this, b, p))); }
  /** Add one of BUILDINGS to a settlement, on `spot` (one of refinerySpots). */
  addBuilding(id, kind, spot = null) {
    if (this.buildingBlocker(id, kind)) return null; const spots = this.refinerySpots(id, kind); spot = spot ? spots.find((a) => String(a.tiles) === String(spot.tiles)) : spots[0]; if (!spot) return null;
    this.remember(); const t = this.settlement(id), b = { id: this.s.nextId++, kind, stage: 0, damaged: false, ...spot }; pay(this.stock(t.player, t.island), BUILDINGS[kind].cost); t.buildings.push(b); return b;
  }

  /** Send a worker to a refinery of any own town on the island, `town` (their hometown if left out); from elsewhere they first travel there. slot null = home without work. */
  staff(id, slot = null, town = null) {
    const w = this.worker(id), t = w && this.settlement((slot != null && town) || w.home);
    if (!this.active || !t || w.player !== this.s.current || t.player !== w.player || (slot != null && ((this.refinery(t.id, slot)?.good ?? 'silo') === 'silo' || this.staffOf(t.id, slot)))) return null;
    const at = this.base(w); if (slot == null && (w.target ?? w.cell) === t.cell && w.slot == null && !w.crew) return null;
    if (at !== t.cell && this.turnsTo(at, t.cell) == null) return null;
    this.remember(); w.cell = at;
    Object.assign(w, { crew: null, slot, town: t.id === w.home ? null : t.id, target: w.cell === t.cell ? null : t.cell, working: false, build: false, stage: 0, trade: null, ground: null, paused: false, bell: false });
    return { turns: w.target == null ? 0 : this.turnsTo(w.cell, t.cell) };
  }
  pause(id, slot) { const r = this.refinery(id, slot); if (!this.active || !r || r.good === 'silo' || this.settlement(id).player !== this.s.current) return false; this.remember(); r.paused = !r.paused; return true; }

  /** A worker stops or resumes the work in their workshop. They stay there, and nothing is brought in or used up. */
  pauseWork(id) { const w = this.worker(id); if (!this.active || !w?.working || w.player !== this.s.current) return false; this.remember(); w.paused = !w.paused; return true; }

  // ---------- taking down ----------
  /** What a click on this cell would remove: { what, text: after “Remove:”, note, tiles: cells, refund, warning, blocker: a sentence why not }, or null if nothing of the current player stands there. Changes nothing. */
  demolishAt(cell) { return demolishAt(this, cell); }
  /** Remove it. Half of its price comes back. Returns the same as demolishAt, or null. */
  demolish(cell) { return demolish(this, cell); }

  // ---------- homes ----------
  /** Workers who have a home in a settlement: one per story. */
  beds(t) { return sum((t.homes ?? []).map((h) => h.stories)); }
  /** Can one more worker live here: is there an empty home, a home that can get another story, or ground for a new one? */
  canHouse(id, p = this.s.current) { const t = this.settlement(id); return !!t && t.player === p && this.residents(t) < ROOM[t.kind] && (this.beds(t) > this.residents(t) || this.lowHomes(t).length > 0 || this.refinerySpots(id, 'home').length > 0); }
  /** Homes that can get another story. */
  lowHomes(t) { return t.homes.filter((h) => h.tiles.length && h.stories < HOME_STORIES[t.kind]); }
  /** What a home for the next worker costs: nothing if one stands empty. */
  homeCost(id) { const t = this.settlement(id); return this.beds(t) > this.residents(t) ? {} : HOME_COST[t.kind]; }
  /** Why no worker can be added now: 'turn', 'full' (ROOM), 'gloomy' (nobody wants to live in such an unhappy town), 'goods', or null. Whether there is ground for a new home: see refinerySpots(id, 'home'). */
  homeBlocker(id) { const t = this.settlement(id); return !this.active || t?.player !== this.s.current ? 'turn' : this.residents(t) >= ROOM[t.kind] ? 'full' : gloomy(t) ? 'gloomy' : has(this.stock(t.player, t.island), this.homeCost(id)) ? null : 'goods'; }
  /** One more story for free: on a low home, or on new ground first (`apart`). Where nothing fits, people live in the middle of the town. */
  raiseHome(t, apart = false) {
    const low = this.lowHomes(t)[0], spot = low && !apart ? null : this.refinerySpots(t.id, 'home')[0]; if (spot) t.homes.push({ id: this.s.nextId++, stories: 1, ...spot }); else if (low) low.stories++;
    else { const inside = t.homes.find((h) => !h.tiles.length); if (inside) inside.stories++; else t.homes.push({ id: this.s.nextId++, stories: 1, tiles: [], cells: [] }); }
  }
  /** Pay for the next worker's home, where it fits best, unless one stands empty. */
  moveIn(t) { if (this.beds(t) > this.residents(t)) return; pay(this.stock(t.player, t.island), this.homeCost(t.id)); this.raiseHome(t); }
  /** A new worker for a settlement, in an empty home if there is one. Otherwise `where` = the id of a home that gets another story, or one of refinerySpots(id, 'home'). Returns { worker, home: null if one stood empty }, or null. */
  addHome(id, where = null) {
    if (this.homeBlocker(id)) return null; let t = this.settlement(id), home = null;
    if (this.beds(t) <= this.residents(t)) {
      const low = this.lowHomes(t).find((h) => h.id === where), spot = !low && where?.tiles && this.refinerySpots(id, 'home').find((a) => String(a.tiles) === String(where.tiles)); if (!low && !spot) return null;
      this.remember(); pay(this.stock(t.player, t.island), this.homeCost(id)); if (low) { low.stories++; home = low; } else t.homes.push(home = { id: this.s.nextId++, stories: 1, ...spot });
    } else this.remember();
    return { worker: this.addWorker(t), home };
  }
  /** Give crystals to the people of a town, enough for 1 point of offense. (t.crystals counts these points.) */
  giveCrystal(id) {
    const t = this.settlement(id); if (!this.active || t?.player !== this.s.current || this.stock(t.player, t.island).crystal < CRYSTAL) return false;
    this.remember(); this.stock(t.player, t.island).crystal -= CRYSTAL; t.crystals++; return true;
  }

  // ---------- riders ----------
  rider(id) { return this.s.riders.find((r) => r.id === id); }
  canRider(home) { const t = this.settlement(home); return this.active && !!t && t.player === this.s.current && has(this.stock(t.player, t.island), COSTS.rider); }
  buildRider(home) {
    if (!this.canRider(home)) return null;
    this.remember();
    const t = this.settlement(home), r = { id: this.s.nextId++, player: t.player, cell: t.cell, target: null, hp: HEALTH, home, warned: 0 };
    pay(this.stock(t.player, t.island), COSTS.rider);
    this.s.riders.push(r);
    return r;
  }
  /** The way a rider would take to a cell, as far as their player knows: { cells, turns }, or null. turns: 1 = still in this turn. The target may lie in the fog. */
  rideWay(id, cell) { const r = this.rider(id), way = r && cell >= 0 && cell !== r.cell ? findRide(this.ground, r.cell, cell, this.ownRoads(r.player), this.ferry(), this.maps[r.player]) : null; return way && { cells: way.cells, cost: way.turns, turns: Math.max(1, Math.ceil((r.used ?? 0) + way.turns / RIDER_PACE - 1e-6)) }; }
  /** Send a rider to any place on land, also an unexplored one, or to the house of a rival's worker or a rival's town to turn them. They set off at once. They don't follow a worker who moves away. */
  ride(id, cell) {
    const r = this.rider(id), way = this.active && r?.player === this.s.current ? this.rideWay(id, cell) : null;
    if (!way) return null;
    this.remember();
    r.target = cell; r.due = way.cost + DETOUR;
    return { turns: way.turns, ...this.setOff(r) };
  }
  /** The rival's worker whose house this rider has reached (null = none). */
  visited(id) { const r = this.rider(id); return (r && this.s.workers.find((w) => w.working && w.player !== r.player && w.cell === r.cell)) ?? null; }
  /** The owner of a worker or town has one turn to react after a rider got there. */
  tooEarly(r) { return this.tick - r.warned < this.s.players.length; }
  canWinOver(id, home) {
    const r = this.rider(id), w = this.visited(id);
    return this.active && !!w && r.target == null && !this.tooEarly(r) && r.player === this.s.current && this.canHouse(home) && this.store(this.settlement(home).island) === this.store(this.map.island[w.cell]) && has(this.stock(r.player, this.settlement(home).island), this.homeCost(home)) && this.crystals() >= this.workerPrice(w);
  }
  /** Win over the worker at the rider's place. They leave their house and set off for settlement `home`. */
  winOver(id, home) {
    if (!this.canWinOver(id, home)) return null;
    this.remember();
    const w = this.visited(id), price = this.workerPrice(w); this.payCrystals(this.s.current, price); this.moveIn(this.settlement(home));
    Object.assign(w, { player: this.s.current, home, target: this.settlement(home).cell, working: false, build: false, slot: null, town: null, damaged: false, trade: null, ground: null, paused: false, bell: false });
    return { price, worker: w };
  }

  // ---------- ships ----------
  ship(id) { return this.s.ships.find((x) => x.id === id); }
  shipsOf(p) { return this.s.ships.filter((x) => x.player === p); }
  /** Do high waves flood this harbor? Then no ship can be built there. */
  flooded(harbor) { return this.s.weather.some((w) => w.beach?.includes(harbor.cell)); }
  canShip(harbor) { const h = this.harbor(harbor); return this.active && !!h && !this.flooded(h) && !h.damaged && h.player === this.s.current && h.stage >= BUILD_TURNS && has(this.stock(h.player, h.island), COSTS.ship); }
  /** Build a ship at a finished harbor (by its id). */
  buildShip(harbor) {
    if (!this.canShip(harbor)) return null;
    this.remember();
    const t = this.harbor(harbor), ship = { id: this.s.nextId++, player: t.player, cell: this.quayOf(harbor), target: null, cargo: emptyGoods(), hp: HEALTH };
    pay(this.stock(t.player, t.island), COSTS.ship);
    this.s.ships.push(ship);
    look(this.map, this.seen, ship.cell, SHIP_SIGHT);
    return ship;
  }
  /** The way a ship would take to a cell, as far as anybody knows: { cells, length, turns }, or null. turns: 1 = still in this turn. The target may lie in the fog. */
  passage(id, cell) { const x = this.ship(id), way = x && cell >= 0 && !this.frozen(x.cell) ? findPassage(this.ground, x.cell, cell, this.seen) : null; return way && { ...way, turns: Math.max(1, Math.ceil((x.used ?? 0) + way.length / SAIL - 1e-6)) }; }
  /** Send a ship to a cell. It sets off at once and sails on at the start of your turns until it gets there. */
  sailTo(id, cell) {
    const x = this.ship(id), way = this.active && x?.player === this.s.current ? this.passage(id, cell) : null;
    if (!way) return null;
    this.remember();
    x.target = cell;
    return { turns: way.turns, ...this.setOff(x) };
  }
  /** Forget the rest of the way of a rider or ship. They stay where they are. */
  halt(id) {
    const at = this.rider(id) ?? this.ship(id); if (!this.active || at?.player !== this.s.current || at.target == null) return false;
    this.remember(); const x = this.rider(id) ?? this.ship(id); x.target = null; delete x.due; return true;
  }
  /** Where a rider or ship can still get in this turn, as far as their player knows: a set of cells. */
  within(id) {
    const r = this.rider(id), x = r ?? this.ship(id), left = 1 - (x.used ?? 0);
    return r ? rideReach(this.ground, r.cell, RIDER_PACE * left, this.ownRoads(r.player), this.ferry(), this.maps[r.player]) : sailReach(this.ground, x.cell, this.frozen(x.cell) ? 0 : SAIL * left, this.maps[x.player]);
  }
  /** The own finished harbor or settlement where a ship can load and unload, or null. The closest one, as another island may be right across a narrow strait. */
  dock(id) { const x = this.ship(id), far = (t) => this.map.grid.distance(t.cell, x.cell); return (x && [...this.harborsOf(x.player).filter((h) => h.stage >= BUILD_TURNS && this.moored(x, h)), ...this.settlementsOf(x.player)].filter((t) => far(t) <= HARBOR).sort((a, b) => far(a) - far(b))[0]) ?? null; }
  /** Bring `n` of a good on board, up to HOLD goods in all (n < 0: ashore, where there has to be room for it), from or to the stock of the island where the ship lies. */
  load(id, res, n = 1) {
    const x = this.ship(id), t = this.dock(id);
    if (!this.active || !t || x.player !== this.s.current || !n) return false;
    const st = this.stock(x.player, t.island);
    if (!(n > 0 ? st[res] >= n && sum(x.cargo) + n <= HOLD : x.cargo[res] >= -n && this.free(x.player, t.island) >= -n)) return false;
    this.remember();
    st[res] -= n; x.cargo[res] += n;
    return true;
  }
  shipNear(cell, p = this.s.current) { return this.shipsOf(p).some((x) => this.map.grid.distance(x.cell, cell) <= HARBOR); }
  /** The own ship next to a cell that carries the goods for a town, or null. */
  settlerShip(cell, p = this.s.current) { return this.shipsOf(p).find((x) => this.map.grid.distance(x.cell, cell) <= HARBOR && has(x.cargo, COSTS.town)) ?? null; }
  /** Is this an island where player p has no settlement yet? The first one there comes by ship and needs neither border nor road. */
  landing(cell, p = this.s.current) { return !this.settlementsOf(p).some((t) => t.island === this.map.island[cell]); }
  /**
   * All that a town on this cell takes: { blocker, road, cost, ok }. `road` is the piece of road still missing to connect it (or null),
   * `cost` covers both, `ok` = allowed and paid for. blocker: see townBlocker; 'road' only if no road can get there.
   */
  townPlan(cell, p = this.s.current) {
    let blocker = this.townBlocker(cell, p), road = null;
    if (blocker === 'road') { road = this.roadTo(cell); if (road) blocker = null; }
    if (blocker) return { blocker, road: null, cost: null, ok: false };
    if (this.s.phase === 'setup') return { blocker, road, cost: {}, ok: true };
    const cost = { ...COSTS.town }; if (road) for (const [r, n] of Object.entries(road.cost)) cost[r] = (cost[r] ?? 0) + n;
    const ok = road ? this.active && has(this.stock(p, this.map.island[cell]), cost) : !!this.townSource(cell, p);
    return { blocker, road, cost, ok };
  }
  /** Build a town, and first the road to it if it isn't connected yet. One undo takes back both. */
  foundTown(cell) {
    const plan = this.townPlan(cell); if (!plan.ok) return null;
    if (!plan.road) return this.buildTown(cell);
    const road = this.buildRoad(cell); if (road.stopped) return { road, stopped: true }; if (this.s.winner != null) return { road: plan.road };
    const town = this.buildTown(cell); if (town) this.undoStack.pop();
    return town && { ...town, road: plan.road };
  }
  /** Can the player pay for at least one more square of road, or for a town, on some island? A ship can carry the goods for a town on a new island. */
  canRoad(p = this.s.current, island = null) { const me = this.s.players[p]; return this.active && (me.voucher > 0 || this.payers(p, island).some((t) => has(this.stock(p, t.island), COSTS.road))); }
  canTown(p = this.s.current, island = null) { return this.active && (this.payers(p, island).some((t) => has(this.stock(p, t.island), COSTS.town)) || this.shipsOf(p).some((x) => has(x.cargo, COSTS.town))); }
  /** Does player p have a town that shares its goods with this cell's island? */
  hasStore(cell, p = this.s.current) { const at = this.store(this.map.island[cell]); return this.settlementsOf(p).some((t) => this.store(t.island) === at); }
  /** What pays for a town here: { free }, { stock } or { ship }, or null. Settlers who land where goods are shared use those first. */
  townSource(cell, p = this.s.current) {
    if (this.s.phase === 'setup') return { free: true };
    if (this.landing(cell, p) && !(this.hasStore(cell, p) && this.shipNear(cell, p) && has(this.stock(p, this.map.island[cell]), COSTS.town))) { const ship = this.settlerShip(cell, p); return ship && { ship }; }
    const st = this.stock(p, this.map.island[cell]);
    return has(st, COSTS.town) ? { stock: st } : null;
  }

  /** At the start of their owner's turn, workers travel on or go on building. Returns [{ id, cells, arrived, stage, built }] for drawing. */
  moveWorkers(p) {
    const roads = this.ownRoads(p), moves = [];
    for (const w of this.workersOf(p)) {
      if (w.crew) continue; // (firefighters move at the end of the turn, see endTurn)
      if (w.target != null) { const m = this.step(w, roads, 1); if (m.arrived && w.build) w.stage = 0; moves.push(m); }
      else if (w.build) {
        if (++w.stage >= BUILD_TURNS) Object.assign(w, { build: false, stage: 0, working: true }), this.startField(w);
        moves.push({ id: w.id, cells: [w.cell], arrived: false, stage: w.stage, built: w.working });
      }
    }
    return moves;
  }
  /** One turn of travel for a worker. */
  step(w, roads, pace) {
    const cells = travel(this.ground, w.cell, w.target, roads, pace, this.ferry()); w.cell = cells[cells.length - 1]; for (const c of cells) look(this.map, this.maps[w.player], c, WALK_SIGHT);
    const arrived = w.cell === w.target; if (arrived) w.target = null;
    return { id: w.id, cells, arrived };
  }
  /** Up to `room` turns (at normal speed) of travel for a rider. Whoever can't go on while in a boat goes back to the nearest shore. */
  rideStep(r, roads, room) {
    const map = this.ground, seen = this.maps[r.player], m = rideOn(map, r.cell, r.target, roads, room, this.ferry(), seen, WALK_SIGHT, r.due), goal = r.target; r.cell = m.cells[m.cells.length - 1];
    if (r.due != null) r.due -= m.spent; if (m.arrived || m.blocked) { r.target = null; delete r.due; }
    if (m.blocked && map.terrain[r.cell] === WATER) for (let i = 0, best = Infinity; i < seen.length; i++) if (seen[i] && i !== goal && map.terrain[i] !== WATER) { const d = map.grid.distance(i, r.cell); if (d < best) { best = d; r.target = i; } }
    return m;
  }
  /** A rider or ship goes on towards its target, as far as it still can in this turn. Returns { id, cells, arrived, blocked, ship } for drawing. */
  go(x) {
    const ship = !!x.cargo, pace = ship ? SAIL : RIDER_PACE, out = { id: x.id, cells: [x.cell], arrived: false, blocked: false, ...(ship && { ship }) };
    for (let k = 0; k < 2 && x.target != null; k++) { // (the second time is for a rider who has to turn back to the shore)
      const room = pace * (1 - (x.used ?? 0)), m = ship ? sail(this.ground, x.cell, x.target, this.maps[x.player], room) : this.rideStep(x, this.ownRoads(x.player), room);
      scout(this, x, m.cells); if (ship) { x.cell = m.cells[m.cells.length - 1]; if (m.arrived || m.blocked) x.target = null; }
      x.used = Math.min(1, (x.used ?? 0) + m.spent / pace); out.cells.push(...m.cells.slice(1)); out.arrived = m.arrived; out.blocked ||= m.blocked;
    }
    if (!ship && out.cells.length > 1) x.warned = this.tick; // since when they are where they are now
    return out;
  }
  /** Somebody who just got a target sets off -> { move, found: did they explore anything }. What was explored can't be forgotten, so then nothing before can be undone. */
  setOff(x) {
    const before = this.sight(x.player), old = this.maps[x.player].slice(), move = this.go(x), sight = this.sight(x.player), found = this.maps[x.player].some((v, i) => v !== old[i] || (sight[i] && !before[i])); // (new land, or the light fog has lifted somewhere)
    if (found) this.undoStack = []; return { move, found };
  }
  /** At the start of a player's turn their riders and ships can go a whole turn's way again, and those with a target go on. Returns moves as in `go`. */
  moveTravellers(p) {
    const all = [...this.s.riders, ...this.s.ships].filter((x) => x.player === p); for (const x of all) x.used = 0; delete this.s.scouted[p]; // (where they came through in the last turn, the light fog closes again)
    return all.filter((x) => x.target != null).map((x) => this.go(x));
  }

  // ---------- building ----------
  /** Cells a player's roads can start from. */
  network(p) { const c = new Set(this.settlementsOf(p).map((t) => t.cell)); for (const r of this.roadsOf(p)) for (const i of r.cells) c.add(i); return c; }

  /** Why no town can stand on this cell (null = it can). Doesn't look at the price. */
  townBlocker(cell, p = this.s.current) {
    const { map, s } = this;
    if (cell >= 0 && !this.seen[cell]) return 'fog';
    if (cell < 0 || !map.buildable[cell] || !siteAllowed(map, cell)) return 'land';
    if (tileCells(map, cell, CORE).some((i) => i < 0 || !map.buildable[i] || !siteAllowed(map, i))) return 'land'; // flat ground under the whole town
    let why = this.inWay(s.settlements.filter((t) => map.grid.distance(t.cell, cell) < TOWN_DISTANCE || this.works(t).some((r) => r.cells.some((c) => map.grid.distance(c, cell) < TOWN_SIZE))), 'distance', p); if (why === 'hidden' && this.owner[cell] !== p) why = 'border'; if (why) return why; // (large buildings can stand far out)
    if (this.owner[cell] !== NOBODY && this.owner[cell] !== p) return this.sight(p)[cell] ? 'rival land' : 'border';
    if (s.roads.some((r) => r.player !== p && r.cells.includes(cell))) return this.sight(p)[cell] ? 'rival road' : 'border';
    if ((why = this.inWay(this.houses().filter((x) => map.grid.distance(x.cell, cell) < (this.goodAt(x.cell) === 'wood' ? CLEARING : TOWN_SIZE)), 'house', p))) return why === 'hidden' && this.owner[cell] !== p ? 'border' : why;
    if (tileCells(map, cell, CORE).some((i) => this.fieldAt(i))) return 'field';
    if (s.phase === 'setup') return s.setupTown != null || map.island[cell] !== 0 ? 'setup' : s.startTowns > 1 || this.hasBasics(cell) || !this.anyBasics() ? null : 'basics';
    if (this.landing(cell, p)) return this.settlerShip(cell, p) || (this.hasStore(cell, p) && this.shipNear(cell, p)) ? null : 'ship';
    if (this.owner[cell] !== p) return 'border';
    return this.roadsOf(p).some((r) => r.cells.includes(cell)) ? null : 'road';
  }
  /** Would a starting town here have land for everything that roads and towns are made of? Without it a player could get stuck for good. */
  hasBasics(cell) {
    const n = Object.fromEntries(BASICS.map((r) => [r, 0]));
    for (const i of this.map.grid.within(cell, reachFor(START_WORKERS))) { if (this.map.island[i] !== 0 || !this.map.buildable[i] || this.owner[i] !== NOBODY) continue; const r = this.goodAt(i); if (r in n && this.map.grid.distance(i, cell) > (r === 'wood' ? CLEARING : TOWN_SIZE) && siteAllowed(this.map, i)) n[r]++; }
    return BASICS.every((r) => n[r] >= BASICS_ROOM) && this.homesFit(cell);
  }
  /** Is there ground beside a starting town here for the homes of its first workers? */
  homesFit(cell) {
    const { map } = this, taken = [], free = (c) => this.owner[c] === NOBODY && map.buildable[c] && siteAllowed(map, c);
    for (let k = 0; k < START_WORKERS; k++) { const spot = extensionSpots(map, cell, HOME_SIZE, taken, free)[0]; if (!spot) return false; taken.push(...spot.tiles); }
    return true;
  }
  /** Is there any such place left? If not, a starting town may stand anywhere. */
  anyBasics() {
    if (this._basics?.step === this.s.setupStep) return this._basics.any;
    this._basics = { step: this.s.setupStep, any: true }; // (so that townBlocker doesn't come back here)
    let any = false; for (let i = 0; !any && i < this.map.grid.count; i++) any = this.map.island[i] === 0 && this.hasBasics(i) && this.townBlocker(i) === null;
    return (this._basics.any = any);
  }
  buildTown(cell) {
    const p = this.s.current, setup = this.s.phase === 'setup', island = this.map.island[cell];
    if (this.s.winner != null || this.townBlocker(cell)) return null;
    const from = this.townSource(cell); if (!from) return null;
    this.remember();
    const spotted = this.spotted(p); if (from.stock) pay(from.stock, COSTS.town);
    const t = { id: this.s.nextId++, player: p, founder: p, cell, island, kind: 'town', reach: 0, crystals: 0, happy: HAPPY_START, gift: { bread: UNIT, cheese: 0, smokedfish: 0, firewood: giftMost('firewood') }, refineries: [], buildings: [], homes: [], silos: [{ level: setup ? SILO_START : SILO_NEW, stage: BUILD_TURNS, given: setup ? SILO_START : SILO_NEW, ...(setup && !this.settlementsOf(p).length && { extra: SILO_FIRST }) }] };
    t.name = suggestName(this.s.settlements, t); this.s.settlements.push(t); this.s.capitals[p] ??= t.id; this.player.from ??= island;
    const people = setup && this.s.startTowns === 1 ? START_WORKERS : 1; for (let k = 0; k < people; k++) this.addWorker(t);
    t.reach = reachFor(people, t.kind);
    look(this.map, this.seen, cell);
    const claimed = claimLand(this.map, this.owner, p, cell, t.reach);
    this.changed(); for (let k = 0; k < people; k++) this.raiseHome(t, true); // everybody starts with a home of their own
    if (from.ship) { const st = this.stock(p, island), { cargo } = from.ship; pay(cargo, COSTS.town); for (const r of RESOURCES) { const k = Math.min(cargo[r], Math.floor(this.free(p, island))); st[r] += k; cargo[r] -= k; } } // the settlers unload the rest, as far as it fits
    if (setup) {
      this.s.setupTown = t.id;
      if (this.s.setupStep >= this.setupOrder.length - this.s.players.length) {
        const lands = new Set(claimed.filter((i) => !this.map.river?.[i] && !this.cleared(i)).map((i) => this.goodAt(i)));
        for (const res of lands) this.stock(p, island)[res] += UNIT;
      }
    }
    this.checkWinner(); this.uncover(p, spotted);
    return { settlement: t, claimed };
  }

  canCity(id) { const t = this.settlement(id); return this.active && !!t && t.player === this.s.current && t.kind === 'town' && has(this.stock(t.player, t.island), COSTS.city); }
  buildCity(id) {
    if (!this.canCity(id)) return null;
    this.remember();
    const t = this.settlement(id);
    pay(this.stock(t.player, t.island), COSTS.city);
    t.kind = 'city'; if (this.canHouse(id)) { if (this.beds(t) <= this.residents(t)) this.raiseHome(t); this.addWorker(t); } // the first worker of the city comes with a home, if there is room for one
    this.checkWinner();
    return { settlement: t };
  }

  /** The road that would be built to `target`: { cells, length, squares, packs, bridges: river squares that need a new one, used, cost, ok, left }, or null if there is no way.
   *  On one of the player's own roads it is the link to the square beside it, if no road joins the two yet.
   *  packs = what has to be paid for; used, left = squares of the voucher before and after; the voucher is always smaller than a pack. */
  roadTo(target, from = null) {
    const p = this.s.current, { map, s } = this, setup = s.phase === 'setup';
    if (target < 0 || !this.seen[target] || !roadAllowed(map, target) || s.winner != null || (setup && (s.setupTown == null || s.setupRoads >= SETUP_ROADS))) return null;
    const known = this.roadLimits(p); if (known.houses.has(target)) return null;
    const starts = setup ? this.setupNetwork() : this.network(p); for (const h of [...s.harbors, ...s.lighthouses]) starts.delete(h.cell); // (roads end at a harbor or lighthouse)
    if (from != null && !starts.has(from)) return null;
    const rules = { from, ...known };
    const way = starts.has(target) ? (setup || from != null ? null : joinRoad(map, this.roadsOf(p), starts, target, rules)) : planRoad(map, starts, target, rules); // on an own road: a link to a neighbour that no road leads to yet
    return way && this.roadPrice(way);
  }
  /** What stands in the way of the roads of player p: { houses: no road can go there, blocked(cell), foreign: roads of others }. Only what they can see, or everything. */
  roadLimits(p, all = false) {
    const { s, map } = this, sight = this.sight(p), shows = (c) => all || sight[c], rivals = s.settlements.filter((t) => t.player !== p && (all || this.sees(t, p))).map((t) => t.cell);
    const houses = new Set([...this.houses().filter((x) => x.player === p || shows(x.cell)).map((x) => x.cell), ...s.settlements.filter((t) => all || this.sees(t, p)).flatMap((t) => this.works(t).flatMap((r) => r.cells)), ...this.fields().flatMap((f) => (f.player === p ? f.cells : f.cells.filter(shows)))]);
    return { houses, foreign: new Set(s.roads.filter((r) => r.player !== p).flatMap((r) => r.cells).filter(shows)), blocked: (i) => houses.has(i) || rivals.some((c) => map.grid.distance(c, i) < TOWN_SIZE) };
  }
  /** What a road over these cells costs: see roadTo. */
  roadPrice(way) {
    const p = this.s.current, { map, s } = this, setup = s.phase === 'setup', target = way.cells.at(-1);
    const squares = way.cells.length - 1, voucher = setup ? 0 : s.players[p].voucher, used = Math.min(voucher, squares);
    const packs = setup ? 0 : Math.ceil((squares - used) / ROAD_PACK), cost = times(COSTS.road, packs);
    const crossed = setup ? [] : way.cells.slice(1).filter((c) => map.river?.[c] && !s.roads.some((r) => r.cells.includes(c))), bridges = crossed.length;
    if (bridges && !this.woodless(p)) for (const [r, n] of Object.entries(BRIDGE)) cost[r] = (cost[r] ?? 0) + n * bridges; // (help for players without any wood includes the bridges)
    const ok = setup ? way.length <= ROAD_PIECE * 1.05 : has(this.stock(p, map.island[target]), cost);
    return { ...way, squares, packs, bridges, used, cost, ok, left: voucher - used + (packs * ROAD_PACK - (squares - used)) };
  }
  setupNetwork() { const t = this.settlement(this.s.setupTown); return new Set([t.cell, ...this.s.roads.slice(this.s.roads.length - this.s.setupRoads).flatMap((r) => r.cells)]); }
  /** Lay the road that roadTo plans. If something hidden under the light fog is in its way, it ends right in front of that, costs only as much as that takes, and comes back with `stopped`. */
  buildRoad(target, from = null) {
    let way = this.roadTo(target, from);
    if (!way?.ok) return null;
    const p = this.s.current, setup = this.s.phase === 'setup', { blocked, foreign } = this.roadLimits(p, true), bar = way.cells.findIndex((c, k) => k && (blocked(c) || (foreign.has(c) && foreign.has(way.cells[k - 1])))), stopped = bar > 0;
    if (stopped) { const cells = way.cells.slice(0, bar); if (bar < 2) return null; way = this.roadPrice({ cells, length: routeLength(this.map, cells) }); target = cells.at(-1); }
    const spotted = this.spotted(p); this.remember();
    if (setup) this.s.setupRoads++; else pay(this.stock(p, this.map.island[target]), way.cost);
    const road = { id: this.s.nextId++, player: p, cells: way.cells, ...(setup && { free: true }) };
    this.s.roads.push(road);
    if (!setup) this.player.voucher = way.left;
    this.updateLongest();
    this.checkWinner(); if (stopped) this.undoStack = []; else this.uncover(p, spotted);
    return stopped ? { ...road, stopped } : road;
  }

  // ---------- turns ----------
  /** Without wood and without a woodcutter a player could never build a road to the forest: then the people lay one pack of road for free. */
  needsHelp(p = this.s.current) { return this.s.players[p].voucher < ROAD_PACK && this.woodless(p); }
  woodless(p) { return Object.values(this.s.players[p].stock).every((st) => st.wood < COSTS.road.wood) && !this.workersOf(p).some((w) => (w.working || w.build) && this.goodOf(w) === 'wood' && (!w.working || w.paused || this.yieldOf(w) > 0)); }
  /** What still has to happen before the turn can end (null = it can). */
  /** Whose turn comes after this one. */
  get next() { const { s } = this; return s.phase === 'setup' ? this.setupOrder[s.setupStep + 1] ?? 0 : (s.current + 1) % s.players.length; }
  endTurnBlocker() {
    if (this.s.winner != null) return 'over';
    if (this.s.phase !== 'setup') return null;
    return this.s.setupTown == null ? 'town' : this.s.setupRoads < SETUP_ROADS ? 'road' : null;
  }
  /** Ends the turn and starts the next one. Returns what happened: { moves, arrivals, harbors, lighthouses: finished ones, grown, weather, crews, doused: the firefighters of the player who ends the turn, see fight in firefighting.js, battered: ships that were hit, damaged: buildings, see wreck, income, lost: see spoils, made: see refining, sunk: [{ id, player, cell, cargo, boat }] (player null = a merchant, left: workers who had enough of their town, see leave in loyalty.js, boat = a fishing boat, id = its fisher), merchants: { coming, landed, gone, iced: frozen in since this round } }, or null. moves = of the player who
   *  ends the turn, arrivals = of the next player's workers. */
  endTurn() {
    if (this.endTurnBlocker()) return null;
    const { s } = this, n = s.players.length, struck = []; let crews = { moves: [], doused: [] };
    this.feel(); this.undoStack = []; const turned = s.turned ?? []; delete s.turned; // towns that changed sides in this turn: [{ town, from }]
    let moves = [], season = null; const sunk = []; if (s.phase !== 'setup') struck.push(...this.wearOff(sunk), ...this.whirl((x) => s.tornados.some((t) => this.map.grid.distance(t.cell, x.cell) <= TORNADO_REACH), sunk));
    if (s.phase !== 'setup') sunk.push(...this.sinkBoats((c) => s.tornados.some((t) => this.map.grid.distance(t.cell, c) <= TORNADO_REACH)));
    if (s.phase === 'setup') {
      s.setupTown = null; s.setupRoads = 0;
      if (++s.setupStep < this.setupOrder.length) { s.current = this.setupOrder[s.setupStep]; return { moves, arrivals: [], harbors: [], lighthouses: [], grown: [], weather: null, crews: [], doused: [], battered: [], damaged: [], income: {}, lost: {}, made: [], sunk: [], raids: [], meals: [], left: [], turned: [], loads: [], season: null, merchants: { coming: [], landed: [], gone: [], iced: [] } }; }
      s.phase = 'main'; s.current = 0; s.players.forEach((_, p) => pay(this.stock(p), START_GOODS, 1));
    } else {
      crews = fight(this, s.current); // before the fires spread: they reach the flames where their player has seen them
      s.current = (s.current + 1) % n;
      const before = dayOf(s); if (s.current === 0) { pushBorders(this); s.round++; season = turnSeason(this, before); if (season) sunk.push(...season.sunk); } moves = this.moveTravellers(s.current); if (s.current === 0) sunk.push(...this.moveTornados(struck));
      for (const c in s.ash) if (--s.ash[c] <= 0) delete s.ash[c]; s.lush = s.lush.filter((l) => --l.turnsLeft > 0);
      s.weather = s.weather.filter((w) => { if (w.lit) { this.burnOn(w); return Object.keys(w.lit).length > 0; } if (--w.turnsLeft > 0) return true; if (w.kind === 'flood') s.lush.push(this.richSoil(w.cell)); return false; });
      for (const c in s.waters) { const x = s.waters[c]; if (x.wait > 0) x.wait--; else if ((x.left += 1 / (FISH_REST * n)) >= 1) delete s.waters[c]; }
      for (const c in s.trees) if (--s.trees[c].turnsLeft <= 0) delete s.trees[c];
    }
    const merchants = s.current === 0 ? this.moveMerchants() : { coming: [], landed: [], gone: [], iced: [] };
    const raids = s.current === 0 && s.phase !== 'setup' ? this.movePirates(sunk) : [];
    const lighthouses = this.growLighthouses(s.current), harbors = this.growHarbors(s.current), arrivals = this.moveWorkers(s.current), grown = this.growBorders(s.current), weather = this.breakWaves() ?? this.strikeWeather(), battered = [...struck, ...this.batter(sunk)], damaged = this.wreck(), loads = rolled(this, s.current), income = this.income(s.current, loads), lost = this.spoils(s.current, income), made = this.refining(s.current, income, lost);
    { const struck = this.struckCells(), net = ways(this, s.current), at = this.workersOf(s.current).filter((w) => w.working && route(this, w.cell, s.current, net)), cut = at.filter((w) => (w.area != null || w.trade === 'fish') && this.yieldOf(w, struck)).map((w) => [w, this.yieldOf(w, struck)]);
      for (const w of at) w.rest = this.harvest(w, struck).rest;
      const standing = this.standing(struck); for (const [w, n] of cut) if (w.trade === 'fish') this.net(w, n); else this.fell(w, n, standing); }
    for (const x of loads) x.id ??= s.nextId++; s.loads = [...s.loads.filter((x) => x.player !== s.current), ...loads];
    for (const w of this.workersOf(s.current)) if (w.boat > 0) w.boat--;
    for (const [island, goods] of Object.entries(income)) pay(this.stock(s.current, island), goods, 1);
    for (const [island, goods] of Object.entries(lost)) pay(this.stock(s.current, island), goods);
    if (this.needsHelp()) this.player.voucher = ROAD_PACK;
    for (const m of made) { const st = this.stock(s.current, m.island); st[RAW_OF[m.good]] -= m.amount; st[m.good] += m.amount; const r = this.refinery(m.home, m.slot); if (m.rest) r.rest = m.rest; else delete r.rest; }
    const meals = s.round > 1 ? serve(this, s.current) : []; // (everybody can choose the gifts first; what the refineries just made can be given, too)
    const left = leave(this, s.current, meals);
    for (const t of this.settlementsOf(s.current)) for (const r of [...this.works(t), ...t.silos]) if (r.rising) { if (--r.rising === 0) { delete r.rising; r.level = (r.level ?? 1) + 1; } } else if (r.stage < BUILD_TURNS) r.stage++;
    this.feel(); for (const t of this.settlementsOf(s.current)) t.dawn = t.happy; return { moves, arrivals, harbors, lighthouses, grown, weather, crews: crews.moves, doused: crews.doused, battered, damaged, income, lost, made, sunk, merchants, raids, meals, left, turned, loads, season };
  }

  /** Borders move out by at most one worker's step per turn, and never move back. */
  growBorders(p) {
    const grown = [];
    for (const t of this.settlementsOf(p)) {
      t.reach = Math.max(t.reach, Math.min(reachFor(this.residents(t), t.kind), t.reach + BORDER.perWorker));
      grown.push(...claimLand(this.map, this.owner, p, t.cell, t.reach));
    }
    if (grown.length) this.changed();
    return grown;
  }

  /** Struck cells of one spell of bad weather. */
  patch(w) { return w.lit ? Object.keys(w.lit).map(Number) : w.sea ? [...w.sea, ...w.beach] : this.map.grid.within(w.cell, WEATHER_RADIUS).filter((i) => this.hits(w, i)); }
  /** Does this bad weather strike this cell? A flood covers the squares right beside the river, whatever grows there, everything else one kind of land. */
  hits(w, cell) {
    const { map } = this; if (w.lit) return cell in w.lit; if (w.sea) return w.sea.includes(cell) || w.beach.includes(cell); if (map.grid.distance(w.cell, cell) > (w.kind === 'rain' || w.kind === 'drought' ? RAIN_RADIUS : w.kind === 'quake' ? QUAKE_RADIUS : WEATHER_RADIUS) || map.river?.[cell]) return false;
    return w.wide ? !!map.terrain[cell] : w.kind === 'flood' ? this.floods(cell) : TERRAIN[map.terrain[cell]] === w.terrain;
  }
  /** Can a river flood this cell? */
  floods(cell) { return !!this.map.terrain[cell] && !this.map.river?.[cell] && riverDistance(this.map)[cell] <= FLOOD_REACH; }
  /** What a flood leaves behind when it ends. */
  richSoil(cell) { const n = LUSH_ROUNDS * this.s.players.length; return { cell, turnsLeft: n, turns: n }; }
  /** Does this square bring more because of an earlier flood? Only fields and pastures do. */
  lushFrom(l, cell) { return FIELD_GOODS.includes(this.goodAt(cell)) && this.hits({ cell: l.cell, kind: 'flood' }, cell); }
  /** Rich land after floods: Map cell → turns left as a share, 1 … 0. */
  lushCells() { const out = new Map(); for (const l of this.s.lush) for (const i of this.patch({ cell: l.cell, kind: 'flood' })) if (this.lushFrom(l, i)) out.set(i, Math.max(out.get(i) ?? 0, l.turnsLeft / l.turns)); return out; }
  /** Squares that bring nothing at the moment because of bad weather. (Burnt forest: see burntCells.) */
  struckCells() { return new Set(this.s.weather.flatMap((w) => this.patch(w))); }
  /** Turns until this square is back after a fire: every square takes its own time, REGROW_FIRST to REGROW rounds. */
  regrowth(c) { return Math.round((REGROW_FIRST + (REGROW - REGROW_FIRST) * chance(c)) * this.s.players.length); }
  /** Burnt squares that aren't back yet: Map cell → { grown: 0 … 1, turnsLeft } */
  burntCells() { return new Map(Object.entries(this.s.ash).map(([c, turnsLeft]) => [+c, { grown: 1 - turnsLeft / this.regrowth(+c), turnsLeft }])); }
  /** Can this square catch fire? It needs trees: no forest that was mostly cut or has burnt. Roads and huts in the forest don't stop a fire. */
  flammable(c) { const { s } = this; return this.goodAt(c) === 'wood' && !this.cleared(c) && !(c in s.ash) && !(s.trees[c]?.wood < this.woodFull(c) / 2) && !s.weather.some((w) => w.lit && c in w.lit); }
  /** A fire moves on for one turn. */
  burnOn(w) {
    const { s, map } = this, n = s.players.length, k = w.turns - --w.turnsLeft;
    const alone = n === 1 ? Object.keys(w.lit).map(Number) : []; // (with one player all of them burn out now, and the fire spreads from them as it does with more players)
    for (const c in w.lit) if (--w.lit[c] <= 0) { delete w.lit[c]; delete s.trees[c]; s.ash[c] = this.regrowth(+c); }
    const front = new Set([...alone, ...Object.keys(w.lit).map(Number)]), nb = [];
    if (!w.calm && w.turnsLeft >= n) for (let q = Math.floor(FIRE_SPEED * (k - 1) / n + 1e-9); q < Math.floor(FIRE_SPEED * k / n + 1e-9); q++) {
      const next = new Set(); for (const c of front) for (const j of map.grid.touching(c, nb)) if (!(j in w.lit) && !next.has(j) && !w.wet?.includes(j) && this.flammable(j) && chance(j * 31 + q * 7 + w.id) > 0.25) next.add(j); // (uneven, like a real fire)
      for (const j of next) { w.lit[j] = n; front.add(j); }
    }
  }
  /** What bad weather strikes this kind of land now, and how much more often than usual. In summer corn can also dry up; in winter a blizzard may hit any land (`wide`). */
  skyKind(terrain) {
    const share = (k) => weatherShare(this, k), kind = WEATHER[terrain]; if (this.winter && terrain !== 'water') return kind === 'quake' && this.rand() < 0.25 ? ['quake', 1] : ['storm', share('storm')];
    const dry = kind === 'rain' ? share('drought') : 0, all = dry + share(kind); return [dry && this.rand() * all < dry ? 'drought' : kind, all];
  }
  strikeWeather() {
    const { map, s } = this;
    const luck = this.rand() / weatherScale(WEATHER_LEVELS, s.weatherLevel); if (luck >= mostWeather(this)) return null; // (once it is known what would strike, the season says how often it really does)
    const struck = new Set([...this.struckCells(), ...this.burntCells().keys(), ...s.brew.flatMap((b) => b.wave.sea)]), open = [];
    for (let i = 0; i < map.grid.count; i++) if (this.owner[i] !== NOBODY && this.maps[this.owner[i]][i] && !struck.has(i) && !map.river?.[i]) open.push(i);
    if (!open.length) return null;
    const wet = open.filter((i) => this.floods(i)), flood = wet.length > 0 && this.rand() < FLOOD_CHANCE, from = flood ? wet : open;
    const cell = from[Math.floor(this.rand() * from.length)], terrain = TERRAIN[map.terrain[cell]], [kind, often] = flood ? ['flood', weatherShare(this, 'flood')] : this.skyKind(terrain), wide = kind === 'storm' && this.winter; if (luck >= often) return null; const turns = WEATHER_ROUNDS[kind] * s.players.length;
    if (kind === 'fire') {
      const start = map.grid.within(cell, FIRE_START).filter((i) => this.flammable(i)).sort((a, b) => map.grid.distance(a, cell) - map.grid.distance(b, cell))[0]; if (start === undefined) return null;
      const f = { id: s.nextId++, cell: start, terrain, kind, turnsLeft: turns, turns, lit: Object.fromEntries([start, ...map.grid.touching(start, []).filter((i) => this.flammable(i))].map((i) => [i, s.players.length])) };
      s.weather.push(f); return { ...f, losses: [] };
    }
    const w = { id: s.nextId++, cell, terrain, kind, turnsLeft: turns, turns, ...(wide && { wide }), ...(kind === 'gale' && { ...surf(map, cell), hurt: [] }) }; if (kind === 'gale') { s.brew.push({ wave: w, wait: s.players.length }); return null; } // (every player has a turn to get ready, if a lighthouse warns them)
    const area = new Set(this.patch(w)), losses = [];
    for (let p = 0; p < s.players.length; p++) {
      const there = this.workersOf(p).filter((x) => x.working && x.trade !== 'fish' && (x.field?.some((c) => area.has(c)) || area.has(x.cell))); if (!there.length) continue;
      const miners = there.filter((x) => this.goodAt(x.cell) === 'ore'), died = kind === 'storm' && miners.length > 0 && this.workerCount(p) > SAFE_WORKERS && this.rand() < WORKER_DEATH;
      if (!died) continue; const dead = miners[Math.floor(this.rand() * miners.length)]; s.workers = s.workers.filter((x) => x !== dead);
      losses.push({ player: p, cell: dead.cell });
    }
    s.weather.push(w);
    return { ...w, losses };
  }
  /** High waves that were on their way get here -> as strikeWeather, or null */
  breakWaves() {
    const { s } = this, here = s.brew.filter((b) => --b.wait <= 0); if (!here.length) return null;
    s.brew = s.brew.filter((b) => b.wait > 0); s.weather.push(...here.map((b) => b.wave)); return { ...here[0].wave, losses: [] };
  }
  /** What the lighthouses of player p see coming before it is there: { tornados: those whose way they know, waves: high waves, lights: ids of the lighthouses that warn } */
  warnings(p = this.s.current) {
    const { grid } = this.map, mine = this.s.lighthouses.filter((h) => h.player === p && h.stage >= BUILD_TURNS && !h.damaged), lights = new Set(), sees = (cells) => { const by = mine.filter((h) => cells.some((c) => grid.distance(h.cell, c) <= LIGHT)); for (const h of by) lights.add(h.id); return by.length > 0; };
    return { tornados: this.s.tornados.filter((t) => sees([t.cell, t.next])), waves: this.s.brew.filter((b) => sees([b.wave.cell, ...b.wave.beach])).map((b) => b.wave), lights };
  }
  /** Turns since the game began. */
  get tick() { return this.s.round * this.s.players.length + this.s.current; }
  /** A ship loses health; without any left it sinks. `lost`: goods that go overboard. Returns what happened. */
  hitShip(x, by, damage, lost, sunk) {
    for (const r in lost) x.cargo[r] -= lost[r]; x.hp = Math.max(0, (x.hp ?? HEALTH) - damage);
    if (!x.hp) { this.s.ships = this.s.ships.filter((y) => y !== x); sunk.push({ id: x.id, player: x.player, cell: x.cell, cargo: { ...emptyGoods(), ...lost }, by }); for (const r in x.cargo) sunk.at(-1).cargo[r] += x.cargo[r]; }
    return { id: x.id, player: x.player, cell: x.cell, by, damage, lost, hp: x.hp };
  }
  /** Ships that `hit` holds for lose their cargo and much of their health to a tornado, at most once per round, unless they lie at an own harbor or town. */
  whirl(hit, sunk) {
    const out = [], n = this.s.players.length;
    for (const x of [...this.s.ships]) if (hit(x) && !this.dock(x.id) && !(this.tick - x.whirled < n)) { x.whirled = this.tick; out.push(this.hitShip(x, 'tornado', TORNADO_DAMAGE, Object.fromEntries(Object.entries(x.cargo).filter(([, k]) => k)), sunk)); }
    return out;
  }
  /** How far it is from here to the nearest land. */
  offLand(cell) { this._off ??= distanceTo((i) => this.map.terrain[i] !== WATER, this.map.grid.cols, this.map.grid.rows); return this._off[cell] * this.map.grid.cell; }
  /** Is this open sea far off the land? */
  isDeep(cell) { return this.offLand(cell) >= DEEP_SEA && !inLake(this.map, cell); }
  /** The deep sea wears down the ships of the current player that end their turn there. */
  wearOff(sunk) { return this.shipsOf(this.s.current).filter((x) => this.isDeep(x.cell)).map((x) => this.hitShip(x, 'deep', DEEP_DAMAGE, {}, sunk)); }
  /** High waves: ships in them lose half their cargo once per storm, and health every round, unless they lie at an own harbor or town. Fishing boats sink. */
  batter(sunk = []) {
    const out = [], n = this.s.players.length;
    for (const w of this.s.weather) if (w.kind === 'gale') {
      const boats = this.s.workers.filter((x) => x.trade === 'fish' && this.atSea(x) && !x.paused && this.hits(w, x.ground)); for (const x of boats) { x.boat = -1; sunk.push({ id: x.id, player: x.player, cell: x.ground, cargo: emptyGoods(), boat: true, by: 'waves' }); }
      for (const x of [...this.s.ships]) {
        if (!this.hits(w, x.cell) || this.dock(x.id) || this.tick - x.soaked < n) continue; x.soaked = this.tick; const lost = {};
        if (!(w.hurt ??= []).includes(x.id)) { w.hurt.push(x.id); const left = { ...x.cargo }; for (let k = Math.floor(sum(left) / 2); k > 0; k--) { const r = RESOURCES.reduce((a, b) => (left[b] > left[a] ? b : a)); left[r]--; lost[r] = (lost[r] ?? 0) + 1; } } // (what there is most of goes first)
        out.push(this.hitShip(x, 'waves', WAVE_DAMAGE, lost, sunk));
      }
    }
    return out;
  }
  /** Bad weather damages the workshops, and high waves also the harbors and lighthouses, that it reaches, each at most once per spell -> [{ kind: 'worker' | 'harbor' | 'lighthouse', id, player, by }] */
  wreck() {
    const out = [], { s } = this;
    for (const w of s.weather) if (WRECKERS.includes(w.kind)) for (const [kind, x] of [...s.workers.filter((x) => x.working).map((x) => ['worker', x]), ...(w.kind === 'gale' ? [...s.harbors.map((h) => ['harbor', h]), ...s.lighthouses.map((h) => ['lighthouse', h])].filter(([, h]) => h.stage >= BUILD_TURNS) : [])]) {
      if (x.damaged || (w.wrecked ??= []).includes(x.id) || !this.hits(w, x.cell) || (w.kind === 'fire' && this.guarded(x.cell))) continue;
      w.wrecked.push(x.id); x.damaged = true; out.push({ kind, id: x.id, player: x.player, by: w.kind });
    }
    for (const w of s.weather) if (BREAKERS.includes(w.kind)) for (const t of s.settlements) for (const b of t.buildings) {
      if (!this.intact(b) || (w.wrecked ??= []).includes(b.id) || !b.cells.some((c) => this.hits(w, c)) || (w.kind === 'fire' && b.cells.some((c) => this.guarded(c)))) continue;
      w.wrecked.push(b.id); b.damaged = true; out.push({ kind: 'building', id: b.id, player: t.player, by: w.kind });
    }
    return out;
  }
  thing(kind, id) { return { worker: this.worker, harbor: this.harbor, lighthouse: this.lighthouse, ship: this.ship, building: this.building }[kind].call(this, id); }
  /** Who pays for a repair, and where: { player, cell }. */
  payerOf(kind, x) { return kind === 'ship' ? this.shipyard(x) : kind === 'building' ? this.townOf(x.id) : x; }
  /** What a repair of this thing costs. */
  repairCost(kind, x) { return kind === 'building' ? half(BUILDINGS[x.kind].cost) : REPAIR[kind]; }
  /** Why a workshop (by its worker), a harbor, a lighthouse, a building of a town or a ship can't be repaired now: 'whole', 'port' (ships need an own harbor that isn't damaged), 'goods', 'turn', or null. */
  repairBlocker(kind, id) {
    const x = this.thing(kind, id); if (!this.active || !x || (kind === 'building' ? this.townOf(id) : x).player !== this.s.current) return 'turn';
    if (kind === 'ship' ? x.hp >= HEALTH : !x.damaged) return 'whole'; if (kind === 'ship' && !this.shipyard(x)) return 'port';
    const at = this.payerOf(kind, x); return has(this.stock(at.player, this.map.island[at.cell]), this.repairCost(kind, x)) ? null : 'goods';
  }
  /** The own harbor in working order where this ship lies, or undefined. */
  shipyard(x) { return this.harborsOf(x.player).find((h) => h.stage >= BUILD_TURNS && !h.damaged && this.moored(x, h)); }
  /** Repair a workshop, a harbor or a ship at once, for half its price. */
  repair(kind, id) {
    if (this.repairBlocker(kind, id)) return false; this.remember(); const x = this.thing(kind, id), at = this.payerOf(kind, x);
    pay(this.stock(at.player, this.map.island[at.cell]), this.repairCost(kind, x)); if (kind === 'ship') x.hp = HEALTH; else x.damaged = false; return true;
  }
  /** The bad weather over a cell, or null. */
  /** Does player p see anything of this bad weather? */
  weatherSeen(w, p = this.s.current) { const sight = this.sight(p); return this.patch(w).some((c) => sight[c]); }
  /** The merchants, pirates and tornados that player p sees. A tornado that an own lighthouse warns about counts, too. */
  merchantsSeen(p = this.s.current) { const sight = this.sight(p); return this.s.merchants.filter((m) => sight[m.cell]); }
  piratesSeen(p = this.s.current) { const sight = this.sight(p); return this.s.pirates.filter((q) => sight[q.cell]); }
  tornadosSeen(p = this.s.current) { const sight = this.sight(p), told = this.warnings(p).tornados; return this.s.tornados.filter((t) => sight[t.cell] || (this.maps[p][t.cell] && told.includes(t))); }
  /** What player p will still see when their turn begins: the fog closes then over the ways that riders and ships took in their last one. */
  sightLater(p) { const { scouted } = this.s, kept = scouted[p]; if (p === this.s.current || !kept) return this.sight(p); delete scouted[p]; const sight = this.sight(p); scouted[p] = kept; return sight; }
  weatherAt(cell) { return this.s.weather.find((w) => this.hits(w, cell)) ?? null; }
  /** Is a cell close to the way a tornado takes next? */
  inTornadoPath(t, cell) {
    const { grid } = this.map, ax = grid.centerX(t.cell), az = grid.centerZ(t.cell), bx = grid.centerX(t.next) - ax, bz = grid.centerZ(t.next) - az, x = grid.centerX(cell) - ax, z = grid.centerZ(cell) - az;
    const k = Math.max(0, Math.min(1, (x * bx + z * bz) / (bx * bx + bz * bz || 1))); return Math.hypot(x - k * bx, z - k * bz) <= TORNADO_REACH;
  }
  /** Once per round: tornados go where they were expected, hit the ships on their way and choose their next way. New ones come from the edge of the map. */
  moveTornados(struck = []) {
    const { s } = this, sunk = []; struck.push(...this.whirl((x) => s.tornados.some((t) => this.inTornadoPath(t, x.cell)), sunk));
    sunk.push(...this.sinkBoats((c) => s.tornados.some((t) => this.inTornadoPath(t, c))));
    for (const m of s.merchants) if (!m.stay && s.tornados.some((t) => this.inTornadoPath(t, m.cell))) { sunk.push({ id: m.id, player: null, cell: m.cell, cargo: emptyGoods() }); }
    s.merchants = s.merchants.filter((m) => !sunk.some((x) => x.id === m.id));
    for (const t of s.tornados) { const from = t.cell; t.cell = t.next; t.next = this.tornadoWay(t.cell, from); }
    const most = Math.round(weatherScale(TORNADOS, s.weatherLevel) * tornadoShare(this)); s.tornados.length = Math.min(s.tornados.length, most); // (some calm down after the fall)
    const sea = s.tornados.length < most ? this.deepSea() : [];
    if (sea.length) { // far out, and far from each other
      const { grid } = this.map, r = (i) => Math.hypot(grid.centerX(i), grid.centerZ(i)), far = Math.max(...[...sea].map(r)) * 0.8, rim = sea.filter((i) => r(i) >= far);
      while (s.tornados.length < most) {
        const free = rim.filter((i) => s.tornados.every((t) => grid.distance(t.cell, i) > 4)), from = free.length ? free : rim, cell = from[Math.floor(this.rand() * from.length)];
        s.tornados.push({ id: s.nextId++, cell, next: this.tornadoWay(cell) });
      }
    }
    return sunk;
  }
  /** Sea far enough from land for a tornado. */
  deepSea() {
    if (this._deep) return this._deep;
    const { grid, terrain } = this.map, near = new Uint8Array(grid.count), nb = [];
    for (let i = 0; i < grid.count; i++) if (terrain[i] && grid.touching(i, nb).some((j) => !terrain[j])) for (const j of grid.within(i, TORNADO_SHORE)) near[j] = 1;
    this._deep = []; for (let i = 0; i < grid.count; i++) if (!terrain[i] && !near[i] && !inLake(this.map, i)) this._deep.push(i);
    this._isDeep = new Set(this._deep); return this._deep;
  }
  // ---------- fights ----------
  pirate(id) { return this.s.pirates.find((x) => x.id === id); }
  /** How strong a ship or pirate is in a fight: its health, and the offense of its owner's towns. */
  strength(x) { return (x.hp / HEALTH) * (1 + (x.player == null ? 0 : Math.min(LOYAL_MOST, this.average(x.player, 'strike') * LOYAL_FIGHT))); }
  /** The rival ships and pirates that a ship can attack now -> [{ id, player (null = pirates), odds: chance to win }]. Each ship can attack once per turn; ships at their own harbor or town are safe. */
  targets(id) {
    const x = this.ship(id); if (!this.active || !x || x.player !== this.s.current || x.fought === this.tick) return [];
    return [...this.s.ships.filter((y) => y.player !== x.player && !this.dock(y.id)), ...this.s.pirates].filter((y) => this.seen[y.cell] && this.map.grid.distance(x.cell, y.cell) <= ATTACK && inLake(this.map, x.cell) === inLake(this.map, y.cell))
      .map((y) => { const a = this.strength(x), b = this.strength(y); return { id: y.id, player: y.player ?? null, odds: Math.max(ODDS[0], Math.min(ODDS[1], a / (a + b))) }; });
  }
  /** Attack a ship or pirate. The loser sinks, and the winner takes as much of its cargo as it has room for, but is damaged. It can't be undone. -> { won, loot, hp: of the winner, loser: id, player: of the loser } */
  attack(id, target) {
    const t = this.targets(id).find((y) => y.id === target); if (!t) return null;
    const x = this.ship(id), y = this.ship(target) ?? this.pirate(target), won = this.rand() < t.odds, [w, l] = won ? [x, y] : [y, x], loot = {}; this.undoStack = []; x.fought = this.tick;
    for (let n = w.player == null ? Infinity : HOLD - sum(w.cargo); n > 0 && sum(l.cargo); n--) { const r = RESOURCES.reduce((a, b) => (l.cargo[b] > l.cargo[a] ? b : a)); l.cargo[r]--; w.cargo[r]++; loot[r] = (loot[r] ?? 0) + 1; }
    w.hp = Math.max(5, w.hp - Math.round(FIGHT_DAMAGE * l.hp / HEALTH));
    if (l.player == null) this.s.pirates = this.s.pirates.filter((p) => p !== l); else this.s.ships = this.s.ships.filter((s) => s !== l);
    return { won, loot, hp: w.hp, loser: l.id, player: l.player ?? null };
  }
  /** Can pirates be here? They keep away from finished harbors at the sea. */
  lawless(cell) { return sailable(this.ground, cell) && !this.s.harbors.some((h) => h.stage >= BUILD_TURNS && this.map.grid.distance(h.cell, cell) < PIRATE_AWAY && !this.lakeHarbor(h)); }
  /** Once per round: pirates cruise around, sail after ships they see, rob those they reach, and new ones come. They sink a ship only if it is nearly gone -> [{ pirate, id, player, lost, hp }] */
  movePirates(sunk) {
    const { s, map } = this, { grid } = map, raids = [], all = new Uint8Array(grid.count).fill(1); if (s.round < PIRATE_ROUND && !s.pirates.length) return raids;
    for (const q of s.pirates) {
      const prey = s.ships.filter((x) => !this.dock(x.id) && !inLake(map, x.cell) && this.lawless(x.cell) && q.last !== x.id && grid.distance(x.cell, q.cell) <= PIRATE_SIGHT).sort((a, b) => grid.distance(a.cell, q.cell) - grid.distance(b.cell, q.cell))[0]; q.last = null; q.trail = [q.cell];
      if (prey) q.target = prey.cell; else if (q.target == null || q.target === q.cell || !this.lawless(q.target)) { const sea = this.deepSea(), far = Array.from({ length: 12 }, () => sea[Math.floor(this.rand() * sea.length)]).filter((i) => this.lawless(i)); q.target = far.find((i) => grid.distance(i, q.cell) < 5) ?? far[0] ?? null; }
      const way = q.target == null ? null : findPassage(this.ground, q.cell, q.target, all); if (!way) q.target = null; else for (let k = 1, left = PIRATE_SAIL; k < way.cells.length; k++) {
        left -= grid.distance(q.cell, way.cells[k]); if (left < 0 || !this.lawless(way.cells[k])) { if (left >= 0) q.target = null; break; } if (prey && grid.distance(q.cell, prey.cell) <= ATTACK / 2) break; q.cell = way.cells[k]; q.trail.push(q.cell);
      }
      if (prey && grid.distance(q.cell, prey.cell) <= ATTACK) { // after a raid they look for somebody else for a round
        const lost = {}, left = { ...prey.cargo }; for (let n = Math.ceil(sum(left) * PIRATE_LOOT); n > 0; n--) { const r = RESOURCES.reduce((a, b) => (left[b] > left[a] ? b : a)); left[r]--; q.cargo[r]++; lost[r] = (lost[r] ?? 0) + 1; }
        const hit = this.hitShip(prey, 'pirates', PIRATE_DAMAGE, lost, sunk); raids.push({ pirate: q.id, id: prey.id, player: prey.player, lost, hp: hit.hp }); q.last = prey.id; q.target = null;
      }
    }
    if (s.round >= PIRATE_ROUND && s.pirates.length < PIRATES && this.rand() < PIRATE_CHANCE) {
      const sea = this.deepSea().filter((i) => this.lawless(i) && s.ships.every((x) => grid.distance(x.cell, i) > PIRATE_SIGHT + 1)); if (sea.length) { const cell = sea[Math.floor(this.rand() * sea.length)], cargo = emptyGoods(); for (let k = 0; k < PIRATE_CHEST; k++) cargo[RESOURCES[Math.floor(this.rand() * RESOURCES.length)]] += UNIT; s.pirates.push({ id: s.nextId++, cell, target: null, hp: HEALTH, cargo, trail: [cell] }); }
    }
    return raids;
  }
  /** Where a tornado at `cell` goes next: any direction over open sea, but not straight back to `from`. */
  tornadoWay(cell, from = null) {
    this.deepSea(); const { grid } = this.map, x = grid.centerX(cell), z = grid.centerZ(cell), start = this.rand() * 24, ways = [];
    for (let k = 0; k < 24; k++) {
      const a = (start + k) / 24 * Math.PI * 2; let to = cell, ok = true;
      for (let d = 1; ok && d <= 6; d++) { to = grid.cellAt(x + Math.cos(a) * TORNADO_STEP * d / 6, z + Math.sin(a) * TORNADO_STEP * d / 6); ok = this._isDeep.has(to); }
      if (ok) ways.push(to);
    }
    const on = from == null ? ways : ways.filter((i) => grid.distance(i, from) > TORNADO_STEP); return (on.length ? on : ways)[0] ?? cell;
  }

  // ---------- merchants ----------
  merchant(id) { return this.s.merchants.find((m) => m.id === id); }
  /** The merchant lying at a harbor, or null. */
  merchantAt(harbor) { return this.s.merchants.find((m) => m.harbor === harbor && m.stay) ?? null; }
  /** Does the ice hold this merchant in port? It stays there and trades on until the harbor is open again. */
  icebound(m) { return m.stay > 0 && this.frozen(this.quayOf(m.harbor)); }
  /** Once per round: merchants sail on, land or leave, and new ones set out, but none that couldn't land before winter. */
  moveMerchants() {
    const { s } = this, out = { coming: [], landed: [], gone: [], iced: [] }, gale = this.struckCells();
    for (const m of [...s.merchants]) {
      if (this.icebound(m)) { if (!m.iced) out.iced.push(m); m.iced = true; continue; } if (m.iced) { delete m.iced; continue; } // (the ice has just gone: it leaves in the next round at the earliest)
      if (m.stay) { if (--m.stay === 0) { s.merchants.splice(s.merchants.indexOf(m), 1); out.gone.push(m); } continue; }
      if (gale.has(m.cell)) continue;
      m.trail = [m.cell]; let left = SAIL + 1e-6; while (m.way.length) { left -= this.map.grid.distance(m.cell, m.way[0]); if (left < 0) break; m.cell = m.way.shift(); m.trail.push(m.cell); }
      if (!m.way.length) { m.stay = MERCHANT_STAY; out.landed.push(m); }
    }
    const ready = s.harbors.filter((h) => h.stage >= BUILD_TURNS && !this.lakeHarbor(h)), free = this.winter || Math.floor((dayOf(s) + MERCHANT_WAY) / SEASON_ROUNDS) === WINTER ? [] : ready.filter((h) => !s.merchants.some((m) => m.harbor === h.id)); for (const h of ready) s.visits[h.id] ??= s.round;
    const pull = new Map(free.map((h) => [h, 1])); for (const t of s.settlements) { const n = this.effect(t, 'trade'), h = n && this.marketHarbor(t); if (h && pull.has(h)) pull.set(h, pull.get(h) + n * MARKET); }
    if (free.length && this.rand() < sum([...pull.values()]) / MERCHANT_EVERY) {
      const weight = (h) => (1 + s.round - s.visits[h.id]) * pull.get(h); let k = this.rand() * free.reduce((n, h) => n + weight(h), 0);
      const h = free.find((x) => (k -= weight(x)) < 0) ?? free[free.length - 1], way = this.merchantWay(h);
      if (way) { const m = { id: s.nextId++, cell: way[0], harbor: h.id, way: way.slice(1), stay: 0, ...this.offerFor(h), deals: MERCHANT_DEALS }; s.merchants.push(m); s.visits[h.id] = s.round; out.coming.push(m); }
    }
    return out;
  }
  /** A way from the open sea to a berth beside a harbor's jetty, MERCHANT_WAY rounds long: cells, or null. */
  merchantWay(h) {
    const { grid } = this.map, quay = this.quayOf(h.id), near = watersAround(this.map, quay, SAIL * MERCHANT_WAY), berths = [...near].filter(([, d]) => d >= 0.35 && d <= 0.55).map(([c]) => c);
    const berth = berths.sort((a, b) => grid.distance(b, h.cell) - grid.distance(a, h.cell))[0] ?? quay, far = [...near.values()].reduce((a, b) => Math.max(a, b), 0);
    const starts = [...near].filter(([c, d]) => d > far * 0.9 && !this.s.tornados.some((t) => grid.distance(t.cell, c) < 2)).map(([c]) => c); if (!starts.length) return null;
    return findPassage(this.map, starts[Math.floor(this.rand() * starts.length)], berth, this._known ??= new Uint8Array(grid.count).fill(1))?.cells ?? null;
  }
  /** What a merchant offers at this harbor: gives something its owner has little of, for one of two goods they have or make more of. */
  offerFor(h) {
    const st = this.stock(h.player, h.island), at = this.store(h.island), inc = this.income(h.player)[at] ?? emptyGoods(), worth = (r) => (RAW_OF[r] ? 2 : 1);
    const have = Object.fromEntries(RESOURCES.map((r) => [r, (st[r] + 4 * inc[r]) / UNIT])); for (const m of this.refining(h.player)) if (m.island === at) have[m.good] += 4 * m.amount / UNIT;
    const draw = (list, weight) => { let k = this.rand() * list.reduce((n, r) => n + weight(r), 0); return list.find((r) => (k -= weight(r)) < 0) ?? list[list.length - 1]; };
    const res = draw(RESOURCES, (r) => 1 / (1 + have[r]) ** 2 / worth(r)), n = MERCHANT_GIVES, wants = [];
    for (let k = 0; k < 2; k++) { const w = draw(RESOURCES.filter((r) => r !== res && !wants.some((x) => x.res === r)), (r) => 0.05 + (have[r] / worth(r)) ** 2); wants.push({ res: w, n: UNIT * Math.ceil(n * worth(res) * MERCHANT_MARGIN / worth(w) / UNIT) }); }
    return { gives: { res, n }, wants };
  }
  /** Can the current player give this merchant `res`? */
  canDeal(id, res) { const m = this.merchant(id), h = m && this.harbor(m.harbor), w = m?.wants.find((x) => x.res === res); return this.active && !!w && m.stay > 0 && m.deals > 0 && h.player === this.s.current && this.stock(h.player, h.island)[res] >= w.n; }
  deal(id, res) {
    if (!this.canDeal(id, res)) return null;
    this.remember(); const m = this.merchant(id), h = this.harbor(m.harbor), st = this.stock(h.player, h.island), w = m.wants.find((x) => x.res === res);
    st[res] -= w.n; st[m.gives.res] += m.gives.n; m.deals--; return { paid: w, got: m.gives, left: m.deals };
  }

  // ---------- points ----------
  updateLongest() {
    const { s } = this, len = s.players.map((_, p) => longestRoad(this.map, this.roadsOf(p)) / ROAD_PIECE + 0.25); // (roads end on cell centres, so a piece can be a little short)
    if (s.longest != null && len[s.longest] < LONGEST_ROAD_MIN) s.longest = null; // (a town with roads was lost)
    const top = Math.max(...len), holder = s.longest;
    if (top < LONGEST_ROAD_MIN || (holder != null && len[holder] >= top - 0.5)) return; // to take it over, be longer by half a piece
    s.longest = len.indexOf(top);
  }
  stats(p) {
    const mine = this.settlementsOf(p), cities = mine.filter((t) => t.kind === 'city').length, towns = mine.length - cities;
    const islands = new Set(mine.map((t) => this.newLand(t.island, p)).filter((k) => k != null)).size, longest = this.s.longest === p;
    return { towns, cities, islands, longest, points: towns + 2 * cities + islands * ISLAND_POINTS + (longest ? LONGEST_ROAD_POINTS : 0) };
  }
  points(p) { return this.stats(p).points; }
  /** Which islands belong together because no deep sea separates them: a group number for every island id. */
  islandGroups() {
    if (this._groups) return this._groups; const { grid, terrain, island } = this.map, seen = new Uint8Array(grid.count), nb = [], out = []; let n = 0;
    for (let i = 0; i < grid.count; i++) if (terrain[i] !== WATER && !seen[i]) { const todo = [i]; seen[i] = 1; for (let c; (c = todo.pop()) !== undefined;) { if (terrain[c] !== WATER) out[island[c]] = n; for (const j of grid.touching(c, nb)) if (!seen[j] && !this.isDeep(j)) { seen[j] = 1; todo.push(j); } } n++; }
    return this._groups = out;
  }
  /** What makes an island new land for player p: its number, or null if it doesn't count. With `apart`, only land behind the deep sea counts, seen from where the player started, and a group of islands counts once. */
  newLand(island, p = this.s.current) {
    if (!this.s.apart) return island === 0 ? null : island; const g = this.islandGroups(), home = this.s.players[p].from ?? this.settlementsOf(p)[0]?.island ?? 0; return g[island] === g[home] ? null : g[island];
  }
  /** Towns and cities that others founded: { all, taken: those player p holds now, need: how many of them win the game }. Towns that p founded don't count, whoever holds them. */
  conquest(p) { const others = this.s.settlements.filter((t) => t.founder !== p); return { all: others.length, taken: others.filter((t) => t.player === p).length, need: Math.max(1, Math.ceil(others.length * TOWNS_SHARE - 1e-9)) }; }
  /** Enough points, and settlements on enough new islands? Or most of the towns of the others? -> 'points', 'towns' or null */
  canWin(p) { return this.victory(p) != null; }
  victory(p) { const t = this.stats(p), c = this.conquest(p); return t.points >= this.s.winPoints && t.islands >= this.s.newIslands ? 'points' : c.taken >= c.need ? 'towns' : null; }
  checkWinner() { const { s } = this; if (s.phase === 'main' && !s.won?.includes(s.current) && this.canWin(s.current)) s.winner = s.current; }
  /** The game goes on although somebody has won. The same player can't win again, but the others still can. */
  playOn() { const { s } = this; if (s.winner == null) return false; (s.won ??= []).push(s.winner); s.winner = null; return true; }
}

const packRuns = (a) => { const o = []; for (let i = 0; i < a.length;) { let j = i; while (j < a.length && a[j] === a[i]) j++; o.push(a[i], j - i); i = j; } return o; };
const unpackRuns = (o, n) => { const a = new Uint8Array(n); for (let k = 0, i = 0; k < o.length; k += 2) { a.fill(o[k], i, i + o[k + 1]); i += o[k + 1]; } return a; };
