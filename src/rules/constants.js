// All numbers of the rules in one place. Lengths are map units (1 = one old road, 1.732 = one old tile width).
// Raw goods come from the land, refined goods are made from them in the refineries of the towns.
// Internal names of the raw goods as in version 1: wood, brick = bricks, wool = milk, grain = corn, ore = stone. Fish comes from the sea.
/** Goods are counted in small units: what once was 1 piece is 10. Saved games from before are converted, see Game.restore. Everything about goods is a multiple of it, so that shares of a price or a yield stay whole. */
export const UNIT = 10;
export const RAW = ['wood', 'brick', 'wool', 'grain', 'ore', 'fish'];
export const REFINED = { wood: 'timber', brick: 'pottery', wool: 'cheese', grain: 'bread', ore: 'crystal', fish: 'smokedfish' }; // raw → refined
/** What refineries make: every refined good, and firewood, the second thing that wood is good for. */
export const MADE = Object.values(REFINED).flatMap((r) => (r === 'timber' ? [r, 'firewood'] : [r]));
export const RAW_OF = { ...Object.fromEntries(Object.entries(REFINED).map(([raw, good]) => [good, raw])), firewood: 'wood' };
export const RESOURCES = [...RAW, ...Object.values(REFINED), 'firewood'];
export const TRADES = { wood: 'woodcutter', brick: 'brickmaker', wool: 'cowherd', grain: 'farmer', ore: 'miner', fish: 'fisher', timber: 'carpenter', firewood: 'wood splitter', pottery: 'potter', cheese: 'cheesemaker', bread: 'baker', crystal: 'crystal cutter', smokedfish: 'fishmonger' };
export const REFINERY_NAMES = { timber: 'sawmill', firewood: 'firewood maker', pottery: 'kiln', cheese: 'dairy', bread: 'bakery', crystal: 'crystal workshop', smokedfish: 'fish market' };
export const TERRAIN_RESOURCE = { forest: 'wood', pasture: 'wool', field: 'grain', hills: 'brick', mountains: 'ore' };

export const COSTS = {
  road: { wood: 10 },            // per pack of ROAD_PACK squares; what a road leaves unused of its last pack is a voucher for the next one
  town: { wood: 30, brick: 20, grain: 20 },
  refinery: { wood: 10, brick: 20 },
  city: { ore: 30, timber: 30, pottery: 30, cheese: 10 },
  rider: { bread: 20, cheese: 10 },
  harbor: { wood: 30, brick: 20 },
  ship: { wood: 30, brick: 10 },
  lighthouse: { wood: 30, timber: 30, brick: 60, ore: 30, crystal: 20 }, // (a building of the third tier)
};
/** What else a player can build onto a town besides refineries. Small ones cost wood, bricks and something else, large ones timber, pottery and something fancier. Only wells and fountains have work for somebody. Each takes one of the SLOTS. size: squares, needs: 'city' for the large ones, grows: can get another story.
 *  offense, defense: the two sides of loyalty, count for good; happiness, treat: added to the happiness of the town for good; trade: merchants call more often, see MARKET; guard: fire can't damage buildings so many squares around, with or without a worker;
 *  douse, range: a worker there puts out douse x douse squares of fire with one bucket, up to `range` squares away, see firefighting.js;
 *  lessons: so many percent more from the refineries of the town. Several add up. A damaged one has no effect until it is repaired. */
export const BUILDINGS = {
  statue: { name: 'small statue', size: [1, 2], offense: 1, cost: { brick: 20, wood: 10, ore: 20 } },
  bigStatue: { name: 'large statue', size: [2, 2], needs: 'city', offense: 2, cost: { pottery: 30, timber: 20, crystal: 10 } },
  park: { name: 'small park', size: [2, 2], happiness: 1, cost: { wood: 20, brick: 10, bread: 10 } },
  bigPark: { name: 'large park', size: [3, 3], needs: 'city', happiness: 2, cost: { timber: 30, pottery: 30, cheese: 10 } },
  market: { name: 'market', size: [2, 2], grows: true, trade: 1, cost: { wood: 30, brick: 20, bread: 10 } },
  marketHall: { name: 'market hall', size: [2, 3], grows: true, needs: 'city', trade: 2, cost: { timber: 40, pottery: 30, smokedfish: 20 } },
  well: { name: 'well', size: [1, 1], guard: 2, douse: 2, range: 8, cost: { brick: 20, wood: 10, ore: 10 } },
  fountain: { name: 'fountain', size: [2, 2], needs: 'city', guard: 4, douse: 3, range: 10, cost: { pottery: 40, timber: 10, crystal: 10 } },
  watchtower: { name: 'watchtower', size: [1, 1], grows: true, defense: 1, cost: { wood: 20, brick: 20, ore: 20 } },
  fortress: { name: 'fortress', size: [2, 2], grows: true, needs: 'city', defense: 2, cost: { timber: 40, pottery: 30, ore: 40 } },
  school: { name: 'school', size: [1, 2], grows: true, lessons: 10, cost: { brick: 30, wood: 20, bread: 10 } },
  university: { name: 'university', size: [2, 3], grows: true, needs: 'city', lessons: 20, cost: { pottery: 40, timber: 40, crystal: 20 } },
  theater: { name: 'theater', size: [2, 2], grows: true, needs: 'city', treat: 2, cost: { pottery: 30, timber: 40, crystal: 10 } },
};
export const LEVELS = 2;                 // a building that `grows` can get another story in a city: twice the effect, on the same ground, see Game.growCost for the price
export const MARKET = 0.5;                // so much more often merchants visit a harbor for each point of 'trade' of the towns that use it
export const ROAD_PACK = 3;               // squares of road that one payment covers
export const ROAD_PIECE = 1;              // length of a free starting road at most, and the measure for the longest road
export const SETUP_ROADS = 2;             // free roads per starting town, each up to ROAD_PIECE long
export const TOWN_DISTANCE = 0.96;        // settlements are at least this far apart
export const TOWN_SIZE = 0.36;            // workshops and roads of others keep this far from a settlement, so that it can grow
export const CLEARING = 0.36;             // forest this close to a settlement is cut down and gives no timber

export const ROOM = { town: 6, city: 12 }; // workers who can live there, in workshops and refineries together
export const SLOTS = { town: 6, city: 12 }; // refineries and other BUILDINGS that fit
export const SILO_ROOM = 100;             // goods a silo stores per level, raw and refined together; all silos on one island share their room
export const SILO_LEVELS = 4;
export const SILO_FIRST = 50;             // so much more fits into the silo of a player's first town, at every level: the goods of the start fill it exactly
export const SILO_START = 1;              // level of the silo that comes with a starting town ...
export const SILO_NEW = 1;                // ... and with every other new town
export const SILOS = { town: 1, city: 2 }; // silos that fit; they take no place of a refinery
export const siloCost = (n) => ({ wood: 30 * n, ...(n > 1 && { ore: 30 * (n - 1) }) }); // price of the n-th level a player pays for on one silo; levels that came with the town don't count
export const REFINE_RATE = 20;            // raw goods one worker refines per turn, 1 for 1
export const START_TOWNS = 1;             // free towns per player at the start
export const BASICS = ['wood', 'brick', 'grain']; // a starting town needs land for each of these inside its border ...
export const BASICS_ROOM = 9;              // ... at least so many free, gentle squares
export const START_WORKERS = 2;           // workers in the starting town, if there is only one
export const START_GOODS = { bread: 50, wood: 40, brick: 10 };  // what every player has when the setup ends
export const HOUSE_DISTANCE = 0.36;       // workshops are at least this far apart
export const ROAD_REACH = 0.2;            // a workshop needs an own road this close
export const BUILD_TURNS = 2;             // turns it takes to build a workshop or a refinery
export const SPEED = { land: 1, road: 2, stone: 4, mountains: 0.5, river: 0.25, ferry: 1 }; // map units a worker travels per turn; ferry: by boat over the shallow water inside a group of islands; river: wading where there is no own bridge
export const LOAD_SPEED = 4, STONE_FASTER = 2; // squares of dirt road that goods travel per turn, and how much faster they are on stone
export const PAVE_PACK = 4, PAVE_STONE = 10, BRIDGE_STONE = 20; // squares of road that PAVE_STONE stone paves; stone for a whole bridge
export const BRIDGE = { wood: 10 };        // on top of the road, for every river square it crosses; vouchers don't cover it
export const RIDER_PACE = 2;              // riders are this much faster than workers
export const YIELD = 10;                  // goods per worker and turn
export const FERTILE_YIELD = 20;          // ... on fertile land
export const FIELD_GOODS = ['grain', 'wool']; // farmers and cowherds work on squares around their house, which the player can outline
export const FIELD_MAX = 9;               // squares of a field or pasture at most
export const FIELD_START = 4;             // squares it has by itself, until the player outlines it
export const FIELD_REACH = 0.7;           // how far from the house its squares can be
export const FIELD_SHARE = 6;             // so many squares of the right land bring YIELD goods per turn (fertile ones FERTILE_YIELD); the rest is kept for the next turn

export const WOOD = 30;                   // wood on a square of thick forest; thinner forest has less, see woodDensity in map/forest.js
export const WOOD_CIRCLE = 0.26;          // a woodcutter works in a circle: every square within 2 squares of its middle
export const WOOD_SQUARES = 13;           // ... that many
export const WOOD_RATE = 40;              // wood per turn from a circle full of thick forest around the hut; with half the wood standing, half as much
export const WOOD_REACH = 1;              // the middle of the circle is at most this far from the hut ...
export const WOOD_FAR = 0.5;              // ... and there a woodcutter brings only this share

export const HOME_SIZE = 2;               // squares of ground under a home
export const HOME_STORIES = { town: 2, city: 3 }; // every story of a home houses one worker
export const HOME_COST = { town: { wood: 10, brick: 10 }, city: { timber: 10, brick: 10, pottery: 10 } }; // a story, for one more worker
export const CRYSTAL = 10;               // crystals that count as 1 point of offense
export const LOYALTY_CRYSTALS = 2;       // (only for older games: crystals per point of loyalty)
export const HAPPY_LEAST = -10, HAPPY_MOST = 10, HAPPY_START = 0; // happiness of a town at least, at most and at first
export const LOYAL_SWING = 50, DEFENSE_BASE = 1; // percent that every point of happiness adds to the offense and defense of a town, or takes away below 0; the defense of a town without any building
export const EFFICIENCY = 10;             // percent that workers bring more for each point of happiness of the town they live in ...
export const EFFICIENCY_SAD = 20, EFFICIENCY_LEAST = -90; // ... and less for each point below 0; a little work is always done, so that nobody gets stuck for good
export const LEAVE_AT = -4, LEAVE_AFTER = 3; // so unhappy (or worse) for so many turns in a row, and one worker leaves the town; then the count starts again
export const EFFICIENCY_MOST = 100;       // ... at most, in refineries with schools
export const FEEDS = { bread: 1 / 2, cheese: 1, smokedfish: 1 }, GIFT_MOST = 30, GIFT_STEP = 1; // workers that a piece of food feeds for a turn, the most pieces of each that a town can be given per turn, and the steps in between
export const BREAD_SHARE = 1 / 2;         // so much of what the workers need has to be bread
export const HUNGRY = 3, PLENTY = 1 / 2, FEAST = 1; // happiness that a town without any food lacks, and what each time its need on top adds, up to FEAST
export const FIREWOOD = { snow: 4, mild: 2 }, COLD_LACK = 3; // firewood that every worker needs per turn in winter, in towns where snow lies then and in those below the snow line; and the happiness that a town without any lacks
const GIFT_TOP = { firewood: 50 };       // (a full city in the snow burns 48 per turn)
/** The most pieces of a good that a town can be given per turn. */
export const giftMost = (good) => GIFT_TOP[good] ?? GIFT_MOST;
export const FAR = 0.1, FAR_STEP = 10; // happiness that a town lacks for every FAR_STEP squares to the capital of its king
export const LUXURY = { pottery: 2 }, LUXURY_LACK = 1; // what every worker who lives in a city wants per turn besides food, and the happiness that a city without any of it lacks
export const PUSH = 3;                   // towns push a rival's border back by up to this many squares
export const TOWNS_SHARE = 2 / 3;          // the other way to win: bring over this share of the towns and cities that others founded

export const WEATHER = { mountains: 'storm', field: 'rain', forest: 'fire', pasture: 'disease', hills: 'quake', water: 'gale' };
export const WEATHER_LEVELS = { easy: 0.03, medium: 0.10, hard: 0.20 }; // chance per turn; between them it goes up evenly, see weatherScale
/** The setting for bad weather as a number from 0, easy, over 0.5, medium, to 1, hard. Older games have the words. */
export const weatherNumber = (level) => ({ easy: 0, medium: 0.5, hard: 1 }[level] ?? Math.min(1, Math.max(0, Number.isFinite(+level) ? +level : 0.5)));
/** What a table with easy, medium and hard says for a setting, also between them. */
export const weatherScale = (table, level) => { const x = weatherNumber(level) * 2; return x <= 1 ? table.easy + (table.medium - table.easy) * x : table.medium + (table.hard - table.medium) * (x - 1); };
export const WEATHER_RADIUS = 0.9;        // how far bad weather reaches ...
export const RAIN_RADIUS = 0.7;           // ... and rain, which is more local ...
export const QUAKE_RADIUS = 0.636;       // ... and earthquakes: half the area of other bad weather
export const WEATHER_ROUNDS = { storm: 3, rain: 2, fire: 4, disease: 3, quake: 1, gale: 2, flood: 2, drought: 3 };
export const FLOOD_CHANCE = 0.25;         // so much of the bad weather is a flood, once somebody owns land beside a river
export const FLOOD_REACH = 0.18;          // how far from a river the land is flooded: one square to each side
export const LUSH = 2;                    // flooded land brings this many times as much afterwards ...
export const LUSH_ROUNDS = 4;             // ... for so many rounds
export const REGROW = 7;                  // rounds after which all of a burnt forest is back, and a forest square after the last wood was cut there
export const REGROW_FIRST = 2;            // the first burnt squares are back after so many rounds, each at its own time
export const YOUNG = 0.5;                 // burnt squares can be cut once they have grown back this far; the less grown, the less wood
export const WRECKERS = ['quake', 'rain', 'fire', 'flood', 'gale']; // bad weather that damages workshops; a gale (high waves) also harbors
/** What a repair costs: half of the price, rounded up. */
export const half = (cost) => Object.fromEntries(Object.entries(cost).map(([r, n]) => [r, Math.ceil(n / 2)]));
export const BOAT = { wood: 20, ore: 10 };   // a new fishing boat after the old one sank
export const REPAIR = { worker: { wood: 10, brick: 10 }, harbor: half(COSTS.harbor), ship: half(COSTS.ship), lighthouse: half(COSTS.lighthouse) }; // (workshops are free to build, so their repair has a price of its own)
export const BREAKERS = ['quake', 'fire', 'flood', 'gale']; // bad weather that damages the BUILDINGS of towns; their repair costs half the price, too
export const LIGHT = 4;                  // a lighthouse warns about tornados and high waves this far around it, one turn ahead ...
export const LIGHT_SIGHT = 8;            // ... and clears the fog this far around it, once it is finished
export const LIGHT_PATH = 0.3;           // on the edge of a cliff it needs a road this close by
export const DEEP_SEA = 1.25, DEEP_DAMAGE = 5; // this far off the land (10 squares), where the water is dark, a ship loses this much health per turn
export const ATTACK = 0.5;                // a ship can attack another one this close by (4 squares), once per turn
export const LOYAL_FIGHT = 0.1;           // every point of offense (average of the towns) makes a ship this much stronger, up to LOYAL_MOST
export const LOYAL_MOST = 0.5, ODDS = [0.1, 0.9]; // no fight is ever certain
export const FIGHT_DAMAGE = 50;           // what the winner loses against a ship in full health, less against a weak one
export const PIRATES = 2, PIRATE_ROUND = 12, PIRATE_CHANCE = 1 / 4; // at most so many at a time, from this round on; the chance per round that a new one comes
export const PIRATE_SAIL = 1.2, PIRATE_SIGHT = 2, PIRATE_DAMAGE = 25, PIRATE_LOOT = 1 / 3; // way per round, how far they see ships, health they take, share of the cargo they take
export const PIRATE_AWAY = 1;             // they keep this far from harbors
export const PIRATE_CHEST = 3;            // times UNIT goods a pirate has from the start
export const HEALTH = 100;                // of ships and riders
export const WAVE_DAMAGE = 30, TORNADO_DAMAGE = 70; // health a ship loses per round in them
export const SURF = { land: 1.5, length: 2.4, width: 0.75 }; // high waves: how far they look for a shore, how far out they begin, and half their width
export const FIRE_START = 0.4;            // a fire starts at the closest trees within this distance, or not at all
export const FIRE_SPEED = 3;              // squares that a forest fire moves on per round; every square burns for one round, and in its last round the fire doesn't spread any more
export const SAFE_WORKERS = 2;            // a blizzard never takes one of a player's last workers
export const WORKER_DEATH = 1 / 3;

export const WIN_POINTS = 10;
export const MAP_KINDS = ['islands', 'continent', 'mixed']; // kinds of new maps; on a continent, points alone win. Games on the first kind of map have none (null)
export const LONGEST_ROAD_MIN = 5;        // pieces
export const LONGEST_ROAD_POINTS = 2;
export const ISLAND_POINTS = 2;
export const NEW_ISLANDS = 1;             // the winner needs a settlement on this many new islands, besides the points

export const TORNADOS = { easy: 1, medium: 3, hard: 5 };
export const TORNADO_STEP = 1.5;          // how far a tornado moves per round
export const TORNADO_REACH = 0.5;         // ships this close to its way sink, unless they lie at an own harbor or town
export const TORNADO_SHORE = 1;           // tornados keep this far off the land
export const HOLD = 200;                   // goods a ship can carry
export const SAIL = 1.75;                 // map units a ship sails per turn
export const HARBOR = 0.75;               // ships load and unload this close to a harbor or an own settlement; settlers land this close to their ship
export const HARBOR_DISTANCE = 0.9;       // harbors are at least this far apart
export const WATERS = 1.4;                // a finished harbor claims the free sea this far around its jetty
export const FISH_REACH = 1.2;            // how far a fishing boat goes at first, by water ...
export const FISH_FAR = 4;                // ... and at most, when the player moves its circle
export const FISH_LEAST = 0.5;            // that far out it brings only this share
export const FISH = { rich: 20, plain: 10 }; // fish in a square of water when nobody has fished there; the circle is as large as that of a woodcutter
export const FISH_RATE = 24;              // fish per turn from a circle full of rich water right at the house; with half the fish left, half as much
export const FISH_REST = 7;               // rounds that empty water needs to fill up again, once nobody fishes there
export const FISH_ROOM = 0.35;            // fishing boats keep this far from each other
export const WALK_SIGHT = 0.6;            // workers and riders on their way explore this far
export const SIGHT = 2.6;                 // settlements and harbors explore this far ...
export const SHIP_SIGHT = 2.21;           // ... and ships this far
export const FOG_START = 1.2;             // sea around the main island that is known from the start

export const MERCHANT_EVERY = 3;          // each finished harbor gets a visit about every so many rounds
export const MERCHANT_WAY = 3;            // rounds a merchant ship sails until it is there
export const MERCHANT_STAY = 2;           // rounds it stays in port
export const MERCHANT_GIVES = 20;        // what it offers each time
export const MERCHANT_DEALS = 3;          // how often its offer can be taken
export const MERCHANT_MARGIN = 1.5;       // it asks for so much more than it gives; a refined good counts as two raw ones
