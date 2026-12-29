// The little caves at the foot of the mountains where the rivers come out: an arch of rock grown into the slope, as wide as the river and dark inside. The stones beside it are in banks.js. (Only decoration.)
import * as THREE from 'three';
import { mulberry32, createNoise2D } from '../core/noise.js';
import { rockMaterial } from './rocks.js';
import { snowy } from './season.js';
import { misty } from './air.js';
import { cavesOf } from './course.js';

const AROUND = 26, KINDS = 3;
// from the back of the tunnel to the front and over the outside back into the slope: [how far forward, half width, height, how rough, how light]
const ROWS = [[-0.5, 0.92, 1.05, 0.05, 0.0], [-0.3, 0.96, 1.12, 0.07, 0.05], [-0.05, 1, 1.18, 0.08, 0.25], [0.12, 1.08, 1.3, 0.1, 1.05], [0.06, 1.24, 1.5, 0.16, 1.35], [-0.3, 1.45, 1.7, 0.2, 1.35], [-1.0, 1.65, 1.75, 0.24, 1.35], [-2.0, 1.7, 1.5, 0.26, 1.35], [-3.1, 1.5, 0.9, 0.24, 1.35], [-4.2, 1.1, 0.0, 0.2, 1.35]];

/** Half the opening is 1 wide; the water flows towards +z. */
function arch(seed) {
  const n2 = createNoise2D(mulberry32(seed * 419 + 3)), pos = [], rough = [], color = [], index = [];
  ROWS.forEach(([z, w, h, r, light], j) => { for (let k = 0; k <= AROUND; k++) {
    const a = (k / AROUND * 1.3 - 0.15) * Math.PI, c = Math.cos(a), s = Math.sin(a), d = 1 + r * (n2(c * 1.7 + j * 0.31, s * 1.7 + 4) * 0.9 + n2(c * 4.6 - j * 0.6, s * 4.6) * 0.5);
    pos.push(c * w * d, s < 0 ? s * 4 : s ** 0.85 * h * d, z + r * n2(c * 2.3 + 8, s * 2.3 + j) * 0.8); rough.push(j < 3 ? 0.5 : 0.8 + 0.2 * Math.min(1, d), 0); color.push(light, light, light);
    if (j && k) { const q = j * (AROUND + 1) + k, p = q - AROUND - 1; index.push(p - 1, q - 1, p, p, q - 1, q); }
  } });
  const back = pos.length / 3; pos.push(0, 0.3, ROWS[0][0] - 0.05); rough.push(0, 0); color.push(0, 0, 0); for (let k = 1; k <= AROUND; k++) index.push(back, k - 1, k); // the tunnel ends in the dark
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('rough', new THREE.Float32BufferAttribute(rough, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3)); g.setIndex(index); g.computeVertexNormals(); return g;
}
/** A boulder, about 1 in radius. */
export function boulder(seed, detail = 1) {
  const n2 = createNoise2D(mulberry32(seed + 70)), g = new THREE.IcosahedronGeometry(1, detail).deleteAttribute('uv'), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i), r = 1 + n2(a * 1.4 + 3, c * 1.4 + b) * 0.3; p.setXYZ(i, a * r * 1.15, b * r * 0.8, c * r); }
  g.setAttribute('rough', new THREE.Float32BufferAttribute(new Float32Array(p.count * 2).map((_, i) => (i % 2 ? 0 : 1)), 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(p.count * 3).fill(1), 3)); g.computeVertexNormals(); return g;
}
/** The rock of the caves and of the stones along the rivers. Needs the attributes rough and color. */
export function caveRock() { const mat = rockMaterial(), key = mat.customProgramCacheKey; mat.vertexColors = true; mat.side = THREE.DoubleSide; mat.customProgramCacheKey = () => `${key()}|cave`; return misty(snowy(mat, 0.95, true)); }
export function createCaves(map, R) {
  const group = new THREE.Group(), caves = cavesOf(map, R), sets = [], o = new THREE.Object3D(); if (!caves.length) return { group, hide() {}, dispose() {} };
  const mat = caveRock(), lists = [...Array(KINDS)].map(() => []);
  for (const { no, x, z, y, dx, dz, size } of caves) { o.position.set(x, y - 0.002, z); o.rotation.set(0, Math.atan2(dx, dz), 0); o.scale.setScalar(size); o.updateMatrix(); lists[(map.seed + no) % KINDS].push({ x, z, m: o.matrix.clone() }); }
  const fill = ({ mesh, list }, hidden) => { let n = 0; for (const p of list) if (!hidden?.(p.x, p.z)) mesh.setMatrixAt(n++, p.m); mesh.count = n; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = true; };
  const add = (g, list) => { if (!list.length) return g.dispose(); const mesh = new THREE.InstancedMesh(g, mat, list.length); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); const s = { mesh, list }; sets.push(s); fill(s); mesh.computeBoundingSphere(); };
  lists.forEach((list, k) => add(arch(map.seed + k), list));
  return { group, /** Leave out what lies where nobody has been: hidden(x, z). */ hide(hidden) { for (const s of sets) fill(s, hidden); }, dispose() { for (const { mesh } of sets) { mesh.geometry.dispose(); mesh.dispose(); } mat.dispose(); } };
}
