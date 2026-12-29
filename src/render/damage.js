// Damaged buildings: the same model with a hole torn into its roof, sooty edges, broken rafters and debris in front. Made once for each kind of building.
import * as THREE from 'three';
import { mulberry32 } from '../core/noise.js';
import { kit, merge } from './houseModels.js';

const PARTS = ['solid', 'roof', 'cloth', 'lights', 'gems'], known = new Map();
/** M: a model { solid, cloth, roof, lights, gems, … } around the origin, about one unit large -> the same, damaged. */
export function damaged(M, key) {
  if (known.has(key)) return known.get(key);
  const flat = {}, up = []; let high = 0;
  for (const p of PARTS) if (M[p]) flat[p] = M[p].index ? M[p].toNonIndexed() : M[p];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), mid = new THREE.Vector3();
  const read = (P, i) => { a.fromBufferAttribute(P, i); b.fromBufferAttribute(P, i + 1); c.fromBufferAttribute(P, i + 2); mid.copy(a).add(b).add(c).divideScalar(3); };
  for (const p of ['solid', 'roof']) if (flat[p]) { const P = flat[p].attributes.position; for (let i = 0; i < P.count; i += 3) { read(P, i); n.subVectors(b, a).cross(c.clone().sub(a)); const area = n.length() / 2; if (area > 1e-6 && n.y / area / 2 > 0.3) { up.push([mid.x, mid.y, mid.z, area]); high = Math.max(high, mid.y); } } }
  // the middle of the hole: where the most roof lies close together
  const roof = up.filter((t) => t[1] > high * 0.4), step = Math.max(1, Math.floor(roof.length / 250)); let best = [0, high * 0.7, 0], most = -1;
  for (let i = 0; i < roof.length; i += step) { const t = roof[i]; let sum = 0; for (const u of roof) if (Math.hypot(u[0] - t[0], u[1] - t[1], u[2] - t[2]) < 0.22) sum += u[3]; sum *= 1 + 0.25 * Math.max(-0.5, Math.min(0.5, t[2])); /* rather on the front */ if (sum > most) { most = sum; best = t; } }
  const [hx, hy, hz] = best, rand = mulberry32(key.length * 97 + 13), R = 0.2, rough = Array.from({ length: 9 }, () => 0.75 + rand() * 0.5);
  const far = (x, y, z) => { const t = (Math.atan2(z - hz, x - hx) / Math.PI / 2 + 0.5) * 9, k = Math.floor(t) % 9, f = t - Math.floor(t); return Math.hypot(x - hx, (y - hy) * 0.8, z - hz) / (rough[k] * (1 - f) + rough[(k + 1) % 9] * f) / R; };
  const out = { ...M };
  for (const [p, g] of Object.entries(flat)) {
    const names = Object.keys(g.attributes), lists = Object.fromEntries(names.map((k) => [k, []])), P = g.attributes.position;
    for (let i = 0; i < P.count; i += 3) {
      read(P, i); const d = far(mid.x, mid.y, mid.z); if (d < 1) continue; if (p === 'lights') { if (d < 2.5) continue; }
      for (let e = i; e < i + 3; e++) for (const k of names) { const A = g.attributes[k]; for (let q = 0; q < A.itemSize; q++) { let v = A.getComponent(e, q); if (k === 'color') { const s = Math.min(1, Math.max(0, (far(P.getX(e), P.getY(e), P.getZ(e)) - 1) / 1.4)); v *= 0.16 + 0.68 * s; } lists[k].push(v); } }
    }
    const r = new THREE.BufferGeometry(); for (const k of names) r.setAttribute(k, new THREE.Float32BufferAttribute(lists[k], g.attributes[k].itemSize)); out[p] = lists.position.length ? r : null;
  }
  const K = kit(key.length * 7 + 3), CHAR = '#2a2019', WOOD = '#5b4431';
  for (const [dx, dz, ry, rz] of [[-0.09, 0.02, 0.3, 0.75], [0.05, -0.03, -0.4, -0.55], [0.02, 0.08, 1.5, 0.35]]) K.box(0.46, 0.032, 0.036, CHAR, hx + dx, hy - 0.05, hz + dz, { ry, rz }); // rafters sticking out of the hole
  const fx = hx * 0.7, fz = Math.max(hz + 0.42, 0.3);
  for (let i = 0; i < 9; i++) K.box(0.16 + K.rand() * 0.22, 0.022, 0.05, i % 3 ? WOOD : CHAR, fx + (K.rand() - 0.5) * 0.62, 0.025 + K.rand() * 0.05, fz + (K.rand() - 0.5) * 0.3, { ry: K.rand() * 3, rz: (K.rand() - 0.5) * 0.5, jitter: 0.3 });
  for (let i = 0; i < 12; i++) K.add(new THREE.IcosahedronGeometry(0.025 + K.rand() * 0.035, 0), i % 2 ? '#8a8074' : '#6e6459', fx + (K.rand() - 0.5) * 0.75, 0.02, fz + (K.rand() - 0.5) * 0.4, { ry: K.rand() * 3 });
  out.solid = merge([...(out.solid ? [out.solid] : []), ...K.solid]);
  out.smoke = [hx, hy + 0.05, hz]; out.dark = true; if (M.spin) out.spin = { ...M.spin, speed: 0 }; // wheels and sails stand still
  known.set(key, out); return out;
}
