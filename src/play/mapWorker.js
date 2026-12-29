// Makes the map for the start screen in the background, so that the page stays usable. Gets { seed, kind, isles, water, great, upland, mountains, px } and answers with a picture three times:
// first only the layout (coasts, lakes, deep water, flags); then with rough heights, for the terrain that will most likely be taken; at last from the finished map. That one is made anyway,
// for its `attempt`, which saves the game the search. In about one of five worlds the search takes another terrain in the end, then the last picture shows it. Or { error }.
import { generateWorld, oceanIslands } from '../map/worlds.js';
import { buildRelief, LOOK } from '../map/relief.js';
import { drawChart } from '../render/chart.js';
import { Game } from '../rules/game.js';

const ROUGH = 2; // points per side of a square for the rough heights; the finished map has twice as many

onmessage = ({ data: { seed, kind, isles, water, great, upland, mountains, px } }) => {
  try {
    let guess = new Set(); const send = (map, relief, goals) => { const { data } = drawChart(map, relief, px, { heights: !!relief, goals: goals.size ? goals : null }); postMessage({ px, data, goals: goals.size, heights: !!relief}, [data.buffer]); };
    const { map, relief, attempt } = generateWorld(seed, kind, { isles, water, great, upland, mountains }, {
      coasts(map) { if (kind !== 'continent') guess = oceanIslands(map); send(map, null, guess); },
      terrain(map) { send(map, buildRelief({ ...map, fertility: new Uint8Array(map.grid.count) }, LOOK, ROUGH), guess); },
    });
    const game = new Game(map, [{}, {}], { kind }); // (what counts for winning comes from the rules themselves)
    send(map, relief, new Set(game.s.newIslands ? map.islands.filter((_, i) => game.newLand(i, 0) != null).map((I) => I.id) : [])); postMessage({ attempt });
  } catch (e) { postMessage({ error: String(e?.stack ?? e) }); }
};
