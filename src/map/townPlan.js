// The ground plan of towns that grow: small square tiles around the settlement's cell. Plain geometry for rules and drawing alike;
// what a building costs, how many fit and who may build stays with the rules.
//
// A tile is one square of the map: tile [i, j] is the cell i columns east and j rows south of the settlement's own cell, which is tile [0, 0].
// A new town is the 2 x 2 tiles from [-1, -1] to [0, 0]; its middle is the corner where they meet. Buildings are lists of tiles, one or two that touch.
import { CELL } from './grid.js';

export const TILE = CELL; // side of a tile in map units
export const CORE = [[-1, -1], [0, -1], [-1, 0], [0, 0]];
/** Tiles a refinery takes, by the good it makes: sawmill, firewood maker, bakery with windmill, pottery, cheese dairy, crystal cutter, fish market. The silo stores goods and makes nothing. */
export const REFINERY_TILES = { timber: 2, firewood: 1, bread: 2, pottery: 1, cheese: 1, crystal: 1, smokedfish: 1, silo: 1 };
/** Buildings for the people, where nobody works: [tiles wide, tiles deep]; they can be turned. The first of each pair is for towns and cities, the second for cities only. home: where workers live, one on each storey. */
export const BUILDING_TILES = { home: [2, 1], statue: [2, 1], bigStatue: [2, 2], park: [2, 2], bigPark: [3, 3], theater: [2, 2], market: [2, 2], marketHall: [3, 2], well: [1, 1], fountain: [2, 2], watchtower: [1, 1], fortress: [2, 2], school: [2, 1], university: [3, 2] };
const RINGS = [3, 4, 5], WIDE = [3, 4, 5, 6, 7]; // buildings stay within 3 tiles of the middle; only where nothing is free there, further out (a city has up to 12). WIDE: for those of more than two tiles
/** The outer size of a list of tiles: { i, j, w, d }, from tile [i, j], w tiles wide and d deep. */
export const extent = (tiles) => { const a = tiles.map((t) => t[0]), b = tiles.map((t) => t[1]), i = Math.min(...a), j = Math.min(...b); return { i, j, w: Math.max(...a) - i + 1, d: Math.max(...b) - j + 1 }; };

const key = (t) => `${t[0]},${t[1]}`, SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]];
/** The middle of a settlement in map units: [x, z]. */
export const townMiddle = (grid, cell) => [grid.centerX(cell) - TILE / 2, grid.centerZ(cell) - TILE / 2];

/** The cells of a list of tiles, at the settlement on `cell`, in the same order. -1 stands for places outside the map. */
export function tileCells(map, cell, tiles) {
  const { grid } = map, x = grid.centerX(cell), z = grid.centerZ(cell);
  return tiles.map(([i, j]) => grid.cellAt(x + i * TILE, z + j * TILE));
}

/**
 * Where a refinery (by its good, 'timber' and so on, or by its size in tiles, 1 or 2) or a building of BUILDING_TILES (by its kind, 'park' and so on) can join onto the town: [{ tiles, cells }], the most natural place first.
 * taken: tiles of the buildings that are there already (without the middle); free(cell): may this cell be built on (flat, own land, no road, …)?
 * Every place touches the town, and none of them closes the last way out for a road.
 */
export function extensionSpots(map, cell, kind, taken, free) { for (const rings of (BUILDING_TILES[kind] ?? [1, 1]).reduce((a, b) => a * b) > 2 ? WIDE : RINGS) { const spots = spotsWithin(rings, map, cell, kind, taken, free); if (spots.length) return spots; } return []; }
function spotsWithin(rings, map, cell, kind, taken, free) {
  const [long, short] = BUILDING_TILES[kind] ?? [REFINERY_TILES[kind] ?? kind, 1], size = long * short, shapes = long === short ? [[long, short]] : [[long, short], [short, long]];
  const ok = new Map(), town = new Set([...CORE, ...taken].map(key)), start = (cell * 0.618 % 1) * 6.283;
  const open = (t) => { const k = key(t); if (!ok.has(k)) ok.set(k, tileCells(map, cell, [t]).every((c) => c >= 0 && free(c))); return ok.get(k); };
  const inside = ([i, j]) => i >= -rings && j >= -rings && i < rings && j < rings, land = (t) => tileCells(map, cell, [t]).every((c) => c >= 0 && map.terrain[c] && !map.steep?.[c]);
  const wayOut = (tiles) => { // from the middle over tiles without buildings to the edge of the town's ground
    const shut = new Set([...town, ...tiles.map(key)]), seen = new Set(CORE.map(key)), line = [...CORE];
    for (const t of line) for (const [a, b] of SIDES) { const n = [t[0] + a, t[1] + b], k = key(n); if (seen.has(k) || shut.has(k)) continue; if (!inside(n)) return true; seen.add(k); if (land(n)) line.push(n); }
    return false;
  };
  const out = [];
  for (let j = -rings; j < rings; j++) for (let i = -rings; i < rings; i++) for (const [w, d] of shapes) {
    const tiles = []; for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) tiles.push([i + a, j + b]);
    if (!tiles.every((t) => inside(t) && !town.has(key(t)) && open(t))) continue;
    let shared = 0; for (const t of tiles) for (const [a, b] of SIDES) if (town.has(key([t[0] + a, t[1] + b]))) shared++;
    if (!shared) continue;
    const x = tiles.reduce((s, t) => s + t[0] + 0.5, 0) / size, z = tiles.reduce((s, t) => s + t[1] + 0.5, 0) / size;
    out.push({ tiles, score: Math.sqrt(x * x + z * z) - shared / size * 0.35 + Math.abs(Math.sin((Math.atan2(z, x) - start) / 2)) * 0.1 });
  }
  return out.sort((a, b) => a.score - b.score).filter((s) => wayOut(s.tiles)).map(({ tiles }) => ({ tiles, cells: tileCells(map, cell, tiles) }));
}
