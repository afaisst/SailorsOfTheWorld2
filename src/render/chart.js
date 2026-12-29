// A schematic map from above, drawn into plain pixels. Large with little mountains and trees, small as a minimap.
import { smoothstep, clamp, mulberry32 } from '../core/noise.js';
import { distanceTo, blur, sample } from '../map/fields.js';
import { FOREST, PASTURE, FIELD, HILLS, MOUNTAINS } from '../map/mapData.js';

const LAND = { [FOREST]: [104, 146, 84], [PASTURE]: [164, 194, 104], [FIELD]: [226, 200, 112], [HILLS]: [196, 146, 98], [MOUNTAINS]: [158, 152, 146] };
const WHITE = [255, 255, 255], PLAIN = [190, 196, 128], OCEAN = [48, 92, 132], OCEAN_FROM = 10, DEEP = [104, 164, 190], SHALLOW = [150, 205, 212], SAND = [244, 228, 184], INK = [70, 58, 48], CLIFF = [96, 80, 68], RIVER = [92, 158, 200], ROCK = [96, 88, 80], FISH = [58, 112, 146];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
// the colors of the Height lens (heightColor in lens.js), but on a scale that is the same for every world, so that worlds can be compared
const LOW = [247, 228, 124], MIDDLE = [243, 150, 50], HIGH = [190, 36, 28], TOP = 1.1, STRONG = 0.45, LINE_EVERY = 0.1;
const heightColor = (h) => { const t = clamp(h / TOP, 0, 1) ** 0.75; return mix(mix(LOW, MIDDLE, smoothstep(0, 0.42, t)), HIGH, smoothstep(0.36, 0.95, t)); };
/** off: distance to the coast in map units, squares: the same in squares; from 10 squares on the sea is deep. */
export const seaColor = (off, squares) => mix(mix(SHALLOW, DEEP, smoothstep(0, 1, off)), OCEAN, smoothstep(OCEAN_FROM - 0.12, OCEAN_FROM + 0.08, squares));
/** Stands in for the relief of a map that has none yet (outlineWorld): only the coast, the land all alike. */
function flat({ grid, terrain }) {
  const { cols: w, rows: h, x0, z0, cell } = grid, inn = distanceTo((i) => !terrain[i], w, h), out = distanceTo((i) => terrain[i], w, h), shore = blur(inn.map((v, i) => (terrain[i] ? v - 0.5 : 0.5 - out[i]) * cell), w, h, 1, 1);
  return { x0, z0, flat: true, shoreAt: (x, z) => sample(shore, w, h, (x - x0) / cell - 0.5, (z - z0) / cell - 0.5), weightAt: () => 0, heightAt: () => 0, riverAt: () => 1 };
}
/** R: the relief, or null for an outline of the coasts only. px: side of the picture. signs: with little drawings (leave them out below about 400 px). goals: Set of islands that get a white flag. heights: the land all alike, with a breath of the colors of the Height lens and lines of equal height. Returns { px, data: RGBA }. */
export function drawChart(map, R, px, { signs = px >= 400, goals = null, heights = false } = {}) {
  if (!R) { R = flat(map); signs = false; }
  const { grid, terrain } = map, side = grid.cols * grid.cell, data = new Uint8ClampedArray(px * px * 4), u = side / px, x0 = R.x0, z0 = R.z0, line = Math.max(u * 1.1, 0.022), sand = Math.max(0.1, u * 1.6), at = (x) => (x - x0) / u;
  const cliffAt = (x, z) => { const i = grid.cellAt(x, z); return i >= 0 && map.cliff?.[i]; };
  const lake = new Uint8Array(grid.count); for (const l of map.lakes ?? []) for (const i of l) lake[i] = 1;
  const coast = distanceTo((i) => terrain[i] !== 0, grid.cols, grid.rows), W = grid.cols, coastAt = (x, z) => { const a = clamp((x + side / 2) / grid.cell - 0.5, 0, W - 1.001), b = clamp((z + side / 2) / grid.cell - 0.5, 0, W - 1.001), i = Math.floor(a), j = Math.floor(b), f = a - i, g = b - j, o = j * W + i; return (coast[o] * (1 - f) + coast[o + 1] * f) * (1 - g) + (coast[o + W] * (1 - f) + coast[o + W + 1] * f) * g; };
  let H = null; if (heights) { H = new Float32Array(px * px); for (let j = 0, k = 0; j < px; j++) for (let i = 0; i < px; i++, k++) H[k] = R.heightAt(x0 + (i + 0.5) * u, z0 + (j + 0.5) * u); }
  /** How much of a line of equal height covers this pixel: every fifth one thicker; where they would run into each other, they fade away. */
  const contour = (i, j) => {
    const k = j * px + i, h = H[k], w = Math.max(1e-5, Math.hypot(H[k + (i < px - 1 ? 1 : 0)] - h, H[k + (j < px - 1 ? px : 0)] - h) / LINE_EVERY), near = (p) => Math.abs(p - Math.round(p)), p = h / LINE_EVERY; if (p < 0.5) return 0;
    return Math.max(0.42 * (1 - smoothstep(0.5, 1.3, near(p) / w)) * (1 - smoothstep(0.2, 0.4, w)), 0.75 * (1 - smoothstep(0.8, 1.7, near(p / 5) * 5 / w)) * (1 - smoothstep(0.9, 1.8, w)));
  };
  for (let j = 0, k = 0; j < px; j++) for (let i = 0; i < px; i++, k += 4) {
    const x = x0 + (i + 0.5) * u, z = z0 + (j + 0.5) * u, s = R.shoreAt(x, z); let c;
    if (s < -line) { c = seaColor(-s, s < -0.8 && !lake[grid.cellAt(x, z)] ? coastAt(x, z) : 0); /* a clear edge: light water joins land into one continent, dark water separates, as in the rules */ for (const d of [0.22]) c = mix(c, [255, 255, 255], 0.3 * smoothstep(line, 0, Math.abs(-s - d))); }
    else {
      let best = PASTURE, top = -1, second = -1; for (let t = 1; t <= 5; t++) { const w = R.weightAt(t, x, z); if (w > top) { second = top; top = w; best = t; } else if (w > second) second = w; } c = R.flat || H ? PLAIN : LAND[best]; if (!R.flat && !H && top - second < 0.12) c = mix(c, INK, 0.1);
      const e = 0.05, h = (R.heightAt(x - e, z - e) - R.heightAt(x + e, z + e)) * (best === MOUNTAINS || best === HILLS ? 1 : 0.5); c = mix(c, h > 0 ? [40, 34, 40] : [255, 250, 235], clamp(Math.abs(h) * 1.7, 0, 0.45)); if (H) { c = mix(c, heightColor(H[k / 4]), STRONG); c = mix(c, INK, contour(i, j)); }
      const wall = s < 0.2 && cliffAt(x, z); if (wall) c = mix(c, CLIFF, smoothstep(0.16, 0.05, s)); else c = mix(SAND, c, smoothstep(sand * 0.75, sand * 1.25, s));
      c = mix(c, RIVER, smoothstep(line * 0.8, -line * 0.2, R.riverAt(x, z)) * (s > 0.0 ? 1 : 0)); c = mix(wall ? CLIFF : INK, c, smoothstep(line * 0.2, line * (wall ? 1.6 : 0.9), Math.abs(s)) * 0.75 + 0.25);
    }
    data[k] = c[0]; data[k + 1] = c[1]; data[k + 2] = c[2]; data[k + 3] = 255;
  }
  /** Fills a convex shape, points in pixels. */
  const fill = (p, c, a = 1) => {
    const X = p.map((q) => q[0]), Y = p.map((q) => q[1]); let turn = 0; for (let k = 0; k < p.length; k++) { const q = p[(k + 1) % p.length]; turn += p[k][0] * q[1] - q[0] * p[k][1]; } const f = turn < 0 ? -1 : 1;
    for (let y = Math.max(0, Math.floor(Math.min(...Y))); y <= Math.min(px - 1, Math.max(...Y)); y++) for (let x = Math.max(0, Math.floor(Math.min(...X))); x <= Math.min(px - 1, Math.max(...X)); x++) {
      let in_ = 1; for (let k = 0; k < p.length; k++) { const q = p[(k + 1) % p.length], dx = q[0] - p[k][0], dy = q[1] - p[k][1]; in_ = Math.min(in_, clamp(f * (dx * (y + 0.5 - p[k][1]) - dy * (x + 0.5 - p[k][0])) / (Math.sqrt(dx * dx + dy * dy) || 1) + 0.5, 0, 1)); } if (in_ <= 0) continue;
      const o = (y * px + x) * 4; for (let k = 0; k < 3; k++) data[o + k] += (c[k] - data[o + k]) * in_ * a;
    }
  };
  if (map.rock) for (let i = 0; i < grid.count; i++) if (map.rock[i]) { const x = at(grid.centerX(i)), y = at(grid.centerZ(i)), r = Math.max(0.9, 0.05 / u); fill([[x - r, y + r * 0.7], [x - r * 0.4, y - r], [x + r * 0.5, y - r * 0.8], [x + r, y + r * 0.7]], ROCK); }
  const flags = () => { if (goals) for (const I of map.islands) if (goals.has(I.id)) { const X = at(I.x), Y = at(I.z), q = Math.max(4.2, 0.55 / u), w = Math.max(0.7, q * 0.08), e = Math.max(1, q * 0.13); // white with a thin dark outline
    fill([[X - w - e, Y + q * 0.7 + e], [X - w - e, Y - q * 1.5 - e], [X + w + e, Y - q * 1.5 - e], [X + w + e, Y + q * 0.7 + e]], INK); fill([[X - w - e, Y - q * 1.5 - e * 1.3], [X + q * 1.4 + e * 1.8, Y - q * 0.92], [X - w - e, Y - q * 0.34 + e * 1.3]], INK);
    fill([[X - w, Y + q * 0.7], [X - w, Y - q * 1.5], [X + w, Y - q * 1.5], [X + w, Y + q * 0.7]], WHITE); fill([[X - w, Y - q * 1.5], [X + q * 1.4, Y - q * 0.92], [X - w, Y - q * 0.34]], WHITE); } };
  if (!signs || H) { flags(); return { px, data }; }
  const rand = mulberry32(map.seed * 3 + 1), list = [], free = (x, z, r) => list.every((o) => (o.x - x) ** 2 + (o.z - z) ** 2 > ((o.r + r) * 0.85) ** 2);
  const cells = [...Array(grid.count).keys()].filter((i) => terrain[i] === MOUNTAINS || terrain[i] === FOREST || (terrain[i] === HILLS)); for (const i of cells.map((i) => [i, terrain[i] === MOUNTAINS ? -R.heightAt(grid.centerX(i), grid.centerZ(i)) : 1 + rand()]).sort((a, b) => a[1] - b[1]).map((q) => q[0])) {
    const x = grid.centerX(i) + (rand() - 0.5) * 0.08, z = grid.centerZ(i) + (rand() - 0.5) * 0.08, t = terrain[i], h = R.heightAt(x, z), r = t === MOUNTAINS ? clamp(0.13 + h * 0.13, 0.13, 0.26) : t === HILLS ? 0.15 : 0.085; if (t === HILLS && rand() < 0.5) continue; if (R.weightAt(t, x, z) < 0.6 || R.shoreAt(x, z) < r + 0.07 || R.riverAt(x, z) < r * 0.8 || !free(x, z, r)) continue; list.push({ x, z, r, t });
  }
  for (const { x, z, r, t } of list.sort((a, b) => a.z - b.z)) {
    const X = at(x), Y = at(z), q = r / u;
    if (t === MOUNTAINS) { fill([[X - q, Y + q * 0.6], [X, Y - q], [X + q, Y + q * 0.6]], INK); const p = q - 1.1; fill([[X - p, Y + q * 0.6 - 0.8], [X, Y - p], [X + p * 0.1, Y + q * 0.6 - 0.8]], [206, 200, 192]); fill([[X, Y - p], [X + p, Y + q * 0.6 - 0.8], [X + p * 0.1, Y + q * 0.6 - 0.8]], [126, 118, 114]); if (r > 0.19) fill([[X - p * 0.36, Y - p * 0.42], [X, Y - p], [X + p * 0.36, Y - p * 0.42], [X, Y - p * 0.25]], [252, 252, 250]); }
    else if (t === HILLS) { const arc = (e, d) => { const o = []; for (let k = 0; k <= 8; k++) { const a = k / 8 * Math.PI; o.push([X - Math.cos(a) * (q - e), Y - Math.sin(a) * (q * 0.62 - e) + d]); } return o; }; fill(arc(0, 0), INK, 0.55); fill(arc(1, 1), [208, 162, 112]); }
    else { fill([[X - q * 0.75, Y + q * 0.7], [X, Y - q], [X + q * 0.75, Y + q * 0.7]], [58, 92, 54]); fill([[X - q * 0.5, Y + q * 0.5], [X, Y - q * 0.7], [X, Y + q * 0.5]], [88, 128, 74]); }
  }
  for (const { x, z } of map.fishGrounds ?? []) for (const [a, b] of [[-0.12, -0.06], [0.1, 0.05]]) { const X = at(x + a), Y = at(z + b), q = 0.085 / u; fill([[X - q, Y], [X - q * 0.2, Y - q * 0.45], [X + q * 0.5, Y], [X - q * 0.2, Y + q * 0.45]], FISH); fill([[X + q * 0.3, Y], [X + q, Y - q * 0.42], [X + q, Y + q * 0.42]], FISH); }
  flags(); return { px, data };
}
