// The workshops of version 1: sawmill, pottery, dairy, windmill with bakery, crystal mine.
// kit() merges coloured parts into one geometry; front is +Z, ground is y = 0, one unit = about one house.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32, createNoise2D } from '../core/noise.js';
import { brokenJetty } from './brokenJetty.js';
import { logPileGeometry, kilnGeometry, brickStackGeometry } from './props.js';

export const HOUSE_SIZE = 0.118; // radius of a workshop in map units (= size of one model unit)
export function kit(seed) {
  const rand = mulberry32(seed);
  const solid = [], lights = [], gems = [], rock = [], folk = [], trees = [], simple = [];
  const stack = [new THREE.Matrix4()];
  const _c = new THREE.Color(), _e = new THREE.Euler(), _q = new THREE.Quaternion();
  const matrix = (x, y, z, rx, ry, rz, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), new THREE.Vector3(s, s, s));
  const K = {
    rand, solid, lights, gems, rock, folk, trees, simple,
    /** Run fn with everything it adds moved to (x, y, z) and turned by ry. */
    at(x, y, z, ry, fn) { stack.push(stack.at(-1).clone().multiply(matrix(x, y, z, 0, ry, 0))); fn(); stack.pop(); },
    /** Somebody who moves, see townsfolk.js: what they do (a number of ACT), where, { ry, size, own: in the player's colour }. */
    live(act, x, y, z, { ry = 0, size = 1, own = false } = {}) { const e = stack.at(-1), p = new THREE.Vector3(x, y, z).applyMatrix4(e); folk.push({ act, x: p.x, y: p.y, z: p.z, ry: ry + Math.atan2(e.elements[8], e.elements[10]), size, own }); },
    /** A tree like those on the map (plantModels.js), h high, drawn by towns.js; wide: how much wider than usual. */
    plant(kind, x, y, z, h, wide = 1) { const e = stack.at(-1), p = new THREE.Vector3(x, y, z).applyMatrix4(e); trees.push({ kind, seed: 1 + trees.length % 2, x: p.x, y: p.y, z: p.z, ry: trees.length * 2.4, h, wide }); },
    add(geo, color, x = 0, y = 0, z = 0, { rx = 0, ry = 0, rz = 0, s = 1, to = solid, jitter = 0.16 } = {}) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone();
      if (g.attributes.uv) g.deleteAttribute('uv');
      if (color) { // (null keeps the colours the geometry already has)
        const n = g.attributes.position.count, arr = new Float32Array(n * 3);
        for (let i = 0; i < n; i += 3) { // one shade per facet
          _c.set(color).multiplyScalar(1 - jitter / 2 + rand() * jitter);
          for (let k = 0; k < 3; k++) arr.set([_c.r, _c.g, _c.b], (i + k) * 3);
        }
        g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      }
      g.applyMatrix4(matrix(x, y, z, rx, ry, rz, s).premultiply(stack.at(-1)));
      to.push(g);
    },
    box(w, h, d, color, x, y, z, o) { K.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, o); },
    cyl(r0, r1, h, color, x, y, z, o = {}) { K.add(new THREE.CylinderGeometry(r0, r1, h, o.seg ?? 12), color, x, y, z, o); },
    window(w, h, x, y, z, ry = 0) { K.add(new THREE.BoxGeometry(w, h, 0.03), null, x, y, z, { ry, to: lights }); },
    /** Gabled house, ridge along X, door on +Z, base at y = 0. */
    house({ w, d, h, rise, wall, roof, beam = '#4a3220', door = 0, windows = [] }) {
      K.add(new THREE.BoxGeometry(w, h, d, 8, 4, 6), wall, 0, h / 2, 0);
      const gable = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, rise)]), { depth: w - 0.01, bevelEnabled: false });
      K.add(gable, wall, -(w - 0.01) / 2, h, 0, { ry: Math.PI / 2 });
      const a = Math.atan2(rise, d / 2), len = Math.hypot(rise, d / 2) + 0.09;
      for (const s of [-1, 1]) {
        K.add(new THREE.BoxGeometry(w + 0.14, 0.045, len, 9, 1, 6), roof, 0, h + rise - Math.sin(a) * len / 2 + 0.025, s * Math.cos(a) * len / 2, { rx: s * a, jitter: 0.34 });
      }
      for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) K.box(0.05, h, 0.05, beam, x, h / 2, z);
      K.box(0.17, 0.3, 0.03, '#33231a', door, 0.15, d / 2 + 0.01);
      for (const x of windows) { K.box(0.17, 0.17, 0.02, beam, x, h * 0.6, d / 2 + 0.005); K.window(0.12, 0.12, x, h * 0.6, d / 2 + 0.012); }
      K.window(0.12, 0.12, w / 2 + 0.005, h * 0.6, 0, Math.PI / 2);
      K.window(0.12, 0.12, -w / 2 - 0.005, h * 0.6, 0, Math.PI / 2);
    },
    chimney(x, y, z, h, color = '#77706a') { K.box(0.13, h, 0.13, color, x, y + h / 2, z); K.box(0.17, 0.04, 0.17, '#4b4641', x, y + h, z); return [x, y + h + 0.03, z]; },
  };
  return K;
}

export const lathe = (pts, seg = 10) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);

const BUILD = {
  // Sawmill: timber hut, open saw bench with a big blade, logs on one side, fresh planks on the other
  forest(K) {
    let smoke;
    K.at(-0.36, 0, -0.18, 0, () => {
      K.house({ w: 0.72, d: 0.56, h: 0.4, rise: 0.3, wall: '#8a6038', roof: '#5a4129', door: 0.14, windows: [-0.16] });
      smoke = K.chimney(-0.22, 0.45, -0.1, 0.42);
    });
    // saw bench with a half-cut log
    K.box(0.74, 0.05, 0.2, '#a17a4a', 0.42, 0.17, -0.1);
    for (const x of [0.1, 0.42, 0.74]) K.box(0.05, 0.17, 0.18, '#5a4129', x, 0.085, -0.1);
    K.cyl(0.075, 0.075, 0.52, '#7a5632', 0.55, 0.265, -0.1, { rz: Math.PI / 2 });
    K.cyl(0.078, 0.078, 0.01, '#e0bd84', 0.815, 0.265, -0.1, { rz: Math.PI / 2 });
    // logs waiting behind, planks stacked in front
    K.add(logPileGeometry(), null, 0.4, 0, -0.52, { s: 1.15 });
    K.at(0.38, 0, 0.42, 0.25, () => {
      for (let r = 0; r < 5; r++) for (let i = 0; i < 3; i++) K.box(0.56 - (i + r) % 2 * 0.03, 0.035, 0.09, '#c99a55', 0, 0.03 + r * 0.045, (i - 1) * 0.105, { jitter: 0.22 });
    });
    K.at(-0.3, 0, 0.55, -0.35, () => { for (let r = 0; r < 3; r++) for (let i = 0; i < 2; i++) K.box(0.44, 0.035, 0.09, '#bd8c49', 0, 0.03 + r * 0.045, (i - 0.5) * 0.105, { jitter: 0.22 }); });
    const blade = kit(5);
    blade.cyl(0.19, 0.19, 0.014, '#c9ced3', 0, 0, 0, { rx: Math.PI / 2, seg: 20, jitter: 0.3 });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; blade.box(0.045, 0.045, 0.012, '#9aa1a8', Math.cos(a) * 0.19, Math.sin(a) * 0.19, 0, { rz: a + 0.8 }); }
    return { smoke, glow: [-0.5, 0.25, 0.3], spin: { kit: blade, at: [0.24, 0.27, -0.1], axis: 'z', speed: 9 } };
  },

  // Pottery: whitewashed workshop, bottle kiln, tables full of pots
  hills(K) {
    K.at(-0.38, 0, -0.26, 0.1, () => K.house({ w: 0.68, d: 0.5, h: 0.36, rise: 0.26, wall: '#dccfb4', roof: '#8d5a3a', door: -0.12, windows: [0.16] }));
    K.add(kilnGeometry(), null, 0.42, 0, -0.26, { s: 0.68 });
    K.add(new THREE.BoxGeometry(0.13, 0.17, 0.05), null, 0.42, 0.09, 0.1, { to: K.lights }); // the fire inside
    const pot = lathe([[0.001, 0], [0.05, 0], [0.085, 0.06], [0.08, 0.11], [0.045, 0.15], [0.06, 0.18]]);
    const bowl = lathe([[0.001, 0], [0.04, 0], [0.09, 0.06], [0.08, 0.06], [0.03, 0.015]]);
    const COL = ['#c8673c', '#b9552f', '#3f8f9a', '#d98a52', '#e6d3ae'];
    for (const [tx, tz, ry] of [[0.02, 0.4, 0.12], [0.58, 0.38, -0.3]]) K.at(tx, 0, tz, ry, () => {
      K.box(0.54, 0.03, 0.26, '#8a6540', 0, 0.12, 0);
      for (const x of [-0.23, 0.23]) K.box(0.04, 0.12, 0.22, '#5a4129', x, 0.06, 0);
      for (let i = 0; i < 6; i++) K.add(i % 4 === 3 ? bowl : pot, COL[Math.floor(K.rand() * COL.length)], -0.18 + (i % 3) * 0.18, 0.135, i < 3 ? -0.065 : 0.065, { s: 0.85 + K.rand() * 0.25, jitter: 0.08 });
    });
    for (const [x, z, s, c] of [[-0.42, 0.42, 1.7, 0], [-0.62, 0.3, 1.35, 3], [-0.52, 0.62, 1.2, 2]]) K.add(pot, COL[c], x, 0, z, { s, jitter: 0.08 });
    K.add(brickStackGeometry(), null, 0.02, 0, -0.66, { s: 0.26 });
    return { smoke: [0.42, 0.9, -0.26], dark: true, glow: [0.42, 0.14, 0.2] };
  },

  // Dairy: white farmhouse with a thatched roof, racks of golden cheese wheels, milk churns
  pasture(K) {
    let smoke;
    K.at(-0.12, 0, -0.26, 0, () => {
      K.house({ w: 0.95, d: 0.56, h: 0.36, rise: 0.32, wall: '#ebe4d2', roof: '#b3924f', beam: '#6a4a2e', door: 0.05, windows: [-0.28, 0.32] });
      smoke = K.chimney(0.3, 0.45, -0.08, 0.4);
    });
    const wheel = (x, y, z, r, o = {}) => { K.cyl(r, r, r * 0.55, '#f0bd3f', x, y, z, { seg: 16, jitter: 0.08, ...o }); };
    // two racks with cheese wheels standing side by side, and one big one on a table with a piece cut out
    K.at(-0.42, 0, 0.36, 0.15, () => {
      K.box(0.62, 0.03, 0.2, '#8a6540', 0, 0.1, 0); K.box(0.62, 0.03, 0.2, '#8a6540', 0, 0.32, 0);
      for (const x of [-0.3, 0.3]) K.box(0.035, 0.44, 0.2, '#6a4a2e', x, 0.22, 0);
      for (let i = 0; i < 4; i++) { wheel(-0.2 + i * 0.135, 0.2, 0, 0.085, { rz: Math.PI / 2 }); wheel(-0.2 + i * 0.135, 0.42, 0, 0.085, { rz: Math.PI / 2 }); }
    });
    K.cyl(0.21, 0.21, 0.04, '#8a6540', 0.3, 0.16, 0.42); K.cyl(0.05, 0.07, 0.16, '#6a4a2e', 0.3, 0.08, 0.42);
    K.add(new THREE.CylinderGeometry(0.17, 0.17, 0.11, 22, 1, false, 0.4, Math.PI * 1.7), '#f3c64c', 0.3, 0.235, 0.42, { jitter: 0.06 });
    for (const [x, z] of [[0.62, 0.12], [0.7, 0.3], [0.6, 0.62]]) { K.cyl(0.06, 0.075, 0.17, '#b9bec2', x, 0.085, z); K.cyl(0.04, 0.045, 0.06, '#cfd4d7', x, 0.2, z); }
    return { smoke, glow: [-0.07, 0.2, 0.18] };
  },

  // Windmill and bakery: stone mill with turning sails, clay oven, loaves on a table, flour sacks
  field(K) {
    K.at(-0.42, 0, -0.22, 0.35, () => {
      K.add(new THREE.CylinderGeometry(0.2, 0.29, 0.86, 12, 7), '#c9bda3', 0, 0.43, 0, { jitter: 0.24 });
      K.cyl(0.03, 0.27, 0.26, '#6a4a2e', 0, 0.99, 0, { jitter: 0.3 });
      K.box(0.14, 0.26, 0.05, '#33231a', 0, 0.13, 0.27);
      K.window(0.1, 0.12, 0, 0.5, 0.235);
      K.cyl(0.025, 0.025, 0.2, '#4a3220', 0, 0.84, 0.27, { rx: Math.PI / 2 });
    });
    let smoke;
    K.at(0.4, 0, -0.26, -0.1, () => {
      K.house({ w: 0.64, d: 0.5, h: 0.34, rise: 0.28, wall: '#d9b98a', roof: '#7a5535', door: 0.15, windows: [-0.14] });
      smoke = K.chimney(-0.18, 0.42, -0.08, 0.4, '#8f6a52');
    });
    // clay oven with embers
    K.add(new THREE.SphereGeometry(0.2, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#b9805a', 0.66, 0, 0.26, { jitter: 0.1 });
    K.add(new THREE.BoxGeometry(0.13, 0.1, 0.06), null, 0.66, 0.06, 0.44, { to: K.lights });
    // table with bread
    K.box(0.6, 0.03, 0.28, '#8a6540', 0.1, 0.13, 0.46);
    for (const x of [-0.14, 0.34]) K.box(0.04, 0.13, 0.24, '#5a4129', x, 0.065, 0.46);
    const loaf = new THREE.SphereGeometry(0.065, 10, 6); loaf.scale(1.5, 0.8, 0.85);
    for (let i = 0; i < 6; i++) K.add(loaf, i % 2 ? '#c98a45' : '#b87333', -0.1 + (i % 3) * 0.2, 0.185, i < 3 ? 0.39 : 0.53, { ry: K.rand() * 0.6 });
    const sack = lathe([[0.001, 0], [0.085, 0], [0.095, 0.08], [0.07, 0.15], [0.03, 0.17], [0.05, 0.2]]);
    for (const [x, z] of [[-0.5, 0.34], [-0.36, 0.46], [-0.6, 0.5]]) K.add(sack, '#e9dfc6', x, 0, z, { jitter: 0.08 });
    const sails = kit(9);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      sails.box(0.56, 0.028, 0.02, '#4a3220', c * 0.28, s * 0.28, 0, { rz: a });
      sails.box(0.38, 0.13, 0.012, '#f1e8d2', c * 0.35 - s * 0.075, s * 0.35 + c * 0.075, 0, { rz: a, jitter: 0.08 });
    }
    const m = new THREE.Vector3(0, 0.84, 0.38).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.35);
    return { smoke, glow: [0.66, 0.12, 0.52], spin: { kit: sails, at: [-0.42 + m.x, m.y, -0.22 + m.z], ry: 0.35, axis: 'z', speed: 0.9 } };
  },

  // Crystal mine: a timbered tunnel straight into the mountain. The rock around it (K.rock) takes the colour of the slope.
  mountains(K, stone = false) {
    const FACE = -0.16; // the rock is cut off flat here, and the timber stands in front of it
    const lump = (seed, sx, sy, sz, x, y, z) => {
      const g = new THREE.IcosahedronGeometry(1, 4), p = g.attributes.position, N = g.attributes.normal, n = createNoise2D(mulberry32(seed)), cut = [];
      for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i), f = 1 + n(a * 1.6 + b, c * 1.6 - b) * 0.2 + n(a * 4 + b * 3, c * 4) * 0.09, zz = c * f * sz + z; p.setXYZ(i, a * f * sx, b * f * sy, Math.min(zz, FACE) - z); cut.push(zz > FACE); }
      const w = mergeVertices(new THREE.BufferGeometry().setAttribute('position', p), 1e-3); w.computeVertexNormals(); const at = w.index, W = w.attributes.normal; for (let i = 0; i < p.count; i++) { const k = at.getX(i); if (cut[i]) N.setXYZ(i, 0, 0, 1); else N.setXYZ(i, W.getX(k), W.getY(k), W.getZ(k)); }
      K.add(g, '#ffffff', x, y, z, { to: K.rock, jitter: 0.07 });
    };
    lump(4, 0.72, 0.8, 1.5, 0.02, 0, -1.1); lump(9, 0.5, 0.45, 0.85, -0.55, 0, -0.8); lump(13, 0.46, 0.36, 0.8, 0.58, 0, -0.75);
    K.box(0.44, 0.48, 0.1, '#0b0907', 0, 0.24, -0.17, { jitter: 0 });
    for (const s of [-1, 1]) K.box(0.08, 0.56, 0.09, '#5b4128', s * 0.26, 0.28, -0.1);
    K.box(0.7, 0.09, 0.11, '#5b4128', 0, 0.58, -0.1);
    for (const s of [-1, 1]) K.box(0.022, 0.02, 0.85, '#4a4744', s * 0.1, 0.03, 0.2); // rails and a cart
    for (let i = 0; i < 6; i++) K.box(0.3, 0.02, 0.05, '#5b4128', 0, 0.018, -0.14 + i * 0.14);
    K.box(0.27, 0.15, 0.34, '#6a4a2e', 0, 0.15, 0.36);
    for (const x of [-0.13, 0.13]) for (const z of [0.26, 0.46]) K.cyl(0.05, 0.05, 0.03, '#2f2d2b', x, 0.06, z, { rz: Math.PI / 2 });
    const crystal = (x, y, z, s) => {
      for (let i = 0; i < 5; i++) {
        const h = (0.6 + K.rand() * 0.6) * s, g = new THREE.CylinderGeometry(0.001, h * 0.19, h * 0.35, 6);
        g.translate(0, h * 0.82, 0);
        const body = new THREE.CylinderGeometry(h * 0.19, h * 0.15, h * 0.65, 6); body.translate(0, h * 0.325, 0);
        const o = { rx: (K.rand() - 0.5) * 1.1, ry: K.rand() * 6, rz: (K.rand() - 0.5) * 1.1, to: K.gems, jitter: 0.35 };
        const c = i % 3 ? '#8fe6f5' : '#b9a6f2', dx = (K.rand() - 0.5) * s * 0.5, dz = (K.rand() - 0.5) * s * 0.5;
        K.add(body, c, x + dx, y, z + dz, o); K.add(g, c, x + dx, y, z + dz, o);
      }
    };
    if (stone) { // rough stone in the cart, cut blocks beside the rails
      const lumpy = new THREE.IcosahedronGeometry(0.075, 0); for (const [x, z, s] of [[-0.06, 0.27, 1], [0.06, 0.33, 1.1], [-0.04, 0.44, 1.05], [0.06, 0.46, 0.9], [0, 0.36, 1.2]]) K.add(lumpy, '#a9a7a2', x, 0.24, z, { s, ry: K.rand() * 6, rx: K.rand() * 6 });
      K.at(0.5, 0, 0.24, 0.12, () => { for (const [x, y, z] of [[-0.1, 0, -0.1], [0.1, 0, -0.1], [-0.1, 0, 0.09], [0.1, 0, 0.09], [-0.05, 1, -0.08], [0.06, 1, 0.08]]) K.box(0.18, 0.13, 0.17, '#b4b1aa', x, 0.065 + y * 0.132, z, { ry: (K.rand() - 0.5) * 0.12, jitter: 0.12 }); });
      for (let i = 0; i < 5; i++) K.add(lumpy, '#94928d', 0.24 + K.rand() * 0.5, 0.02, 0.48 + K.rand() * 0.14, { s: 0.45 + K.rand() * 0.3, rx: K.rand() * 6 });
    } else { crystal(0, 0.2, 0.36, 0.22); crystal(0.44, 0, 0.12, 0.3); }
    K.add(logPileGeometry(), null, -0.46, 0, 0.14, { s: 0.6, ry: 1.2 }); // props for the tunnel
    for (const s of [-1, 1]) K.window(0.06, 0.08, s * 0.37, 0.5, -0.1); // lanterns
    return {};
  },
};

const cow = (K, x, z, ry, coat = '#f1ece1', patch = '#4a3226', graze = false) => K.begun || K.at(x, 0, z, ry, () => { // forward is +Z
  K.add(new THREE.BoxGeometry(0.15, 0.15, 0.31, 3, 3, 6), coat, 0, 0.2, 0, { jitter: 0.06 });
  for (const [a, b, c, w, h, d] of [[0.04, 0.23, 0.06, 0.08, 0.1, 0.11], [-0.045, 0.2, -0.08, 0.07, 0.11, 0.1], [0, 0.262, -0.03, 0.1, 0.035, 0.09]]) K.box(w, h, d, patch, a, b, c, { jitter: 0.08 });
  const y = graze ? 0.09 : 0.27, f = graze ? 0.235 : 0.215; K.box(0.07, 0.13, 0.08, coat, 0, graze ? 0.18 : 0.25, 0.165, { rx: graze ? 0.9 : -0.5, jitter: 0.06 });
  K.box(0.085, 0.085, 0.12, patch, 0, y, f, { rx: graze ? 0.9 : 0.25, jitter: 0.06 }); K.box(0.07, 0.05, 0.035, '#e0a99a', 0, y - (graze ? 0.055 : 0.02), f + (graze ? 0.04 : 0.065), { rx: graze ? 0.9 : 0.25 });
  for (const s of [-1, 1]) { K.box(0.05, 0.02, 0.025, patch, s * 0.06, y + 0.03, f - 0.045); K.box(0.012, 0.04, 0.012, '#e6dcc0', s * 0.03, y + 0.06, f - 0.04); for (const b of [-0.11, 0.11]) K.box(0.035, 0.13, 0.04, coat, s * 0.05, 0.065, b, { jitter: 0.06 }); }
  K.box(0.05, 0.03, 0.06, '#e0a99a', 0, 0.115, -0.07); K.box(0.012, 0.15, 0.012, patch, 0, 0.19, -0.162, { rx: 0.12 });
});
const churn = (K, x, z, s = 1, y = 0) => { if (K.begun) return; K.cyl(0.055 * s, 0.07 * s, 0.17 * s, '#c3c8cc', x, y + 0.085 * s, z, { jitter: 0.1 }); K.cyl(0.038 * s, 0.05 * s, 0.05 * s, '#aeb4b9', x, y + 0.19 * s, z); K.cyl(0.046 * s, 0.046 * s, 0.02 * s, '#d6dadd', x, y + 0.222 * s, z); };
const cob = (K, x, y, z, o = {}) => K.begun || K.add(COB, '#f2c230', x, y, z, { jitter: 0.2, ...o }), COB = new THREE.SphereGeometry(0.03, 6, 5).scale(1, 2.1, 1);
/** Where goods are only gathered; the refining happens in town. */
const GATHER = {
  // Lumber camp: a canvas shelter, a felled trunk on trestles, stumps, a chopping block with an axe, piles of logs, a small fire
  forest(K) {
    K.at(-0.34, 0, -0.3, 0.25, () => { for (const s of [-1, 1]) K.add(new THREE.BoxGeometry(0.62, 0.02, 0.44, 5, 1, 4), '#d9ccab', 0, 0.21, s * 0.13, { rx: s * 1.0, jitter: 0.12 }); for (const x of [-0.31, 0.31]) K.box(0.03, 0.46, 0.03, '#5a4129', x, 0.23, 0); K.cyl(0.015, 0.015, 0.7, '#5a4129', 0, 0.41, 0, { rz: Math.PI / 2 }); });
    K.add(logPileGeometry(), null, 0.42, 0, -0.42, { s: 1.45 }); K.add(logPileGeometry(), null, 0.52, 0, 0.0, { s: 1.0, ry: 0.15 });
    if (!K.begun) K.at(0.08, 0, 0.47, -0.12, () => { K.cyl(0.062, 0.075, 0.95, '#7a5632', 0, 0.2, 0, { rz: Math.PI / 2 }); for (const s of [-1, 1]) K.cyl(0.066 + (s < 0 ? 0.01 : 0), 0.066 + (s < 0 ? 0.01 : 0), 0.012, '#e0bd84', s * -0.477, 0.2, 0, { rz: Math.PI / 2 }); for (const x of [-0.3, 0.3]) for (const r of [-0.6, 0.6]) K.box(0.03, 0.32, 0.03, '#5a4129', x, 0.13, 0, { rx: r }); });
    for (const [x, z, r] of [[-0.62, 0.22, 0.08], [0.66, 0.36, 0.07], [-0.02, -0.62, 0.07]]) { K.cyl(r, r * 1.25, 0.1, '#6b4a2b', x, 0.05, z); K.cyl(r * 0.92, r * 0.92, 0.01, '#dcb77c', x, 0.103, z); }
    K.cyl(0.09, 0.1, 0.13, '#6b4a2b', -0.36, 0.065, 0.2); K.cyl(0.085, 0.085, 0.01, '#dcb77c', -0.36, 0.133, 0.2); K.box(0.018, 0.26, 0.018, '#a17a4a', -0.31, 0.24, 0.2, { rz: -0.5 }); K.box(0.09, 0.06, 0.02, '#b9bec2', -0.36, 0.155, 0.2, { rz: -0.5 });
    for (let i = 0; i < 6; i++) K.box(0.05, 0.035, 0.12, '#d0a05a', -0.5 + (i % 3) * 0.055, 0.02 + Math.floor(i / 3) * 0.036, 0.42, { ry: (K.rand() - 0.5) * 0.4 });
    for (let i = 0; i < 6; i++) K.add(new THREE.IcosahedronGeometry(0.03, 0), '#8b867e', -0.02 + Math.cos(i * 1.05) * 0.08, 0.012, 0.08 + Math.sin(i * 1.05) * 0.08); K.add(new THREE.ConeGeometry(0.04, 0.09, 5), null, -0.02, 0.05, 0.08, { to: K.lights });
    return { smoke: [-0.02, 0.12, 0.08], person: [-0.2, 0, 0.24, -1.6] };
  },
  // Clay pit: a hollow with a wet floor, bricks drying in rows under a light roof, stacked bricks, a barrow
  hills(K) {
    K.add(new THREE.TorusGeometry(0.3, 0.085, 6, 18).rotateX(Math.PI / 2).scale(1.15, 0.8, 0.9), '#8f4f2e', -0.32, 0.015, 0.24, { jitter: 0.3 }); K.cyl(0.29, 0.29, 0.01, '#b0603a', -0.32, 0.012, 0.24, { seg: 16, jitter: 0.2 }); K.cyl(0.14, 0.14, 0.01, '#7d8f8a', -0.4, 0.018, 0.2, { seg: 12, jitter: 0.08 });
    for (const [x, z, s] of [[-0.2, 0.32, 1], [-0.12, 0.22, 0.7]]) K.add(new THREE.IcosahedronGeometry(0.075, 1).scale(1, 0.7, 1), '#c4683e', x, 0.02, z, { s });
    K.box(0.018, 0.3, 0.018, '#a17a4a', -0.27, 0.16, 0.12, { rx: 0.35 }); K.box(0.06, 0.08, 0.015, '#b9bec2', -0.27, 0.04, 0.07, { rx: 0.35 });
    K.at(0.1, 0, -0.42, 0, () => { // drying shed
      for (const x of [-0.6, 0, 0.6]) for (const z of [-0.16, 0.16]) K.box(0.04, z < 0 ? 0.34 : 0.44, 0.04, '#5a4129', x, z < 0 ? 0.17 : 0.22, z);
      K.add(new THREE.BoxGeometry(1.36, 0.035, 0.5, 11, 1, 4), '#b08c52', 0, 0.41, 0, { rx: -0.28, jitter: 0.34 });
      for (const y of [0.05, 0.2]) { K.box(1.2, 0.02, 0.24, '#8a6540', 0, y, 0); for (let i = 0; i < 11; i++) for (const z of [-0.055, 0.055]) K.box(0.075, 0.05, 0.09, i % 3 ? '#c8673c' : '#d98a52', -0.52 + i * 0.104, y + 0.035, z, { jitter: 0.2 }); }
    });
    K.add(brickStackGeometry(), null, 0.46, 0, 0.12, { s: 0.42 }); K.add(brickStackGeometry(), null, 0.5, 0, 0.47, { s: 0.34, ry: 0.35 });
    K.at(0.12, 0, 0.5, 0.7, () => { K.box(0.16, 0.08, 0.22, '#8a6540', 0, 0.12, 0); K.add(new THREE.IcosahedronGeometry(0.075, 1).scale(0.9, 0.6, 1.2), '#c4683e', 0, 0.16, 0); K.cyl(0.05, 0.05, 0.025, '#3d2c1e', 0, 0.05, 0.15, { rz: Math.PI / 2 }); for (const s of [-1, 1]) K.box(0.015, 0.015, 0.24, '#5a4129', s * 0.07, 0.13, -0.2); });
    return { person: [-0.24, 0, 0.18, 2.9] };
  },
  // Cow pasture: an open cowshed, hay, cows, milk churns ready for the road
  pasture(K) {
    K.at(-0.16, 0, -0.42, 0, () => {
      K.add(new THREE.BoxGeometry(1.0, 0.36, 0.04, 8, 4, 1), '#8f5f3a', 0, 0.18, -0.2); for (const s of [-1, 1]) K.add(new THREE.BoxGeometry(0.04, 0.36, 0.4, 1, 4, 4), '#7c5531', s * 0.5, 0.18, 0);
      for (const x of [-0.48, 0, 0.48]) K.box(0.045, 0.46, 0.045, '#5a4129', x, 0.23, 0.2); K.add(new THREE.BoxGeometry(1.16, 0.045, 0.6, 9, 1, 5), '#b3924f', 0, 0.45, 0.01, { rx: -0.22, jitter: 0.34 });
      K.box(0.9, 0.09, 0.12, '#6a4a2e', 0, 0.06, -0.1); K.add(new THREE.BoxGeometry(0.86, 0.06, 0.1, 8, 1, 1), '#d8b95a', 0, 0.12, -0.1, { jitter: 0.3 });
    });
    K.cyl(0.13, 0.15, 0.2, '#d8b95a', 0.6, 0.1, -0.42, { jitter: 0.3 }); K.add(new THREE.SphereGeometry(0.13, 10, 5, 0, 6.3, 0, 1.6), '#cfae4e', 0.6, 0.2, -0.42, { jitter: 0.3 });
    cow(K, -0.44, 0.2, 0.7); cow(K, 0.0, 0.52, -1.9, '#8a5432', '#5f3520', true); cow(K, 0.62, 0.02, 2.6, '#f1ece1', '#2f2723', true); cow(K, -0.4, -0.3, 0.1, '#8a5432', '#5f3520');
    K.box(0.44, 0.03, 0.17, '#8a6540', 0.5, 0.07, 0.46); for (const x of [0.32, 0.68]) K.box(0.04, 0.07, 0.15, '#5a4129', x, 0.035, 0.46); for (const x of [0.36, 0.5, 0.64]) churn(K, x, 0.46, 0.95, 0.085); churn(K, 0.2, 0.36, 1.05);
    return { person: [0.14, 0, 0.16, 0.5] };
  },
  // Corn field: rows of tall corn, a slatted store full of cobs, baskets
  field(K) {
    const leaf = new THREE.ConeGeometry(0.03, 0.24, 3, 1).scale(1, 1, 0.3).translate(0, 0.12, 0);
    for (let r = 0; r < 4; r++) for (let i = 0; i < 8; i++) {
      const x = -0.68 + i * 0.125 + (K.rand() - 0.5) * 0.03, z = -0.12 + r * 0.2, h = 0.34 + K.rand() * 0.09, a = K.rand() * 6; if (i > 5 && r > 2) continue;
      K.cyl(0.01, 0.014, h, '#6f9a35', x, h / 2, z, { seg: 4 }); for (let k = 0; k < 4; k++) K.add(leaf, k % 2 ? '#5f8f2e' : '#7fae3c', x, h * (0.18 + k * 0.17), z, { rx: 0.75, ry: a + k * 2.5, jitter: 0.2 });
      cob(K, x + 0.028, h * 0.62, z + 0.02, { s: 0.9, rz: -0.35 }); K.add(new THREE.ConeGeometry(0.02, 0.09, 4), '#d9b65c', x, h + 0.035, z);
    }
    K.at(-0.05, 0, -0.5, 0, () => { // corn crib on legs
      for (const x of [-0.4, 0, 0.4]) for (const z of [-0.12, 0.12]) K.box(0.04, 0.5, 0.04, '#5a4129', x, 0.25, z); K.box(0.88, 0.03, 0.32, '#8a6540', 0, 0.12, 0);
      K.add(new THREE.BoxGeometry(0.8, 0.27, 0.23, 14, 6, 4), '#f0bf32', 0, 0.27, 0, { jitter: 0.42 }); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) K.box(0.86, 0.018, 0.016, '#8a6038', 0, 0.16 + i * 0.062, s * 0.135);
      for (const s of [-1, 1]) K.add(new THREE.BoxGeometry(1.0, 0.035, 0.29, 9, 1, 3), '#7a5535', 0, 0.55, s * 0.115, { rx: s * 0.65, jitter: 0.34 });
    });
    for (const [x, z] of [[0.52, 0.3], [0.66, 0.1], [0.6, 0.5]]) { K.cyl(0.1, 0.075, 0.12, '#a97f47', x, 0.06, z, { jitter: 0.3 }); for (let i = 0; i < 5; i++) cob(K, x + Math.cos(i * 1.26) * 0.045, 0.135, z + Math.sin(i * 1.26) * 0.045, { rx: 1.2, ry: i * 1.26 }); }
    return { person: [0.42, 0, 0.08, 1.6] };
  },
  // Fishing house: a tarred hut under pale thatch, a small jetty towards the sea (+Z), nets and fish hung up to dry, barrels
  fish(K) {
    let smoke; K.at(-0.38, 0, -0.3, 0, () => { K.house({ w: 0.66, d: 0.5, h: 0.36, rise: 0.32, wall: '#5f7f8c', roof: '#c9b27a', beam: '#e9e2cf', door: 0.12, windows: [-0.16] }); smoke = K.chimney(-0.2, 0.42, -0.1, 0.38); });
    const land = K.solid.length; for (let z = 0.36; z < 2.5; z += 0.17) K.box(0.36 + (K.rand() - 0.5) * 0.05, 0.035, 0.15, '#a8814f', 0.1, 0.012, z, { jitter: 0.3 });
    for (const s of [-1, 1]) { K.box(0.04, 0.05, 2.15, '#6a4a2e', 0.1 + s * 0.14, -0.03, 1.43); for (let z = 2.42; z > 0.7; z -= 0.56) K.cyl(0.035, 0.042, 1.1, '#5a4129', 0.1 + s * 0.2, -0.38, z, { seg: 6 }); } if (K.wreck) K.solid.length = land; // (made all the same, so that the rest looks as before)
    if (!K.begun) {
      K.at(0.5, 0, -0.1, 1.2, () => { for (const x of [-0.3, 0.3]) for (const r of [-0.35, 0.35]) K.box(0.025, 0.46, 0.025, '#7a5632', x, 0.2, r * 0.22, { rx: r }); K.box(0.7, 0.02, 0.02, '#7a5632', 0, 0.4, 0); for (let i = 0; i < 6; i++) { K.box(0.012, 0.11, 0.035, i % 2 ? '#9fb0bb' : '#c2ccd2', -0.25 + i * 0.1, 0.33, 0); K.box(0.01, 0.035, 0.055, '#8798a4', -0.25 + i * 0.1, 0.262, 0); } });
      K.at(0.42, 0, 0.42, -0.3, () => { for (const x of [-0.22, 0.22]) K.box(0.025, 0.34, 0.025, '#5a4129', x, 0.17, 0); for (let i = 0; i < 6; i++) K.box(0.44, 0.008, 0.008, '#cdbb8a', 0, 0.08 + i * 0.045, 0, { jitter: 0.1 }); for (let i = 0; i < 9; i++) K.box(0.008, 0.25, 0.008, '#cdbb8a', -0.2 + i * 0.05, 0.19, 0, { jitter: 0.1 }); for (const x of [-0.15, 0, 0.15]) K.add(new THREE.IcosahedronGeometry(0.022, 0), '#e07a3a', x, 0.32, 0.015); });
      for (const [x, z] of [[-0.62, 0.16], [-0.46, 0.28]]) { K.cyl(0.075, 0.065, 0.15, '#8a6038', x, 0.075, z, { seg: 9 }); K.cyl(0.066, 0.066, 0.01, '#aebcc6', x, 0.155, z, { seg: 9, jitter: 0.4 }); }
    }
    if (K.wreck) brokenJetty(K, 0.1, 0.28, 2.5, 0.18, { step: 0.56, thick: 0.036 });
    return { smoke, person: [-0.12, 0, 0.32, 0.3] };
  },
  // Quarry mine: the same tunnel as the crystal mine, but only stone comes out
  mountains(K) { return { ...BUILD.mountains(K, true), person: [0.24, 0, 0.5, 2.6] }; },
};
/** Farmhouse and cowshed that fit on one square; crops and cows are on the fields beside them (fields.js). */
const FARM = {
  field(K) {
    let smoke; K.at(-0.1, 0, -0.18, 0, () => { K.house({ w: 0.72, d: 0.5, h: 0.34, rise: 0.3, wall: '#e6d3a8', roof: '#a9803f', door: 0.12, windows: [-0.18] }); smoke = K.chimney(-0.2, 0.42, -0.1, 0.4); });
    K.at(0.46, 0, -0.12, Math.PI / 2, () => { for (const x of [-0.2, 0.2]) for (const z of [-0.09, 0.09]) K.box(0.035, 0.4, 0.035, '#5a4129', x, 0.2, z); K.add(new THREE.BoxGeometry(0.42, 0.2, 0.17, 8, 5, 3), '#f0bf32', 0, 0.22, 0, { jitter: 0.42 }); for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) K.box(0.46, 0.016, 0.014, '#8a6038', 0, 0.14 + i * 0.055, s * 0.1); K.add(new THREE.BoxGeometry(0.54, 0.03, 0.21, 5, 1, 2), '#7a5535', 0, 0.43, s * 0.085, { rx: s * 0.65, jitter: 0.34 }); } });
    for (const [x, z] of [[0.3, 0.38], [0.48, 0.3]]) { K.cyl(0.085, 0.065, 0.1, '#a97f47', x, 0.05, z, { jitter: 0.3 }); for (let i = 0; i < 5; i++) cob(K, x + Math.cos(i * 1.26) * 0.038, 0.115, z + Math.sin(i * 1.26) * 0.038, { s: 0.85, rx: 1.2, ry: i * 1.26 }); }
    return { smoke, person: [0.02, 0, 0.36, 0.3] };
  },
  pasture(K) {
    K.at(-0.06, 0, -0.22, 0, () => {
      K.add(new THREE.BoxGeometry(0.98, 0.36, 0.04, 8, 4, 1), '#8f5f3a', 0, 0.18, -0.2); for (const s of [-1, 1]) K.add(new THREE.BoxGeometry(0.04, 0.36, 0.4, 1, 4, 4), '#7c5531', s * 0.48, 0.18, 0);
      for (const x of [-0.46, 0, 0.46]) K.box(0.045, 0.46, 0.045, '#5a4129', x, 0.23, 0.2); K.add(new THREE.BoxGeometry(1.1, 0.045, 0.6, 9, 1, 5), '#b3924f', 0, 0.45, 0.01, { rx: -0.22, jitter: 0.34 });
      K.box(0.88, 0.09, 0.12, '#6a4a2e', 0, 0.06, -0.1); K.add(new THREE.BoxGeometry(0.84, 0.06, 0.1, 8, 1, 1), '#d8b95a', 0, 0.12, -0.1, { jitter: 0.3 });
    });
    K.cyl(0.11, 0.13, 0.17, '#d8b95a', -0.42, 0.085, 0.3, { jitter: 0.3 }); K.add(new THREE.SphereGeometry(0.11, 10, 5, 0, 6.3, 0, 1.6), '#cfae4e', -0.42, 0.17, 0.3, { jitter: 0.3 });
    K.box(0.4, 0.03, 0.16, '#8a6540', 0.32, 0.07, 0.36); for (const x of [0.16, 0.48]) K.box(0.04, 0.07, 0.14, '#5a4129', x, 0.035, 0.36); for (const x of [0.2, 0.32, 0.44]) churn(K, x, 0.36, 0.9, 0.085);
    return { person: [-0.06, 0, 0.32, 0.5] };
  },
};
const FARM_FLAG = [-0.56, 0.12];
const GATHER_FLAG = { forest: [-0.72, -0.1], hills: [-0.74, -0.14], pasture: [-0.74, -0.14], field: [0.56, -0.5], mountains: [-0.5, 0.42], fish: [-0.78, 0.02] };

const rockOf = (list) => { const g = merge(list); g?.deleteAttribute('color'); return g; }; // painted by the land's material
/** Merged geometry of a list of parts, or null. */
export function merge(list, extra = []) {
  if (!list.length) return null;
  for (const g of list) for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'color', ...extra].includes(a)) g.deleteAttribute(a);
  const g = mergeGeometries(list); g.computeBoundingSphere(); return g;
}
const sheep = (K, x, z, ry) => K.at(x, 0, z, ry, () => {
  const wool = new THREE.IcosahedronGeometry(0.1, 1); wool.scale(0.8, 0.75, 1.15); K.add(wool, '#ece6d6', 0, 0.13, 0, { jitter: 0.1 });
  K.box(0.06, 0.07, 0.09, '#2a221d', 0, 0.16, 0.13); for (const a of [-0.04, 0.04]) for (const b of [-0.06, 0.06]) K.box(0.02, 0.08, 0.02, '#2b231e', a, 0.04, b);
});
/** A worker, about 0.27 high, in simple clothes; `cloth` parts take the player's colour. */
export function person(K, cloth, x, y, z, { ry = 0, sit = false } = {}) {
  K.at(x, y, z, ry, () => {
    if (sit) K.box(0.09, 0.05, 0.11, '#5a4636', 0, 0.02, 0.04); else for (const s of [-1, 1]) K.box(0.035, 0.1, 0.04, '#5a4636', s * 0.025, 0.05, 0);
    const b = sit ? 0.03 : 0.09; K.cyl(0.035, 0.055, 0.12, null, 0, b + 0.06, 0, { seg: 8, to: cloth });
    for (const s of [-1, 1]) K.box(0.025, 0.09, 0.03, '#d9a679', s * 0.058, b + 0.07, 0.015, { rx: -0.5 });
    K.add(new THREE.IcosahedronGeometry(0.036, 1), '#e0b088', 0, b + 0.155, 0, { jitter: 0.05 });
    K.cyl(0.03, 0.062, 0.022, '#d8b765', 0, b + 0.185, 0, { seg: 10 });
  });
}
export const flag = (K, cloth, x, z, h = 0.75) => {
  K.cyl(0.012, 0.016, h, '#3d2c1e', x, h / 2, z, { seg: 6 });
  const s = new THREE.Shape([[0, 0], [0.3, 0.09], [0, 0.18]].map(([a, b]) => new THREE.Vector2(a, b)));
  K.add(new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false }), null, x, h - 0.2, z, { to: cloth });
};
const FLAG = { forest: [-0.76, 0.3], hills: [-0.78, 0.02], pasture: [-0.74, -0.1], field: [0.02, -0.62], mountains: [-0.5, 0.42] };
const GROUND = { forest: '#6d5738', hills: '#94593a', pasture: '#7d7448', field: '#86703f', mountains: '#6f675c', site: '#7a6544', plot: '#7a6544', fish: '#a89468' };

const models = new Map(), made = (key, f) => { if (!models.has(key)) models.set(key, f()); return models.get(key); };
/** Cuts a shape off level at height `top`. */
export function cutLevel(g, top) {
    if (!g) return null; const names = Object.keys(g.attributes), out = Object.fromEntries(names.map((k) => [k, []])), Y = g.attributes.position; let n = 0;
    const read = (i) => Object.fromEntries(names.map((k) => [k, [0, 1, 2].map((c) => g.attributes[k].getComponent(i, c))]));
    for (let i = 0; i < Y.count; i += 3) {
      if (Math.min(Y.getY(i), Y.getY(i + 1), Y.getY(i + 2)) >= top) continue;
      const poly = [];
      for (let e = 0; e < 3; e++) {
        const p = read(i + e), q = read(i + (e + 1) % 3), yp = p.position[1], yq = q.position[1]; if (yp <= top) poly.push(p);
        if ((yp - top) * (yq - top) < 0) { const t = (top - yp) / (yq - yp); poly.push(Object.fromEntries(names.map((k) => [k, p[k].map((v, c) => v + (q[k][c] - v) * t)]))); }
      }
      for (let e = 1; e + 1 < poly.length; e++) for (const p of [poly[0], poly[e], poly[e + 1]]) { for (const k of names) out[k].push(...p[k]); n++; }
    }
    if (!n) return null; const r = new THREE.BufferGeometry(); for (const k of names) r.setAttribute(k, new THREE.Float32BufferAttribute(out[k], 3)); return r;
  }
/** Poles, planks and a ladder around a building. */
export function scaffold(K, x0, x1, z0, z1, h) {
  for (const x of [x0, (x0 + x1) / 2, x1]) for (const z of [z0, z1]) K.box(0.035, h, 0.035, '#a17a4a', x, h / 2, z);
  for (const z of [z0, z1]) for (const y of [h * 0.5, h * 0.92]) K.box(x1 - x0 + 0.1, 0.03, 0.03, '#b58a55', (x0 + x1) / 2, y, z);
  for (const x of [x0, x1]) K.box(0.03, 0.03, z1 - z0, '#b58a55', x, h * 0.92, (z0 + z1) / 2);
  K.box(x1 - x0, 0.025, 0.14, '#c99a55', (x0 + x1) / 2, h * 0.5 + 0.02, z1 + 0.05); K.box(0.03, h * 0.75, 0.03, '#8a6540', x1 - 0.1, h * 0.27, z1 + 0.17, { rx: -0.3 }); K.box(0.03, h * 0.75, 0.03, '#8a6540', x1 - 0.2, h * 0.27, z1 + 0.17, { rx: -0.3 });
  for (let i = 0; i < 4; i++) K.box(0.1, 0.02, 0.02, '#8a6540', x1 - 0.15, 0.06 + i * 0.09, z1 + 0.235 - i * 0.028);
}
/** The lower part of a finished workshop, with scaffolding around it: what stands after the first turn of building. */
function half(kind) {
  const trade = kind.replace(/[~#]/g, ''), farm = kind.endsWith('#'), M = houseModel(kind), K = kit(kind.length), top = kind === trade || trade === 'mountains' ? 0.27 : 0.16, mine = trade === 'mountains';
  const [x0, x1, z0, z1, h] = mine ? [-0.42, 0.42, -0.2, 0.12, 0.72] : farm ? [-0.54, 0.42, -0.48, 0.1, 0.56] : [-0.8, 0.12, -0.6, 0.12, 0.62];
  scaffold(K, x0, x1, z0, z1, h);
  const cloth = []; person(K, cloth, x0 + 0.3, h * 0.5 + 0.03, z1 + 0.05, { ry: 3 }); flag(K, cloth, ...(farm ? FARM_FLAG : (kind === trade ? FLAG : GATHER_FLAG)[trade])); for (const g of cloth) g.deleteAttribute('color');
  let whole = M.solid; if (kind !== trade && !mine) { const L = kit(kind.length * 31 + 7); L.begun = true; (farm ? FARM : GATHER)[trade](L); whole = merge(L.solid); } // animals and goods come when it is finished
  const solid = cutLevel(whole, top); return { ground: M.ground, solid: merge(solid ? [solid, ...K.solid] : K.solid), rock: M.rock, lights: null, gems: null, cloth: merge(cloth), spinGeo: null };
}
/** kind: forest, hills, pasture, field, mountains; 'plot' = marked out, 'site' = building has begun, 'forest+' and so on = half built. 'forest~' and so on: only gathers, the refining happens in town. */
export const houseModel = (kind) => made(kind, () => {
  if (kind.endsWith('+')) return half(kind.slice(0, -1));
  const wreck = kind.endsWith('~~'); if (wreck) kind = kind.slice(0, -1); const K = kit(kind.length * 31 + 7), cloth = []; let info = {}; K.wreck = wreck; // 'fish~~': its jetty is broken
  if (kind === 'plot') {
    const E = 0.62; for (const x of [-E, E]) for (const z of [-E, E]) { K.box(0.05, 0.26, 0.05, '#c99a55', x, 0.13, z); K.box(0.06, 0.05, 0.06, null, x, 0.25, z, { to: cloth }); }
    for (const s of [-E, E]) { K.box(E * 2, 0.014, 0.014, '#efe6cf', 0, 0.2, s, { jitter: 0 }); K.box(0.014, 0.014, E * 2, '#efe6cf', s, 0.2, 0, { jitter: 0 }); }
    flag(K, cloth, 0, 0, 1.05);
  } else
  if (kind === 'site') {
    for (const x of [-0.4, 0.3]) for (const z of [-0.4, 0.1]) K.box(0.05, 0.42, 0.05, '#a17a4a', x, 0.21, z);
    for (const z of [-0.4, 0.1]) K.box(0.8, 0.045, 0.045, '#b58a55', -0.05, 0.42, z);
    for (const x of [-0.4, 0.3]) K.box(0.045, 0.045, 0.55, '#b58a55', x, 0.42, -0.15);
    K.box(0.7, 0.16, 0.04, '#8a6038', -0.05, 0.08, -0.4); K.box(0.04, 0.16, 0.5, '#8a6038', -0.4, 0.08, -0.15);
    for (let r = 0; r < 4; r++) for (let i = 0; i < 3; i++) K.box(0.5, 0.035, 0.09, '#c99a55', 0.35, 0.03 + r * 0.045, 0.42 + (i - 1) * 0.105, { jitter: 0.22 });
    person(K, cloth, 0, 0, 0.2, { ry: 0.7 }); K.add(brickStackGeometry(), null, -0.45, 0, 0.45, { s: 0.3 }); K.add(logPileGeometry(), null, 0.6, 0, -0.15, { ry: 1.4 }); flag(K, cloth, -0.7, 0);
  } else if (kind.endsWith('#')) {
    const [x, y, z, ry] = (info = FARM[kind.replace(/[~#]/g, '')](K)).person; flag(K, cloth, ...FARM_FLAG); person(K, cloth, x, y, z, { ry });
  } else if (kind.endsWith('~')) {
    const trade = kind.slice(0, -1), [x, y, z, ry] = (info = GATHER[trade](K)).person; flag(K, cloth, ...GATHER_FLAG[trade]); person(K, cloth, x, y, z, { ry });
  } else {
    info = BUILD[kind](K); flag(K, cloth, ...FLAG[kind]);
    if (kind === 'pasture') { sheep(K, -0.68, 0.02, 0.6); sheep(K, 0.05, 0.75, -1.2); sheep(K, 0.78, -0.3, 2.5); }
    person(K, cloth, ...{ forest: [0.42, 0, 0.13], hills: [0.3, 0, 0.62], pasture: [0.02, 0, 0.48], field: [0.42, 0, 0.62], mountains: [0.28, 0, 0.42] }[kind], { ry: 2.6 });
  }
  for (const g of [...K.lights, ...cloth]) g.deleteAttribute('color');
  return { ...info, ground: GROUND[kind.replace(/[~#]/g, '')], solid: merge(K.solid), lights: merge(K.lights), gems: merge(K.gems), rock: rockOf(K.rock), cloth: merge(cloth), spinGeo: info.spin ? merge(info.spin.kit.solid) : null };
});

/** Parts that move while travelling carry `part`: (1 = leg or 2 = wheel, height of the joint, z of the joint, phase). */
export function mark(list, from, kind = 0, y = 0, z = 0, phase = 0) {
  for (const g of list.slice(from)) if (!g.attributes.part) { const n = g.attributes.position.count, a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([kind, y, z, phase], i * 4); g.setAttribute('part', new THREE.BufferAttribute(a, 4)); }
}
function horse(K, z, color) {
  const dark = '#2e2119', moving = (y, zz, phase, f) => { mark(K.solid, 0); const n = K.solid.length; f(); mark(K.solid, n, 1, y, zz, phase); };
  const body = new THREE.IcosahedronGeometry(0.1, 2); body.scale(0.72, 0.8, 1.6); K.add(body, color, 0, 0.24, z, { jitter: 0.08 });
  K.box(0.055, 0.17, 0.08, color, 0, 0.35, z + 0.15, { rx: 0.6, jitter: 0.08 }); K.box(0.05, 0.06, 0.14, color, 0, 0.42, z + 0.235, { rx: 0.45, jitter: 0.08 });
  for (const s of [-1, 1]) K.box(0.012, 0.035, 0.015, color, s * 0.017, 0.465, z + 0.185);
  K.box(0.02, 0.18, 0.05, dark, 0, 0.38, z + 0.115, { rx: 0.6 }); K.box(0.025, 0.16, 0.03, dark, 0, 0.21, z - 0.175, { rx: 0.25 });
  for (const s of [-1, 1]) for (const f of [-1, 1]) moving(0.2, z + f * 0.1, s * f > 0 ? 0 : Math.PI, () => { K.box(0.03, 0.17, 0.035, color, s * 0.04, 0.115, z + f * 0.1); K.box(0.034, 0.035, 0.042, dark, s * 0.04, 0.018, z + f * 0.1); });
}
/** Corn on one square, 1 x 1 at the ground; `dry`: the few withered stalks that poor soil gives. */
export const cornModel = (dry) => made(dry ? 'corndry' : 'corn', () => {
  const K = kit(dry ? 12 : 11), leaf = new THREE.ConeGeometry(0.035, 0.26, 3, 1, true).scale(1, 1, 0.25).translate(0, 0.13, 0), N = dry ? 3 : 5, rows = dry ? 3 : 4;
  for (let r = 0; r < rows; r++) for (let i = 0; i < N; i++) {
    const x = (i + 0.5) / N - 0.5 + (K.rand() - 0.5) * (dry ? 0.16 : 0.05), z = (r + 0.5) / rows - 0.5 + (K.rand() - 0.5) * (dry ? 0.16 : 0.03), h = (dry ? 0.16 : 0.36) + K.rand() * 0.1, a = K.rand() * 6; if (dry && K.rand() < 0.35) continue; const first = K.solid.length;
    K.add(new THREE.CylinderGeometry(0.009, 0.014, h, 3, 1, true), dry ? '#9c8450' : '#6f9a35', x, h / 2, z);
    for (let k = 0; k < (dry ? 2 : 3); k++) K.add(leaf, dry ? '#a8915a' : k % 2 ? '#5f8f2e' : '#7fae3c', x, h * (0.2 + k * 0.22), z, { rx: dry ? 1.25 : 0.7, ry: a + k * 2.3, s: dry ? 0.7 : 1, jitter: 0.2 });
    if (!dry) { K.add(new THREE.SphereGeometry(0.038, 4, 2).scale(1, 2, 1), '#f2c230', x + 0.03, h * 0.62, z + 0.02, { rz: -0.35, jitter: 0.2 }); K.add(new THREE.ConeGeometry(0.022, 0.1, 3, 1, true), '#d9b65c', x, h + 0.04, z); }
    const dice = (a * 7.31) % 1; for (const g of K.solid.slice(first)) { const P = g.attributes.position, to = new Float32Array(P.count * 3); for (let q = 0; q < P.count; q++) to.set([P.getX(q) - x, P.getZ(q) - z, dice], q * 3); g.setAttribute('stalk', new THREE.BufferAttribute(to, 3)); } // for seasonPlant: corn wilts around its stalk
  }
  return merge(K.solid, ['stalk']);
});
/** Fence along one side of a square: 1 long, along X. */
export const railModel = () => made('rail', () => { const K = kit(3); for (const x of [-0.5, -0.17, 0.17]) K.box(0.035, 0.24, 0.035, '#7a5a38', x, 0.12, 0); for (const y of [0.1, 0.2]) K.box(1, 0.028, 0.018, '#a17a4a', 0, y, 0.02); return merge(K.solid); });
/** A worker on foot who pulls a handcart, and one load for each trade. raw: goods as they are gathered. Forward is +Z. */
export const porterModel = (raw = false) => made(raw ? 'porter~' : 'porter', () => {
  const K = kit(6), cloth = []; person(K, cloth, 0, 0, 0.13);
  mark(K.solid.slice(0, 1), 0, 1, 0.1, 0, 0); mark(K.solid.slice(1, 2), 0, 1, 0.1, 0, Math.PI); // the legs
  K.box(0.15, 0.02, 0.2, '#8a6540', 0, 0.085, -0.12); for (const s of [-1, 1]) { K.box(0.014, 0.045, 0.2, '#6a4a2e', s * 0.075, 0.11, -0.12); K.box(0.012, 0.012, 0.2, '#5a4129', s * 0.06, 0.12, 0.05, { rx: -0.15 }); }
  mark(K.solid, 0); const n = K.solid.length;
  for (const s of [-1, 1]) { K.add(new THREE.TorusGeometry(0.062, 0.01, 5, 14), '#4a3220', s * 0.095, 0.072, -0.13, { ry: Math.PI / 2 }); for (let i = 0; i < 2; i++) K.box(0.01, 0.12, 0.012, '#7a5632', s * 0.095, 0.072, -0.13, { rx: i * Math.PI / 2 }); }
  mark(K.solid, n, 2, 0.072, -0.13); mark(cloth, 0); for (const g of cloth) g.deleteAttribute('color');
  const load = (f) => { const L = kit(8); f(L); mark(L.solid, 0); return merge(L.solid, ['part']); }, y = 0.1, z = -0.12;
  const loads = {
    wood: load((L) => { for (const [x, h] of [[-0.042, 0], [0, 0], [0.042, 0], [-0.021, 0.036], [0.021, 0.036]]) L.cyl(0.021, 0.021, 0.26, '#8a6038', x, y + 0.02 + h, z, { rx: Math.PI / 2, seg: 7 }); }),
    brick: load((L) => { for (const [x, a, c] of [[-0.035, -0.05, '#c8673c'], [0.035, -0.05, '#3f8f9a'], [-0.035, 0.045, '#d98a52'], [0.035, 0.045, '#b9552f']]) L.add(lathe([[0.001, 0], [0.02, 0], [0.036, 0.03], [0.034, 0.05], [0.018, 0.068], [0.026, 0.08]], 8), c, x, y, z + a, { jitter: 0.08 }); }),
    wool: load((L) => { for (const [x, h, a] of [[-0.036, 0, -0.045], [0.036, 0, -0.045], [-0.036, 0, 0.045], [0.036, 0, 0.045], [0, 0.036, 0]]) L.cyl(0.037, 0.037, 0.034, '#f0bd3f', x, y + 0.017 + h, z + a, { seg: 10, jitter: 0.08 }); }),
    grain: load((L) => { for (const [x, a, r] of [[-0.035, -0.045, 0], [0.036, -0.04, 1], [0, 0.045, 2]]) L.add(lathe([[0.001, 0], [0.034, 0], [0.04, 0.035], [0.028, 0.065], [0.012, 0.075], [0.02, 0.09]], 8), '#e9dfc6', x, y, z + a, { ry: r, jitter: 0.08 }); }),
    ore: load((L) => { for (let i = 0; i < 7; i++) { const h = 0.06 + L.rand() * 0.05; L.cyl(0.002, h * 0.24, h, i % 3 ? '#8fe6f5' : '#b9a6f2', (L.rand() - 0.5) * 0.09, y + h * 0.42, z + (L.rand() - 0.5) * 0.13, { seg: 6, rx: (L.rand() - 0.5) * 0.9, rz: (L.rand() - 0.5) * 0.9, jitter: 0.3 }); } }),
  };
  if (raw) Object.assign(loads, {
    brick: load((L) => { for (let i = 0; i < 12; i++) L.box(0.036, 0.024, 0.05, i % 3 ? '#c8673c' : '#d98a52', -0.041 + (i % 3) * 0.041, y + 0.013 + Math.floor(i / 9) * 0.026, z - 0.055 + (Math.floor(i / 3) % 3) * 0.055, { jitter: 0.2 }); }),
    wool: load((L) => { for (const [a, b] of [[-0.036, -0.045], [0.036, -0.045], [-0.036, 0.045], [0.036, 0.045]]) churn(L, a, z + b, 0.46, y); }), // milk
    grain: load((L) => { for (let i = 0; i < 14; i++) L.add(COB, '#f2c230', (i % 4 - 1.5) * 0.034, y + 0.018 + Math.floor(i / 8) * 0.026, z + (Math.floor(i / 4) % 2 - 0.5) * 0.09, { s: 0.75, rx: Math.PI / 2, ry: (L.rand() - 0.5) * 0.5, jitter: 0.2 }); }), // corn
    fish: load((L) => { for (let i = 0; i < 9; i++) { const a = (i % 3 - 1) * 0.045, b = (Math.floor(i / 3) - 1) * 0.055, o = { ry: 0.3 + (L.rand() - 0.5) * 0.8, jitter: 0.25 }; L.add(new THREE.OctahedronGeometry(0.5, 1).scale(0.022, 0.018, 0.085), i % 2 ? '#a9bac6' : '#c6d0d6', a, y + 0.02 + (i % 2) * 0.014, z + b, o); } }),
    ore: load((L) => { for (const [a, h, b] of [[-0.034, 0, -0.05], [0.034, 0, -0.05], [-0.034, 0, 0.045], [0.034, 0, 0.045], [0, 1, 0]]) L.box(0.06, 0.045, 0.08, '#b4b1aa', a, y + 0.023 + h * 0.046, z + b, { ry: (L.rand() - 0.5) * 0.2, jitter: 0.14 }); }), // stone
  });
  return { solid: merge(K.solid, ['part']), cloth: merge(cloth, ['part']), loads };
});
/** 'cart': horse, two-wheeled cart with a cover and a driver. 'rider': horse with a rider and a banner. 'bucket': a firefighter on foot with two buckets of water. Forward is +Z. */
export const travellerModel = (kind) => made(kind, () => {
  const K = kit(kind.length), cloth = [];
  if (kind === 'cart') {
    horse(K, 0.24, '#8a5a34');
    K.box(0.24, 0.03, 0.34, '#8a6540', 0, 0.15, -0.2); for (const s of [-1, 1]) { K.box(0.02, 0.09, 0.34, '#6a4a2e', s * 0.12, 0.2, -0.2); K.box(0.016, 0.016, 0.46, '#5a4129', s * 0.075, 0.2, 0.17); }
    const top = new THREE.CylinderGeometry(0.13, 0.13, 0.24, 12, 1, false, -Math.PI / 2, Math.PI); K.add(top, null, 0, 0.23, -0.25, { rx: -Math.PI / 2, to: cloth });
    person(K, cloth, 0, 0.18, -0.07, { sit: true }); mark(K.solid, 0);
    const n = K.solid.length;
    for (const s of [-1, 1]) { K.add(new THREE.TorusGeometry(0.105, 0.014, 5, 16), '#4a3220', s * 0.15, 0.115, -0.2, { ry: Math.PI / 2 }); for (let i = 0; i < 3; i++) K.box(0.014, 0.2, 0.016, '#7a5632', s * 0.15, 0.115, -0.2, { rx: i * Math.PI / 3 }); }
    mark(K.solid, n, 2, 0.115, -0.2);
  } else if (kind === 'bucket') {
    person(K, cloth, 0, 0, 0); K.solid.slice(0, 2).forEach((leg, i) => mark([leg], 0, 1, 0.1, 0, i * Math.PI)); // the legs come first
    K.box(0.27, 0.012, 0.014, '#8a6540', 0, 0.215, -0.012); // a yoke over the shoulders
    for (const s of [-1, 1]) { K.box(0.004, 0.085, 0.004, '#5a4129', s * 0.128, 0.172, -0.012); K.cyl(0.036, 0.027, 0.058, '#a9774a', s * 0.128, 0.1, -0.012, { seg: 9 }); K.cyl(0.037, 0.037, 0.008, '#4a3220', s * 0.128, 0.122, -0.012, { seg: 9 }); K.cyl(0.03, 0.03, 0.006, '#5bb8ea', s * 0.128, 0.128, -0.012, { seg: 9 }); }
    mark(K.solid, 0); mark(cloth, 0); for (const g of [...K.solid, ...cloth]) { g.scale(1.7, 1.7, 1.7); const { part } = g.attributes; for (let i = 0; i < part.count; i++) part.setY(i, part.getY(i) * 1.7); } // (as tall as somebody on a horse, or nobody would see them)
  } else {
    horse(K, 0, '#d9cfc0'); person(K, cloth, 0, 0.3, -0.02, { sit: true });
    K.box(0.15, 0.02, 0.15, null, 0, 0.315, -0.03, { to: cloth }); for (const s of [-1, 1]) K.box(0.012, 0.12, 0.15, null, s * 0.08, 0.26, -0.03, { to: cloth });
    K.cyl(0.008, 0.008, 0.5, '#3d2c1e', 0.09, 0.52, 0, { seg: 5 }); K.box(0.012, 0.13, 0.17, null, 0.09, 0.69, -0.09, { to: cloth });
  }
  mark(K.solid, 0); mark(cloth, 0); for (const g of cloth) g.deleteAttribute('color');
  return { solid: merge(K.solid, ['part']), cloth: merge(cloth, ['part']) };
});
