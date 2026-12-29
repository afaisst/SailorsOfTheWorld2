// The sailing ship of version 1, about 1 long: bow at +Z, waterline at y = 0. Goods on deck are separate parts.
import * as THREE from 'three';
import { kit, merge } from './houseModels.js';

const W = 0.36, D = 0.17, UP = 0.09; // beam, depth of the hull, height of the hull's middle above the water
const taper = (s) => (s > 0 ? 1 - s ** 1.7 : 1 - (-s) ** 3.5), beam = (s) => W / 2 * Math.max(taper(s), 0) ** 0.55;
const sheer = (s) => D * (s < 0 ? 0.44 : 0.38) * s * s, section = (s, t) => sheer(s) - D * (0.7 + 0.3 * Math.max(taper(s), 0)) * (1 - Math.abs(t) ** 2.4) + UP;

let model = null;
export function shipModel() {
  if (model) return model;
  const K = kit(11), cloth = [], WOOD = '#4a3220', DECK = '#a8814f';
  const strip = (rows, quads, color, to, opt = {}) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(), 3)); g.setIndex(quads); const f = g.toNonIndexed(); f.computeVertexNormals(); K.add(f, color, 0, 0, 0, { to, ...opt }); };
  // hull: planks run from bow to stern, the top one is painted in the player's colour
  const NX = 18, T = [-1, -0.86, -0.7, -0.5, -0.25, 0.25, 0.5, 0.7, 0.86, 1];
  for (let j = 0; j < T.length - 1; j++) {
    const rows = [], q = [], top = j === 0 || j === T.length - 2;
    for (let i = 0; i <= NX; i++) { const s = i / NX * 2 - 1; for (const t of [T[j], T[j + 1]]) rows.push([beam(s) * t * (top ? 1.03 : 1), section(s, t), s / 2]); if (i) q.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i, 2 * i - 1, 2 * i + 1); }
    strip(rows, q, top ? '#ffffff' : ['#6b4a2d', '#5c3f26', '#74512f'][j % 3], top ? cloth : K.solid, { jitter: top ? 0.05 : 0.12 });
  }
  { const rows = [], q = [], y = -D * 0.28 + UP; for (let i = 0; i <= 14; i++) { const s = -0.94 + i / 14 * 1.84, z = beam(s) * 0.9; rows.push([-z, y, s / 2], [z, y, s / 2]); if (i) q.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i, 2 * i - 1, 2 * i + 1); } strip(rows, q, DECK, K.solid); }
  for (const [a, b, h, s] of [[-0.47, -0.22, 0.07, -0.7], [0.25, 0.42, 0.05, 0.65]]) { // raised decks with railings
    const w = beam(s) * 1.75, y = sheer(s) + UP, mid = (a + b) / 2, l = b - a;
    K.box(w, h, l, WOOD, 0, y + h / 2 - 0.01, mid); K.box(w * 1.04, 0.01, l * 1.02, DECK, 0, y + h, mid);
    for (const e of [-1, 1]) { K.box(0.012, 0.009, l, WOOD, e * w / 2, y + h + 0.036, mid); for (let k = 0; k <= 3; k++) K.box(0.01, 0.036, 0.01, WOOD, e * w / 2, y + h + 0.018, a + l * k / 3); }
    for (const z of [a, b]) K.box(w, 0.009, 0.012, WOOD, 0, y + h + 0.036, z);
  }
  const deck = -D * 0.28 + UP, H = 0.92, yard = deck + H * 0.84, SW = W * 1.6, SH = 0.46;
  K.cyl(0.011, 0.015, H, WOOD, 0, deck + H / 2, 0.03, { seg: 7 }); K.cyl(0.022, 0.018, 0.035, WOOD, 0, deck + H - 0.05, 0.03, { seg: 8 }); K.box(SW * 1.08, 0.014, 0.014, WOOD, 0, yard, 0.045);
  const sail = new THREE.PlaneGeometry(SW, SH, 8, 6), p = sail.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = p.getX(i) / (SW / 2), v = 0.5 - p.getY(i) / SH; p.setZ(i, (1 - u * u) * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, v * 1.1))) * 0.1); p.setY(i, p.getY(i) + Math.abs(u) * v * 0.02); }
  sail.computeVertexNormals(); K.add(sail, '#ffffff', 0, yard - SH / 2 - 0.006, 0.055, { to: cloth, jitter: 0.04 });
  K.add(new THREE.ConeGeometry(0.025, 0.2, 4), '#ffffff', 0, deck + H, -0.07, { rx: -Math.PI / 2, to: cloth, jitter: 0 });
  K.cyl(0.007, 0.011, 0.22, WOOD, 0, sheer(1) + UP + 0.02, 0.56, { rx: Math.PI / 2 - 0.35, seg: 6 }); K.box(0.014, 0.17, 0.06, WOOD, 0, sheer(-1) + UP - 0.1, -0.51);
  const top = new THREE.Vector3(0, deck + H - 0.05, 0.03); // ropes
  for (const [x, y, z] of [[-0.17, UP, -0.08], [0.17, UP, -0.08], [-0.17, UP, 0.05], [0.17, UP, 0.05], [0, sheer(1) + UP + 0.05, 0.64], [0, sheer(-0.9) + UP + 0.1, -0.45]]) {
    const e = new THREE.Vector3(x, y, z), g = new THREE.CylinderGeometry(0.0025, 0.0025, e.distanceTo(top), 3); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), e.clone().sub(top).normalize())); g.translate(...e.clone().add(top).divideScalar(2).toArray()); K.add(g, '#2a2018');
  }
  const cargo = {}, load = (key, f) => { const C = kit(key.length); f(C); cargo[key] = merge(C.solid); }, y = deck;
  load('wood', (C) => { for (const [x, h] of [[-0.03, 0], [0.03, 0], [0, 1]]) { C.cyl(0.028, 0.028, 0.2, '#8a5f38', x - 0.07, y + 0.028 + h * 0.048, 0.13, { rx: Math.PI / 2, seg: 8 }); C.cyl(0.029, 0.029, 0.006, '#e0bd84', x - 0.07, y + 0.028 + h * 0.048, 0.23, { rx: Math.PI / 2, seg: 8 }); } });
  load('brick', (C) => { for (const [x, z] of [[0.05, 0.12], [0.1, 0.16], [0.06, 0.2]]) { C.cyl(0.03, 0.02, 0.05, '#c8673c', x, y + 0.025, z, { seg: 9 }); C.cyl(0.018, 0.03, 0.02, '#b9552f', x, y + 0.06, z, { seg: 9 }); } });
  load('wool', (C) => { for (const [x, z, h] of [[-0.09, -0.06, 0], [-0.03, -0.08, 0], [-0.06, -0.07, 1]]) C.cyl(0.036, 0.036, 0.032, '#f0bd3f', x, y + 0.016 + h * 0.033, z, { seg: 12 }); });
  load('grain', (C) => { for (const [x, z] of [[0.06, -0.05], [0.11, -0.08], [0.07, -0.12]]) { C.cyl(0.026, 0.032, 0.05, '#e9dfc6', x, y + 0.025, z, { seg: 8 }); C.cyl(0.012, 0.024, 0.016, '#cdbd92', x, y + 0.057, z, { seg: 8 }); } });
  load('ore', (C) => { C.box(0.09, 0.04, 0.07, '#6a4a2e', -0.05, y + 0.02, -0.16); for (const [x, r] of [[-0.075, 0.3], [-0.05, -0.1], [-0.025, -0.35]]) C.cyl(0.003, 0.018, 0.07, '#8fe6f5', x, y + 0.065, -0.16, { rz: r, seg: 5 }); });
  return (model = { solid: merge(K.solid), cloth: merge(cloth), cargo });
}
