// Models at the water: harbor, fishing house, fishing boat, gulls. For the two buildings the sea lies towards +Z, one unit = HARBOR_UNIT, y = 0 is the ground of the yard.
import * as THREE from 'three';
import { QUAY } from '../map/shore.js';
import { brokenJetty } from './brokenJetty.js';
import { kit, merge, flag, person, lathe, cutLevel, scaffold, HOUSE_SIZE } from './houseModels.js';

export const HARBOR_UNIT = HOUSE_SIZE, BOAT = 0.125; // map units: one unit of the harbor; length of a fishing boat
const models = new Map(), made = (key, f) => { if (!models.has(key)) models.set(key, f()); return models.get(key); };
const plain = (list) => { for (const g of list) g.deleteAttribute('color'); return merge(list); };

/** Planks on piles, from z0 out to z1. */
export function jetty(K, z0, z1, half, { step = 0.62, planks = 0.17 } = {}) {
  for (let z = z0 + planks / 2; z < z1; z += planks) K.box(half * 2 + (K.rand() - 0.5) * 0.05, 0.035, planks * 0.88, '#a8814f', (K.rand() - 0.5) * 0.02, 0.01, z, { jitter: 0.3 });
  for (const s of [-1, 1]) K.box(0.05, 0.06, z1 - z0, '#6a4a2e', s * half * 0.8, -0.035, (z0 + z1) / 2);
  for (let z = z1 - 0.06; z > z0 + 0.2; z -= step) for (const s of [-1, 1]) { K.cyl(0.042, 0.05, 1.15, '#5a4129', s * (half + 0.02), -0.4, z, { seg: 6 }); K.cyl(0.046, 0.046, 0.02, '#cbb48a', s * (half + 0.02), 0.185, z, { seg: 6 }); }
}
const barrel = (K, x, z, c = '#8a6038', y = 0) => { K.add(lathe([[0.001, 0], [0.065, 0], [0.085, 0.08], [0.065, 0.17], [0.001, 0.17]], 9), c, x, y, z); for (const h of [0.045, 0.125]) K.cyl(0.083, 0.083, 0.014, '#4b4641', x, y + h, z, { seg: 9 }); };
const crate = (K, x, z, s = 0.17, ry = 0, y = 0) => { K.box(s, s, s, '#b58a55', x, y + s / 2, z, { ry, jitter: 0.25 }); K.box(s * 1.05, s * 0.14, s * 1.05, '#7a5632', x, y + s * 0.9, z, { ry }); };
const fish = (len, fat = 0.24) => new THREE.OctahedronGeometry(0.5, 1).scale(fat, fat * 0.7, 1).scale(len, len, len);
const tail = (len) => new THREE.ConeGeometry(0.14, 0.26, 3, 1).scale(1, 1, 0.3).rotateX(Math.PI / 2).translate(0, 0, -0.56).scale(len, len, len);
export const fishOn = (K, x, y, z, len, color, o = {}) => { K.add(fish(len), color, x, y, z, { jitter: 0.2, ...o }); K.add(tail(len), color, x, y, z, { jitter: 0.2, ...o }); };

/** kind: 'site' (just begun), 'half', 'full', 'wreck' (finished, but its jetty is broken) */
export const harborModel = (kind) => made(`harbor|${kind}`, () => {
  const K = kit(23), cloth = [], roof = [], end = QUAY.harbor.jetty / HARBOR_UNIT, stone = (w, d, x, z) => K.add(new THREE.BoxGeometry(w, 1.2, d, 8, 6, 6), '#a49c8d', x, -0.585, z, { jitter: 0.24 });
  if (kind === 'site') {
    for (const [x, z] of [[-1, -0.55], [0.6, -0.55], [-1, 0.45], [0.6, 0.45]]) K.box(0.05, 0.4, 0.05, '#c99a55', x, 0.1, z);
    for (const z of [0.9, 1.5, 2.1]) for (const s of [-1, 1]) K.cyl(0.042, 0.05, 1.15, '#5a4129', s * 0.3, -0.4 + s * 0.03, z, { seg: 6 });
    for (let r = 0; r < 4; r++) for (let i = 0; i < 3; i++) K.box(0.6, 0.035, 0.09, '#c99a55', -0.55, 0.03 + r * 0.045, (i - 1) * 0.105 - 0.2, { jitter: 0.22 });
    for (let i = 0; i < 5; i++) K.box(0.2, 0.13, 0.14, '#a49c8d', 0.3 + (i % 3) * 0.17 - (i > 2 ? -0.08 : 0), 0.065 + (i > 2 ? 0.13 : 0), -0.4, { ry: K.rand() * 0.3 });
    person(K, cloth, 0, 0, 0.15, { ry: 0.6 }); flag(K, cloth, -1, 0);
    return { solid: merge(K.solid), cloth: plain(cloth), roof: null, lights: null };
  }
  stone(1.72, 1.15, -0.2, -0.03); K.box(1.76, 0.05, 0.12, '#b8b0a0', -0.2, 0.012, 0.53); // the quay
  const wreck = kind === 'wreck', quay = K.solid.length; jetty(K, 0.55, kind === 'half' ? end * 0.6 : end, 0.26); if (wreck) K.solid.length = quay; // (made all the same, so that the rest looks as before)
  const house = (to) => K.at(-0.66, 0, -0.22, 0, () => { // store house with a wide gate towards the water
    K.add(new THREE.BoxGeometry(0.72, 0.42, 0.54, 8, 4, 6), '#d9c6a0', 0, 0.21, 0); K.add(new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-0.27, 0), new THREE.Vector2(0.27, 0), new THREE.Vector2(0, 0.32)]), { depth: 0.71, bevelEnabled: false }), '#d9c6a0', -0.355, 0.42, 0, { ry: Math.PI / 2 });
    const a = Math.atan2(0.32, 0.27), len = Math.hypot(0.32, 0.27) + 0.09; for (const s of [-1, 1]) K.add(new THREE.BoxGeometry(0.86, 0.045, len, 9, 1, 6), '#ffffff', 0, 0.765 - Math.sin(a) * len / 2, s * Math.cos(a) * len / 2, { rx: s * a, jitter: 0.34, to });
    for (const x of [-0.36, 0.36]) for (const z of [-0.27, 0.27]) K.box(0.05, 0.42, 0.05, '#4a3220', x, 0.21, z); K.box(0.3, 0.32, 0.03, '#3a2a1c', 0.05, 0.16, 0.28); K.box(0.34, 0.03, 0.05, '#6a4a2e', 0.05, 0.335, 0.285); K.window(0.11, 0.11, -0.23, 0.25, 0.28); K.window(0.11, 0.13, 0.365, 0.27, 0, Math.PI / 2);
  });
  if (kind === 'half') {
    const n = K.solid.length; house([]); const cut = K.solid.splice(n), low = cutLevel(merge(cut), 0.26); if (low) K.solid.push(low); K.lights.length = 0;
    scaffold(K, -1.05, -0.26, -0.5, 0.1, 0.62); person(K, cloth, 0.1, 0, 0.1, { ry: 2 }); flag(K, cloth, 0.58, -0.4);
    return { solid: merge(K.solid), cloth: plain(cloth), roof: null, lights: null };
  }
  house(roof);
  K.at(0.46, 0, 0.3, 0, () => { // crane that swings goods over the water
    K.box(0.2, 0.09, 0.2, '#5a4129', 0, 0.045, 0); K.box(0.07, 0.8, 0.07, '#6a4a2e', 0, 0.45, 0); K.box(0.05, 0.05, 0.86, '#7a5632', 0, 0.86, 0.26, { rx: -0.32 }); K.box(0.035, 0.035, 0.46, '#5a4129', 0, 0.66, 0.17, { rx: -0.95 });
    K.box(0.01, 0.42, 0.01, '#2a2018', 0, 0.78, 0.65); crate(K, 0, 0.65, 0.15, 0.4, 0.42);
  });
  crate(K, 0.5, -0.36); crate(K, 0.31, -0.42, 0.15, 0.4); crate(K, 0.47, -0.37, 0.13, 0.7, 0.17); barrel(K, 0.08, -0.45); barrel(K, -0.12, 0.38); barrel(K, -0.3, 0.42, '#7a5632');
  if (wreck) brokenJetty(K, 0, 0.55, end, 0.26, { step: 0.62 }); else {
  barrel(K, 0.13, 1.7, '#8a6038', 0.03); crate(K, -0.12, 2.5, 0.14, 0.2, 0.03);
  for (const s of [-1, 1]) { K.box(0.03, 0.42, 0.03, '#4a3220', s * 0.26, 0.21, end - 0.06); K.add(new THREE.BoxGeometry(0.07, 0.09, 0.07), null, s * 0.26, 0.44, end - 0.06, { to: K.lights }); K.box(0.1, 0.02, 0.1, '#3a332d', s * 0.26, 0.495, end - 0.06); }
  person(K, cloth, -0.05, 0.03, 2.1, { ry: 1.4 }); }
  person(K, cloth, 0.12, 0, 0.25, { ry: 0.4 }); flag(K, cloth, 0.6, -0.1, 1.05);
  return { solid: merge(K.solid), cloth: plain(cloth), roof: merge(roof), lights: plain(K.lights) };
});

/** A fishing boat, 1 long, bow at +Z, waterline at y = 0: `sail` only while it sails, `net` only while it fishes. */
export const boatModel = () => made('boat', () => {
  const K = kit(31), cloth = [], sail = [], net = kit(6), N = 9, W = 0.17, hull = [], rim = [];
  const half = (s) => W * Math.max(0, s > 0 ? 1 - s ** 2.2 : 1 - 0.45 * (-s) ** 3) ** 0.6, top = (s) => 0.1 + 0.09 * s * s;
  const quad = (to, a, b, c, d) => to.push(...a, ...b, ...c, ...b, ...d, ...c);
  for (let i = 0; i < N; i++) { const s = i / N * 2 - 1, t = (i + 1) / N * 2 - 1; for (const e of [-1, 1]) { quad(hull, [e * half(s), top(s), s / 2], [e * half(s) * 0.55, -0.08, s * 0.44], [e * half(t), top(t), t / 2], [e * half(t) * 0.55, -0.08, t * 0.44]); quad(rim, [e * half(s) * 1.05, top(s) + 0.03, s / 2], [e * half(s) * 1.03, top(s) - 0.025, s / 2], [e * half(t) * 1.05, top(t) + 0.03, t / 2], [e * half(t) * 1.03, top(t) - 0.025, t / 2]); } quad(hull, [-half(s) * 0.85, 0.045, s * 0.47], [half(s) * 0.85, 0.045, s * 0.47], [-half(t) * 0.85, 0.045, t * 0.47], [half(t) * 0.85, 0.045, t * 0.47]); }
  const geo = (list) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list, 3)); g.computeVertexNormals(); return g; };
  K.add(geo(hull), '#7c5a38', 0, 0, 0, { jitter: 0.25 }); K.add(geo(rim), '#ffffff', 0, 0, 0, { to: cloth });
  K.box(W * 1.7, 0.02, 0.13, '#a8814f', 0, 0.13, -0.3); K.box(W * 1.9, 0.02, 0.06, '#a8814f', 0, 0.1, 0.0); K.box(0.014, 0.16, 0.07, '#4a3220', 0, 0.02, -0.49);
  K.cyl(0.011, 0.015, 0.66, '#4a3220', 0, 0.38, 0.1, { seg: 5 }); person(K, cloth, 0, 0.06, -0.2, { sit: true }); K.box(0.12, 0.07, 0.1, '#a97f47', 0, 0.08, 0.24); for (let i = 0; i < 4; i++) fishOn(K, -0.03 + (i % 2) * 0.05, 0.13, 0.21 + (i > 1 ? 0.05 : 0), 0.09, '#b9c6cf', { ry: K.rand() * 6 });
  const S = new THREE.PlaneGeometry(0.42, 0.4, 4, 4), p = S.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / 0.21, v = 0.5 + p.getY(i) / 0.4; p.setX(i, p.getX(i) * (1 - 0.35 * v)); p.setZ(i, (1 - u * u) * 0.075 * Math.sin(Math.PI * Math.min(1, 0.25 + v * 0.8))); } S.computeVertexNormals();
  K.add(S, '#ffffff', 0, 0.48, 0.12, { to: sail, jitter: 0.05 });
  for (let i = 0; i < 9; i++) { const a = -1.3 + i * 0.325, r = 0.3; net.add(new THREE.IcosahedronGeometry(0.026, 0), i % 2 ? '#e07a3a' : '#f3ead4', W + Math.cos(a) * r, 0.012, Math.sin(a) * r * 1.2 - 0.05); if (i) { const b = a - 0.325, x = Math.cos(a) * r - Math.cos(b) * r, z = (Math.sin(a) - Math.sin(b)) * r * 1.2; net.box(0.01, 0.01, Math.hypot(x, z), '#d8cba6', W + (Math.cos(a) + Math.cos(b)) * r / 2, 0.012, (Math.sin(a) + Math.sin(b)) * r * 0.6 - 0.05, { ry: Math.atan2(x, z) }); } }
  return { solid: merge(K.solid), cloth: plain(cloth), sail: plain(sail), net: merge(net.solid) };
});
/** A gull with spread wings, 1 across; `flap` says how much a point moves when it beats them. */
export const gullModel = () => made('gull', () => {
  const pos = [], col = [], c = new THREE.Color(), tri = (color, ...p) => { c.set(color); for (const v of p) { pos.push(...v); col.push(c.r, c.g, c.b); } };
  for (const s of [-1, 1]) {
    tri('#f7f7f4', [0, 0.05, 0.3], [s * 0.07, 0, 0], [0, 0.02, -0.34]); tri('#d5dade', [0, -0.05, 0.05], [s * 0.07, 0, 0], [0, 0.05, 0.3]); // body
    tri('#e9edf0', [s * 0.05, 0.02, 0.12], [s * 0.05, 0.02, -0.1], [s * 0.28, 0.06, 0.08]); tri('#dfe4e8', [s * 0.05, 0.02, -0.1], [s * 0.28, 0.06, -0.07], [s * 0.28, 0.06, 0.08]); tri('#7d868e', [s * 0.28, 0.06, 0.08], [s * 0.28, 0.06, -0.07], [s * 0.54, 0.03, -0.12]);
  }
  tri('#f0a02c', [-0.02, 0.05, 0.29], [0.02, 0.05, 0.29], [0, 0.03, 0.38]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
});
