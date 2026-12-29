// Makes the map for the start screen in the background, so that the page stays usable. Gets { seed, kind, isles, water, great, upland, mountains, px } and answers twice:
// first with the picture, after about half a second: only the layout (coasts, lakes, deep water, flags), not what grows where. Then the finished map is made as well,
// for its `attempt`, which saves the game the search, and the picture comes again with the heights. Or { error }.
import { generateWorld, outlineWorld, oceanIslands } from '../map/worlds.js';
import { drawChart } from '../render/chart.js';
import { Game } from '../rules/game.js';

onmessage = ({ data: { seed, kind, isles, water, great, upland, mountains, px } }) => {
  try {
    const outline = outlineWorld(seed, kind, { isles, water, great, upland, mountains }), key = (goals) => [...goals].sort().join();
    const send = (goals) => { const { data } = drawChart(outline, null, px, { goals: goals.size ? goals : null }); postMessage({ px, data, goals: goals.size }, [data.buffer]); };
    const guess = kind === 'continent' ? new Set() : oceanIslands(outline); send(guess);
    const { map, relief, attempt } = generateWorld(seed, kind, { isles, water, great, upland, mountains }), game = new Game(map, [{}, {}], { kind }); // (what counts for winning comes from the rules themselves)
    const goals = new Set(game.s.newIslands ? map.islands.filter((_, i) => game.newLand(i, 0) != null).map((I) => I.id) : []); const { data } = drawChart(map, relief, px, { heights: true, goals: goals.size ? goals : null }); postMessage({ px, data, goals: goals.size }, [data.buffer]);
    postMessage({ attempt });
  } catch (e) { postMessage({ error: String(e?.stack ?? e) }); }
};
