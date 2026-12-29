// The high mountains, finer than the rest of the land: sharp ridges out of ridged noise in which every octave grows on the crests of the last one, then rain that cuts gullies.
//
// Only for looking at. The map and the rules keep the smooth heights: wherever anything can stand (roads, mines, towns, and all ground a road could reach), along rivers and at cliffs
// nothing moves at all, so saved games fit. raisePeaks() changes relief.height in place (relief.ground keeps the old one) and has to run before anything is drawn on the land.
//
// Efficiency: the mountains are cut into small patches with four times as many points per side as the land. All patches share the index lists of terrain.js; far away every
// second or fourth point is enough (see DETAIL). A skirt hangs from the edge of every patch, so neighbors with different detail show no gaps.
import * as THREE from 'three';
import { mulberry32, createNoise2D, fbm, clamp, smoothstep } from '../core/noise.js';
import { erode } from '../core/erosion.js';
import { distanceTo, blur, sample } from '../map/fields.js';
import { SUB } from '../map/relief.js';
import { roadAllowed, siteAllowed, mineAllowed } from '../map/path.js';
import { MOUNTAINS } from '../map/mapData.js';

export const PATCH = 6, FINE = 4; // cells per side of a patch; points of a patch for every point of the land
export const DETAIL = { distance: 1, quality: 1 }; // distance: larger = the full detail reaches farther (1: all points up to 4.5 units from the camera, half of them up to 10); quality: the same, set by the graphics setting
export const SHAPE = { ridges: 1.08, floor: 0.66, steepest: [1.15, 2.7], rain: 1.3, fine: 0.011, guard: [0.05, 0.3] }; // guard: how far from the nearest ground in use the new shape begins and is complete
const Q = PATCH * SUB * FINE + 1, HALF = FINE / 2;

/** Which squares are in use or could be: everything but the mountains no road gets to. keep: squares in use already, for example by roads that were built when steeper ones were allowed. */
function wild(map, keep) {
  const { grid, terrain } = map, open = new Uint8Array(grid.count), todo = [], nb = [];
  for (let i = 0; i < grid.count; i++) if (terrain[i] !== MOUNTAINS || siteAllowed(map, i) || mineAllowed(map, i)) { open[i] = 1; if (terrain[i]) todo.push(i); }
  for (const i of keep) if (!open[i]) { open[i] = 1; todo.push(i); } // (such a road can still be continued)
  while (todo.length) for (const j of grid.touching(todo.pop(), nb)) if (!open[j] && roadAllowed(map, j)) { open[j] = 1; todo.push(j); }
  return open;
}

/** Mountains that lie together, as squares of points twice as fine as the land: [{ c0, r0, S }] in points of the land. */
function regions(map, free, n) {
  const { grid } = map, W = grid.cols, seen = new Uint8Array(grid.count), nb = [], out = [];
  for (let s = 0; s < grid.count; s++) {
    if (seen[s] || !free[s]) continue; const list = [s]; seen[s] = 1; let c0 = W, c1 = 0, r0 = W, r1 = 0;
    for (const i of list) { const c = i % W, r = (i - c) / W; c0 = Math.min(c0, c); c1 = Math.max(c1, c); r0 = Math.min(r0, r); r1 = Math.max(r1, r); for (const j of grid.neighbours(i, nb)) if (free[j] && !seen[j]) { seen[j] = 1; list.push(j); } }
    if (list.length < 6) continue; const side = Math.max(c1 - c0, r1 - r0) + 5; c0 = Math.max(0, Math.min(W - side, c0 - 2)); r0 = Math.max(0, Math.min(W - side, r0 - 2));
    out.push({ list, c0: c0 * SUB, r0: r0 * SUB, S: Math.min(side, W) * SUB * HALF + 1 });
  }
  return out;
}

/** The rivers' first stretch, high up where nobody gets to: { l: line, end: index of the point where it reaches ground in use, off: distance from its middle, at: index on the line, for the points of a region }. */
function springs(R, farAt) {
  const out = []; for (const l of R.rivers ?? []) { let end = 0; while (end < l.length && farAt(l[end][0], l[end][1]) > 1.05 && R.shoreAt(l[end][0], l[end][1]) > 0.3) end++; if (end > 5) out.push({ l, end, lift: (k) => 1 - smoothstep(end - 8, end - 1, k) }); } return out;
}
/** For every point of a region close to such a stretch: how far it is from it and where along it. */
function along({ l, end }, G, fine, far) {
  const { S } = G, off = new Map(); for (let q = 1; q <= Math.min(end + 6, l.length - 1); q++) { const [ax, az] = l[q - 1], dx = l[q][0] - ax, dz = l[q][1] - az, l2 = dx * dx + dz * dz || 1e-9;
    for (let j = Math.max(0, Math.ceil((Math.min(az, l[q][1]) - far - G.z) / fine)); j <= Math.min(S - 1, (Math.max(az, l[q][1]) + far - G.z) / fine); j++) for (let i = Math.max(0, Math.ceil((Math.min(ax, l[q][0]) - far - G.x) / fine)); i <= Math.min(S - 1, (Math.max(ax, l[q][0]) + far - G.x) / fine); i++) { const x = G.x + i * fine - ax, z = G.z + j * fine - az, t = clamp((x * dx + z * dz) / l2, 0, 1), d = Math.hypot(x - dx * t, z - dz * t), k = j * S + i, o = off.get(k); if (d < far && (!o || d < o[0])) off.set(k, [d, q - 1 + t]); } }
  return off;
}
export function raisePeaks(map, R, keep = []) {
  if (R.peaks) return R.peaks;
  const { grid } = map, W = grid.cols, { n, step, x0, z0 } = R, B = R.height, open = wild(map, keep), free = open.map((v) => 1 - v), noise = mulberry32(map.seed * 71 + 13), n1 = createNoise2D(noise), n2 = createNoise2D(noise);
  const fine = step / HALF, far = distanceTo((i) => open[i], W, W), all = regions(map, free, n), T = new Float32Array(R.height), before = R.heightAt;
  if (R.cliff) { R.rim = R.cliff.slice(); for (let k = 0; k < R.rim.length; k++) if (R.rim[k]) R.rim[k] *= 1 - smoothstep(0.24, 0.4, R.shore[k]); } // a cliff is only the edge of the land: the mountains behind it have their own rock
  const at = (a, x, z) => sample(a, n, n, (x - x0) / step, (z - z0) / step), farAt = (x, z) => sample(far, W, W, (x - x0) / grid.cell - 0.5, (z - z0) / grid.cell - 0.5);
  /** How much of the new shape holds here, 0 … 1. */
  const high = springs(R, farAt), streams = (R.rivers ?? []).map((l) => l.slice());
  const share = (x, z, lift = 0) => { const d = (farAt(x, z) - 0.5) * grid.cell; if (d <= SHAPE.guard[0]) return 0; let v = smoothstep(...SHAPE.guard, d) * smoothstep(0.05, 0.3, at(R.shore, x, z)); if (R.river) v *= lift + (1 - lift) * smoothstep(0.03, 0.16, at(R.river, x, z)); if (R.cliff) { const c = smoothstep(0, 0.05, at(R.cliff, x, z)); v *= 1 - c * (1 - smoothstep(0.52, 0.8, at(R.shore, x, z))); } return v; }; // (the squares at a cliff belong to the coarser land: up to there it must be the same)
  for (const G of all) {
    const { S, c0, r0 } = G, N = S * S, base = new Float32Array(N), part = new Float32Array(N), H = new Float32Array(N), mine = new Uint8Array(W * W), pts = [];
    for (const i of G.list) for (const j of grid.within(i, 0.2)) mine[j] = 1; G.x = x0 + c0 * step; G.z = z0 + r0 * step; let top = 1e-6;
    // springs: the ground closes over the ravine that the map has cut there; the water comes out of a cave where the mountain begins
    const springsHere = high.filter(({ l }) => mine[grid.cellAt(l[0][0], l[0][1])]).map((v) => ({ v, near: along(v, G, fine, 0.45) })), lifted = new Map(); for (const { v, near } of springsHere) for (const [k, [d, q]] of near) lifted.set(k, Math.max(lifted.get(k) ?? 0, v.lift(q) * (1 - smoothstep(0.38, 0.45, d))));
    for (let j = 0, k = 0; j < S; j++) for (let i = 0; i < S; i++, k++) { const x = G.x + i * fine, z = G.z + j * fine; base[k] = at(B, x, z); const c = grid.cellAt(x, z); if (c >= 0 && mine[c]) part[k] = share(x, z, lifted.get(k)); }
    const ground = base.slice(); if (lifted.size && R.uncut) { const whole = (i, j) => R.uncut.get(j * n + i) ?? B[j * n + i]; for (const [k, v] of lifted) { const u = (k % S) / HALF + c0, w = Math.floor(k / S) / HALF + r0, i = Math.min(n - 2, u | 0), j = Math.min(n - 2, w | 0), a = u - i, b = w - j; ground[k] += ((whole(i, j) * (1 - a) + whole(i + 1, j) * a) * (1 - b) + (whole(i, j + 1) * (1 - a) + whole(i + 1, j + 1) * a) * b - base[k]) * v; } }
    const round = blur(ground, S, S, 3, 2), rand = mulberry32(map.seed * 97 + c0 * 31 + r0);
    for (let j = 0, k = 0; j < S; j++) for (let i = 0; i < S; i++, k++) {
      H[k] = base[k]; if (!part[k]) continue; pts.push(k); const x = i * fine + c0 * step, z = j * fine + r0 * step, u = x + fbm(n2, x * 1.5, z * 1.5, 3) * 0.3, v = z + fbm(n2, x * 1.5 + 9, z * 1.5 - 3, 3) * 0.3;
      let sum = 0, amp = 0.5, f = 1.45, prev = 1; for (let o = 0; o < 6; o++) { let r = 1 - Math.abs(n1(u * f + o * 17, v * f - o * 11)) * 1.25; r = r > 0 ? r * r : 0; sum += r * amp * prev; prev = r; amp *= 0.52; f *= 2.07; }
      const u0 = R.up ? at(R.up, G.x + i * fine, G.z + j * fine) : 0, h = u0 + (round[k] - u0) * (SHAPE.floor + SHAPE.ridges * sum); H[k] = base[k] + (h - base[k]) * part[k]; if (H[k] > top) top = H[k];
    }
    if (!pts.length) { G.none = true; continue; }
    // no needles: rock breaks off where it gets too steep, here sooner, there later. Two sweeps carry the limit over the whole mountain
    const limit = new Float32Array(N); for (const k of pts) { const x = (k % S) * fine, z = Math.floor(k / S) * fine; limit[k] = fine * (SHAPE.steepest[0] + (SHAPE.steepest[1] - SHAPE.steepest[0]) * smoothstep(-0.45, 0.5, fbm(n2, x * 3.1 + G.x, z * 3.1 + G.z, 3))); }
    const fall = (k, s) => { const l = limit[k], d = l * 1.414; H[k] = Math.min(H[k], H[k - s] + l, H[k - s * S] + l, H[k - s * (S + 1)] + d, H[k - s * (S - 1)] + d); };
    for (const k of pts) fall(k, 1); for (let q = pts.length - 1; q >= 0; q--) fall(pts[q], -1); top = 1e-6; for (const k of pts) if (H[k] > top) top = H[k];
    for (let k = 0; k < N; k++) H[k] /= top; let next = 0, p = 0; // rain falls only here
    const drops = () => (next++ & 1 ? (Math.floor(p / S) + rand()) / (S - 2) : ((p = pts[Math.floor(rand() * pts.length)]) % S + rand()) / (S - 2)), sharp = H.slice(), { wear, deposit } = erode(H, S, drops, { droplets: Math.round(pts.length * SHAPE.rain), radius: 2, erodeSpeed: 0.35 });
    const norm = (a) => { a = blur(a, S, S, 1, 1); let s = 0; for (const k of pts) s += a[k]; s = s / pts.length || 1; for (let k = 0; k < N; k++) a[k] = Math.min(1, a[k] / s / 4); return a; }, soft = blur(H, S, S, 1, 1);
    const rise = (G.rise = new Float32Array(N)); for (let k = 0; k < N; k++) { H[k] = (H[k] * 0.45 + soft[k] * 0.15 + sharp[k] * 0.4) * top; /* the rain blunts the summits: some of the sharp shape comes back */ }
    for (let k = 0; k < N; k++) { const h = H[k]; rise[k] = part[k] ? (h - base[k]) * Math.min(1, part[k] * 1.5) : 0; H[k] = base[k] + rise[k]; }
    G.part = part; G.wear = norm(wear); G.deposit = norm(deposit); const wide = blur(H, S, S, 5, 2), near = blur(H, S, S, 2, 1); G.hollow = wide.map((v, k) => clamp(0.5 + (H[k] - v) * 4.5 + (H[k] - near[k]) * 9, 0, 1));
    for (let j = 0; j < S; j += HALF) for (let i = 0; i < S; i += HALF) { const k = j * S + i; if (rise[k]) T[(r0 + j / HALF) * n + c0 + i / HALF] += rise[k]; }
  }
  const list = all.filter((G) => !G.none), inside = (G, x, z) => x >= G.x && z >= G.z && x < G.x + (G.S - 1) * fine && z < G.z + (G.S - 1) * fine;
  R.ground = B; R.groundAt = before; R.height = T; R.heightAt = (x, z) => { let h = before(x, z); for (const G of list) if (inside(G, x, z)) h += sample(G.rise, G.S, G.S, (x - G.x) / fine, (z - G.z) / fine); return h; };
  // what is drawn: the rivers from their caves on
  for (const { l, end } of high) streams[R.rivers.indexOf(l)] = l.slice(Math.max(0, end - 4)); R.streams = streams;
  if (R.river) { R.bank = R.river.slice(); for (const v of high) { const { l, end } = v; for (let q = 0; q < end; q++) for (let j = Math.ceil((l[q][1] - 0.36 - z0) / step); j <= (l[q][1] + 0.36 - z0) / step; j++) for (let i = Math.ceil((l[q][0] - 0.36 - x0) / step); i <= (l[q][0] + 0.36 - x0) / step; i++) { const d = Math.hypot(x0 + i * step - l[q][0], z0 + j * step - l[q][1]), k = j * n + i; if (d < 0.36 && R.bank[k] < 0.36 && Math.abs(d - l[q][2] - R.river[k]) < 0.03) R.bank[k] += v.lift(q) * 0.4; } } } // (no gravel and grass where the ravine was)
  return (R.peaks = { list, fine, inside, n1, base: B });
}

/** Smooth sample (quadratic B-spline would soften the crests: this one goes through the points). */
function cubic(a, S, x, y) {
  const i = clamp(Math.floor(x), 1, S - 3), j = clamp(Math.floor(y), 1, S - 3), u = x - i, v = y - j;
  const w = (t) => [((2 - t) * t - 1) * t / 2, ((3 * t - 5) * t * t + 2) / 2, ((4 - 3 * t) * t + 1) * t / 2, (t - 1) * t * t / 2], p = w(u), q = w(v); let s = 0;
  for (let b = 0; b < 4; b++) { const k = (j + b - 1) * S + i; s += q[b] * (a[k - 1] * p[0] + a[k] * p[1] + a[k + 1] * p[2] + a[k + 2] * p[3]); } return s;
}

const all4 = {};
function indexList(stride, own = null) { // own: { shown(i, j) } for a patch that is drawn only in part
  const lists = own ?? all4; if (lists[stride]) return lists[stride]; const a = [], E = Q - 1;
  for (let j = 0; j < E; j += stride) for (let i = 0; i < E; i += stride) { if (own && !own.shown(i, j)) continue; const p = j * Q + i, q = p + stride, r = p + stride * Q, s = r + stride; a.push(p, r, q, q, r, s); }
  const edge = [(i) => i, (i) => (Q - 1) * Q + i, (i) => i * Q, (i) => i * Q + Q - 1]; // the skirt: four rows of points below the edges
  edge.forEach((f, e) => { for (let i = 0; i < E; i += stride) { const p = f(i), q = f(i + stride); if (own && !own.shown(Math.min(p % Q, E - 1), Math.min(p / Q | 0, E - 1))) continue; const r = Q * Q + e * Q + i, s = r + stride; if (e === 0 || e === 3) a.push(p, q, r, q, s, r); else a.push(p, r, q, q, r, s); } });
  return (lists[stride] = new THREE.BufferAttribute(new Uint16Array(a), 1));
}

/** The patches: every square of PATCH cells with mountains in it. -> { group, covers(i, j: point of the land), look(camera), dispose } */
export function createPeaks(map, R, material, depth) {
  const P = R.peaks, { n, step, x0, z0 } = R, { cols } = map.grid, many = cols / PATCH, e = step / FINE, group = new THREE.Group(), patches = [], B = 2 /* steps of the land per block */, mb = (n - 1) / B, on = new Uint8Array(mb * mb), nb = PATCH * SUB / B, M = R.weight[MOUNTAINS], per = PATCH * SUB, E = Q + 2, h = new Float32Array(E * E);
  for (let b = 0; b < many; b++) for (let a = 0; a < many; a++) {
    let some = false, whole = true; for (let j = 0; j <= per; j++) for (let i = 0; i <= per; i++) { const k = (b * per + j) * n + a * per + i; if (M[k] > 0.12 && R.shore[k] > 0.05) some = true; } if (!some) continue;
    if (!R.rim) for (let j = 0; j < nb; j++) on.fill(1, (b * nb + j) * mb + a * nb, (b * nb + j) * mb + (a + 1) * nb);
    else { some = false; for (let j = 0; j < nb; j++) for (let i = 0; i < nb; i++) { let edge = false; for (let y = -1; y <= B + 1; y++) for (let x = -1; x <= B + 1; x++) if (R.rim[clamp((b * nb + j) * B + y, 0, n - 1) * n + clamp((a * nb + i) * B + x, 0, n - 1)] > 0.03) edge = true; if (edge) whole = false; else { on[(b * nb + j) * mb + a * nb + i] = 1; some = true; } } if (!some) continue; } // blocks at a cliff stay with the land
    const X = x0 + a * per * step, Z = z0 + b * per * step, near = P.list.filter((G) => X + per * step >= G.x && Z + per * step >= G.z && X <= G.x + (G.S - 1) * P.fine && Z <= G.z + (G.S - 1) * P.fine);
    const pos = new Float32Array((Q * Q + 4 * Q) * 3), nor = new Int8Array((Q * Q + 4 * Q) * 4), crag = new Uint8Array((Q * Q + 4 * Q) * 4); let lo = 9, hi = -9;
    for (let j = 0, k = 0; j < E; j++) for (let i = 0; i < E; i++, k++) {
      const x = X + (i - 1) * e, z = Z + (j - 1) * e, inner = i > 0 && j > 0 && i <= Q && j <= Q, o = ((j - 1) * Q + i - 1) * 4; let y = sample(P.base, n, n, (x - x0) / step, (z - z0) / step), part = 0, hollow = 0.5, wear = 0, fan = 0;
      for (const G of near) { if (!P.inside(G, x, z)) continue; const gx = (x - G.x) / P.fine, gz = (z - G.z) / P.fine, p = sample(G.part, G.S, G.S, gx, gz); if (p <= 0) continue; part = p; y += cubic(G.rise, G.S, gx, gz); if (inner) { hollow = sample(G.hollow, G.S, G.S, gx, gz); wear = sample(G.wear, G.S, G.S, gx, gz); fan = sample(G.deposit, G.S, G.S, gx, gz); } }
      if (part > 0.05) { const f = 27, r = 1 - Math.abs(P.n1(x * f, z * f)) * 1.6, s = 1 - Math.abs(P.n1(x * f * 2.1 + 5, z * f * 2.1)) * 1.6; y += (r * 0.65 + s * 0.35 * Math.max(0, r) - 0.45) * SHAPE.fine * part * smoothstep(0.2, 0.6, y) * (1 - fan * 0.7); }
      h[k] = y; if (inner) { crag[o] = hollow * 255; crag[o + 1] = wear * 255; crag[o + 2] = fan * 255; crag[o + 3] = part * 255; if (y < lo) lo = y; if (y > hi) hi = y; }
    }
    for (let j = 0, v = 0; j < Q; j++) for (let i = 0; i < Q; i++, v++) { const k = (j + 1) * E + i + 1, nx = (h[k - 1] - h[k + 1]) / 2 / e, nz = (h[k - E] - h[k + E]) / 2 / e, q = 127 / Math.sqrt(nx * nx + nz * nz + 1); pos[v * 3] = X + i * e; pos[v * 3 + 1] = h[k]; pos[v * 3 + 2] = Z + j * e; nor[v * 4] = nx * q; nor[v * 4 + 1] = q; nor[v * 4 + 2] = nz * q; }
    [(i) => i, (i) => (Q - 1) * Q + i, (i) => i * Q, (i) => i * Q + Q - 1].forEach((f, s) => { for (let i = 0; i < Q; i++) { const v = f(i), t = Q * Q + s * Q + i; pos[t * 3] = pos[v * 3]; pos[t * 3 + 1] = pos[v * 3 + 1] - 0.05; pos[t * 3 + 2] = pos[v * 3 + 2]; for (let c = 0; c < 4; c++) { nor[t * 4 + c] = nor[v * 4 + c]; crag[t * 4 + c] = crag[v * 4 + c]; } } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('crag', new THREE.BufferAttribute(crag, 4, true)); const lists = whole ? null : { shown: (i, j) => on[(b * nb + (j / (B * FINE) | 0)) * mb + a * nb + (i / (B * FINE) | 0)] }; g.setIndex(indexList(4, lists));
    const w = per * step, x = X + w / 2, z = Z + w / 2; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, (lo + hi) / 2, z), Math.hypot(w * 0.7072, (hi - lo) / 2 + 0.05));
    const m = new THREE.Mesh(g, material); m.receiveShadow = true; m.castShadow = hi > 0.25; m.customDepthMaterial = depth; m.matrixAutoUpdate = false; group.add(m); patches.push({ mesh: m, x, y: (lo + hi) / 2, z, stride: 4, lists });
  }
  return {
    group, patches, covers: (i, j) => on[(j / B | 0) * mb + (i / B | 0)] === 1,
    look({ position: p }) { for (const q of patches) { const d = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) / DETAIL.distance / DETAIL.quality, f = q.stride === 1 ? 1.06 : 0.97, s = d < 4.5 * f ? 1 : d < 10 * (q.stride <= 2 ? 1.06 : 0.97) ? 2 : 4; if (s !== q.stride) { q.stride = s; q.mesh.geometry.setIndex(indexList(s, q.lists)); } } },
    dispose() { for (const q of patches) q.mesh.geometry.dispose(); },
  };
}

/** Rock of the high mountains, for the shader of the land: granite with beds, clefts and chutes, scree below them, dark hollows and pale crests. Uses vN, vW, vRise, kind, grain, col; sets col, crg and perch (how flat it is for snow). */
export const CRAG = /* glsl */ `
  vec3 crg = vec3(0.0); float perch = vRise.y, craggy = 0.0; if (kind.a > 0.32) {
    vec3 cn = normalize(vN), cw = pow(abs(cn), vec3(4.0)), cp = vec3(vW.x, vRise.x, vW.y); cw /= cw.x + cw.y + cw.z;
    #define FACE(a, b) (texture2D(uNoise, vec2(cp.z * a, cp.y * b)) * cw.x + texture2D(uNoise, vec2(cp.x * a + 0.37, cp.y * b)) * cw.z + texture2D(uNoise, cp.xz * a) * cw.y)
    vec4 wide = FACE(0.42, 0.36), mid = FACE(1.6, 1.15), small = FACE(5.3, 3.9), dust = FACE(17.0, 14.0), chute = FACE(4.2, 0.55);
    float steepness = 1.0 - cn.y, up = 1.0 - cw.y;
    float bed = sin((cp.y + cp.x * 0.22 - cp.z * 0.13) * 62.0 + (wide.r - 0.5) * 16.0 + (mid.r - 0.5) * 7.0), cleft = (1.0 - smoothstep(0.0, 0.03, abs(mid.r - 0.5))) * smoothstep(0.35, 0.6, wide.g + 0.1), split = (1.0 - smoothstep(0.0, 0.035, abs(small.r - 0.5))) * 0.7, run = smoothstep(0.52, 0.3, chute.r) * up;
    float tone = 0.42 + (mid.r - 0.5) * 0.9 + (small.r - 0.5) * 0.7 + (dust.g - 0.5) * 0.55 + bed * 0.1 * up + (vCrag.x - 0.5) * 0.7 - steepness * 0.3;
    vec3 rock = mix(vec3(0.075, 0.072, 0.074), vec3(0.36, 0.335, 0.295), clamp(tone, 0.0, 1.0)); rock = mix(rock, rock * vec3(1.18, 0.98, 0.76), smoothstep(0.45, 0.65, wide.r) * 0.7);
    rock *= 1.0 - 0.5 * cleft * up; rock *= 1.0 - 0.45 * split * (0.4 + 0.6 * up); rock *= 1.0 - 0.35 * run; rock *= 0.55 + 0.75 * smoothstep(0.1, 0.62, vCrag.x);
    float fan = smoothstep(0.25, 0.7, vCrag.z + (small.r - 0.5) * 0.5) * (1.0 - smoothstep(0.2, 0.42, steepness)); fan = max(fan, (1.0 - smoothstep(0.05, 0.24, steepness + (small.g - 0.5) * 0.15)) * 0.9); vec4 stones = texture2D(uNoise, cp.xz * 2.6); float chips = smoothstep(0.38, 0.6, dust.r) * 0.5 + smoothstep(0.42, 0.56, stones.g) * 0.5; vec3 rubble = mix(vec3(0.13, 0.122, 0.112), vec3(0.37, 0.34, 0.295), chips) * (0.8 + 0.5 * mid.r); rock = mix(rock, rubble, fan * 0.75);
    float turf = (1.0 - smoothstep(0.16, 0.34, steepness + (mid.r - 0.5) * 0.35 + (small.g - 0.5) * 0.2)) * (1.0 - smoothstep(0.24, 0.52, vRise.x + (wide.r - 0.5) * 0.3)); // grass climbs up where it is flat enough
    craggy = smoothstep(0.42, 0.68, kind.a + (mid.r - 0.5) * 0.3) * (1.0 - turf); col = mix(col, rock, craggy);
    crg = (normalize(vec3(cn.z, 0.0, -cn.x) + vec3(0.001, 0.0, 0.0)) * ((mid.b - 0.5) * 1.1 + (small.b - 0.5) * 1.3 + (dust.b - 0.5) * 0.8) + vec3(0.0, 1.0, 0.0) * ((mid.a - 0.5) * 1.1 + (small.a - 0.5) * 1.3 + (dust.a - 0.5) * 0.8) * up + vec3(1.0, 0.0, 1.0) * (small.b - 0.5) * cw.y) * craggy;
    perch = vRise.y + ((0.5 - vCrag.x) * 0.3 + (mid.g - 0.5) * 0.22 + (small.r - 0.5) * 0.24) * craggy; // snow stays in the hollows and slides off the edges
  }`;
