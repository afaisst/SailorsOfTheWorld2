// What a map is, as plain data (see docs/MAP_FORMAT.md). No drawing, no rules.
import { createGrid } from './grid.js';

// Terrain codes stored in map.terrain. The names are the same as in version 1.
export const TERRAIN = ['water', 'forest', 'pasture', 'field', 'hills', 'mountains'];
export const WATER = 0, FOREST = 1, PASTURE = 2, FIELD = 3, HILLS = 4, MOUNTAINS = 5;
export const NO_ISLAND = 255;

const NAMES = {
  en: ['Gull Isle', 'Mossy Atoll', 'Pebble Key', 'Seal Rock', 'Amber Isle', 'Fern Holm', 'Lantern Isle', 'Kelp Cay', 'Puffin Point', 'Driftwood Isle', 'Coral Holm', 'Misty Key',
    'Heron Isle', 'Cedar Key', 'Starfish Cay', 'Thistle Holm', 'Whale Rock', 'Honey Isle', 'Raven Point', 'Shell Key', 'Willow Holm', 'Foxglove Isle', 'Turtle Cay', 'Birch Isle', 'Compass Rock', 'Otter Holm', 'Saffron Key', 'Tern Point', 'Anchor Isle', 'Clover Holm', 'Marlin Cay', 'Juniper Isle', 'Pearl Key', 'Lark Holm', 'Cinder Rock', 'Dolphin Point', 'Sorrel Isle', 'Crab Cay', 'Moonlit Key', 'Hazel Holm', 'Swallow Isle', 'Barnacle Rock'],
  de: ['Möweninsel', 'Moosatoll', 'Kieselkap', 'Robbenfels', 'Bernsteininsel', 'Farnwerder', 'Laterneninsel', 'Tangriff', 'Papageitaucherspitze', 'Treibholzinsel', 'Korallenwerder', 'Nebelkap',
    'Reiherinsel', 'Zedernkap', 'Seesternriff', 'Distelwerder', 'Walfels', 'Honiginsel', 'Rabenspitze', 'Muschelkap', 'Weidenwerder', 'Fingerhutinsel', 'Schildkrötenriff', 'Birkeninsel', 'Kompassfels', 'Otterwerder', 'Safrankap', 'Seeschwalbenspitze', 'Ankerinsel', 'Kleewerder', 'Marlinriff', 'Wacholderinsel', 'Perlenkap', 'Lerchenwerder', 'Aschefels', 'Delfinspitze', 'Sauerampferinsel', 'Krabbenriff', 'Mondscheinkap', 'Haselwerder', 'Schwalbeninsel', 'Seepockenfels'],
};
export const NAME_COUNT = 12, ALL_NAMES = NAMES.en.length; // the first kind of map only knows 12 names: another number would change its islands
export function islandName(island, lang = 'en') {
  if (island.id === 0) return lang === 'de' ? 'Hauptinsel' : 'Main island';
  return (NAMES[lang] ?? NAMES.en)[island.nameNo];
}

export const terrainAt = (map, i) => TERRAIN[map.terrain[i]];

/** What is at a point: { cell, terrain: 'forest', land: true, island: 0, fertile: false }. Null outside the map; island is null at sea. */
export function placeAt(map, x, z) {
  const cell = map.grid.cellAt(x, z);
  if (cell < 0) return null;
  const land = map.terrain[cell] !== WATER;
  return { cell, terrain: TERRAIN[map.terrain[cell]], land, island: land ? map.island[cell] : null, fertile: map.fertility[cell] > 0 };
}

/** Count the cells of each terrain in a list of cells: { forest: 31, field: 12, … } */
export function countTerrain(map, cells) {
  const n = {};
  for (const i of cells) { const t = TERRAIN[map.terrain[i]]; n[t] = (n[t] ?? 0) + 1; }
  return n;
}

// Saving / sending. Runs of equal cells are stored as [value, length, …], a few kB per map.
const pack = (a) => { const o = []; for (let i = 0; i < a.length;) { let j = i; while (j < a.length && a[j] === a[i]) j++; o.push(a[i], j - i); i = j; } return o; };
const unpack = (o, n) => { const a = new Uint8Array(n); for (let k = 0, i = 0; k < o.length; k += 2) { a.fill(o[k], i, i + o[k + 1]); i += o[k + 1]; } return a; };

export function packMap(map) {
  const { cols, rows } = map.grid;
  return { version: 1, seed: map.seed, cols, rows, terrain: pack(map.terrain), island: pack(map.island), buildable: pack(map.buildable), ...(map.steep && { steep: pack(map.steep) }), fertility: pack(map.fertility), ...(map.fish && { fish: pack(map.fish), fishGrounds: map.fishGrounds }), islands: map.islands };
}
export function unpackMap(d) {
  const n = d.cols * d.rows;
  return { seed: d.seed, grid: createGrid(d.cols, d.rows), terrain: unpack(d.terrain, n), island: unpack(d.island, n), buildable: unpack(d.buildable, n), steep: d.steep ? unpack(d.steep, n) : new Uint8Array(n), /* older saves: nothing is too steep */ fertility: unpack(d.fertility, n), fish: d.fish ? unpack(d.fish, n) : new Uint8Array(n), fishGrounds: d.fishGrounds ?? [], islands: d.islands };
}
