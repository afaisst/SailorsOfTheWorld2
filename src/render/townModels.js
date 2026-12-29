// The buildings of growing towns: refineries and the pieces of the town itself. One model unit = UNIT map units; ground is y = 0,
// front is +Z (away from the middle of the town), the longer side lies along X.
import * as THREE from 'three';
import { TILE, REFINERY_TILES } from '../map/townPlan.js';
import { kit, merge, lathe, flag, cutLevel, scaffold } from './houseModels.js';
import { civicModel, civicSite, isCivic } from './civicModels.js';
import { logPileGeometry, kilnGeometry, brickStackGeometry } from './props.js';

export const TALL = 1.2; // refineries fill their squares, so they are drawn this much taller instead of wider
export const BUILT = 0.0875 * 0.88; // the same for whole buildings: a little smaller, so that lanes run between them
export const UNIT = 0.0875, SIDE = TILE / UNIT; // a tile is SIDE model units wide (about 1.43)

const pot = () => lathe([[0.001, 0], [0.05, 0], [0.085, 0.06], [0.08, 0.11], [0.045, 0.15], [0.06, 0.18]], 8);
const BUILD = {
  // Sawmill: a long open hall over the saw, the big blade in front, trunks in, planks out
  timber(K) {
    const w = 1.5, d = 0.8, x0 = -0.42; // the hall
    for (const x of [-w / 2, 0, w / 2]) for (const z of [-d / 2, d / 2]) K.box(0.07, 0.5, 0.07, '#5a4129', x0 + x, 0.25, z - 0.12);
    K.add(new THREE.BoxGeometry(w, 0.44, 0.05, 8, 3, 1), '#8a6038', x0, 0.22, -d / 2 - 0.12); K.add(new THREE.BoxGeometry(0.05, 0.44, d, 1, 3, 5), '#7c5531', x0 - w / 2, 0.22, -0.12);
    const a = Math.atan2(0.34, d / 2), len = Math.hypot(0.34, d / 2) + 0.12;
    for (const s of [-1, 1]) K.add(new THREE.BoxGeometry(w + 0.2, 0.05, len, 12, 1, 5), '#6b4a2b', x0, 0.84 - Math.sin(a) * len / 2, -0.12 + s * Math.cos(a) * len / 2, { rx: s * a, jitter: 0.34 });
    for (const s of [-1, 1]) K.add(new THREE.ConeGeometry(d * 0.52, 0.32, 4, 1).rotateY(Math.PI / 4).scale(0.03, 1, 0.98), '#8a6038', x0 + s * (w / 2 - 0.02), 0.64, -0.12);
    K.box(1.25, 0.05, 0.2, '#a17a4a', x0 + 0.15, 0.2, 0.12); for (const x of [-0.4, 0.1, 0.6]) K.box(0.05, 0.2, 0.18, '#5a4129', x0 + x, 0.1, 0.12); // saw bench
    K.cyl(0.085, 0.085, 0.66, '#7a5632', x0 + 0.52, 0.31, 0.12, { rz: Math.PI / 2 }); K.cyl(0.088, 0.088, 0.012, '#e0bd84', x0 + 0.855, 0.31, 0.12, { rz: Math.PI / 2 });
    K.at(0.86, 0, -0.38, 0.05, () => K.add(logPileGeometry(), null, 0, 0, 0, { s: 1.5 })); K.at(0.98, 0, 0.12, 0.1, () => K.add(logPileGeometry(), null, 0, 0, 0, { s: 1.1 }));
    const stack = (x, z, ry, rows) => K.at(x, 0, z, ry, () => { for (let r = 0; r < rows; r++) for (let i = 0; i < 3; i++) K.box(0.62 - (i + r) % 2 * 0.03, 0.036, 0.09, '#d0a05a', 0, 0.03 + r * 0.046, (i - 1) * 0.105, { jitter: 0.22 }); });
    stack(0.32, 0.5, 0.04, 7); stack(-0.42, 0.52, -0.06, 4); stack(0.98, 0.5, 0.1, 3);
    const smoke = K.chimney(x0 - 0.5, 0.45, -0.3, 0.58), blade = kit(5);
    blade.cyl(0.24, 0.24, 0.016, '#c9ced3', 0, 0, 0, { rx: Math.PI / 2, seg: 20, jitter: 0.3 }); for (let i = 0; i < 14; i++) { const b = (i / 14) * Math.PI * 2; blade.box(0.05, 0.05, 0.013, '#9aa1a8', Math.cos(b) * 0.24, Math.sin(b) * 0.24, 0, { rz: b + 0.8 }); }
    return { smoke: [smoke], spin: { kit: blade, at: [x0 + 0.14, 0.32, 0.12], speed: 9 }, person: [0.2, 0, 0.3, 3.4], flag: [-1.28, 0.42] };
  },
  // Firewood maker: an open shed full of split logs, a round pile beside it, and a chopping block with the axe
  firewood(K) {
    const WOODS = ['#c08a4e', '#d9ab6c', '#a87440', '#cf9c5c'], log = (x, y, z, r, len, k, o = {}) => { K.cyl(r, r, len, '#6f4c2d', x, y, z, { seg: 7, rx: Math.PI / 2, jitter: 0.25, ...o }); K.cyl(r * 0.86, r * 0.86, len + 0.012, WOODS[k % 4], x, y, z, { seg: 7, rx: Math.PI / 2, jitter: 0.15, ...o }); };
    const w = 1.16, d = 0.4, z0 = -0.36; for (const x of [-w / 2, 0, w / 2]) { K.box(0.055, 0.78, 0.055, '#5a4129', x, 0.39, z0 - d / 2); K.box(0.055, 0.6, 0.055, '#5a4129', x, 0.3, z0 + d / 2); } // the shed: a lean-to, open in front
    K.add(new THREE.BoxGeometry(w, 0.62, 0.04, 8, 3, 1), '#7c5531', 0, 0.35, z0 - d / 2 - 0.03); K.add(new THREE.BoxGeometry(w + 0.2, 0.05, d + 0.28, 10, 1, 5), '#6b4a2b', 0, 0.72, z0, { rx: Math.atan2(0.18, d), jitter: 0.34 });
    for (let r = 0; r < 5; r++) for (let i = 0; i < 11 - r % 2; i++) { if (r === 4 && i > 6) continue; log((i - (10 - r % 2) / 2) * 0.1, 0.075 + r * 0.088, z0 + 0.02 + (i * 7 + r * 3) % 5 * 0.008, 0.049, 0.36, i * 3 + r); }
    K.at(0.46, 0, 0.3, 0, () => { // the round pile, laid like a beehive
      for (let r = 0; r < 5; r++) { const n = 12 - r, R = 0.17 - r * 0.014; for (let i = 0; i < n; i++) { const a = (i + r * 0.5) / n * Math.PI * 2; K.box(0.066, 0.062, 0.16, WOODS[(i * 5 + r) % 4], Math.sin(a) * R, 0.035 + r * 0.066, Math.cos(a) * R, { ry: a, jitter: 0.25 }); } }
      K.add(new THREE.ConeGeometry(0.2, 0.13, 10, 1), '#8a6038', 0, 0.41, 0, { jitter: 0.35 });
    });
    K.cyl(0.11, 0.125, 0.17, '#6f4c2d', -0.12, 0.085, 0.3, { seg: 9 }); K.cyl(0.1, 0.1, 0.014, '#d9ab6c', -0.12, 0.174, 0.3, { seg: 9 }); K.box(0.026, 0.3, 0.026, '#a17a4a', -0.03, 0.31, 0.3, { rz: -0.6 }); K.box(0.13, 0.075, 0.03, '#aab2ba', -0.105, 0.205, 0.3, { rz: -0.6 }); // block and axe
    for (const [x, z, ry, k] of [[-0.3, 0.44, 0.5, 0], [0.06, 0.48, 2.2, 1], [-0.14, 0.54, 1.3, 2], [0.12, 0.3, 0.2, 3], [-0.34, 0.24, 1.9, 1], [-0.02, 0.6, 2.8, 0]]) K.box(0.05, 0.045, 0.17, WOODS[k], x, 0.024, z, { ry, jitter: 0.25 });
    K.at(-0.52, 0, 0.28, 0.12, () => { for (let r = 0; r < 3; r++) for (let i = 0; i < 3 - r; i++) log((i - (2 - r) / 2) * 0.13, 0.065 + r * 0.11, 0, 0.062, 0.44, i + r); }); // whole trunks that wait
    return { smoke: [], person: [-0.14, 0, 0.13, 0.1], flag: [-0.66, -0.02] };
  },
  // Pottery: a round bottle kiln that glows and smokes darkly, a small workshop, shelves of coloured pots
  pottery(K) {
    K.at(-0.3, 0, -0.26, 0, () => K.house({ w: 0.6, d: 0.5, h: 0.36, rise: 0.26, wall: '#dccfb4', roof: '#b5532f', door: -0.1, windows: [0.15] }));
    K.add(kilnGeometry(), null, 0.32, 0, -0.2, { s: 0.76 }); K.add(new THREE.BoxGeometry(0.17, 0.2, 0.05), null, 0.32, 0.1, 0.205, { to: K.lights });
    const COL = ['#c8673c', '#3f8f9a', '#d98a52', '#e6d3ae', '#2f6f86'];
    K.at(-0.3, 0, 0.36, 0.06, () => { for (const y of [0.1, 0.3]) { K.box(0.62, 0.03, 0.17, '#8a6540', 0, y, 0); for (let i = 0; i < 4; i++) K.add(pot(), COL[(i * 3 + (y > 0.2 ? 2 : 0)) % 5], -0.22 + i * 0.148, y + 0.015, 0, { s: 0.85, jitter: 0.08 }); } for (const x of [-0.3, 0.3]) K.box(0.035, 0.34, 0.17, '#5a4129', x, 0.17, 0); });
    for (const [x, z, s, c] of [[0.2, 0.52, 1.5, 0], [0.42, 0.55, 1.25, 1], [0.6, 0.42, 1.1, 2]]) K.add(pot(), COL[c], x, 0, z, { s, jitter: 0.08 });
    return { smoke: [[0.32, 1.0, -0.2]], dark: true, person: [0.02, 0, 0.6, 2.8], flag: [-0.64, 0.02] };
  },
  // Cheese dairy: whitewashed creamery under thatch with a copper vat outside and shelves of golden wheels
  cheese(K) {
    let smoke; K.at(-0.06, 0, -0.26, 0, () => { K.house({ w: 0.98, d: 0.56, h: 0.38, rise: 0.36, wall: '#f3eddd', roof: '#c39a4a', beam: '#6a4a2e', door: 0.02, windows: [-0.3, 0.32] }); smoke = K.chimney(0.34, 0.45, -0.1, 0.46, '#8b857c'); });
    const wheel = (x, y, z, r, o = {}) => K.cyl(r, r, r * 0.55, '#f0bd3f', x, y, z, { seg: 14, jitter: 0.08, ...o });
    K.at(-0.36, 0, 0.34, 0.1, () => { for (const y of [0.08, 0.28]) { K.box(0.56, 0.03, 0.18, '#8a6540', 0, y, 0); for (let i = 0; i < 4; i++) wheel(-0.2 + i * 0.133, y + 0.095, 0, 0.08, { rz: Math.PI / 2 }); } for (const x of [-0.28, 0.28]) K.box(0.035, 0.42, 0.18, '#6a4a2e', x, 0.21, 0); });
    K.cyl(0.15, 0.12, 0.2, '#b8703a', 0.3, 0.16, 0.36, { seg: 14 }); K.cyl(0.13, 0.13, 0.01, '#fbf6e6', 0.3, 0.262, 0.36, { seg: 14, jitter: 0 }); for (let i = 0; i < 3; i++) K.box(0.03, 0.1, 0.03, '#3a332d', 0.3 + Math.cos(i * 2.1) * 0.11, 0.05, 0.36 + Math.sin(i * 2.1) * 0.11); // milk in the copper vat
    for (const [x, z] of [[0.56, 0.2], [0.6, 0.42]]) { K.cyl(0.06, 0.075, 0.17, '#b9bec2', x, 0.085, z); K.cyl(0.04, 0.045, 0.06, '#cfd4d7', x, 0.2, z); }
    K.box(0.03, 0.03, 0.2, '#4a3220', 0.02, 0.62, 0.1); wheel(0.02, 0.5, 0.17, 0.11, { rx: Math.PI / 2 }); // the sign over the door
    return { smoke: [smoke], person: [0.08, 0, 0.56, 2.2], flag: [-0.66, 0.06] };
  },
  // Bakery: windmill with turning sails and a bakehouse with a glowing oven
  bread(K) {
    K.at(-0.82, 0, -0.12, 0, () => {
      K.add(new THREE.CylinderGeometry(0.25, 0.37, 1.02, 12, 7), '#d3c7ad', 0, 0.51, 0, { jitter: 0.22 }); K.cyl(0.03, 0.33, 0.32, '#8a3d2a', 0, 1.18, 0, { jitter: 0.3 });
      K.box(0.17, 0.3, 0.05, '#33231a', 0, 0.15, 0.35); K.window(0.11, 0.13, 0, 0.6, 0.3); K.cyl(0.03, 0.03, 0.24, '#4a3220', 0, 1.0, 0.33, { rx: Math.PI / 2 });
    });
    let smoke; K.at(0.42, 0, -0.24, 0, () => { K.house({ w: 1.0, d: 0.6, h: 0.4, rise: 0.34, wall: '#e2c08c', roof: '#8a3d2a', door: 0.0, windows: [-0.3, 0.3] }); smoke = K.chimney(-0.3, 0.45, -0.1, 0.5, '#a0705a'); });
    K.add(new THREE.SphereGeometry(0.24, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#c08a62', 1.02, 0, 0.36, { jitter: 0.1 }); K.add(new THREE.BoxGeometry(0.15, 0.12, 0.06), null, 1.02, 0.07, 0.575, { to: K.lights });
    K.box(0.68, 0.03, 0.26, '#8a6540', 0.36, 0.14, 0.42); for (const x of [0.08, 0.64]) K.box(0.04, 0.14, 0.22, '#5a4129', x, 0.07, 0.42);
    const loaf = new THREE.SphereGeometry(0.065, 8, 5); loaf.scale(1.5, 0.8, 0.85); for (let i = 0; i < 8; i++) K.add(loaf, i % 2 ? '#d1924b' : '#b87333', 0.12 + (i % 4) * 0.16, 0.195, i < 4 ? 0.36 : 0.49, { ry: K.rand() * 0.6 });
    const sack = lathe([[0.001, 0], [0.085, 0], [0.095, 0.08], [0.07, 0.15], [0.03, 0.17], [0.05, 0.2]]); for (const [x, z] of [[-0.42, 0.34], [-0.28, 0.46], [-0.5, 0.52]]) K.add(sack, '#efe6cf', x, 0, z, { jitter: 0.08 });
    const sails = kit(9); for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); sails.box(0.7, 0.03, 0.02, '#4a3220', c * 0.35, s * 0.35, 0, { rz: a }); sails.box(0.5, 0.16, 0.012, '#f7efdc', c * 0.43 - s * 0.09, s * 0.43 + c * 0.09, 0, { rz: a, jitter: 0.08 }); }
    return { smoke: [smoke, [1.02, 0.26, 0.36]], spin: { kit: sails, at: [-0.82, 1.0, 0.42], speed: 0.9 }, person: [0.76, 0, 0.6, 2.7], flag: [-1.3, 0.4] };
  },
  // Fish market: striped awnings over tables full of fish, a small smokehouse behind, barrels, a scale and a wooden fish as its sign
  smokedfish(K) {
    let smoke; K.at(-0.34, 0, -0.34, 0, () => { K.house({ w: 0.56, d: 0.46, h: 0.42, rise: 0.3, wall: '#5f4a3a', roof: '#3f5f70', beam: '#2f241b', door: 0.1, windows: [-0.14] }); smoke = K.chimney(-0.1, 0.5, 0, 0.42, '#6b6660'); });
    const stall = (x, z, w, tint) => K.at(x, 0, z, 0, () => {
      for (const a of [-1, 1]) for (const b of [-1, 1]) K.box(0.03, b < 0 ? 0.56 : 0.46, 0.03, '#6a4a2e', a * w * 0.47, b < 0 ? 0.28 : 0.23, b * 0.15);
      const n = Math.round(w / 0.1); for (let i = 0; i < n; i++) K.box(w / n, 0.018, 0.42, i % 2 ? '#f6f1e4' : tint, (i + 0.5) * w / n - w / 2, 0.51, 0.02, { rx: 0.3, jitter: 0.08 });
      K.box(w * 0.96, 0.04, 0.26, '#8a6540', 0, 0.2, 0.02, { rx: 0.18 }); K.box(w * 0.9, 0.012, 0.22, '#dfeef2', 0, 0.226, 0.02, { rx: 0.18, jitter: 0.06 }); for (const a of [-1, 1]) K.box(0.04, 0.19, 0.2, '#5a4129', a * w * 0.42, 0.095, 0.02);
      const m = Math.floor(w / 0.085); for (let i = 0; i < m; i++) { const c = ['#8fa6b5', '#d98a72', '#c3cdd3'][i % 3], X = (i + 0.5) * w * 0.88 / m - w * 0.44; K.add(new THREE.OctahedronGeometry(0.5, 1).scale(0.05, 0.035, 0.17), c, X, 0.25, 0.01, { rx: 0.18, ry: 0.25, jitter: 0.2 }); K.add(new THREE.ConeGeometry(0.03, 0.05, 3), c, X - 0.022, 0.265, -0.08, { rx: Math.PI / 2, jitter: 0.2 }); }
    });
    stall(-0.3, 0.4, 0.6, '#3b7f9c'); stall(0.36, 0.08, 0.52, '#c9573f');
    const cask = (x, z, s) => { K.cyl(0.085 * s, 0.07 * s, 0.19 * s, '#8a6038', x, 0.095 * s, z, { seg: 9 }); K.cyl(0.076 * s, 0.076 * s, 0.012, '#aebcc6', x, 0.195 * s, z, { seg: 9, jitter: 0.45 }); K.cyl(0.088 * s, 0.084 * s, 0.018, '#4b4641', x, 0.13 * s, z, { seg: 9 }); };
    cask(0.22, 0.46, 1); cask(0.42, 0.5, 0.9); cask(0.6, 0.42, 1.05); cask(0.58, -0.44, 1); cask(0.4, -0.5, 0.95);
    for (const x of [0.02, 0.24]) K.box(0.025, 0.5, 0.025, '#5a4129', x, 0.25, -0.5); K.box(0.26, 0.02, 0.02, '#5a4129', 0.13, 0.48, -0.5); for (let i = 0; i < 4; i++) K.box(0.03, 0.13, 0.015, '#b9803f', 0.04 + i * 0.06, 0.4, -0.5); // smoked fish on a pole
    K.box(0.025, 0.95, 0.025, '#4a3220', 0.64, 0.475, 0.24); K.at(0.64, 0.95, 0.24, Math.PI / 2, () => { K.add(new THREE.OctahedronGeometry(0.5, 1).scale(0.07, 0.17, 0.4), '#e2b04a', 0, 0.08, 0, { jitter: 0.12 }); K.add(new THREE.ConeGeometry(0.1, 0.14, 3).scale(1, 1, 0.4), '#e2b04a', 0, 0.08, -0.22, { rx: Math.PI / 2, ry: 0, jitter: 0.12 }); });
    return { smoke: [smoke], dark: true, person: [0.0, 0, 0.2, 0.2], flag: [-0.66, -0.02] };
  },
  // Crystal cutter: a slate-roofed stone tower with a great crystal turning on top, and a workshop with bright windows
  crystal(K) {
    K.add(new THREE.CylinderGeometry(0.27, 0.32, 0.8, 8, 6), '#9aa0a8', -0.24, 0.4, -0.22, { jitter: 0.2 }); K.cyl(0.33, 0.29, 0.08, '#7c828b', -0.24, 0.83, -0.22, { seg: 8 });
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.785; K.box(0.035, 0.2, 0.035, '#6b7077', -0.24 + Math.cos(a) * 0.24, 0.96, -0.22 + Math.sin(a) * 0.24); }
    for (const a of [0.2, 1.7, -1.3]) K.window(0.1, 0.18, -0.24 + Math.sin(a) * 0.29, 0.5, -0.22 + Math.cos(a) * 0.29, a);
    let smoke; K.at(0.34, 0, -0.26, 0, () => { K.house({ w: 0.56, d: 0.52, h: 0.36, rise: 0.3, wall: '#b3b0a8', roof: '#4c5a72', beam: '#4b4641', door: -0.08, windows: [0.14] }); smoke = K.chimney(0.16, 0.42, -0.08, 0.34, '#6b7077'); });
    const crystal = (x, y, z, s, n = 5) => { for (let i = 0; i < n; i++) { const h = (0.6 + K.rand() * 0.6) * s, o = { rx: (K.rand() - 0.5) * 0.9, ry: K.rand() * 6, rz: (K.rand() - 0.5) * 0.9, to: K.gems, jitter: 0.35 }; K.add(gem(h * 0.2, h), i % 3 ? '#8fe6f5' : '#b9a6f2', x + (K.rand() - 0.5) * s * 0.5, y, z + (K.rand() - 0.5) * s * 0.5, o); } };
    K.box(0.6, 0.04, 0.24, '#8a6540', 0.24, 0.17, 0.36); for (const x of [0, 0.48]) K.box(0.05, 0.17, 0.2, '#5a4129', x, 0.085, 0.36); for (let i = 0; i < 4; i++) K.add(gem(0.04, 0.12), i % 2 ? '#8fe6f5' : '#c7b8ff', 0.04 + i * 0.14, 0.19, 0.36, { to: K.gems, jitter: 0.3 });
    crystal(-0.36, 0, 0.36, 0.34); crystal(0.62, 0, 0.46, 0.2, 3);
    const big = kit(3); big.add(gem(0.15, 0.36).translate(0, -0.18, 0).rotateX(Math.PI / 2), '#9fe9f8', 0, 0, 0, { jitter: 0.4 });
    return { smoke: [smoke], spin: { kit: big, at: [-0.24, 1.14, -0.22], rx: -Math.PI / 2, speed: 1.1, gem: true }, person: [0.24, 0, 0.58, 3.1], flag: [-0.64, 0.12] };
  },
};
/** Height of the silo's wall on each level, in model units. */
export const SILO = [0.62, 1.04, 1.46, 1.88, 2.3];
/** Silo: a round tower of staves with iron hoops, a pointed roof, a ladder and a chute; every level adds a storey. */
function silo(K, level, slim = false) { // slim: only the tower, for the middle of a town
  const x = slim ? 0 : -0.1, z = slim ? 0 : -0.14, r = 0.45, H = SILO[level - 1], n = 16;
  K.add(new THREE.CylinderGeometry(r + 0.05, r + 0.09, 0.12, n, 1), '#a39c8f', x, 0.06, z, { jitter: 0.25 });
  for (let i = 0; i < level; i++) {
    const a = i ? SILO[i - 1] : 0.1, b = SILO[i]; K.add(new THREE.CylinderGeometry(r, r, b - a, n, 1, true), i % 2 ? '#d9bd86' : '#c9a468', x, (a + b) / 2, z, { jitter: 0.26 });
    for (const y of i ? [a + 0.02, (a + b) / 2] : [0.24, 0.45]) K.add(new THREE.CylinderGeometry(r + 0.014, r + 0.014, 0.035, n, 1, true), '#4b4742', x, y, z, { jitter: 0.1 });
  }
  K.add(new THREE.CylinderGeometry(r + 0.03, r + 0.03, 0.05, n, 1), '#6a4a2e', x, H, z); K.add(new THREE.ConeGeometry(r + 0.1, 0.42, n, 3), '#8d4a34', x, H + 0.225, z, { jitter: 0.3 }); K.cyl(0.05, 0.06, 0.07, '#4b4742', x, H + 0.44, z, { seg: 8 }); K.add(new THREE.SphereGeometry(0.045, 8, 6), '#d9a93f', x, H + 0.5, z);
  K.at(x, 0, z, 0.95, () => { for (const e of [-0.07, 0.07]) K.box(0.022, H - 0.02, 0.022, '#5a4129', e, H / 2, r + 0.05); for (let y = 0.1; y < H - 0.03; y += 0.105) K.box(0.14, 0.018, 0.02, '#7c5a38', 0, y, r + 0.05, { jitter: 0.1 }); K.box(0.2, 0.2, 0.03, '#4a3220', 0, H - 0.14, r + 0.01); }); // ladder up to the hatch
  K.at(x, 0, z, -0.12, () => { K.box(0.22, 0.32, 0.05, '#4a3220', 0, 0.26, r); K.box(0.27, 0.035, 0.07, '#6a4a2e', 0, 0.44, r); K.box(0.14, 0.025, 0.3, '#8a6540', 0.24, 0.24, r + 0.06, { rx: 0.6 }); K.add(new THREE.ConeGeometry(0.13, 0.12, 9), '#e6c55a', 0.24, 0.06, r + 0.24, { jitter: 0.15 }); }); // door, chute and spilled corn
  if (slim) return { smoke: [], person: null, flag: null };
  const sack = lathe([[0.001, 0], [0.085, 0], [0.095, 0.08], [0.07, 0.15], [0.03, 0.17], [0.05, 0.2]]); for (const [a, b] of [[-0.38, 0.5], [-0.54, 0.42], [-0.46, 0.58]]) K.add(sack, '#efe6cf', a, 0, b, { jitter: 0.08 });
  K.box(0.2, 0.17, 0.2, '#8a6038', 0.54, 0.085, 0.02); K.box(0.17, 0.15, 0.17, '#a17a4a', 0.55, 0.245, 0.03, { ry: 0.3 }); K.cyl(0.085, 0.075, 0.2, '#7a5632', 0.55, 0.1, -0.26, { seg: 9 }); K.cyl(0.088, 0.088, 0.02, '#4b4641', 0.55, 0.14, -0.26, { seg: 9 });
  return { smoke: [], person: null, flag: [-0.66, 0.2] };
}
function gem(r, h) { // six-sided, pointed at both ends, standing on y = 0
  return new THREE.LatheGeometry([[0.001, 0], [r, h * 0.28], [r * 0.95, h * 0.62], [0.001, h]].map(([a, b]) => new THREE.Vector2(a, b)), 6);
}

const seam = (list) => { for (const g of list) g.deleteAttribute('color'); return merge(list); };
const BUILT_FLAG = [0.6, 0.45], WORK = { timber: 7, firewood: 7, pottery: 9, cheese: 9, bread: 4, smokedfish: 4, crystal: 7 }; // what the worker does, a number of ACT in townsfolk.js
const models = new Map(), made = (key, f) => { if (!models.has(key)) models.set(key, f()); return models.get(key); };
/** By the good that is made: timber, firewood, pottery, cheese, bread, crystal, smokedfish; silo1 to silo5 by level, store1 to store5 for those inside a town; with '+' half built, 'site1' and 'site2' = just begun on one or two tiles → { solid, cloth, lights, gems, spin, spinGeo, smoke, folk: people who move, see townsfolk.js } */
export const refineryModel = (kind) => made(kind, () => {
  if (isCivic(kind)) return civicModel(kind); if (kind.startsWith('plot')) return civicSite(kind.slice(4).split('x').map(Number)); // buildings for the people
  if (kind.startsWith('site')) { // timber, bricks and a first frame
    const K = kit(4), cloth = [], w = kind === 'site2' ? 1.1 : 0.42;
    for (const x of [-w, 0.1, w]) for (const z of [-0.45, 0.1]) K.box(0.055, 0.44, 0.055, '#a17a4a', x, 0.22, z); for (const z of [-0.45, 0.1]) K.box(w * 2 + 0.1, 0.05, 0.05, '#b58a55', 0, 0.44, z); K.box(w * 2, 0.16, 0.05, '#8a6038', 0, 0.08, -0.45);
    for (let r = 0; r < 4; r++) for (let i = 0; i < 3; i++) K.box(0.5, 0.035, 0.09, '#c99a55', w - 0.2, 0.03 + r * 0.045, 0.42 + (i - 1) * 0.105, { jitter: 0.22 });
    K.add(brickStackGeometry(), null, -w + 0.12, 0, 0.42, { s: 0.3 }); K.live(7, 0, 0, 0.4, { ry: 0.7, own: true }); flag(K, cloth, -w - 0.1, 0.2); return { solid: merge(K.solid), cloth: seam(cloth), smoke: [], folk: K.folk };
  }
  if (kind.endsWith('+')) {
    const M = refineryModel(kind.slice(0, -1)), K = kit(5), cloth = [], w = REFINERY_TILES[kind.slice(0, -1)] === 2 ? 1.25 : 0.6, solid = cutLevel(M.solid, 0.3); scaffold(K, -w, w, -0.56, 0.12, 0.66);
    K.live(7, -w + 0.3, 0.36, 0.17, { ry: 3, own: true }); flag(K, cloth, ...BUILT_FLAG); return { solid: merge([solid, ...K.solid]), cloth: seam(cloth), smoke: [], folk: K.folk };
  }
  const K = kit(kind.length * 13 + 3), cloth = [], info = kind.startsWith('store') ? silo(K, +kind[5] || 1, true) : kind.startsWith('silo') ? silo(K, +kind[4] || 1) : BUILD[kind](K);
  if (info.person) { const [x, y, z, ry] = info.person; K.live(WORK[kind] ?? 0, x, y, z, { ry, own: true }); } if (info.flag) flag(K, cloth, ...info.flag, 0.85);
  return { ...info, folk: K.folk, solid: merge(K.solid), cloth: cloth.length ? seam(cloth) : null, lights: K.lights.length ? seam(K.lights) : null, gems: merge(K.gems), spinGeo: info.spin ? merge(info.spin.kit.solid) : null };
});

/** Pieces of fence and wall: `piece` spans a quarter of a tile along X; a gate spans two. Heights in model units as well. */
export const PIECES = 4;
export const edgeModel = (kind) => made(kind, () => {
  const K = kit(kind.length * 7), roof = [], L = SIDE / PIECES;
  const cone = (r, h, x, y, z, seg) => K.add(new THREE.ConeGeometry(r, h, seg, 2), '#ffffff', x, y + h / 2, z, { to: roof, jitter: 0.3 });
  if (kind === 'fence') for (let i = 0; i < 6; i++) { const h = 0.24 + K.rand() * 0.05, x = ((i + 0.5) / 6 - 0.5) * L; K.add(new THREE.CylinderGeometry(0.03, 0.033, h, 5, 1, true), '#8a6540', x, h / 2, 0); K.add(new THREE.ConeGeometry(0.031, 0.06, 5, 1, true), '#c9a06a', x, h + 0.03, 0); }
  if (kind === 'fenceGate') { for (const s of [-1, 1]) K.box(0.07, 0.46, 0.07, '#6a4a2e', s * L * 0.94, 0.23, 0); K.box(L * 2.1, 0.06, 0.08, '#5a4129', 0, 0.47, 0); }
  if (kind === 'wall') { K.add(new THREE.BoxGeometry(L * 1.02, 0.36, 0.11, 3, 4, 1), '#b8b0a0', 0, 0.18, 0, { jitter: 0.22 }); for (const s of [-1, 1]) K.box(L * 0.26, 0.08, 0.11, '#a8a090', s * L * 0.25, 0.4, 0); }
  if (kind === 'wallGate') { for (const s of [-1, 1]) { K.add(new THREE.CylinderGeometry(0.12, 0.135, 0.58, 9, 5), '#aaa292', s * L * 0.98, 0.29, 0, { jitter: 0.22 }); cone(0.17, 0.26, s * L * 0.98, 0.58, 0, 9); } K.box(L * 1.7, 0.14, 0.12, '#b8b0a0', 0, 0.45, 0); }
  if (kind === 'tower') { K.add(new THREE.CylinderGeometry(0.14, 0.16, 0.6, 10, 6), '#aaa292', 0, 0.3, 0, { jitter: 0.22 }); K.cyl(0.165, 0.145, 0.08, '#b8b0a0', 0, 0.63, 0, { seg: 10 }); cone(0.19, 0.34, 0, 0.67, 0, 10); }
  if (kind === 'post') { K.box(0.075, 0.38, 0.075, '#6a4a2e', 0, 0.19, 0); K.add(new THREE.ConeGeometry(0.06, 0.07, 4, 1), '#c9a06a', 0, 0.415, 0); }
  if (kind === 'pad') { const g = new THREE.CylinderGeometry(0.71, 0.76, 1, 4, 1).rotateY(Math.PI / 4).translate(0, -0.5, 0); return { ground: g }; } // a tile of trodden ground, 1 x 1 at the top
  return { solid: merge(K.solid), roof: merge(roof) };
});
