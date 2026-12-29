// Town borders: which player owns which land. Plain rules, no drawing.
//
// - First come, first served: a border only grows over land nobody owns yet, and claimed land stays claimed.
//   So borders of different players never cross. (Only loyalty pushes a rival's border back: loyalty.js)
// - A settlement's border grows with the workers who live there.
// - It runs over connected land only, never across water or through a rival's land.
// - Touching land of the same player is one region that shares its land and its workers.
//
// - Harbors claim the sea around them in the same way. Anybody may sail through.
//
// `owner` is a Uint8Array with one entry per cell: the player's number, or NOBODY. This is also what gets drawn.
// Distances are map units: 1.732 is one old tile width (docs/MAP_FORMAT.md). The cell shape is never assumed.
import { WATER } from '../map/mapData.js';

export const NOBODY = 255;
export const BORDER = { base: 0.96, perWorker: 0.176, most: { town: 4, city: 8 } }; // most: workers beyond these don't move the border any further

/** How far the border of a settlement with this many workers wants to reach. */
export const reachFor = (workers, kind = 'town') => BORDER.base + BORDER.perWorker * Math.min(workers, BORDER.most[kind]);

export const createOwner = (map) => new Uint8Array(map.grid.count).fill(NOBODY);

/** Claim the free land around `cell` for `player`. Changes `owner` and returns the newly claimed cells. */
export function claimLand(map, owner, player, cell, radius) {
  const free = (i) => map.terrain[i] !== WATER && (owner[i] === NOBODY || owner[i] === player);
  const inside = new Set(map.grid.within(cell, radius).filter(free));
  if (!inside.delete(cell)) return [];
  const reached = [cell], nb = [];
  for (let k = 0; k < reached.length; k++) for (const n of map.grid.neighbours(reached[k], nb)) if (inside.delete(n)) reached.push(n);
  const fresh = reached.filter((i) => owner[i] === NOBODY);
  for (const i of fresh) owner[i] = player;
  return fresh;
}

/** Claim the free sea around `cell`, as far as water connects it. Changes `owner` and returns the newly claimed cells. */
export function claimSea(map, owner, player, cell, radius) {
  const inside = new Set(map.grid.within(cell, radius).filter((i) => map.terrain[i] === WATER)), reached = [cell], nb = [];
  if (!inside.delete(cell)) return [];
  for (let k = 0; k < reached.length; k++) for (const n of map.grid.neighbours(reached[k], nb)) if (inside.delete(n)) reached.push(n);
  const fresh = reached.filter((i) => owner[i] === NOBODY);
  for (const i of fresh) owner[i] = player;
  return fresh;
}

/** Connected areas of land with one owner: [{ player, cells }], and which region each cell is in (-1 = none). */
export function findRegions(map, owner) {
  const at = new Int16Array(owner.length).fill(-1), regions = [], nb = [];
  for (let i = 0; i < owner.length; i++) {
    if (owner[i] === NOBODY || at[i] >= 0 || map.terrain[i] === WATER) continue;
    const player = owner[i], id = regions.length, cells = [i];
    at[i] = id;
    for (let k = 0; k < cells.length; k++) for (const n of map.grid.neighbours(cells[k], nb)) if (at[n] < 0 && owner[n] === player && map.terrain[n] !== WATER) { at[n] = id; cells.push(n); }
    regions.push({ player, cells });
  }
  return { regions, at };
}
