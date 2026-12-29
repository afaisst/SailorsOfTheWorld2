// Buildings for the people of a town, where nobody works: statues, parks and so on. Sizes and directions as in townModels.js:
// one model unit = UNIT map units, ground at y = 0, front +Z, the longer side along X. A tile is about 1.43 units wide.
import * as THREE from 'three';
import { BUILDING_TILES } from '../map/townPlan.js';
import { kit, merge, lathe, flag, cutLevel, scaffold } from './houseModels.js';
import { damaged } from './damage.js';

const IDLE = 0, ACTOR = 2, SEAT = 3, TRADE = 4, CHILD = 5, TEACH = 6, HAMMER = 7, GUARD = 8, DRAW = 9; // what people do, as in ACT of townsfolk.js

const SIDE = 1.4286, PALE = '#cfc6b4', PAVE = '#bdb3a0', LAWN = '#6b9c45', HEDGE = '#3f6f2c', PATH = '#dcca9f', BRONZE = '#5d8f7e', GOLD = '#e0b040', MARBLE = '#d2cab9', WATER = '#5fb4cf', WOOD = '#6a4a2e';
const V = (a) => new THREE.Vector3(...a);
const edged = (g) => { const f = g.index ? g.toNonIndexed() : g; f.computeVertexNormals(); return f; }; // hard edges instead of round ones
/** A round bar between two points. */
const limb = (K, a, b, r0, r1, color, o = {}) => { const p = V(a), q = V(b), d = q.clone().sub(p), g = new THREE.CylinderGeometry(r1, r0, d.length(), o.seg ?? 7); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); const m = p.add(q).multiplyScalar(0.5); K.add(g, color, m.x, m.y, m.z, { jitter: 0.1, ...o }); };
const slab = (K, w, d, color, h = 0.06, x = 0, z = 0, y = 0) => K.add(new THREE.BoxGeometry(w, h, d, Math.max(1, Math.round(w / 0.45)), 1, Math.max(1, Math.round(d / 0.45))), color, x, y + h / 2, z, { jitter: 0.1 });
const disc = (K, r, h, color, x, y, z, seg = 20, jitter = 0.08) => K.cyl(r, r, h, color, x, y + h / 2, z, { seg, jitter });
const own = (K, cloth, w, h, d, x, y, z, o) => K.add(new THREE.BoxGeometry(w, h, d), null, x, y, z, { ...o, to: cloth });

/** A captain with a three-cornered hat, 1 high; up: with a raised sword, otherwise looking through a telescope. */
function captain(K, cloth, y, s, color, up) {
  const at = K.solid.length, list = cloth.length;
  for (const e of [-1, 1]) { limb(K, [e * 0.06, 0, e * 0.03], [e * 0.055, 0.36, 0], 0.05, 0.06, color); K.box(0.09, 0.05, 0.16, color, e * 0.06, 0.025, e * 0.03 + 0.03, { jitter: 0.1 }); }
  K.add(lathe([[0.001, 0.26], [0.17, 0.26], [0.115, 0.48], [0.135, 0.66], [0.09, 0.74], [0.045, 0.77], [0.04, 0.8]], 10), color, 0, 0, 0, { jitter: 0.1 }); // the long coat
  K.add(new THREE.SphereGeometry(0.075, 9, 7), color, 0, 0.86, 0.01, { jitter: 0.08 }); K.add(new THREE.CylinderGeometry(0.075, 0.17, 0.07, 3), color, 0, 0.935, 0.005, { ry: Math.PI, jitter: 0.1 }); K.add(new THREE.SphereGeometry(0.07, 8, 4), color, 0, 0.94, 0, { jitter: 0.1 });
  if (up) { limb(K, [-0.12, 0.68, 0], [-0.24, 0.9, 0.06], 0.045, 0.036, color); limb(K, [-0.24, 0.9, 0.06], [-0.32, 1.36, 0.12], 0.018, 0.008, GOLD, { seg: 4 }); K.box(0.12, 0.02, 0.03, GOLD, -0.245, 0.93, 0.065); limb(K, [0.12, 0.68, 0], [0.2, 0.5, 0.05], 0.045, 0.038, color); limb(K, [0.2, 0.5, 0.05], [0.13, 0.4, 0.13], 0.038, 0.03, color); }
  else { limb(K, [-0.12, 0.68, 0], [-0.17, 0.72, 0.17], 0.045, 0.036, color); limb(K, [-0.17, 0.72, 0.17], [-0.05, 0.86, 0.2], 0.036, 0.03, color); limb(K, [-0.045, 0.87, 0.08], [-0.05, 0.92, 0.4], 0.022, 0.036, GOLD); limb(K, [0.12, 0.68, 0], [0.2, 0.46, 0.04], 0.045, 0.034, color); }
  K.add(edged(new THREE.CylinderGeometry(0.1, 0.24, 0.6, 8, 1, true, Math.PI * 0.62, Math.PI * 0.76)), null, 0, 0.43, -0.03, { to: cloth }); K.add(edged(new THREE.CylinderGeometry(0.11, 0.25, 0.6, 8, 1, true, Math.PI * 0.62, Math.PI * 0.76)), null, 0, 0.43, -0.04, { to: cloth }); // a cloak
  const m = new THREE.Matrix4().makeScale(s, s, s).setPosition(0, y, 0); for (const g of [...K.solid.slice(at), ...cloth.slice(list)]) g.applyMatrix4(m);
}
/** The same after a storm: only the boots still stand, the rest lies in front. */
function fallen(K, y, s, color, z) {
  for (const e of [-1, 1]) limb(K, [e * 0.06 * s, y, 0], [e * 0.055 * s, y + 0.2 * s, 0], 0.05 * s, 0.055 * s, color);
  K.at(0, 0.13 * s, z, 0.5, () => { K.add(lathe([[0.001, 0.26], [0.17, 0.26], [0.115, 0.48], [0.135, 0.66], [0.09, 0.74], [0.045, 0.77], [0.04, 0.8]], 10).translate(0, -0.5, 0), color, 0, 0, 0, { rz: Math.PI / 2, s, jitter: 0.12 }); K.add(new THREE.SphereGeometry(0.08 * s, 8, 6), color, -0.52 * s, -0.04 * s, 0.1); });
  for (let i = 0; i < 9; i++) K.add(new THREE.IcosahedronGeometry(0.035 + K.rand() * 0.04, 0), color, (K.rand() - 0.5) * 1.1, 0.08, z + (K.rand() - 0.5) * 0.4, { ry: K.rand() * 3 });
}
const tree = (K, x, z, s = 1, y = 0.05) => { // a leafy tree as on the map, young while the building isn't finished; broken: snapped off. simple: clipped into a ball, for the small pictures
  const snapped = K.broken && K.rand() < 0.6; if (!snapped) K.plant('broadleaf', x, y - 0.01, z, (K.half ? 0.5 : 1) * s); const to = snapped ? K.solid : K.simple;
  K.cyl(0.03 * s, 0.045 * s, 0.4 * s, '#6b4a30', x, y + 0.2 * s, z, { seg: 6, to }); if (K.half) return;
  if (snapped) { limb(K, [x, y + 0.36 * s, z], [x + 0.35 * s, y + 0.08, z + 0.2 * s], 0.04 * s, 0.03 * s, '#6b4a30'); K.add(new THREE.IcosahedronGeometry(0.17 * s, 1), '#6d7a35', x + 0.42 * s, y + 0.11 * s, z + 0.24 * s, { jitter: 0.25 }); return; }
  const c = ['#4f8a35', '#5f9a3c', '#447a2f'][(K.rand() * 3) | 0]; K.add(new THREE.IcosahedronGeometry(0.26 * s, 1), c, x, y + 0.58 * s, z, { jitter: 0.24, to }); K.add(new THREE.IcosahedronGeometry(0.15 * s, 1), c, x + 0.13 * s, y + 0.74 * s, z + 0.05 * s, { jitter: 0.24, to });
};
const cypress = (K, x, z, h = 0.8, y = 0.05) => { if (K.half) return; const down = K.broken && x > 0; if (!down) K.plant('conifer', x, y - 0.01, z, h, 0.62); K.add(lathe([[0.001, 0], [0.09, 0.02], [0.12, 0.2], [0.09, 0.55], [0.001, 1]].map(([a, b]) => [a, b * h]), 8), '#356430', x, y, z, { jitter: 0.22, to: down ? K.solid : K.simple, ...(down && { rz: -1.2 }) }); };
const hedge = (K, x, z, w, d, h = 0.13, y = 0.04) => K.add(new THREE.BoxGeometry(w, h, d, Math.ceil(w / 0.14), 1, Math.ceil(d / 0.14)), HEDGE, x, y + h / 2, z, { jitter: 0.3 });
const flowers = (K, x, z, w, d, colors, y = 0.05) => { K.box(w, 0.05, d, '#4f3a26', x, y + 0.025, z); if (K.half) return; const n = Math.round(w / 0.11), m = Math.round(d / 0.11); for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) K.add(new THREE.OctahedronGeometry(0.043, 0), (i + j) % 4 === 3 ? '#5b8f3a' : colors[(i + j * 2) % colors.length], x + (i + 0.5) * w / n - w / 2, y + 0.085, z + (j + 0.5) * d / m - d / 2, { ry: K.rand() * 2, jitter: 0.2 }); };
const bench = (K, x, z, ry) => K.at(x, 0.05, z, ry, () => { K.box(0.36, 0.025, 0.12, '#a5713f', 0, 0.1, 0); K.box(0.36, 0.09, 0.02, '#a5713f', 0, 0.19, -0.06, { rx: -0.15 }); for (const e of [-0.14, 0.14]) K.box(0.03, 0.1, 0.11, '#3b3b3e', e, 0.05, 0); });
const lamp = (K, x, z, y = 0.05) => { K.cyl(0.014, 0.022, 0.5, '#2f3236', x, y + 0.25, z, { seg: 6 }); K.add(new THREE.OctahedronGeometry(0.05, 0), null, x, y + 0.54, z, { to: K.lights }); K.cyl(0.005, 0.05, 0.04, '#2f3236', x, y + 0.6, z, { seg: 6 }); };
/** Basin with water; tiers of bowls above it, water running over their rims. */
function spring(K, x, z, r, tiers, y = 0.05) {
  const dry = K.half || K.broken, n = r > 0.5 ? 16 : 12; K.add(edged(new THREE.LatheGeometry([[r * 1.06, 0], [r * 1.06, 0.14], [r * 0.9, 0.14], [r * 0.9, 0.05]].map(([a, b]) => new THREE.Vector2(a, b)), n)), PALE, x, y, z); disc(K, r * 0.93, 0.02, dry ? '#6b6a5c' : WATER, x, y + 0.07, z, n, 0.16);
  let h = y + 0.05; for (let i = 0; i < tiers; i++) {
    const R = r * (i ? 0.3 : 0.55), up = 0.26 * (0.7 + r * 0.5) * (i ? 0.85 : 1); if (K.broken && i) break;
    K.add(lathe([[0.001, 0], [R * 0.32, 0], [R * 0.16, up * 0.3], [R * 0.2, up * 0.7], [R, up], [R * 0.94, up + 0.03], [0.001, up - 0.01]], 12), MARBLE, x, h, z, { jitter: 0.1 }); h += up;
    if (!dry) { disc(K, R * 0.88, 0.012, '#9fdcea', x, h, z, 12); for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283, q = R * 0.98; limb(K, [x + Math.cos(a) * q, h + 0.01, z + Math.sin(a) * q], [x + Math.cos(a) * q * 1.18, h - up * 0.85, z + Math.sin(a) * q * 1.18], 0.012, 0.02, '#e4f6fa', { seg: 4 }); } }
  }
  if (!dry) K.add(new THREE.ConeGeometry(0.035 + r * 0.03, 0.22, 6), '#eefafc', x, h + 0.1, z, { jitter: 0.04 }); else if (!K.half) for (let i = 0; i < 7; i++) K.add(new THREE.IcosahedronGeometry(0.04, 0), PALE, x + (K.rand() - 0.5) * r * 2, y + 0.1, z + (K.rand() - 0.5) * r * 2);
}

/** Height of a storey of a worker's home. */
const HOME_STOREY = 0.5;
const BUILD = {
  // Home of the workers, one family on each storey: brick and boards in a town, plaster, timber and pottery tiles in a city
  home(K, cloth) {
    const L = K.level, h = HOME_STOREY, w = 1.9, d = 0.84, x0 = -0.3, z0 = -0.2, city = K.city; slab(K, 2.66, 1.22, city ? PAVE : '#a8986c', 0.05);
    K.at(x0, 0.05, z0, 0, () => {
      let W = w, D = d;
      for (let i = 0; i < L; i++) {
        const y = i * h; W = w + (city ? i * 0.07 : 0); D = d + (city ? i * 0.07 : 0); // in cities each storey juts out a little over the one below
        storey(K, W, D, h, y, city ? '#eadfc6' : i ? '#a97c4d' : '#b9694a', { windows: 4, door: !i, beam: WOOD, trim: city ? '#6a4a2e' : '#efe4cc' });
        if (city) for (const s of [-1, 1]) { for (const u of [0.46, -0.46]) K.box(0.035, h * 0.94, 0.02, WOOD, u * W / 1.05, y + h / 2, s * (D / 2 + 0.006), { rz: u * s * 0.9 }); K.box(0.035, h, 0.02, WOOD, 0, y + h / 2, -D / 2 - 0.006); }
        else if (i) for (const s of [-1, 1]) for (let k = 1; k < 4; k++) K.box(W, 0.012, 0.012, '#7d5936', 0, y + k * h / 4 - 0.02, s * (D / 2 + 0.003));
        for (const u of [-0.64, 0.64]) for (const e of [-1, 1]) own(K, cloth, 0.05, h * 0.5, 0.025, u * W / 1.9 + e * 0.11, y + h * 0.5, D / 2 + 0.014); // shutters
        if (city && i) { K.box(0.62, 0.07, 0.1, WOOD, 0, y + 0.1, D / 2 + 0.06); for (let k = 0; k < 6; k++) K.add(new THREE.IcosahedronGeometry(0.045, 0), ['#e8503f', '#f6d04a', '#f0a8c0'][k % 3], -0.25 + k * 0.1, y + 0.16, D / 2 + 0.07, { jitter: 0.2 }); }
      }
      own(K, cloth, 0.17, h * 0.66, 0.02, 0, h * 0.34, d / 2 + 0.032); K.box(0.32, 0.05, 0.16, PALE, 0, 0.025, d / 2 + 0.09);
      gable(K, W, D, L * h, 0.42, city ? '#c4603a' : '#80603f', city ? '#eadfc6' : L > 1 ? '#a97c4d' : '#b9694a'); K.chimney(-W * 0.3, L * h + 0.1, -0.16, 0.48, '#8f5a44');
      if (city) K.at(0.42, L * h + 0.12, D / 2 - 0.24, 0, () => { K.box(0.28, 0.24, 0.24, '#eadfc6', 0, 0.1, 0); K.window(0.13, 0.14, 0, 0.1, 0.12); for (const s of [-1, 1]) K.box(0.22, 0.035, 0.32, '#c4603a', s * 0.08, 0.26, 0.01, { rz: -s * 0.6, jitter: 0.25 }); });
    });
    const right = x0 + w / 2; // stairs up to the first upper storey, otherwise a bench under the wall
    if (L > 1) { for (let i = 0; i < 6; i++) { const y = (i + 1) * h / 6; K.box(0.24, y, 0.13, city ? PALE : '#8a6540', right + 0.16, 0.05 + y / 2, 0.24 - i * 0.12); } K.box(0.02, h * 0.62, 0.17, '#3f2a1c', right + (city ? 0.045 : 0.012), 0.05 + h * 1.32, -0.42); K.box(0.26, 0.05, 0.2, WOOD, right + 0.16, 0.05 + h - 0.02, -0.5); }
    else K.box(0.16, 0.12, 0.44, '#8a6540', right + 0.14, 0.11, -0.2);
    // washing on the line
    for (const z of [-0.46, 0.46]) K.box(0.03, 0.56, 0.03, WOOD, 1.2, 0.33, z); K.box(0.01, 0.01, 0.92, '#efe6cf', 1.2, 0.57, 0); if (!K.half) { own(K, cloth, 0.012, 0.26, 0.2, 1.2, 0.44, -0.24); K.box(0.012, 0.2, 0.17, '#f6f1e4', 1.2, 0.47, 0.02); own(K, cloth, 0.012, 0.22, 0.14, 1.2, 0.46, 0.25); }
    if (city) { flowers(K, -1.02, 0.44, 0.46, 0.16, ['#e8503f', '#f6d04a', '#f4f0e6'], 0.05); flowers(K, 0.4, 0.44, 0.46, 0.16, ['#f0a8c0', '#f4f0e6'], 0.05); }
    else { K.box(0.72, 0.03, 0.26, '#5f4329', -0.9, 0.06, 0.43); for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) K.add(new THREE.IcosahedronGeometry(0.045, 0), i % 3 ? '#5f9a3c' : '#e08a2e', -1.2 + i * 0.12, 0.1, 0.37 + r * 0.12, { jitter: 0.25 }); casks(K, [[0.36, 0.42]]); }
  },
  // A bronze captain with his telescope between two flower beds
  statue(K, cloth) {
    slab(K, 2.62, 1.2, PAVE); for (const s of [-1, 1]) { hedge(K, s * 0.88, 0, 0.7, 0.86, 0.1); flowers(K, s * 0.88, 0, 0.56, 0.72, ['#e8503f', '#f6d04a', '#f4f0e6'], 0.1); }
    for (const [w, y, h] of [[0.86, 0.06, 0.08], [0.68, 0.14, 0.08], [0.46, 0.22, 0.46], [0.56, 0.68, 0.06]]) K.box(w, h, w, w < 0.5 ? '#d8cfbc' : PALE, 0, y + h / 2, 0); K.box(0.26, 0.16, 0.02, GOLD, 0, 0.46, 0.235);
    if (K.broken) fallen(K, 0.74, 1.05, BRONZE, 0.42); else captain(K, cloth, 0.74, 1.05, BRONZE, false);
    if (!K.half) for (const s of [-1, 1]) { K.cyl(0.016, 0.02, 0.95, '#3d2c1e', s * 0.44, 0.5, 0.48, { seg: 6 }); K.add(new THREE.SphereGeometry(0.03, 6, 5), GOLD, s * 0.44, 0.99, 0.48); own(K, cloth, 0.2, 0.42, 0.012, s * 0.55, 0.72, 0.48); }
  },
  // The captain in marble on a high round plinth, sword raised, over four corners of cypresses
  bigStatue(K, cloth) {
    slab(K, 2.66, 2.66, PAVE); for (const [r, y] of [[1.12, 0.06], [0.94, 0.15], [0.76, 0.24]]) disc(K, r, 0.09, y > 0.1 && y < 0.2 ? '#d8cfbc' : PALE, 0, y, 0, 8, 0.12);
    K.add(lathe([[0.56, 0], [0.56, 0.1], [0.46, 0.14], [0.43, 0.68], [0.54, 0.74], [0.54, 0.84], [0.001, 0.84]], 16), '#ddd4c2', 0, 0.33, 0, { jitter: 0.12 }); K.add(new THREE.TorusGeometry(0.45, 0.022, 5, 20), GOLD, 0, 0.98, 0, { rx: Math.PI / 2 });
    for (let i = 0; i < 4; i++) K.at(0, 0, 0, i * Math.PI / 2, () => { own(K, cloth, 0.26, 0.34, 0.02, 0, 0.74, 0.46); K.box(0.32, 0.03, 0.04, GOLD, 0, 0.92, 0.46); });
    if (K.broken) fallen(K, 1.17, 1.45, MARBLE, 0.95); else captain(K, cloth, 1.17, 1.45, MARBLE, true);
    for (const a of [-1, 1]) for (const b of [-1, 1]) { hedge(K, a * 1.06, b * 1.06, 0.42, 0.42, 0.12, 0.05); cypress(K, a * 1.06, b * 1.06, 0.95, 0.12); lamp(K, a * 0.62, b * 1.14, 0.06); }
    if (!K.half) { K.live(IDLE, 0.5, 0.06, 1.14, { ry: 3.4 }); K.live(IDLE, -0.34, 0.06, 1.18, { ry: 2.9 }); K.live(IDLE, -0.2, 0.06, 1.2, { ry: 3.3, size: 0.72 }); }
  },
  // A lawn with paths, clipped trees, flowers and a small fountain
  park(K, cloth) {
    slab(K, 2.7, 2.7, LAWN, 0.05); K.box(0.34, 0.012, 2.7, PATH, 0, 0.056, 0); K.box(2.7, 0.012, 0.34, PATH, 0, 0.057, 0); disc(K, 0.62, 0.016, PATH, 0, 0.05, 0);
    for (const s of [-1, 1]) for (const e of [-1, 1]) { hedge(K, s * 0.76, e * 1.28, 1.12, 0.1); hedge(K, s * 1.28, e * 0.76, 0.1, 1.02); }
    spring(K, 0, 0, 0.36, 1); for (const [x, z, s] of [[-0.88, -0.86, 1.25], [0.9, -0.84, 1.1], [-0.92, 0.84, 1.05], [0.62, -1.02, 0.8]]) tree(K, x, z, s);
    flowers(K, 0.84, 0.84, 0.5, 0.5, ['#f0a8c0', '#e8503f', '#f4f0e6']); flowers(K, -0.5, -0.44, 0.22, 0.22, ['#f6d04a']); flowers(K, 0.5, -0.44, 0.22, 0.22, ['#b58be0']);
    bench(K, -0.5, 0.36, 0.785 + Math.PI / 2); bench(K, 0.42, 0.5, -0.785 + Math.PI); lamp(K, 0.26, 1.06); lamp(K, -0.26, -1.06); if (!K.half) { K.live(IDLE, 0.05, 0.06, 0.92, { ry: 2.8 }); K.live(IDLE, -0.95, 0.06, 0.06, { ry: 1.4 }); K.live(CHILD, 0.98, 0.06, 0.02, { size: 0.72 }); K.live(SEAT, 0.4, 0.13, 0.48, { ry: 3.93 }); }
  },
  // The great park: a fountain with three bowls, a pond, a pavilion, an avenue of trees
  bigPark(K, cloth) {
    slab(K, 4.12, 4.12, LAWN, 0.05); K.box(0.42, 0.012, 4.12, PATH, 0, 0.056, 0); K.box(4.12, 0.012, 0.42, PATH, 0, 0.057, 0); disc(K, 1.02, 0.016, PATH, 0, 0.05, 0, 28);
    for (const s of [-1, 1]) for (const e of [-1, 1]) { hedge(K, s * 1.12, e * 1.98, 1.72, 0.12, 0.16); hedge(K, s * 1.98, e * 1.12, 0.12, 1.6, 0.16); cypress(K, s * 0.32, e * 1.86, 0.8); cypress(K, s * 1.86, e * 0.32, 0.8); }
    spring(K, 0, 0, 0.62, 2);
    for (let i = 0; i < 4; i++) { const a = 0.785 + i * Math.PI / 2; bench(K, Math.sin(a) * 0.92, Math.cos(a) * 0.92, a + Math.PI); }
    K.at(-1.24, 0.05, -1.22, 0.785, () => { // the pavilion
      disc(K, 0.52, 0.08, PALE, 0, 0, 0, 8); for (let i = 0; i < 8; i++) { const a = (i + 0.5) * Math.PI / 4; K.cyl(0.025, 0.03, 0.55, MARBLE, Math.sin(a) * 0.44, 0.35, Math.cos(a) * 0.44, { seg: 6 }); }
      if (!K.half) { K.cyl(0.52, 0.52, 0.05, MARBLE, 0, 0.65, 0, { seg: 8 }); K.add(new THREE.ConeGeometry(0.6, 0.36, 8), null, 0, 0.86, 0, { ry: Math.PI / 8, to: cloth, ...(K.broken && { rx: 0.35 }) }); K.add(new THREE.SphereGeometry(0.05, 7, 5), GOLD, 0, 1.07, 0); }
    });
    K.add(new THREE.CylinderGeometry(0.62, 0.62, 0.03, 18).scale(1, 1, 0.72), PALE, 1.22, 0.06, 1.2); K.add(new THREE.CylinderGeometry(0.55, 0.55, 0.035, 18).scale(1, 1, 0.7), WATER, 1.22, 0.064, 1.2, { jitter: 0.14 }); // the pond, with ducks
    if (!K.half) for (const [x, z, r] of [[1.05, 1.15, 0.6], [1.36, 1.32, 2.4], [1.3, 1.02, 4]]) K.at(x, 0.08, z, r, () => { K.add(new THREE.SphereGeometry(0.05, 7, 5).scale(0.8, 0.7, 1.3), '#f6f2e8', 0, 0.02, 0); K.add(new THREE.SphereGeometry(0.026, 6, 5), '#3d7a55', 0, 0.085, 0.055); });
    for (const [x, z, s] of [[-1.72, -1.7, 1.2], [-0.62, -1.62, 1.35], [-1.7, -0.62, 1.2], [0.72, -1.66, 1.3], [1.3, -1.6, 1.5], [1.7, -0.95, 1.25], [0.98, -0.98, 1.0], [-1.7, 1.66, 1.45], [-1.66, 0.72, 1.15], [-0.7, 1.66, 1.2], [0.6, 1.7, 1.05]]) tree(K, x, z, s);
    flowers(K, -1.1, 1.1, 0.66, 0.55, ['#e8503f', '#f6d04a', '#f4f0e6']); flowers(K, 1.42, -0.52, 0.34, 0.24, ['#b58be0', '#f0a8c0']); flowers(K, 0.52, -1.3, 0.3, 0.3, ['#f0a8c0']);
    for (const [x, z] of [[-0.32, 1.2], [0.32, -1.2], [1.2, 0.32], [-1.2, -0.32]]) lamp(K, x, z); if (!K.half) for (const [x, z, r] of [[0.05, 1.5, 3], [-0.1, -1.4, 0.3], [1.45, 0.05, 4.4], [-1.5, 0.08, 1.4], [0.72, 0.36, 4]]) K.live(IDLE, x, 0.06, z, { ry: r }); if (!K.half) { for (const [x, z] of [[0.42, 0.72], [0.55, 0.62], [-0.72, 0.1]]) K.live(CHILD, x, 0.06, z, { size: 0.72 }); for (const a of [2.356, 5.498]) K.live(SEAT, Math.sin(a) * 0.9, 0.13, Math.cos(a) * 0.9, { ry: a + Math.PI }); }
  },
  // An open-air theater: rows of seats in a half circle before a stage house with columns and a curtain
  theater(K, cloth) {
    const h = 0.72, L = K.level; slab(K, 2.66, 2.66, PAVE);
    K.at(0, 0.06, -0.86, 0, () => {
      storey(K, 2.3, 0.62, h, 0, '#e6d8bd', { gap: 1.35, windows: 2 }); for (let i = 1; i < L; i++) storey(K, 2.3, 0.62, h, i * h, '#e6d8bd', { windows: 5 });
      gable(K, 2.3, 0.62, L * h, 0.3, '#a8553a'); K.add(edged(new THREE.CylinderGeometry(0.62, 0.62, 0.7, 3, 1)).rotateX(Math.PI / 2).rotateZ(Math.PI).scale(1.7, 0.32, 0.36), '#efe4cc', 0, L * h + 0.13, 0.02, { jitter: 0.06 });
      K.add(new THREE.CylinderGeometry(0.15, 0.15, 0.04, 14), GOLD, 0, L * h + 0.14, 0.4, { rx: Math.PI / 2 }); for (const s of [-1, 1]) K.box(0.03, 0.05, 0.02, '#3a2a1a', s * 0.05, L * h + 0.17, 0.425); K.box(0.12, 0.025, 0.02, '#3a2a1a', 0, L * h + 0.08, 0.425); // a laughing mask
      K.box(1.3, 0.1, 0.5, '#a5713f', 0, 0.05, 0.5); K.box(1.1, 0.56, 0.02, '#4a1f1c', 0, 0.38, 0.32); for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) own(K, cloth, 0.1, 0.56, 0.04 + (i % 2) * 0.03, s * (0.5 - i * 0.095), 0.38, 0.35); for (const x of [0.62, 0.9]) column(K, s * x, 0, 0.42, h); } own(K, cloth, 1.12, 0.12, 0.05, 0, 0.64, 0.37); K.box(2.1, 0.08, 0.24, '#efe4cc', 0, h, 0.4);
      K.live(ACTOR, -0.26, 0.1, 0.56, { ry: 0.3, own: true }); K.live(ACTOR, 0.22, 0.1, 0.52, { ry: -0.3 });
    });
    const P = [[0.62, 0]]; for (let i = 0; i < 4; i++) P.push([0.62 + i * 0.17, 0.09 * (i + 1)], [0.79 + i * 0.17, 0.09 * (i + 1)]); P.push([1.3, 0]); K.add(edged(new THREE.LatheGeometry(P.map(([a, b]) => new THREE.Vector2(a, b)), 18, -Math.PI / 2, Math.PI).toNonIndexed()), PALE, 0, 0.06, -0.02, { jitter: 0.08 });
    for (const s of [-1, 1]) K.box(0.7, 0.32, 0.04, PALE, s * 0.97, 0.2, -0.02); for (let k = 0; k < 4; k++) for (let i = 0, n = 5 + k * 2; i < n; i++) { const a = -1.3 + (i + 0.3 + K.rand() * 0.4) / n * 2.6, r = 0.7 + k * 0.17; if (K.rand() < 0.62) K.live(SEAT, Math.sin(a) * r, 0.06 + 0.09 * (k + 1), -0.02 + Math.cos(a) * r, { ry: a + Math.PI }); }
  },
  // Market: striped stalls around a covered market cross; upgraded, a half-timbered house stands on its posts
  market(K, cloth) {
    slab(K, 2.7, 2.7, '#c2b08c', 0.04); const L = K.level, h = 0.62;
    for (const x of [-0.4, 0, 0.4]) for (const z of [-0.4, 0.4]) K.box(0.08, h, 0.08, WOOD, x, h / 2, z); K.box(0.96, 0.06, 0.96, '#8a6540', 0, h, 0); disc(K, 0.24, 0.16, PALE, 0, 0.04, 0, 8); goods(K, 0, 0.22, 0, 0.3, 0);
    for (let i = 1; i < L; i++) { storey(K, 1.06, 1.06, 0.5, h + (i - 1) * 0.5, '#efe0c0', { windows: 2, beam: WOOD }); for (const s of [-1, 1]) for (const e of [-1, 1]) K.box(0.03, 0.44, 0.02, WOOD, s * 0.3, h + 0.25, e * 0.535, { rz: s * e * 0.7 }); }
    const y = h + (L - 1) * 0.5; K.add(new THREE.ConeGeometry(0.9, 0.5, 4, 3), '#a8553a', 0, y + 0.27, 0, { ry: Math.PI / 4, jitter: 0.3 }); K.cyl(0.02, 0.02, 0.4, '#3d2c1e', 0, y + 0.66, 0, { seg: 6 }); own(K, cloth, 0.26, 0.15, 0.012, 0.14, y + 0.76, 0);
    [['#d9483b', 0], ['#3b7f9c', 1], ['#e0a52e', 2], ['#4f8a4a', 3]].forEach(([c, i]) => K.at(0, 0.04, 0, i * Math.PI / 2, () => { stall(K, -0.52, 0.98, 0.82, c, i); }));
    for (const [x, z, r, a] of [[-0.52, 0.72, 0, TRADE], [-0.4, 1.24, 3.2, IDLE], [-0.68, 1.27, 2.9, TRADE], [0.72, 0.52, 1.57, TRADE], [1.24, 0.4, 4.7, IDLE], [0.52, -0.72, 3.14, TRADE], [0.4, -1.25, 0.2, IDLE], [-0.72, -0.52, 4.71, TRADE], [-1.25, -0.4, 1.4, IDLE], [0.98, 1.0, 3.8, IDLE]]) K.live(a, x, 0.04, z, { ry: r }); casks(K, [[1.16, 0.62], [1.2, 1.18], [-1.18, -0.6]]);
  },
  // Market hall: a long brick hall with an arcade full of goods, a glazed roof and a clock tower
  marketHall(K, cloth) {
    slab(K, 4.1, 2.68, PAVE); const L = K.level, h = 0.72, w = 3.6, d = 1.7, z = -0.32, brick = '#b0583e';
    K.at(0, 0.06, z, 0, () => {
      storey(K, w, d, h, 0, brick, { windows: 0 }); for (let i = 1; i < L; i++) storey(K, w, d, 0.6, h + (i - 1) * 0.6, brick, { windows: 8 });
      for (let i = 0; i < 6; i++) if (i !== 2 && i !== 3) arch(K, -1.5 + i * 0.6, d / 2, 0.44, 0.52); K.box(1.0, 0.92, 0.12, '#e6d8bd', 0, 0.46, d / 2 + 0.03); arch(K, 0, d / 2 + 0.09, 0.62, 0.72);
      const y = h + (L - 1) * 0.6; gable(K, w, d, y, 0.5, '#5f7f78'); for (const s of [-1, 1]) for (let i = 0; i < 7; i++) K.add(new THREE.BoxGeometry(0.34, 0.02, 0.34), null, -1.38 + i * 0.46, y + 0.32, s * 0.36, { rx: s * Math.atan2(0.5, d / 2), to: K.lights });
      K.box(0.5, 0.95, 0.5, '#e6d8bd', 0, y + 0.45, d / 2 - 0.26, { jitter: 0.12 }); K.box(0.58, 0.05, 0.58, PALE, 0, y + 0.94, d / 2 - 0.26); K.add(new THREE.ConeGeometry(0.42, 0.5, 4, 2), null, 0, y + 1.21, d / 2 - 0.26, { ry: Math.PI / 4, to: cloth });
      for (const r of [0, 1, 2, 3]) K.at(0, y + 0.7, d / 2 - 0.26, r * Math.PI / 2, () => { K.cyl(0.16, 0.16, 0.02, '#fbf6e6', 0, 0, 0.255, { rx: Math.PI / 2, seg: 14, jitter: 0 }); K.box(0.02, 0.12, 0.012, '#2a211b', 0, 0.05, 0.27); K.box(0.09, 0.02, 0.012, '#2a211b', 0.035, 0, 0.27); });
    });
    for (const [x, c, i] of [[-1.42, '#d9483b', 0], [-0.76, '#3b7f9c', 1], [0.76, '#e0a52e', 2], [1.42, '#4f8a4a', 3]]) K.at(x, 0.06, 0.84, 0, () => stall(K, 0, 0, 0.56, c, i));
    for (const [x, z, r, a] of [[0.1, 1.16, 2.2, IDLE], [-0.12, 1.1, 1.2, TRADE], [1.42, 1.2, 3.3, IDLE], [-1.42, 1.2, 2.9, TRADE], [-0.7, 1.2, 3.3, IDLE], [-1.42, 0.62, 0, TRADE], [0.76, 0.62, 0, TRADE]]) K.live(a, x, 0.06, z, { ry: r });
  },
  // A roofed well
  well(K, cloth) {
    slab(K, 1.24, 1.24, PAVE); const dry = K.half || K.broken; K.add(edged(new THREE.LatheGeometry([[0.4, 0], [0.38, 0.32], [0.27, 0.32], [0.27, 0.1]].map(([a, b]) => new THREE.Vector2(a, b)), 12)), '#a39c8f', 0, 0.06, 0, { jitter: 0.25 }); disc(K, 0.28, 0.02, dry ? '#33302a' : WATER, 0, 0.22, 0, 12);
    if (K.broken) { K.box(0.06, 0.95, 0.06, WOOD, -0.33, 0.5, 0); K.box(0.06, 0.4, 0.06, WOOD, 0.33, 0.24, 0); K.at(0.16, 0.36, 0.3, 0.4, () => K.box(0.9, 0.04, 0.42, '#a8553a', 0, 0, 0, { rx: 0.9, jitter: 0.3 })); }
    else { for (const s of [-1, 1]) K.box(0.06, 0.98, 0.06, WOOD, s * 0.33, 0.52, 0); limb(K, [-0.4, 0.78, 0], [0.46, 0.78, 0], 0.045, 0.045, '#8a6540'); K.box(0.03, 0.16, 0.03, '#3b3b3e', 0.46, 0.72, 0); K.cyl(0.008, 0.008, 0.28, '#d9c79c', 0.05, 0.63, 0, { seg: 4 }); K.cyl(0.075, 0.055, 0.12, '#8a6038', 0.05, 0.45, 0, { seg: 8 }); for (const s of [-1, 1]) K.add(new THREE.BoxGeometry(0.96, 0.045, 0.48, 6, 1, 3), null, 0, 1.13, s * 0.18, { rx: s * 0.72, to: cloth }); }
    K.cyl(0.08, 0.06, 0.13, '#8a6038', 0.44, 0.12, 0.42, { seg: 8 }); if (!K.half) K.live(DRAW, 0, 0.06, 0.47, { ry: 3.14 }); flowers(K, -0.46, -0.46, 0.22, 0.22, ['#e8503f', '#f6d04a'], 0.06);
  },
  // A great basin with three bowls and leaping dolphins
  fountain(K, cloth) {
    slab(K, 2.66, 2.66, PAVE); disc(K, 1.24, 0.03, '#d8cfbc', 0, 0.05, 0, 24); spring(K, 0, 0, 0.92, 3, 0.08);
    if (!K.half) for (let i = 0; i < 4; i++) { if (K.broken && i % 2) continue; K.at(0, 0, 0, 0.785 + i * Math.PI / 2, () => K.at(0, 0.16, 0.7, 0, () => { for (let k = 0; k < 6; k++) { const a = -0.6 + k * 0.5, b = a + 0.5, p = (t) => [0, Math.sin(t + 0.5) * 0.2, -Math.cos(t + 0.5) * 0.2], r = [0.02, 0.05, 0.065, 0.065, 0.05, 0.034, 0.014]; limb(K, p(a), p(b), r[k], r[k + 1], '#6f8fa3', { seg: 7 }); } K.box(0.18, 0.015, 0.07, '#5d7d92', 0, -0.02, -0.21, { rx: 0.5 }); K.box(0.012, 0.08, 0.06, '#5d7d92', 0, 0.24, 0, { rx: -0.4 }); })); }
    for (let i = 0; i < 4; i++) { K.at(0, 0, 0, i * Math.PI / 2, () => { bench(K, 0, 1.18, 0); lamp(K, 1.18, 1.18, 0.06); flowers(K, 0.86, 1.14, 0.34, 0.2, ['#f0a8c0', '#f4f0e6'], 0.06); }); } if (!K.half) for (const [x, z, r] of [[0.5, 1.02, 3.3], [-1.05, 0.5, 1.6], [0.98, -0.62, 5]]) K.live(IDLE, x, 0.08, z, { ry: r }); if (!K.half) { K.live(CHILD, -0.95, 0.08, -0.72, { size: 0.72 }); K.live(CHILD, -0.86, 0.08, -0.8, { size: 0.68 }); K.live(SEAT, 0.08, 0.15, 1.16, { ry: 0 }); }
  },
  // Watchtower: a stone foot, a timber shaft, a gallery with a fire basket under a pointed roof
  watchtower(K, cloth) {
    const L = K.level, h = 0.58; slab(K, 1.2, 1.2, PAVE); K.add(edged(new THREE.CylinderGeometry(0.44, 0.52, 0.5, 4, 3)), '#a39c8f', 0, 0.3, 0, { ry: Math.PI / 4, jitter: 0.24 }); K.box(0.2, 0.32, 0.04, '#33231a', 0, 0.22, 0.345);
    for (let i = 0; i < L; i++) { const y = 0.55 + i * h; K.box(0.52, h, 0.52, i % 2 ? '#94683f' : '#a5774a', 0, y + h / 2, 0, { jitter: 0.2 }); for (const s of [-1, 1]) for (const e of [-1, 1]) K.box(0.07, h, 0.07, WOOD, s * 0.25, y + h / 2, e * 0.25); for (let r = 0; r < 4; r++) K.at(0, y, 0, r * Math.PI / 2, () => { for (const s of [-1, 1]) K.box(0.035, h * 0.98, 0.02, WOOD, 0, h / 2, 0.268, { rz: s * 0.62 }); }); if (i) K.window(0.1, 0.14, 0, y + h / 2, 0.275); K.box(0.6, 0.05, 0.6, WOOD, 0, y + h, 0); }
    const y = 0.58 + L * h; K.box(0.92, 0.05, 0.92, '#8a6540', 0, y, 0); for (let r = 0; r < 4; r++) K.at(0, y, 0, r * Math.PI / 2, () => { K.box(0.92, 0.035, 0.035, WOOD, 0, 0.2, 0.44); for (let i = 0; i < 5; i++) K.box(0.03, 0.2, 0.03, WOOD, -0.44 + i * 0.22, 0.1, 0.44); K.box(0.05, 0.52, 0.05, WOOD, 0.42, 0.26, 0.42); limb(K, [0.2, -0.3, 0.27], [0.4, -0.02, 0.42], 0.025, 0.025, WOOD, { seg: 4 }); });
    K.add(new THREE.ConeGeometry(0.76, 0.5, 4, 2), null, 0, y + 0.75, 0, { ry: Math.PI / 4, to: cloth }); K.add(new THREE.SphereGeometry(0.05, 7, 5), GOLD, 0, y + 1.02, 0); K.cyl(0.1, 0.05, 0.12, '#3b3b3e', 0.12, y + 0.16, 0, { seg: 7 }); K.add(new THREE.OctahedronGeometry(0.1, 0).scale(1, 1.4, 1), null, 0.12, y + 0.3, 0, { to: K.lights }); K.live(GUARD, -0.08, y + 0.025, 0.32, { own: true });
    K.at(0.44, 0.06, 0.2, 0, () => casks(K, [[0, 0], [0.02, 0.24]]));
  },
  // Fortress: walls between four round towers, a gate and a high keep
  fortress(K, cloth) {
    const L = K.level, t = 0.98 + (L - 1) * 0.5, k = 1.05 + (L - 1) * 0.8, stone = '#a9a294', light = '#bdb5a5'; slab(K, 2.7, 2.7, '#8f8776', 0.05);
    const teeth = (r, n, y, s) => { for (let i = 0; i < n; i++) { const a = i / n * 6.283; K.box(s, 0.11, s * 0.8, light, Math.sin(a) * r, y + 0.055, Math.cos(a) * r, { ry: a }); } };
    for (let r = 0; r < 4; r++) K.at(0, 0, 0, r * Math.PI / 2, () => { K.add(new THREE.BoxGeometry(1.8, 0.62, 0.16, 8, 4, 1), stone, 0, 0.36, 1.06, { jitter: 0.22 }); for (let i = 0; i < 7; i++) K.box(0.13, 0.1, 0.16, light, -0.66 + i * 0.22, 0.72, 1.06); });
    for (const a of [-1, 1]) for (const b of [-1, 1]) { K.add(new THREE.CylinderGeometry(0.27, 0.31, t, 12, 5), stone, a * 0.98, 0.05 + t / 2, b * 0.98, { jitter: 0.22 }); K.cyl(0.33, 0.28, 0.1, light, a * 0.98, t + 0.08, b * 0.98); K.at(a * 0.98, 0, b * 0.98, 0, () => teeth(0.28, 7, t + 0.13, 0.12)); if (L > 1) { K.add(new THREE.ConeGeometry(0.27, 0.42, 12, 2), null, a * 0.98, t + 0.36, b * 0.98, { to: cloth }); K.window(0.07, 0.16, a * 0.98, t - 0.3, b * 0.98 + 0.29); } }
    K.add(new THREE.BoxGeometry(1.02, k, 1.02, 6, 6, 6), light, 0, 0.05 + k / 2, -0.16, { jitter: 0.2 }); K.box(1.14, 0.08, 1.14, stone, 0, k + 0.09, -0.16); for (let r = 0; r < 4; r++) K.at(0, 0, -0.16, r * Math.PI / 2, () => { for (let i = 0; i < 4; i++) K.box(0.16, 0.13, 0.12, light, -0.51 + i * 0.29, k + 0.19, 0.51); for (let i = 0; i < L; i++) for (const s of [-1, 1]) K.window(0.08, 0.17, s * 0.24, 0.8 + i * 0.78, 0.515); });
    K.box(0.5, 0.74, 0.3, light, 0, 0.42, 1.1); arch(K, 0, 1.26, 0.32, 0.5); for (const s of [-1, 1]) own(K, cloth, 0.16, 0.4, 0.015, s * 0.5, 0.42, 1.15); own(K, cloth, 0.26, 0.5, 0.015, 0, k - 0.32, 0.36); K.cyl(0.018, 0.024, 0.7, '#3d2c1e', 0, k + 0.45, -0.16, { seg: 6 }); own(K, cloth, 0.4, 0.22, 0.014, 0.21, k + 0.68, -0.16);
    for (const [a, b, r] of [[0.5, 1.06, 0], [-0.5, 1.06, 0], [1.06, 0, 1.571], [-1.06, 0, -1.571]]) K.live(GUARD, a, 0.76, b, { ry: r, own: true }); 
  },
  // School: a red brick house with tall windows and a bell tower, children in the yard before a blackboard
  school(K, cloth) {
    const L = K.level, h = 0.5; slab(K, 2.62, 1.2, '#c9b78f', 0.05); let y = 0.05;
    K.at(-0.18, 0, -0.2, 0, () => {
      for (let i = 0; i < L; i++) { storey(K, 1.96, 0.66, h, y, '#b4553c', { windows: 5, door: i === 0, trim: '#f1e8d6' }); y += h; } gable(K, 1.96, 0.66, y, 0.32, '#4c5a66');
      K.box(0.34, 0.62, 0.34, '#f1e8d6', 0, y + 0.36, 0.1); K.box(0.2, 0.2, 0.36, '#3a2f28', 0, y + 0.52, 0.1); K.add(lathe([[0.001, 0.13], [0.03, 0.12], [0.05, 0.03], [0.075, 0]], 8), GOLD, 0, y + 0.46, 0.3); K.box(0.42, 0.04, 0.42, PALE, 0, y + 0.68, 0.1); K.add(new THREE.ConeGeometry(0.32, 0.34, 4, 2), null, 0, y + 0.87, 0.1, { ry: Math.PI / 4, to: cloth });
    });
    K.at(1.06, 0.05, 0.05, -0.5, () => { K.box(0.44, 0.3, 0.025, '#24403a', 0, 0.36, 0); K.box(0.5, 0.035, 0.035, WOOD, 0, 0.52, 0); for (const s of [-1, 1]) K.box(0.03, 0.54, 0.03, WOOD, s * 0.23, 0.27, 0); for (const [x, w, u] of [[-0.08, 0.2, 0.43], [0.02, 0.26, 0.37], [-0.1, 0.14, 0.31]]) K.box(w, 0.014, 0.01, '#f4f0e6', x, u, 0.016); });
    K.live(TEACH, 0.8, 0.05, 0.2, { ry: 0.1 }); for (const [x, z, r] of [[0.52, 0.42, 2.2], [0.68, 0.5, 2.7], [0.88, 0.5, 3.1]]) K.live(IDLE, x, 0.05, z, { ry: r, size: 0.72 }); for (const [x, z] of [[0.12, 0.42], [-0.5, 0.42], [-0.56, 0.38]]) K.live(CHILD, x, 0.05, z, { size: 0.72 });
    tree(K, -1.12, 0.36, 0.95);
  },
  // University: a domed hall with a portico between two wings, a great open book in the forecourt
  university(K, cloth) {
    const L = K.level, h = 0.62, wall = '#e2d3b4', y = 0.06 + L * h; slab(K, 4.1, 2.68, PAVE); for (const s of [-1, 1]) slab(K, 1.3, 0.9, LAWN, 0.03, s * 1.3, 0.84, 0.05);
    for (const s of [-1, 1]) K.at(s * 1.3, 0, -0.42, 0, () => { for (let i = 0; i < L; i++) storey(K, 1.3, 1.3, h, 0.06 + i * h, wall, { windows: 4 }); K.add(new THREE.ConeGeometry(1.0, 0.36, 4, 3), '#4f6f86', 0, y + 0.18, 0, { ry: Math.PI / 4, jitter: 0.25 }); });
    K.at(0, 0, -0.32, 0, () => {
      for (let i = 0; i < L; i++) storey(K, 1.5, 1.5, h + 0.08, 0.06 + i * (h + 0.08), wall, { windows: i ? 3 : 0 }); const top = 0.06 + L * (h + 0.08), H = top - 0.1;
      K.box(1.5, 0.1, 0.42, PALE, 0, 0.1, 0.92); for (let i = 0; i < 6; i++) column(K, -0.62 + i * 0.248, 0.14, 1.04, H - 0.14); K.box(1.56, 0.1, 0.46, '#efe4cc', 0, H + 0.03, 0.92); K.add(edged(new THREE.CylinderGeometry(0.9, 0.9, 0.44, 3, 1)).rotateX(Math.PI / 2).rotateZ(Math.PI).scale(1, 0.32, 1), '#efe4cc', 0, H + 0.22, 0.92, { jitter: 0.06 }); K.box(0.3, 0.5, 0.04, '#5a3a24', 0, 0.4, 0.77);
      K.cyl(0.56, 0.6, 0.34, wall, 0, top + 0.17, -0.02, { seg: 16 }); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; K.window(0.1, 0.18, Math.sin(a) * 0.58, top + 0.18, -0.02 + Math.cos(a) * 0.58, a); } K.cyl(0.62, 0.62, 0.05, PALE, 0, top + 0.36, -0.02, { seg: 16 });
      K.add(new THREE.SphereGeometry(0.56, 16, 7, 0, 6.2832, 0, Math.PI / 2), '#4f9a8c', 0, top + 0.38, -0.02, { jitter: 0.12 }); K.cyl(0.09, 0.1, 0.16, '#efe4cc', 0, top + 0.98, -0.02, { seg: 8 }); K.add(new THREE.ConeGeometry(0.12, 0.2, 8), GOLD, 0, top + 1.15, -0.02);
      for (const s of [-1, 1]) own(K, cloth, 0.2, 0.55, 0.015, s * 0.98, 0.55, 0.57);
    });
    K.at(0, 0.06, 1.02, 0, () => { K.box(0.36, 0.2, 0.26, PALE, 0, 0.1, 0); for (const s of [-1, 1]) { K.box(0.27, 0.035, 0.32, '#8a3d2a', s * 0.13, 0.27, 0.01, { rz: s * 0.3, rx: 0.35 }); K.box(0.25, 0.05, 0.29, '#fbf6e6', s * 0.125, 0.3, 0.015, { rz: s * 0.3, rx: 0.35, jitter: 0.04 }); } });
    for (const s of [-1, 1]) { tree(K, s * 1.72, 0.96, 1.0); tree(K, s * 0.98, 0.9, 0.85); hedge(K, s * 1.3, 1.24, 1.2, 0.09, 0.1, 0.06); } for (const [x, z, r, a] of [[0.46, 1.1, 5.2, IDLE], [0.32, 1.18, 2.0, TRADE], [-0.4, 1.16, 2.6, IDLE], [-0.36, 0.86, 0.2, TEACH], [1.3, 0.8, 2, IDLE], [-1.2, 0.86, 1, IDLE], [-1.34, 0.94, 2, SEAT]]) K.live(a, x, 0.07, z, { ry: r });
  },
};
/** One storey: walls from y up, a band on top, windows on all sides, a door in front if wanted. gap: no windows in the middle of the front, this wide. */
function storey(K, w, d, h, y, wall, { windows = 3, gap = 0, door = false, beam = null, trim = '#efe4cc' } = {}) {
  K.add(new THREE.BoxGeometry(w, h, d, Math.ceil(w / 0.2), 3, Math.ceil(d / 0.2)), wall, 0, y + h / 2, 0, { jitter: 0.14 }); K.box(w + 0.07, 0.05, d + 0.07, beam ?? trim, 0, y + h - 0.02, 0);
  for (const a of [-1, 1]) for (const b of [-1, 1]) K.box(0.07, h, 0.07, beam ?? trim, a * w / 2, y + h / 2, b * d / 2); const pane = (n, len, at, turn) => { for (let i = 0; i < n; i++) { const u = (i + 0.5) / n * (len - 0.16) - (len - 0.16) / 2; if (turn === 0 && Math.abs(u) < (door ? 0.14 : gap / 2)) continue; K.at(0, 0, 0, turn, () => { K.box(0.16, h * 0.52, 0.02, trim, u, y + h * 0.5, at); K.window(0.1, h * 0.4, u, y + h * 0.5, at + 0.006); }); } };
  if (windows) { pane(windows, w, d / 2, 0); pane(windows, w, d / 2, Math.PI); const n = Math.max(1, Math.round(d / 0.36)); pane(n, d, w / 2, Math.PI / 2); pane(n, d, w / 2, -Math.PI / 2); } if (door) { K.box(0.24, h * 0.76, 0.03, trim, 0, y + h * 0.38, d / 2); K.box(0.17, h * 0.68, 0.035, '#4a2f1e', 0, y + h * 0.34, d / 2 + 0.005); }
}
/** A gabled roof along X with its end walls. */
function gable(K, w, d, y, rise, color, wall = '#e6d8bd') {
  const a = Math.atan2(rise, d / 2), len = Math.hypot(rise, d / 2) + 0.08; K.add(new THREE.ExtrudeGeometry(new THREE.Shape([[-d / 2, 0], [d / 2, 0], [0, rise]].map(([p, q]) => new THREE.Vector2(p, q))), { depth: w - 0.02, bevelEnabled: false }), wall, -(w - 0.02) / 2, y, 0, { ry: Math.PI / 2 });
  for (const s of [-1, 1]) K.add(new THREE.BoxGeometry(w + 0.12, 0.05, len, Math.ceil(w / 0.2), 1, 5), color, 0, y + rise - Math.sin(a) * len / 2 + 0.03, s * Math.cos(a) * len / 2, { rx: s * a, jitter: 0.3 });
}
const column = (K, x, y, z, h) => { K.box(0.13, 0.04, 0.13, PALE, x, y + 0.02, z); K.cyl(0.04, 0.05, h - 0.08, '#efe8d8', x, y + h / 2, z, { seg: 8, jitter: 0.06 }); K.box(0.13, 0.04, 0.13, PALE, x, y + h - 0.02, z); };
/** A dark round-headed opening with a pale frame, on a wall that faces +Z. */
const arch = (K, x, z, w, h) => { for (const [e, c, o] of [[0.05, '#efe4cc', 0], [0, '#2f211a', 0.012]]) { const s = new THREE.Shape(), r = w / 2 + e, b = h - w / 2; s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, b); s.absarc(0, b, r, 0, Math.PI); K.add(new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false, curveSegments: 6 }), c, x, 0, z - 0.012 + o, { jitter: 0.05 }); } };
const FRUIT = [['#d9483b', '#f08a2e', '#7fae3c'], ['#8fa6b5', '#c3cdd3', '#d98a72'], ['#f0bd3f', '#e6d3ae', '#c08a4a'], ['#7d4a8f', '#4f8a35', '#e8503f']];
const goods = (K, x, y, z, w, i) => { for (let k = 0; k < 6; k++) K.add(new THREE.IcosahedronGeometry(0.05, 0), FRUIT[i % 4][k % 3], x + ((k % 3) - 1) * w / 3, y + 0.03, z + (k > 2 ? 0.06 : -0.05), { ry: K.rand() * 3, jitter: 0.2 }); };
/** A table of goods under a striped awning, open towards +Z. */
const stall = (K, x, z, w, tint, i) => K.at(x, 0, z, 0, () => {
  for (const a of [-1, 1]) for (const b of [-1, 1]) K.box(0.03, b < 0 ? 0.6 : 0.48, 0.03, WOOD, a * w * 0.47, b < 0 ? 0.3 : 0.24, b * 0.17); const n = Math.round(w / 0.1); for (let k = 0; k < n; k++) K.box(w / n, 0.02, 0.48, k % 2 ? '#f6f1e4' : tint, (k + 0.5) * w / n - w / 2, 0.55, 0.02, { rx: 0.3, jitter: 0.08 });
  K.box(w * 0.96, 0.05, 0.28, '#8a6540', 0, 0.2, 0.02); for (const a of [-1, 1]) K.box(0.04, 0.19, 0.24, '#5a4129', a * w * 0.42, 0.095, 0.02); goods(K, -w * 0.24, 0.23, 0.02, w * 0.4, i); goods(K, w * 0.24, 0.23, 0.02, w * 0.4, i + 1);
});
const casks = (K, list) => { for (const [x, z] of list) { K.cyl(0.085, 0.07, 0.2, '#8a6038', x, 0.12, z, { seg: 9 }); K.cyl(0.088, 0.084, 0.02, '#4b4641', x, 0.15, z, { seg: 9 }); } };

const GREEN = new Set(['statue', 'bigStatue', 'park', 'bigPark', 'fountain', 'well']); // no roof to tear open: they have their own damaged look
const seam = (list) => { if (!list.length) return null; for (const g of list) g.deleteAttribute('color'); return merge(list.map((g) => (g.index ? g.toNonIndexed() : g))); };
/** Buildings that can get more storeys, and how high the first one is. Homes can have three, all others two. */
export const STOREYS = { home: HOME_STOREY + 0.05, theater: 0.8, market: 0.64, marketHall: 0.8, watchtower: 1.1, fortress: 1.0, school: 0.56, university: 0.76 };
/** The parts of a name: kind, '~' = as it looks in a city (homes only), storeys, and what is going on. */
const parse = (name) => { const [, kind, city, level, end] = name.match(/^(.*?)(~?)([23]?)([+^!]?)$/); return { kind, city: !!city, level: +level || 1, end }; };
export const isCivic = (name) => parse(name).kind in BUILDING_TILES;
/** The hole in the roof suits small workshops, so larger buildings are torn open at a smaller size. */
function torn(M, key, f) {
  const small = Object.fromEntries(['solid', 'cloth', 'lights'].filter((k) => M[k]).map((k) => [k, M[k].clone().scale(1 / f, 1 / f, 1 / f)])), D = damaged(small, key); for (const k of ['solid', 'cloth', 'lights']) D[k]?.scale(f, f, f);
  return { solid: D.solid, cloth: D.cloth, lights: D.lights, dark: true, smoke: [D.smoke.map((x) => x * f)] };
}
/**
 * name: a key of BUILDING_TILES, then '~' for a home in a city, then '2' or '3' = this many storeys, at the end '+' half built, '!' damaged, '^' = the top storey has just been begun ('school2+', 'home~3^')
 * → { solid, cloth, lights, smoke, folk, trees, simple } as in refineryModel. trees: [{ kind, seed, x, y, z, ry, h, wide }], see kit().plant; simple: the same trees as one plain geometry, for pictures. folk: people who move, drawn by townsfolk.js; there are none where something is damaged.
 */
export function civicModel(name) {
  const { kind, city, level, end } = parse(name), [a, b] = BUILDING_TILES[kind], w = a * SIDE / 2, d = b * SIDE / 2, whole = name.slice(0, name.length - end.length);
  if (end === '!' && !GREEN.has(kind)) return { ...torn(civicModel(whole), `town ${whole}`, 0.75 + 0.35 * Math.min(a, 2) * (b > 1 ? 1 : 0.75)), trees: civicModel(whole).trees };
  const L = kit(6), crew = [];
  if (level > 1 && end && end !== '!') { // more storeys on a building that goes on working
    const M = civicModel(`${kind}${city ? '~' : ''}${level > 2 ? level - 1 : ''}`), h = STOREYS[kind] + (level - 2) * HOME_STOREY, up = civicModel(whole), body = end === '^' ? M.solid : cutLevel(up.solid, h + 0.36), lit = end === '^' ? M.lights : up.lights && cutLevel(up.lights, h + 0.1);
    scaffold(L, -w * 0.82, w * 0.82, -d * 0.86, d * 0.72, h + 0.55); L.live(HAMMER, -w * 0.4, (h + 0.55) * 0.5 + 0.03, d * 0.72 + 0.05, { ry: 3, own: true }); flag(L, crew, w * 0.86, d * 0.82, h + 0.9);
    return { solid: merge([body, ...L.solid]), cloth: merge([...(end === '^' && M.cloth ? [M.cloth] : []), seam(crew)]), lights: lit, smoke: [], folk: [...M.folk, ...L.folk], trees: M.trees };
  }
  const K = kit(kind.length * 17 + 5), cloth = []; K.level = level; K.city = city; K.half = end === '+'; K.broken = end === '!'; BUILD[kind](K, cloth);
  if (!K.half) return { solid: merge(K.solid), cloth: seam(cloth), lights: seam(K.lights), smoke: [], folk: K.broken ? [] : K.folk, trees: K.trees, simple: K.simple.length ? merge(K.simple) : null };
  if (kind.toLowerCase().endsWith('park')) { K.at(w * 0.45, 0.05, d * 0.5, 0.4, () => { for (let i = 0; i < 5; i++) K.box(0.5, 0.05, 0.1, '#8a6540', 0, 0.03 + (i > 2 ? 0.05 : 0), (i % 3 - 1) * 0.11); }); K.add(new THREE.ConeGeometry(0.28, 0.24, 8), '#6b4a2f', -w * 0.5, 0.17, d * 0.45, { jitter: 0.25 }); }
  else scaffold(L, -w * 0.45, w * 0.45, -d * 0.55, d * 0.45, 0.66);
  L.live(HAMMER, -w * 0.3, 0.06, d * 0.8, { ry: 2.6, own: true }); L.live(IDLE, w * 0.35, 0.06, d * 0.82, { ry: 3.6 }); flag(L, crew, w * 0.8, d * 0.8);
  return { solid: merge([cutLevel(merge(K.solid), 0.62), ...L.solid]), cloth: seam(crew), smoke: [], folk: L.folk, trees: K.trees };
}
/** Just begun: pegs and string around the plot, a heap of earth, timber and stones. */
export function civicSite([a, b]) {
  const K = kit(4), cloth = [], w = a * SIDE / 2 - 0.16, d = b * SIDE / 2 - 0.16; for (const x of [-w, w]) for (const z of [-d, d]) K.box(0.05, 0.3, 0.05, '#a17a4a', x, 0.15, z);
  for (const s of [-1, 1]) { K.box(w * 2, 0.012, 0.012, '#efe6cf', 0, 0.24, s * d); K.box(0.012, 0.012, d * 2, '#efe6cf', s * w, 0.24, 0); }
  K.add(new THREE.ConeGeometry(0.34, 0.28, 9), '#6b4a2f', -w * 0.45, 0.14, -d * 0.35, { jitter: 0.25 }); for (let r = 0; r < 4; r++) for (let i = 0; i < 3; i++) K.box(0.5, 0.035, 0.09, '#c99a55', w * 0.45, 0.03 + r * 0.045, d * 0.35 + (i - 1) * 0.105, { jitter: 0.22 });
  for (let i = 0; i < 5; i++) K.box(0.17, 0.12, 0.14, PALE, w * 0.4 + (i % 3) * 0.19 - 0.2, 0.06 + (i > 2 ? 0.12 : 0), -d * 0.4, { ry: K.rand() * 0.3 });
  K.live(HAMMER, 0, 0, d * 0.2, { ry: 0.7, own: true }); flag(K, cloth, -w + 0.12, d - 0.1); return { solid: merge(K.solid), cloth: seam(cloth), smoke: [], folk: K.folk };
}
