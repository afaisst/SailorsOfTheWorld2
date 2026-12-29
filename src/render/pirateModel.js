// The pirate ship, about 1 long like the players' ships: tarred hull with a red stripe, black patched sails with a white skull on both sides, guns and a black flag.
import * as THREE from 'three';
import { kit, merge } from './houseModels.js';
import { shipModel } from './shipModel.js';

const BONE = '#f4f1e6', BLACK = '#17161a';
let model = null;
export function pirateModel() {
  if (model) return model;
  const K = kit(41), S = shipModel(), list = [];
  // hull and decks of the players' ship without its mast, sail and ropes, dark
  const g = (S.solid.index ? S.solid.toNonIndexed() : S.solid).clone(), P = g.attributes.position, C = g.attributes.color, pos = [], nor = [], col = [], N = g.attributes.normal;
  for (let i = 0; i < P.count; i += 3) { const y = Math.max(P.getY(i), P.getY(i + 1), P.getY(i + 2)); if (y > 0.29) continue; for (let e = i; e < i + 3; e++) { pos.push(P.getX(e), P.getY(e), P.getZ(e)); nor.push(N.getX(e), N.getY(e), N.getZ(e)); col.push(C.getX(e) * 0.3, C.getY(e) * 0.27, C.getZ(e) * 0.3); } }
  const hull = new THREE.BufferGeometry(); for (const [k, v] of [['position', pos], ['normal', nor], ['color', col]]) hull.setAttribute(k, new THREE.Float32BufferAttribute(v, 3)); list.push(hull);
  const stripe = (S.cloth.index ? S.cloth.toNonIndexed() : S.cloth), Q = stripe.attributes.position, sp = []; for (let i = 0; i < Q.count; i += 3) if (Math.max(Q.getY(i), Q.getY(i + 1), Q.getY(i + 2)) < 0.27) for (let e = i; e < i + 3; e++) sp.push(Q.getX(e), Q.getY(e), Q.getZ(e));
  const red = new THREE.BufferGeometry(); red.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); red.computeVertexNormals(); K.add(red, '#7a1713', 0, 0, 0, { jitter: 0.1 });
  const bulge = (u, v, d) => (1 - u * u) * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, v * 1.1))) * d;
  /** A square sail with the skull on it; w, h: size, (y, z): middle of its upper edge. */
  const sail = (w, h, y, z, skull) => {
    const depth = 0.09, bend = (geo, lift) => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, bulge(p.getX(i) / (w / 2), 0.5 - p.getY(i) / h, depth) + lift); geo.computeVertexNormals(); return geo; };
    const cloth = new THREE.PlaneGeometry(w, h, 10, 8); { const p = cloth.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < -h / 2 + 0.001) p.setY(i, p.getY(i) + 0.022 * Math.abs(Math.sin(i * 2.4))); } // a ragged lower edge
    K.add(bend(cloth, 0), BLACK, 0, y - h / 2, z, { jitter: 0.25 });
    if (skull) for (const side of [1, -1]) {
      const put = (geo, x, py, color, over, turn = 0) => { geo.rotateZ(turn); geo.translate(x, py, 0); K.add(bend(geo, side * (0.007 + over)), color, 0, y - h / 2, z, { jitter: 0.03 }); }, disc = (r) => new THREE.RingGeometry(0.0001, r, 20, 5);
      const s = h / 0.46; for (const t of [0.5, -0.5]) { put(new THREE.PlaneGeometry(0.36 * s, 0.03 * s, 14, 1), 0, -0.075 * s, BONE, 0, t); for (const e of [-1, 1]) for (const o of [-0.016, 0.016]) put(disc(0.021 * s), e * 0.18 * s * Math.cos(t) - Math.sin(t) * o * s, -0.075 * s + e * 0.18 * s * Math.sin(t) + Math.cos(t) * o * s, BONE, 0); }
      const head = disc(0.094 * s); head.scale(1.06, 0.96, 1); put(head, 0, 0.055 * s, BONE, 0.004); put(new THREE.PlaneGeometry(0.105 * s, 0.07 * s, 6, 4), 0, -0.045 * s, BONE, 0.004);
      for (const e of [-1, 1]) { const eye = disc(0.029 * s); eye.scale(1, 1.1, 1); put(eye, e * 0.041 * s, 0.042 * s, BLACK, 0.008); } put(new THREE.CircleGeometry(0.014 * s, 3, Math.PI / 2), 0, 0.0, BLACK, 0.008);
      for (const x of [-0.026, 0, 0.026]) put(new THREE.PlaneGeometry(0.006 * s, 0.04 * s, 1, 3), x * s, -0.058 * s, BLACK, 0.008);
    }
  };
  const WOOD = '#2a1d15', mast = (z, tall) => { K.cyl(0.01, 0.016, tall, WOOD, 0, 0.04 + tall / 2, z, { seg: 7 }); };
  mast(0.03, 0.98); K.box(0.66, 0.015, 0.015, WOOD, 0, 0.86, 0.045); sail(0.62, 0.52, 0.85, 0.055, true);
  mast(-0.3, 0.72); K.box(0.4, 0.012, 0.012, WOOD, 0, 0.68, -0.29); sail(0.37, 0.3, 0.67, -0.28, false);
  K.add(new THREE.PlaneGeometry(0.16, 0.1, 3, 2), BLACK, 0, 0.98, -0.055, { ry: Math.PI / 2, jitter: 0.1 }); for (const e of [-1, 1]) K.add(new THREE.CircleGeometry(0.026, 12), BONE, e * 0.004, 0.985, -0.055, { ry: e * Math.PI / 2, jitter: 0 });
  K.cyl(0.008, 0.012, 0.24, WOOD, 0, 0.17, 0.56, { rx: Math.PI / 2 - 0.4, seg: 6 });
  for (const e of [-1, 1]) for (const z of [-0.12, 0.02, 0.16]) K.cyl(0.012, 0.015, 0.08, '#3d4046', e * 0.17, 0.115, z, { rz: Math.PI / 2, seg: 8 }); // guns
  const top = new THREE.Vector3(0, 0.95, 0.03); for (const [x, y, z] of [[-0.16, 0.09, -0.08], [0.16, 0.09, -0.08], [-0.15, 0.09, 0.1], [0.15, 0.09, 0.1], [0, 0.2, 0.64], [0, 0.72, -0.3]]) { const e = new THREE.Vector3(x, y, z), r = new THREE.CylinderGeometry(0.0025, 0.0025, e.distanceTo(top), 3); r.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), e.clone().sub(top).normalize())); r.translate(...e.clone().add(top).divideScalar(2).toArray()); K.add(r, '#14100c'); }
  K.box(0.07, 0.045, 0.05, '#6b4524', -0.05, 0.065, 0.17); K.box(0.072, 0.012, 0.052, '#c9973a', -0.05, 0.092, 0.17); // a chest
  return (model = merge([...list, ...K.solid]));
}
