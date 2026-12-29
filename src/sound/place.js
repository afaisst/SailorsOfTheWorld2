// What can be heard at a place: turns the land, the buildings and the weather around the middle of the view into loudness.
// Plain numbers, no audio. About 60 looks at the map for each call, however large the map is.
import { TERRAIN } from '../map/mapData.js';
import { riverDistance } from '../map/rivers.js';

const LOOKS = 60, FOREST = TERRAIN.indexOf('forest'), PASTURE = TERRAIN.indexOf('pasture'), FIELD = TERRAIN.indexOf('field');
// evenly spread points in a circle, the outer ones count less
const SPOTS = Array.from({ length: LOOKS }, (_, k) => { const r = Math.sqrt((k + 0.5) / LOOKS), a = k * 2.399963; return [Math.cos(a) * r, Math.sin(a) * r, 1 - 0.75 * r]; });
const WEIGHT = SPOTS.reduce((s, p) => s + p[2], 0);
/** Which sound a thing makes. */
export const THING = { cows: 'cows', mine: 'mining', wood: 'chopping', build: 'hammering', town: 'town', harbor: 'bell' };
/** Which sounds a kind of weather makes, and how loud (1 = full). */
export const WEATHER = {
  rain: { rain: 1, thunder: 0.8 }, storm: { blizzard: 1, thunder: 0.5 }, gale: { highwaves: 1, wind: 0.6, thunder: 0.4 }, tornado: { tornado: 1 },
  flood: { flood: 1 }, fire: { fire: 1 }, quake: { quake: 1 }, drought: { crickets: 0.8, wind: 0.5 },
};
// how much is left of a sound when zoomed out completely: small things vanish, sea and weather stay
const FAR = { waves: 0.3, highwaves: 0.45, wind: 0.35, blizzard: 0.45, tornado: 0.5, rain: 0.3, thunder: 0.5, flood: 0.3, quake: 0.4, fire: 0.15, meadow: 0.6 };
const SUMMER = 1; // then a whole meadow of crickets sings without a pause; a little grass is enough, it carries far, and a drought doesn't silence it
const clamp = (x) => Math.max(0, Math.min(1, x));

/** zoom 0 (closest) to 1 (everything) → radius of the circle that is heard, in map units */
export const reach = (zoom, side) => 0.75 * Math.pow(side * 0.35 / 0.75, zoom);
/** how loud a sound is at this zoom, 0 to 1 */
export const nearness = (name, zoom) => { const far = FAR[name] ?? 0; return far + (1 - far) * Math.pow(1 - clamp(zoom), FAR[name] ? 1.1 : 1.6); };

export function createPlace(map) {
  const { grid, terrain } = map, side = grid.cols * grid.cell, river = map.river ? riverDistance(map) : null;
  /**
   * view: { x, z, zoom, azimuth }; around: { things: [{ kind, x, z }], weather: [{ kind, x, z, r }], seen: one byte per cell or null }.
   * Returns { name: { level 0 to 1, pan -1 to 1, many } }. Unexplored land and sea stay silent.
   */
  return function listen({ x, z, zoom, azimuth = 0 }, { things = [], weather = [], seen = null, season = null, frozen = () => false } = {}) {
    const out = {}, R = reach(zoom, side), cos = Math.cos(azimuth), sin = Math.sin(azimuth);
    const put = (name, level, dx, dz, many = 1) => { if (level <= 0.003) return; const o = out[name] ??= { level: 0, pan: 0, many: 0 }; o.level += level; o.pan += level * (dx * cos - dz * sin) / R; o.many += many; };
    let known = 0, wood = 0, water = 0, grass = 0, lea = 0, wx = 0, wz = 0, sx = 0, sz = 0;
    for (const [px, pz, w] of SPOTS) {
      const i = grid.cellAt(x + px * R, z + pz * R); if (i < 0 || (seen && !seen[i])) continue; known += w;
      const t = terrain[i]; if (!t) { water += w; sx += px * w; sz += pz * w; } else if (t === FOREST) { wood += w; wx += px * w; wz += pz * w; } else if (t === PASTURE || t === FIELD) { grass += w; if (t === PASTURE) lea += w; }
    }
    const k = 1 / WEIGHT, land = known - water; known *= k;
    const chirps = season === SUMMER ? 'meadow' : 'crickets', winter = season === 3, rim = 4 * wood * (land - wood) * k * k; // no crickets and few birds in winter, no waves on the ice; bees in spring, over pastures and at the rim of forests
    if (season === 0) put('bees', clamp(lea * k * 1.2 + rim * 0.7), 0, 0);
    if (wood) put('birds', clamp(wood * k * 1.8) * (winter ? 0.25 : 1), wx / wood * R, wz / wood * R);
    if (grass && !winter && season !== 0) put(chirps, 0.6 * clamp(season === SUMMER ? 1.15 * Math.sqrt(grass * k) : grass * k * 1.3), 0, 0);
    const mid = grid.cellAt(x, z), still = winter && mid >= 0 && (terrain[mid] > 0 || frozen(mid));
    if (water && !still) { // loudest where sea and land meet, softer on the open sea
      const coast = 4 * water * land * k * k; put('waves', clamp(0.35 * water * k + 0.8 * Math.sqrt(coast)), sx / water * R, sz / water * R);
      put('gulls', 0.7 * clamp(coast * 1.4), sx / water * R, sz / water * R); if (water * k > 0.93) put('whale', 0.6, sx / water * R, sz / water * R);
    }
    put('wind', 0.12 * known + 0.2 * known * zoom, 0, 0); // a light breeze, clearer from high up
    if (winter) put('wind', 0.2 * known, 0, 0);
    if (river && !winter) { const i = grid.cellAt(x, z), d = i < 0 ? 1e3 : river[i], r = Math.max(0.5, R * 0.6); if (i >= 0 && (!seen || seen[i])) put('river', 0.9 * clamp(1 - d / r) ** 1.5 * Math.min(1, 1.2 / R), 0, 0); }
    for (const t of things) { const dx = t.x - x, dz = t.z - z, d = Math.sqrt(dx * dx + dz * dz) / R; if (d < 1 && THING[t.kind]) { const i = seen ? grid.cellAt(t.x, t.z) : 0; if (!seen || (i >= 0 && seen[i])) put(THING[t.kind], (1 - d) ** 1.3, dx, dz); } }
    let bad = 0, wet = 0;
    for (const s of weather) { // heard from outside too, up to twice as far as the circle
      const dx = s.x - x, dz = s.z - z, d = Math.max(0, Math.sqrt(dx * dx + dz * dz) - s.r) / (R + 0.8), g = clamp(1 - d) ** 1.6 * (s.left == null ? 1 : 0.4 + 0.6 * s.left);
      if (g > 0) for (const [name, v] of Object.entries(WEATHER[s.kind] ?? {})) put(name === 'crickets' ? chirps : name, g * v, dx, dz); if (s.kind !== 'quake') bad = Math.max(bad, g); if (s.kind !== 'quake' && s.kind !== 'drought') wet = Math.max(wet, g);
    }
    for (const n of ['birds', 'crickets', 'meadow', 'gulls', 'cows', 'bees']) if (out[n]) out[n].level *= 1 - 0.9 * (n === 'meadow' ? wet : bad); // animals take cover
    if (out.waves && out.highwaves) out.waves.level *= 1 - clamp(out.highwaves.level);
    for (const [n, o] of Object.entries(out)) { o.pan = Math.max(-0.8, Math.min(0.8, o.pan / o.level)); o.level = clamp(o.level) * nearness(n, zoom); }
    return out;
  };
}
