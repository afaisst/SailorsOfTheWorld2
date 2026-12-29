// Rocks in the sea that ships have to sail around. Only on maps made with { rocks: true }.
import { mulberry32 } from '../core/noise.js';
import { distanceTo } from './fields.js';
import { WATER } from './mapData.js';
import { openSea, forgetSea } from './shore.js';

export const ROCKS = {
  near: 0.6,             // rocks in front of a cliff lie at most this far from it
  each: 8,               // one of them for so many squares of cliff
  tall: 0.45,            // part of them that are tall and narrow
  reefs: 3, wide: 0.6,   // groups out at sea (and one more for every island), and how far they spread
  from: 0.8, to: 2,      // a group lies this far from the coast
  apart: 0.24,           // between two rocks there is always a square to sail through
  beach: 0.6, fish: 0.2, // they keep this far from beaches and from rich fishing grounds
};

/** Chooses the rocks -> map.rock: Uint8Array per cell, 0 = none, 1 = low rock, 2 = tall one. Ships can't be on these squares; every other square of the sea stays within reach. */
export function planRocks(map) {
  const { grid, terrain, cliff, fish } = map, rand = mulberry32(map.seed * 71 + 19), rock = (map.rock = new Uint8Array(grid.count)), open = openSea(map).slice(), near = [], w = grid.cols, h = grid.rows;
  const far = (f) => distanceTo(f, w, h).map((d) => d * grid.cell), coast = far((i) => terrain[i] !== WATER), wall = far((i) => cliff?.[i]);
  const beach = far((i) => terrain[i] !== WATER && !cliff?.[i] && grid.neighbours(i, near).some((j) => terrain[j] === WATER)), rich = far((i) => fish[i]);
  const list = []; for (let i = 0; i < grid.count; i++) if (open[i] && beach[i] > ROCKS.beach && rich[i] > ROCKS.fish) list.push(i);
  const passes = (i) => { // can ships still get from every square around this one to every other, close by?
    const ring = grid.touching(i, near).filter((j) => open[j]); if (!ring.length) return true; const block = new Set(grid.within(i, 0.4).filter((j) => open[j] && j !== i)), line = [ring[0]], next = []; block.delete(ring[0]);
    for (const c of line) for (const j of grid.touching(c, next)) if (block.delete(j)) line.push(j); return ring.every((j) => !block.has(j));
  };
  const lay = (i, kind) => { if (grid.within(i, ROCKS.apart).some((j) => rock[j]) || !passes(i)) return false; rock[i] = kind; open[i] = 0; return true; };
  const front = list.filter((i) => wall[i] <= ROCKS.near && coast[i] >= 0.2); let left = Math.round((cliff ?? []).reduce((s, c) => s + c, 0) / ROCKS.each);
  for (let t = 0; t < 2000 && left > 0 && front.length; t++) if (lay(front[Math.floor(rand() * front.length)], rand() < ROCKS.tall ? 2 : 1)) left--;
  const sea = list.filter((i) => coast[i] >= ROCKS.from && coast[i] <= ROCKS.to), at = []; let reefs = ROCKS.reefs + map.islands.length;
  for (let t = 0; t < 400 && reefs > 0 && sea.length; t++) {
    const c = sea[Math.floor(rand() * sea.length)]; if (at.some((o) => grid.distance(o, c) < 2)) continue; at.push(c); reefs--;
    const round = grid.within(c, ROCKS.wide).filter((i) => open[i] && rich[i] > ROCKS.fish && beach[i] > ROCKS.beach); let many = 5 + Math.floor(rand() * 4), tall = rand() < 0.6 ? 1 : 0;
    for (let k = 0; k < 60 && many > 0; k++) if (lay(round[Math.floor(rand() * round.length)], tall ? 2 : 1)) { many--; tall = 0; }
  }
  forgetSea(map);
}
