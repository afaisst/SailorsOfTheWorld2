// Small props of version 1 used by the workplaces: rock, log pile, mine entrance, kiln, bricks.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32, createNoise2D, clamp } from '../core/noise.js';

const cache = new Map();
const cached = (key, fn) => {
  if (!cache.has(key)) cache.set(key, fn());
  return cache.get(key);
};

const C = (hex) => new THREE.Color(hex);
const tmpColor = new THREE.Color();

// Strip uv/normal and weld so displacement + smooth normals work cleanly.
function prep(geo) {
  geo.deleteAttribute('uv');
  geo.deleteAttribute('normal');
  return mergeVertices(geo);
}

function paint(geo, fn) {
  const p = geo.attributes.position;
  const n = geo.attributes.normal;
  const arr = new Float32Array(p.count * 3);
  const v = new THREE.Vector3();
  const nn = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    if (n) nn.fromBufferAttribute(n, i);
    const c = fn(v, nn, i);
    arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

function displace(geo, fn) {
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    fn(v);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}
export function rockGeometry(seed, { moss = true, detail = 2 } = {}) {
  return cached(`rock-${seed}-${moss}-${detail}`, () => {
    const rand = mulberry32(seed * 13 + 5);
    const noise = createNoise2D(rand);
    const g = prep(new THREE.DodecahedronGeometry(1, detail));
    displace(g, (v) => {
      v.multiplyScalar(1 + noise(v.x * 1.7, v.z * 1.7 + v.y) * 0.35 + noise(v.x * 5, v.y * 5) * 0.08);
      v.y = v.y * 0.6;
    });
    g.translate(0, 0.25, 0);
    const stone = C('#77736c');
    const stoneDark = C('#4a4741');
    const mossC = C('#4b6a2a');
    paint(g, (v, nrm) => {
      tmpColor.lerpColors(stoneDark, stone, clamp(0.5 + noise(v.x * 4, v.z * 4 + v.y * 3) * 0.8, 0, 1));
      if (moss) tmpColor.lerp(mossC, clamp((nrm.y - 0.55) * 3 + noise(v.x * 6, v.z * 6) * 0.6, 0, 0.85));
      return tmpColor;
    });
    g.computeBoundingSphere();
    return g;
  });
}

// ---------------------------------------------------------------------------
// Logs (horizontal, lying along X) and stumps — the "wood" resource cue.
// ---------------------------------------------------------------------------
function barkedCylinder(rTop, rBot, h, segs = 10) {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, segs, 1);
  g.deleteAttribute('uv');
  const barkC = C('#4a3220');
  const endC = C('#c9a06a');
  const ringC = C('#8f6a40');
  paint(g, (v, nrm) => {
    if (Math.abs(nrm.y) > 0.9) {
      const d = Math.hypot(v.x, v.z) / Math.max(rTop, rBot);
      return tmpColor.lerpColors(endC, ringC, (Math.sin(d * 18) * 0.5 + 0.5) * 0.6 + (d > 0.85 ? 0.4 : 0));
    }
    return tmpColor.copy(barkC).multiplyScalar(0.8 + Math.random() * 0.3);
  });
  return g;
}

export function logPileGeometry() {
  return cached('logpile', () => {
    const parts = [];
    const r = 0.05, L = 0.42;
    const layout = [[-0.1, 0], [0, 0], [0.1, 0], [-0.05, 1], [0.05, 1], [0, 2]];
    for (const [z, row] of layout) {
      const g = barkedCylinder(r, r, L * (0.9 + Math.random() * 0.2));
      g.rotateZ(Math.PI / 2);
      g.translate((Math.random() - 0.5) * 0.04, r + row * r * 1.75, z);
      parts.push(g);
    }
    return mergeGeometries(parts);
  });
}

// ===========================================================================
// Hard-edged helpers (buildings, fences): non-indexed with flat normals.
// ===========================================================================
function flat(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (g.attributes.uv) g.deleteAttribute('uv');
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------------------
// Grass tuft: a handful of curved, tapered blades (height 1, unit scale).
// HILLS / MOUNTAIN props
// ===========================================================================
// Mine adit: timber frame + dark tunnel. Unit width ~1, faces +Z, base y=0.
export function mineEntranceGeometry() {
  return cached('mine', () => {
    const parts = [];
    const timber = C('#5b4128');
    const hole = flat(new THREE.BoxGeometry(0.8, 0.85, 0.7));
    hole.translate(0, 0.42, -0.3);
    paint(hole, () => C('#0b0907'));
    parts.push(hole);
    for (const s of [-1, 1]) {
      const post = flat(new THREE.BoxGeometry(0.13, 1.0, 0.13));
      post.translate(s * 0.47, 0.5, 0.06);
      paint(post, () => tmpColor.copy(timber).multiplyScalar(0.85 + Math.random() * 0.3));
      parts.push(post);
    }
    const lintel = flat(new THREE.BoxGeometry(1.2, 0.15, 0.16));
    lintel.translate(0, 1.04, 0.06);
    paint(lintel, () => timber);
    parts.push(lintel);
    // rails sticking out of the tunnel
    for (const s of [-1, 1]) {
      const rail = flat(new THREE.BoxGeometry(0.04, 0.03, 1.4));
      rail.translate(s * 0.18, 0.02, 0.3);
      paint(rail, () => C('#3d3a36'));
      parts.push(rail);
    }
    return mergeGeometries(parts);
  });
}

// Bottle kiln for firing bricks (unit radius ~0.5, height ~1.3).
export function kilnGeometry() {
  return cached('kiln', () => {
    const noise = createNoise2D(mulberry32(77));
    const body = prep(new THREE.LatheGeometry(
      [[0.5, 0], [0.52, 0.2], [0.48, 0.5], [0.34, 0.8], [0.16, 1.0], [0.12, 1.25], [0.13, 1.3], [0.0, 1.3]].map(([x, y]) => new THREE.Vector2(x, y)), 16));
    body.computeVertexNormals();
    paint(body, (v) => {
      const soot = clamp((v.y - 0.85) * 2.5, 0, 0.8);
      tmpColor.lerpColors(C('#7e3f2a'), C('#a5573a'), clamp(0.5 + noise(v.x * 20 + v.z * 13, v.y * 25) * 0.8, 0, 1));
      return tmpColor.lerp(C('#1e1a18'), soot);
    });
    const door = flat(new THREE.BoxGeometry(0.22, 0.3, 0.1));
    door.translate(0, 0.15, 0.49);
    paint(door, () => C('#120e0b'));
    return mergeGeometries([body.toNonIndexed(), door]);
  });
}

// Stack of drying bricks (unit box ~1 x 0.6 x 0.5).
export function brickStackGeometry() {
  return cached('bricks', () => {
    const g = flat(new THREE.BoxGeometry(1, 0.6, 0.5, 6, 6, 3));
    g.translate(0, 0.3, 0);
    paint(g, (v) => {
      const row = Math.floor(v.y * 10);
      const mortar = (v.y * 10) % 1 < 0.15;
      return tmpColor.copy(C(row % 2 ? '#a24c32' : '#8f4029')).multiplyScalar(mortar ? 0.7 : 0.9 + Math.random() * 0.2);
    });
    return g;
  });
}
