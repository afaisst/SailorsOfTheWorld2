// The Christmas trees that stand in the parks at the end of winter: green tiers with balls, small lights and a star. The lights are drawn with the material of the windows, so lamps.js lets them glow in the dark.
import * as THREE from 'three';
import { kit, merge } from './houseModels.js';

const TIERS = [[0.3, 0.34, 0.14], [0.235, 0.3, 0.32], [0.17, 0.26, 0.49], [0.105, 0.2, 0.65]]; // radius, height, where it begins
export const TREE_SPOTS = { park: [0, 0.055, 0.98, 1.15], bigPark: [0, 0.055, 1.42, 1.6] }; // where it stands in a park: x, y, z, and how large it is
let made = null;
/** { solid, lights } of one tree, about 0.9 high in units of a building. */
export function christmasTree() {
  if (made) return made; const K = kit(25), balls = ['#d8362c', '#f2c230', '#3f7fd0', '#d8362c', '#f4f0e6'];
  K.cyl(0.1, 0.085, 0.09, '#a8443a', 0, 0.045, 0, { seg: 8 }); K.cyl(0.03, 0.035, 0.12, '#5f452e', 0, 0.12, 0, { seg: 6 });
  TIERS.forEach(([r, h, y], t) => {
    const cone = new THREE.ConeGeometry(r, h, 11), at = cone.attributes.position, nor = cone.attributes.normal; for (let i = 0; i < at.count; i++) if (at.getY(i) < 0 && nor.getY(i) > 0) nor.setXYZ(i, nor.getX(i), 0.15, nor.getZ(i)); // steep at the rim: snow only dusts the upper part of each tier
    K.add(cone, '#2f7a42', 0, y + h / 2, 0, { ry: t * 0.4, jitter: 0.22 }); const n = 9 - t * 2;
    for (let i = 0; i < n; i++) { // on the slope, balls and lights by turns
      const a = i / n * 6.283 + t * 0.7, up = 0.12, d = r * (1 - up) + 0.008; K.add(new THREE.SphereGeometry(0.027, 7, 5), balls[(i * 2 + t) % balls.length], Math.sin(a) * d, y + h * up, Math.cos(a) * d, { jitter: 0.08 });
      const b = a + Math.PI / n, lift = 0.36, e = r * (1 - lift) + 0.008; K.add(new THREE.IcosahedronGeometry(0.019, 0), null, Math.sin(b) * e, y + h * lift, Math.cos(b) * e, { to: K.lights });
    }
  });
  for (const rz of [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) K.add(new THREE.BoxGeometry(0.14, 0.026, 0.026), null, 0, 0.9, 0, { rz, to: K.lights });
  for (const g of K.lights) g.deleteAttribute('color'); const solid = merge(K.solid); solid.userData.bare = true; // no thick snow on it, see icicles.js
  return (made = { solid, lights: merge(K.lights) });
}
