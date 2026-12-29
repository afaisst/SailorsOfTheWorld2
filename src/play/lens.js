// The lenses: colored overlays that explain the land. Each one gives the color of every cell and a legend.
// A new lens only needs another entry in LENSES: { name, cells(game) -> { cells, colors }, legend(game) -> html }.
// The legend only says what the colors, lines and numbers mean. Everything else belongs into the tooltip of the thing it is about.
import { T, M, language } from '../text/index.js';
import { RAW, YIELD, FERTILE_YIELD, FIELD_SHARE, YOUNG, CLEARING } from '../rules/constants.js';
import { NOBODY } from '../rules/borders.js';
import { roadAllowed } from '../map/path.js';
import { MOUNTAINS, islandName } from '../map/mapData.js';

const GOODS = { wood: ['#7fae7f', '#1f7a3a'], brick: ['#dda184', '#c4491d'], wool: ['#d3ebb4', '#8fd13f'], grain: ['#f3e3a0', '#f0b400'], ore: ['#b9d9ec', '#2f9fe0'], fish: ['#7cc3cf', '#0f6f8f'] }; // normal, fertile
/** What the numbers of a good count for, as its tooltip. */
const perField = (name) => T`${name}: per ${FIELD_SHARE} squares`, ABOUT = { grain: perField, wool: perField, wood: (name) => T`${name}: from a whole circle, less when it is cut down`, fish: (name) => T`${name}: in your harbor's waters` };
const swatch = (c) => `<span class="sw" style="background:${c}"></span>`;

// One color for every land that shares its goods: [the land, the shallow water that belongs to it]. The home of the first towns comes first; maps have up to ten.
const LANDS = [['#2f9a5f', '#5db082'], ['#7a5cc4', '#9780d1'], ['#e08a1e', '#e7a450'], ['#d8577f', '#e17c9b'], ['#2f86c9', '#5da1d5'], ['#a9bf2f', '#bccd5d'], ['#9a6a3c', '#b08b67'], ['#c4452f', '#d16e5d'], ['#3fb8b0', '#69c8c1'], ['#5d6472', '#818691']];
const stores = new WeakMap();
/** Which land every cell belongs to, as a number from 0 (255 = none), from the same question the game asks before goods are shared. Shallow water belongs to the land around it, where it joins islands. */
function landsOf(game) {
  if (stores.has(game.map)) return stores.get(game.map);
  const { grid, terrain, island, islands } = game.map, order = [...new Set(islands.map((_, i) => game.store(i)))], at = new Uint8Array(grid.count).fill(255), line = [], nb = []; // (the lowest island number first, so the main island leads)
  for (let i = 0; i < grid.count; i++) if (terrain[i]) { at[i] = order.indexOf(game.store(island[i])); line.push(i); }
  if (game.s.apart) for (const c of line) for (const j of grid.touching(c, nb)) if (at[j] === 255 && !game.isDeep(j)) { at[j] = at[c]; line.push(j); }
  const found = { order, at }; stores.set(game.map, found); return found;
}

/** The names of the known islands, each in the color of its continent, in the middle of what is known of it. The large ones first. */
function namesOf(game, at) {
  const { grid, terrain, island, islands } = game.map, sums = new Map();
  for (let i = 0; i < grid.count; i++) if (terrain[i] && game.seen[i]) { const k = island[i], s = sums.get(k) ?? { k, n: 0, x: 0, z: 0, best: Infinity }; s.n++; s.x += grid.centerX(i); s.z += grid.centerZ(i); sums.set(k, s); }
  for (let i = 0; i < grid.count; i++) if (terrain[i] && game.seen[i]) { const s = sums.get(island[i]), d = Math.hypot(grid.centerX(i) - s.x / s.n, grid.centerZ(i) - s.z / s.n); if (d < s.best) { s.best = d; s.cell = i; } }
  return [...sums.values()].sort((a, b) => b.n - a.n).map((s) => ({ text: islandName(islands[s.k], language()), color: LANDS[at[s.cell] % LANDS.length][0], cell: s.cell, size: islands[s.k].size > 1500 ? 24 : 18 }));
}

// Height: from yellow, low, to red, high (the colors of heightColor in src/render/lens.js).
const HEIGHTS = ['#f7e37a', '#f4a22f', '#e0561c', '#c5251a'];

export const createLenses = ({ colors, names, good, label, shown = () => true, slopes, heights, snowFree, storeName }) => ({
  kingdoms: {
    name: M`Kingdoms`,
    cells(game) { const sight = game.sight(); return { cells: Uint8Array.from(game.owner, (o, i) => (o === NOBODY || !sight[i] ? 0 : o + 1)), colors }; },
    legend(game) {
      const n = game.s.players.map(() => 0), sight = game.sight(); let land = 0;
      game.owner.forEach((o, i) => { if (game.map.terrain[i] && game.seen[i]) land++; if (o !== NOBODY && game.map.terrain[i] && sight[i]) n[o]++; });
      return n.map((k, p) => `<div title="${T`Share of the known land, as far as you see it now`}">${swatch(colors[p])}<span>${names[p]}</span><b>${Math.round(100 * k / land)}%</b></div>`).join('');
    },
  },
  yields: {
    name: M`Yields`,
    cells(game) {
      const { map } = game, sight = game.sight(), struck = new Set([...game.struckCells()].filter((c) => sight[c])), towns = game.s.settlements.filter((t) => game.sees(t)), cleared = (i) => game.goodAt(i) === 'wood' && towns.some((t) => map.grid.distance(t.cell, i) < CLEARING), cells = new Uint8Array(map.grid.count);
      for (let i = 0; i < cells.length; i++) if (map.terrain[i] && game.seen[i] && !struck.has(i) && !game.groundBlocker(i) && !cleared(i)) cells[i] = 1 + 2 * RAW.indexOf(game.goodAt(i)) + (map.fertility[i] ? 1 : 0);
      for (const [c, b] of game.burntCells()) if (b.grown < YOUNG && sight[c]) cells[c] = 0; // (burnt)
      for (const [c, t] of Object.entries(game.s.trees)) if (!t.wood && sight[c]) cells[c] = 0; // (cut down, still growing back)
      const at = 1 + 2 * RAW.indexOf('fish'); for (let i = 0; i < cells.length; i++) if (!map.terrain[i] && game.seen[i] && !struck.has(i)) { if (map.fish?.[i]) cells[i] = at + 1; else if (game.owner[i] !== NOBODY && sight[i]) cells[i] = at; } // rich waters everywhere, others where somebody may fish
      for (let i = 0; i < cells.length; i++) if (cells[i] && !shown(RAW[(cells[i] - 1) >> 1])) cells[i] = 0; // (yields the player has unticked)
      return { cells, colors: RAW.flatMap((r) => GOODS[r]) };
    },
    legend: () => `<div class="h" title="${T`No color: no workshop fits, or not ticked`}"><span>${T`Per worker`}</span><b>${YIELD}</b><b>${FERTILE_YIELD}</b></div>` + RAW.map((r) => `<label class="y"${ABOUT[r] ? ` title="${ABOUT[r](label(r))}"` : ''}><input type="checkbox" data-good="${r}" ${shown(r) ? 'checked' : ''} />${good(r)}<span>${label(r)}</span>${swatch(GOODS[r][0])}${swatch(GOODS[r][1])}</label>`).join('') + `<button type="button" class="all">${RAW.every(shown) ? T`Hide all` : T`Show all`}</button>`,
  },
  lands: {
    name: M`Continents`,
    cells(game) {
      const { at } = landsOf(game), { terrain } = game.map;
      return { cells: Uint8Array.from(at, (k, i) => (k === 255 || !game.seen[i] ? 0 : 1 + 2 * (k % LANDS.length) + (terrain[i] ? 0 : 1))), colors: LANDS.flat(), names: namesOf(game, at) };
    },
    legend(game) {
      const { order, at } = landsOf(game), { terrain, island, islands } = game.map, p = game.s.current, known = order.map(() => new Set()), size = order.map(() => 0);
      at.forEach((k, i) => { if (terrain[i] && game.seen[i]) { known[k].add(island[i]); size[k]++; } });
      const rows = order.map((store, k) => ({ k, size: size[k], towns: game.settlementsOf(p).filter((t) => game.store(t.island) === store).length, seen: [...known[k]].sort((a, b) => islands[b].size - islands[a].size) })).filter((x) => x.size).sort((a, b) => b.towns - a.towns || b.size - a.size);
      const about = (x) => `${x.seen.length > 1 ? T`Known islands` : T`Known island`}: ${x.seen.map((i) => islandName(islands[i], language())).join(', ')}`;
      return `<div class="h" title="${T`Towns on one color share all goods.${rows.length > 1 ? T` Only ships carry goods from color to color.` : ''}`}"><span>${T`Your towns`}</span><b></b></div>` + rows.map((x) => `<div title="${about(x)}">${swatch(LANDS[x.k % LANDS.length][0])}<span>${storeName(order[x.k])}</span><b>${x.towns || '–'}</b></div>`).join('');
    },
  },
  slope: {
    name: M`Slope`,
    cells(game) { // the same questions the game asks before it lets you build
      const { map } = game, at = slopes(), n = map.grid.count, noBuilding = new Uint8Array(n), noRoad = new Uint8Array(n);
      for (let i = 0; i < n; i++) if (map.terrain[i]) { noBuilding[i] = game.groundBlocker(i) ? 1 : 0; noRoad[i] = !roadAllowed(map, i) || (map.terrain[i] === MOUNTAINS && !noBuilding[i]) ? 1 : 0; } // (the foot of the mountains, where mines fit, gets the dots)
      return { slopes: at.map((s, i) => (game.seen[i] ? s : -1)), noBuilding, noRoad };
    },
    legend: () => `<div class="ramp"><i></i><span>${T`flat`}</span><span>${T`steep`}</span></div>${[['lines', T`No buildings`, T`Too steep, a river or mountains`], ['cross', T`No buildings or roads`, T`Too steep, a river or mountains`], ['dots', T`Only mines and roads`, T`The foot of the mountains`]].map(([k, t, why]) => `<div title="${why}"><span class="sw ${k}"></span><span>${t}</span></div>`).join('')}`,
  },
  height: {
    name: M`Height`,
    cells(game) {
      const { terrain } = game.map, at = heights();
      return { heights: at.map((h, i) => (terrain[i] && game.seen[i] ? h : -1)), top: at.reduce((a, b) => Math.max(a, b), 0.1), ...snowFree() };
    },
    legend: () => `<div class="ramp"><i style="background:linear-gradient(90deg, ${HEIGHTS.join(', ')})"></i><span>${T`low`}</span><span>${T`high`}</span></div>${[['#fff', T`Snow above, this turn`], ['#7a3fc4', T`Snow above in deep winter`]].map(([c, t]) => `<div><span class="sw" style="background:linear-gradient(#e8a03c 38%, ${c} 38% 62%, #e8a03c 62%)"></span><span>${t}</span></div>`).join('')}<div title="${T`Where the lines are close, the land is steep`}"><span class="sw" style="background:linear-gradient(#e8a03c 42%, #5a3a1c 42% 58%, #e8a03c 58%)"></span><span>${T`Same height`}</span></div>`,
  },
});
