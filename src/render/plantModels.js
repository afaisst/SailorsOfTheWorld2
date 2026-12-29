// Trees, bushes and rocks, each in a detailed and a simple version (for far away).
// Height 1, foot at y = 0, colours in the vertices.
import * as THREE from 'three';
import { mulberry32, createNoise2D, clamp } from '../core/noise.js';
import { conifer, broadleaf, bush, finish, join, C, tmp } from './treeModels.js';

function rock(seed, far) {
  const noise = createNoise2D(mulberry32(seed * 13)), dark = C('#5f5a52'), light = C('#a39b8c');
  return finish(new THREE.IcosahedronGeometry(1, far ? 0 : 1), (v) => { v.multiplyScalar(1 + noise(v.x * 1.7, v.z * 1.7 + v.y) * 0.6); v.y = v.y * 0.6 + 0.3; }, (v, n) => tmp.lerpColors(dark, light, clamp(n.y * 0.6 + 0.45, 0, 1)).clone());
}

/** A block of granite that has fallen from the mountain: split along flat faces, edges worn. */
function boulder(seed, far) {
  const rand = mulberry32(seed * 131 + 7), noise = createNoise2D(rand), dark = C('#4f4a44'), light = C('#a8a093'), cuts = Array.from({ length: 9 }, () => { const a = rand() * 6.283, y = rand() * 1.7 - 0.7, q = Math.sqrt(Math.max(0, 1 - y * y)); return [Math.cos(a) * q, y, Math.sin(a) * q, 0.55 + rand() * 0.3]; });
  return finish(new THREE.IcosahedronGeometry(1, far ? 1 : 3), (v) => { for (const [x, y, z, d] of cuts) { const over = v.x * x + v.y * y + v.z * z - d; if (over > 0) { v.x -= x * over; v.y -= y * over; v.z -= z * over; } } v.multiplyScalar(1 + noise(v.x * 4, v.z * 4 + v.y * 3) * 0.05); v.x *= 1.2; v.y = v.y * 0.85 + 0.4; }, (v, n) => tmp.lerpColors(dark, light, clamp(n.y * 0.45 + 0.5 + noise(v.x * 6 + 3, v.z * 6 + v.y * 5) * 0.3, 0, 1)).clone());
}

/** A few blossoms on stalks: fertile pasture. */
function flower(seed, far) {
  const rand = mulberry32(seed * 57), petal = C(['#fdf3d8', '#f06a6a', '#f7c948'][seed % 3]), parts = [];
  for (let i = 0; i < (far ? 3 : 7); i++) {
    const x = (rand() - 0.5) * 2.4, z = (rand() - 0.5) * 2.4, h = 0.6 + rand() * 0.4;
    parts.push(finish(new THREE.OctahedronGeometry(far ? 0.34 : 0.24, 0).scale(1, 0.6, 1).translate(x, h, z), null, () => petal));
    if (!far) parts.push(finish(new THREE.ConeGeometry(0.05, h, 3, 1, true).translate(x, h / 2, z), null, () => C('#4d7a2a')));
  }
  return join(parts);
}
const MODELS = { conifer, broadleaf, bush, rock, boulder, flower };
const cache = {};
/** -> { near, far } geometries, shared by the whole map */
export const plantModel = (kind, seed) => (cache[kind + seed] ??= { near: MODELS[kind](seed, false), far: MODELS[kind](seed, true) });
