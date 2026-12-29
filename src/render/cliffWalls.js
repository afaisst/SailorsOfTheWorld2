// The cliffs close up: a finer surface over the smooth land, steeper, with beds that stick out by different amounts, clefts and broken edges.
// It is made for one piece of the map at a time, when the camera first comes near; from afar the smooth land with its painted rock is enough.
import * as THREE from 'three';
import { mulberry32, createNoise2D, smoothstep } from '../core/noise.js';

const FINE = 6, CLOSE = 3.1, LIFT = 0.0012; // points per step of the land; how near the camera must be; how far the edge lies above the land
const OUT = 0.026, LEAN = 0.04;             // how far the foot stands out into the sea, and how much more the upper edge. The land itself is moved like that too (`lean`), so a cliff has the same size from near and far

/** For the vertex shader: near the distance where the fine shape is switched off, it lies flat on the land, so there is no step and no jump. */
export const FLATTEN_FAR = `transformed.xz -= rough.zw * smoothstep(${(CLOSE * 0.55).toFixed(2)}, ${(CLOSE * 0.97).toFixed(2)}, distance(cameraPosition, transformed));`;

const RANGE = 0.1; // `lean` is stored in bytes: this much is 127
const at = (R, a, i, j) => a[Math.min(R.n - 1, Math.max(0, j)) * R.n + Math.min(R.n - 1, Math.max(0, i))];
const cubic = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
const smooth = (R, a, u, v) => { const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, row = (q) => cubic(at(R, a, i - 1, q), at(R, a, i, q), at(R, a, i + 1, q), at(R, a, i + 2, q), f); return cubic(row(j - 1), row(j), row(j + 1), row(j + 2), g); };
/** A point of the land at a cliff (u, v in steps) → height, bare rock 0 … 1, how freely it can be moved 0 … 1, the way out to sea, and how far the whole face stands out there. */
function face(R, u, v) {
  const y = smooth(R, R.height, u, v), e = 0.4, gx = (smooth(R, R.height, u + e, v) - smooth(R, R.height, u - e, v)) / (2 * e * R.step), gz = (smooth(R, R.height, u, v + e) - smooth(R, R.height, u, v - e)) / (2 * e * R.step), steep = Math.hypot(gx, gz), q = smooth(R, R.rim ?? R.cliff, u, v);
  return { y, bare: smoothstep(0.55, 1.5, steep) * smoothstep(0.06, 0.18, q), move: smoothstep(0.9, 1.9, steep) * smoothstep(0.22, 0.8, q), ox: -gx / (steep || 1), oz: -gz / (steep || 1), base: OUT - 0.008 + LEAN * smoothstep(0.02, 0.2, y) };
}
/**
 * The leaning faces, at the points of the land: `at(k)` → { x, z: how far point k is moved, rock: 0 turf … 1 bare rock, normal } or undefined where there is no cliff; `bytes(k)` → the same for the attribute `lean` (its last number is 1 where the land stays: that is what the graphics card fills in for pieces without cliffs);
 * `rock(u, v)` between the points, just as the graphics card fills in the land: so rock and turf meet at the same line from near and far.
 */
export function leaning(R) {
  const all = new Map(), { n, step, height } = R; const rim = R.rim ?? R.cliff; if (rim) for (let k = 0; k < n * n; k++) if (rim[k] > 0.03 && R.shore[k] > -0.4) { const f = face(R, k % n, Math.floor(k / n)); if (f.bare > 0) all.set(k, { x: f.ox * f.base * f.move, z: f.oz * f.base * f.move, rock: f.bare, bare: f.bare, normal: null }); }
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), spot = (k, to) => { const s = all.get(k); return to.set((k % n) * step + (s?.x ?? 0), height[k], Math.floor(k / n) * step + (s?.z ?? 0)); };
  for (const [k, s] of all) { spot(k + 1, a).sub(spot(k - 1, c)); spot(k + n, b).sub(spot(k - n, c)); s.normal = b.clone().cross(a).normalize(); }
  for (const [k, s] of all) s.rock *= 1 - smoothstep(0.62, 0.86, s.normal.y) * smoothstep(0.04, 0.09, height[k]); // turf lies on the flat top
  for (let pass = 0; pass < 2; pass++) { // the line between rock and turf runs across the points at any angle: without this it would have teeth
    const now = new Map(); for (const k of all.keys()) { let sum = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) sum += (all.get(k + j * n + i)?.rock ?? 0) * (2 - Math.abs(i)) * (2 - Math.abs(j)); now.set(k, sum / 16); }
    for (const [k, s] of all) s.rock = now.get(k);
  }
  const rockAt = (i, j) => all.get(j * n + i)?.rock ?? 0;
  return {
    at: (k) => all.get(k), bytes: (k) => { const l = all.get(k); return l && [l.x / RANGE * 127, l.z / RANGE * 127, l.rock * 127, (1 - l.bare) * 127]; },
    rock(u, v) { const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, q = rockAt(i + 1, j), r = rockAt(i, j + 1); return f + g <= 1 ? rockAt(i, j) * (1 - f - g) + q * f + r * g : rockAt(i + 1, j + 1) * (f + g - 1) + q * (1 - g) + r * (1 - f); },
  };
}
/** Vertex shader of the land: close to the camera, where the fine shape is in front, the face draws back behind it and a little down. */
export const DRAW_BACK = `{ float back = 1.0 - smoothstep(${(CLOSE * 0.55).toFixed(2)}, ${(CLOSE * 0.95).toFixed(2)}, distance(cameraPosition, transformed)); transformed.xz -= lean.xy * ${RANGE.toFixed(2)} * back; transformed.y -= 0.02 * (1.0 - lean.w) * min(1.0, back * 4.0); }`;

export function cliffWalls(map, R, mat, lean) {
  const per = 32, tiles = [], { n, step, height } = R, group = new THREE.Group(), rand = mulberry32(map.seed * 41 + 9), n2 = createNoise2D(rand), made = new Map(), eye = new THREE.Vector3(1e6, 0, 0);
  const edges = [-0.1], out = [0]; while (edges.at(-1) < 0.6) { edges.push(edges.at(-1) + 0.011 + rand() * rand() * 0.034); out.push((rand() - 0.5) * 0.024); }
  const steepAt = (i, j) => Math.hypot(at(R, height, i + 1, j) - at(R, height, i - 1, j), at(R, height, i, j + 1) - at(R, height, i, j - 1)) / 2 / step;
  const wall = (i, j) => { if (at(R, R.rim ?? R.cliff, i, j) < 0.06) return false; for (let b = 0; b <= 1; b++) for (let a = 0; a <= 1; a++) if (steepAt(i + a, j + b) > 0.55) return true; return false; };

  for (let cz = 0; cz * per < n - 1; cz++) for (let cx = 0; cx * per < n - 1; cx++) { let any = false; for (let j = cz * per; j < (cz + 1) * per && !any; j++) for (let i = cx * per; i < (cx + 1) * per; i++) if (wall(i, j)) { any = true; break; } if (any) tiles.push({ cx, cz, x: R.x0 + (cx + 0.5) * per * step, z: R.z0 + (cz + 0.5) * per * step }); }

  /** One point → [x, y, z, open to the light, bare rock, how far its own relief moves it: x, z] */
  function point(u, v) {
    const { y, bare, move, ox, oz, base } = face(R, u, v), x = R.x0 + u * step, z = R.z0 + v * step; if (bare <= 0) return [x, y + LIFT, z, 1, 0, 0, 0];
    const w = y + n2(x * 1.6, z * 1.6) * 0.02 + n2(x * 7 + 3, z * 7) * 0.004; let k = 0; while (k < edges.length - 2 && edges[k + 1] < w) k++;
    const f = (w - edges[k]) / (edges[k + 1] - edges[k]), t = smoothstep(0.82, 1, f), gap = Math.max(0, 1 - Math.min(Math.abs(f), Math.abs(1 - f)) * 6), part = 0.6 + 0.4 * n2(x * 5 + k * 3.1, z * 5 - k * 1.7); // a bed sticks out more here and less there
    const cleft = Math.max(0, 1 - Math.abs(n2(x * 4.2 + 11, z * 4.2)) * 7) * smoothstep(-0.3, 0.3, n2(x * 2 + 5, z * 2 + 9)), crack = Math.max(0, 1 - Math.abs(n2(x * 11 - 4, z * 11)) * 6);
    const own = (0.008 + (out[k] * (1 - t) + out[k + 1] * t) * part + n2(x * 3.3, z * 3.3 + 20) * 0.018 + n2(x * 16 + y * 40, z * 16 - y * 30) * 0.006 + n2(x * 34 + y * 60, z * 34 - y * 70) * 0.0035 - gap * 0.006 - cleft * 0.034 - crack * 0.01) * move, all = base * move + own;
    return [x + ox * all, y + LIFT, z + oz * all, 1 - Math.min(0.68, gap * 0.4 + cleft * 0.6 + crack * 0.25), lean.rock(u, v), ox * own, oz * own];
  }
  function build({ cx, cz }) {
    const id = new Map(), pos = [], rough = [], index = [], keep = [], W = n * FINE;
    const put = (p, q) => { const key = q * W + p; let k = id.get(key); if (k === undefined) { const a = point(p / FINE, q / FINE); id.set(key, (k = pos.length / 3)); pos.push(a[0], a[1], a[2]); rough.push(a[3], a[4], a[5], a[6]); } return k; };
    for (let j = cz * per - 1; j <= (cz + 1) * per; j++) for (let i = cx * per - 1; i <= (cx + 1) * per; i++) {
      if (i < 1 || j < 1 || i > n - 3 || j > n - 3 || !wall(i, j)) continue; const own = i >= cx * per && j >= cz * per && i < (cx + 1) * per && j < (cz + 1) * per;
      for (let b = 0; b < FINE; b++) for (let a = 0; a < FINE; a++) { if (!own && ((i < cx * per && a < FINE - 1) || (j < cz * per && b < FINE - 1) || (i >= (cx + 1) * per && a) || (j >= (cz + 1) * per && b))) continue; const p = put(i * FINE + a, j * FINE + b), q = put(i * FINE + a + 1, j * FINE + b), r = put(i * FINE + a, j * FINE + b + 1), s = put(i * FINE + a + 1, j * FINE + b + 1); (index.push(p, r, q, q, r, s), own) && keep.push(p, r, q, q, r, s); }
    }
    if (!keep.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('rough', new THREE.Float32BufferAttribute(rough, 4)); g.setIndex(index); g.computeVertexNormals(); g.setIndex(keep); g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; group.add(mesh); return mesh;
  }
  const reach = per * step * 0.5, away = (c) => Math.hypot(Math.max(0, Math.abs(eye.x - c.x) - reach), eye.y, Math.max(0, Math.abs(eye.z - c.z) - reach));
  return {
    group, get made() { return made; },
    look(camera) {
      if (camera.position.distanceToSquared(eye) > 0.01) eye.copy(camera.position); else if (!this.more) return; this.more = false; let one = false;
      for (const c of tiles) { const near = away(c) < CLOSE, mesh = made.get(c); if (mesh) mesh.visible = near; else if (near && mesh === undefined) { if (one) { this.more = true; continue; } made.set(c, build(c)); one = !!made.get(c); } } // one piece per frame at most
    },
    dispose() { for (const m of made.values()) m?.geometry.dispose(); mat.dispose(); },
  };
}
