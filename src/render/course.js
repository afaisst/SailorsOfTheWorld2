// How the rivers are drawn: from their caves on, narrow in the mountains and wider towards the sea. The land and the rules keep the course and the bed of src/map/rivers.js.
import { smoothstep } from '../core/noise.js';

const THIN = 0.42, FULL = 0.84, GROWS = 2.6; // part of the bed that the water fills at the cave and farther down, and how far it takes to get there

/** For every river: { cave: { x, z, y, dx, dz: which way it flows, size: half the opening } or null, line: [[x, z, half width of the drawn water, height of the water]] }. */
export function coursesOf(map, R) {
  return (R.courses ??= (R.streams ?? R.rivers ?? []).map((l, no) => {
    const river = map.rivers[no]; if (l.length < 20 || R.shoreAt(l[0][0], l[0][1]) < 0.15 || (river?.lines.length ?? 2) > 1) return { cave: null, line: l.map(([x, z, w, y]) => [x, z, w + 0.012, y]) }; // (arms of an old delta have none)
    let from = 1; while (from < 14 && R.heightAt(l[from][0], l[from][1]) > l[from][3] + 0.005) from++; if (from === 14) from = 1; // where the water comes to light
    let way = 0; const line = l.slice(from).map(([x, z, w, y], k, a) => { if (k) way += Math.hypot(x - a[k - 1][0], z - a[k - 1][1]); const part = THIN + (FULL - THIN) * smoothstep(0, GROWS, way), mouth = smoothstep(0.045, 0.1, w); return [x, z, (w + 0.012) * (part + (1 - part) * mouth), y]; });
    const [x, z, w, y] = line[0], b = line[3], d = Math.hypot(b[0] - x, b[1] - z) || 1;
    return { cave: { no, x, z, y: Math.max(y, R.heightAt(x, z) + 0.001), dx: (b[0] - x) / d, dz: (b[1] - z) / d, size: w * 0.98 }, line };
  }));
}
export const cavesOf = (map, R) => coursesOf(map, R).flatMap((c) => c.cave ?? []);
