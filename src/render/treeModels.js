// Trees and bushes out of twigs: a small solid core, and flat cards around it with a picture of a fir branch or a bunch of leaves. Close up that looks like real foliage and takes
// only a few hundred triangles; from afar two cones or one blob do. Height 1, foot at y = 0, colours in the vertices. The picture itself is grey.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32, createNoise2D, clamp } from '../core/noise.js';

export const C = (h) => new THREE.Color(h), tmp = new THREE.Color();
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export function finish(g, move, colour) {
  g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g);
  const p = g.attributes.position, v = new THREE.Vector3(), n = new THREE.Vector3(), col = new Float32Array(p.count * 3);
  if (move) for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); move(v); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); n.fromBufferAttribute(g.attributes.normal, i); const c = colour(v, n); col.set([c.r, c.g, c.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
export const join = (parts) => { const g = mergeGeometries(parts); g.computeBoundingBox(); const s = 1 / g.boundingBox.max.y; g.scale(s, s, s); return g; };

let sheet = null;
/** Left half: a fir branch, stem at the bottom. Right half: a bunch of leaves, and below it a patch full of leaves for the cores. The strip at the top is plain white, for trunks. */
export function leafSheet() {
  if (sheet) return sheet; const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true }), rand = mulberry32(5);
  const grey = (v) => `rgb(${v * 255 | 0},${v * 255 | 0},${v * 235 | 0})`; x.lineCap = 'round';
  const line = (a, b, d, e, w, v) => { x.strokeStyle = grey(v); x.lineWidth = w; x.beginPath(); x.moveTo(a, b); x.lineTo(d, e); x.stroke(); };
  const twig = (x0, y0, a, len, w) => {
    for (let t = 0; t < len; t += 5) { const px = x0 + Math.sin(a) * t, py = y0 - Math.cos(a) * t, q = 21 * (1 - (t / len) ** 2 * 0.6); for (const s of [-1, 1]) { const b = a + s * (0.75 + rand() * 0.35); line(px, py, px + Math.sin(b) * q, py - Math.cos(b) * q, 4.2, 0.55 + rand() * 0.45); } }
    line(x0, y0, x0 + Math.sin(a) * len, y0 - Math.cos(a) * len, w, 0.45);
  };
  for (let k = 0; k < 7; k++) for (const s of [-1, 1]) twig(128, 500 - k * 58, s * (0.95 - k * 0.05), (1 - k / 8.5) * 118 + 12, 4);
  twig(128, 505, 0, 440, 7);
  const leaf = (px, py, t, v) => { x.save(); x.translate(px, py); x.rotate(t); x.fillStyle = grey(v); x.beginPath(); x.ellipse(0, 0, 19, 10.5, 0, 0, 7); x.fill(); x.strokeStyle = grey(v * 0.75); x.lineWidth = 1.5; x.beginPath(); x.moveTo(-17, 0); x.lineTo(17, 0); x.stroke(); x.restore(); };
  x.save(); x.beginPath(); x.rect(258, 392, 254, 120); x.clip(); x.fillStyle = grey(0.45); x.fillRect(258, 392, 254, 120); for (let k = 0; k < 230; k++) leaf(258 + rand() * 254, 392 + rand() * 120, rand() * 6.3, 0.5 + 0.45 * Math.min(1, k / 230 + rand() * 0.2)); x.restore();
  for (let k = 0; k < 170; k++) { const a = rand() * 6.283, d = Math.sqrt(rand()) * 100; leaf(384 + Math.cos(a) * d, 256 + Math.sin(a) * d, a + (rand() - 0.5) * 1.6, 0.55 + 0.45 * Math.min(1, k / 170 + rand() * 0.25)); }
  x.fillStyle = '#fff'; x.fillRect(0, 0, S, 18);
  const from = x.getImageData(0, 0, S, S).data, px = new Uint8Array(from.length), row = S * 4; for (let y = 0; y < S; y++) px.set(from.subarray((S - 1 - y) * row, (S - y) * row), y * row);
  for (let i = 0; i < px.length; i += 4) if (!px[i + 3]) px[i] = px[i + 1] = px[i + 2] = 190; // no dark rims
  sheet = new THREE.DataTexture(px, S, S, THREE.RGBAFormat); sheet.colorSpace = THREE.SRGBColorSpace; sheet.magFilter = THREE.LinearFilter; sheet.minFilter = THREE.LinearMipmapLinearFilter; sheet.generateMipmaps = true; sheet.anisotropy = 4; sheet.needsUpdate = true; return sheet;
}
const plain = (g) => { const uv = new Float32Array(g.attributes.position.count * 2); for (let i = 0; i < uv.length; i += 2) { uv[i] = 0.5; uv[i + 1] = 0.985; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g; };
/** Every triangle shows a different corner of the patch full of leaves. */
const leafy = (g, rand) => { g = g.toNonIndexed(); const uv = []; for (let i = 0; i < g.attributes.position.count; i += 3) { const u = 0.52 + rand() * 0.3, v = 0.015 + rand() * 0.05; uv.push(u, v, u + 0.16, v, u + 0.08, v + 0.15); } g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g; };

class Cards { // a card: four corners, with a normal, a place in the picture and a colour each
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; }
  add(at, normals, uvs, cols) { for (const i of [0, 1, 2, 2, 1, 3]) { this.pos.push(at[i].x, at[i].y, at[i].z); this.nor.push(normals[i].x, normals[i].y, normals[i].z); this.uv.push(...uvs[i]); this.col.push(cols[i].r, cols[i].g, cols[i].b); } }
  get geometry() { const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', this.pos, 3], ['normal', this.nor, 3], ['color', this.col, 3], ['uv', this.uv, 2]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); return g; }
}
const BRANCH = [[0.02, 0.01], [0.48, 0.01], [0.02, 0.95], [0.48, 0.95]], BUNCH = [[0.53, 0.28], [0.97, 0.28], [0.53, 0.72], [0.97, 0.72]];

function firNear(seed) {
  const rand = mulberry32(seed * 7919), cards = new Cards(), dark = C('#2a4f2c'), mid = C('#4c8040'), tip = C('#93b55e'), rows = 12;
  const trunk = plain(finish(new THREE.CylinderGeometry(0.004, 0.026, 0.9, 5, 1, true).translate(0, 0.45, 0), null, () => C('#4a3322'))), core = plain(finish(new THREE.ConeGeometry(0.11, 0.76, 6, 1, true).translate(0, 0.51, 0), null, () => C('#1c3821')));
  for (let i = 0; i < rows; i++) {
    const f = i / (rows - 1), y = 0.15 + f * 0.75, r = 0.27 * (1 - f) ** 0.85 + 0.03, many = Math.round(9 - 4 * f), turn = rand() * 6;
    for (let k = 0; k < many; k++) {
      const a = turn + ((k + rand() * 0.5) / many) * 6.283, len = r * (0.82 + rand() * 0.36), d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x), drop = len * (0.42 - f * 0.62), w = len * 0.46 + 0.01, y0 = y + (rand() - 0.5) * 0.03, lift = (rand() - 0.5) * 0.5;
      const at = (u, v) => d.clone().multiplyScalar(u * len).addScaledVector(s, v * w).add(V(0, y0 - drop * u + v * lift * w, 0)), n = (u, v) => d.clone().multiplyScalar(0.55 + 0.35 * u).addScaledVector(s, v * 0.35).add(V(0, 0.75, 0)).normalize(), c = (u) => dark.clone().lerp(mid, 0.25 + 0.75 * u).lerp(tip, u * (0.35 + 0.35 * f));
      cards.add([at(0, -1), at(0, 1), at(1, -1), at(1, 1)], [n(0, -1), n(0, 1), n(1, -1), n(1, 1)], BRANCH, [c(0), c(0), c(1), c(1)]);
    }
  }
  for (const a of [0.4, 1.97]) { const s = V(Math.cos(a), 0, Math.sin(a)).multiplyScalar(0.024), up = V(0, 0.8, 0.6), at = (u, v) => s.clone().multiplyScalar(v).add(V(0, 0.84 + 0.16 * u, 0)), lit = mid.clone().lerp(tip, 0.5); cards.add([at(0, -1), at(0, 1), at(1, -1), at(1, 1)], [up, up, up, up], BRANCH, [mid, mid, lit, lit]); } // the leader: a twig straight up
  return join([trunk.toNonIndexed(), core.toNonIndexed(), cards.geometry]);
}
function firFar(seed) {
  const rand = mulberry32(seed * 7919), noise = createNoise2D(rand), parts = [], dark = C('#1f4023'), mid = C('#3a6a35'), tip = C('#5f8a48');
  for (let f = 0; f < 2; f++) {
    const r = (0.25 - 0.09 * f) * (0.9 + rand() * 0.2), h = 0.62 - f * 0.12, y0 = 0.08 + f * 0.4, turn = rand() * 6;
    parts.push(plain(finish(new THREE.ConeGeometry(r, h, 5, 1, true).rotateY(turn).translate(0, y0 + h / 2, 0), (v) => { if (v.y > y0 + 0.01) return; const k = 1 + noise(v.x * 17 + f * 5, v.z * 17) * 0.7; v.x *= k; v.z *= k; v.y -= (k - 1) * 0.1; },
      (v) => (v.y > y0 + h * 0.5 ? tmp.lerpColors(dark, mid, 0.35 + f * 0.6) : tmp.lerpColors(mid, tip, 0.25 + f * 0.55)).clone())));
  }
  return join(parts);
}

const LOOKS = [ // round tree, birch
  { dark: '#33551f', mid: '#56822f', light: '#8bab48', card: 0.07, trunk: [0.02, 0.042], bark: () => C('#5a4530') },
  { dark: '#4a6a26', mid: '#7f9a3c', light: '#c0c35a', card: 0.055, trunk: [0.012, 0.024], bark: (p) => C(Math.sin(p.y * 90 + p.x * 60) > 0.75 ? '#4c4740' : '#ddd8cb'), blobs: [[0, 0.62, 0, 0.15], [0.03, 0.8, 0.02, 0.12], [0.07, 0.5, -0.05, 0.12], [-0.08, 0.53, 0.03, 0.11], [-0.03, 0.7, -0.06, 0.12], [0.02, 0.92, 0, 0.07]] },
];
function leafNear(seed) {
  const look = LOOKS[seed === 2 ? 1 : 0], rand = mulberry32(seed * 104729), cards = new Cards(), parts = [], [dark, mid, light] = [look.dark, look.mid, look.light].map(C), blobs = look.blobs ?? [[0, 0.68, 0, 0.23]];
  if (!look.blobs) for (let i = 1; i < 6; i++) { const a = i * 1.257 + rand() * 0.6, d = 0.15 + rand() * 0.06; blobs.push([Math.cos(a) * d, 0.55 + rand() * 0.2, Math.sin(a) * d, 0.14 + rand() * 0.05]); }
  parts.push(plain(finish(new THREE.CylinderGeometry(...look.trunk, 0.55, 6, look.blobs ? 7 : 1, true).translate(0, 0.27, 0), null, look.bark)).toNonIndexed());
  const shade = (y) => { const g = clamp((y - 0.4) * 1.7, 0, 1); return dark.clone().lerp(mid, 0.25 + 0.75 * g).lerp(light, clamp(g * 0.75 - 0.15 + rand() * 0.15, 0, 0.7)); };
  for (const [x, y, z, r] of blobs) {
    parts.push(leafy(finish(new THREE.IcosahedronGeometry(r * 0.82, 0).translate(x, y, z), null, (p) => shade(p.y).multiplyScalar(0.85)), rand));
    const many = Math.round(r * 125);
    for (let k = 0; k < many; k++) {
      const h = 1 - (1.75 * (k + 0.5)) / many, a = k * 2.4 + rand(), q = Math.sqrt(1 - h * h), out = V(Math.cos(a) * q, h, Math.sin(a) * q), p = out.clone().multiplyScalar(r * (0.82 + rand() * 0.3)).add(V(x, y, z));
      const face = out.clone().add(V(rand() - 0.5, rand() - 0.5, rand() - 0.5)).normalize(), s = V(rand() - 0.5, rand() - 0.5, rand() - 0.5).cross(face).normalize(), t = face.clone().cross(s), w = look.card + rand() * 0.03;
      const at = (u, v) => p.clone().addScaledVector(s, u * w).addScaledVector(t, v * w), e = [at(-1, -1), at(1, -1), at(-1, 1), at(1, 1)];
      cards.add(e, e.map((c) => c.clone().sub(V(0, 0.56, 0)).normalize().multiplyScalar(0.7).addScaledVector(out, 0.6).normalize()), BUNCH, e.map((c) => shade(c.y)));
    }
  }
  return join([...parts, cards.geometry]);
}
function leafFar(seed) {
  const birch = seed === 2, look = LOOKS[birch ? 1 : 0], noise = createNoise2D(mulberry32(seed * 104729)), [dark, mid, light] = [look.dark, look.mid, look.light].map(C), parts = [];
  if (birch) parts.push(plain(finish(new THREE.CylinderGeometry(0.014, 0.024, 0.5, 3, 1, true).translate(0, 0.25, 0), null, () => C('#ccc7b9'))));
  parts.push(plain(finish(new THREE.IcosahedronGeometry(0.33, 0).toNonIndexed(), (v) => { v.multiplyScalar(1 + noise(v.x * 9, v.z * 9 + v.y * 8) * 0.4); if (birch) { v.x *= 0.55; v.z *= 0.55; } else v.y *= 0.88; v.y += birch ? 0.67 : 0.68; }, (v, n) => tmp.lerpColors(dark, mid, clamp(n.y * 0.6 + 0.6, 0, 1)).lerp(light, clamp(n.y * 0.7 - 0.1, 0, 0.6)).clone())));
  return join(parts);
}
const BUSHES = [ // a round one, and a wide one in a lighter green
  { dark: '#2c4a1b', mid: '#4d7629', light: '#83a342', blobs: [[0, 0.5, 0, 0.5], [0.5, 0.36, 0.16, 0.38], [-0.44, 0.38, 0.24, 0.4], [-0.02, 0.34, -0.46, 0.36]] },
  { dark: '#3a5a20', mid: '#668a33', light: '#a3b850', blobs: [[0.3, 0.44, 0.05, 0.42], [-0.34, 0.5, -0.08, 0.46], [0.02, 0.32, 0.44, 0.34], [0.78, 0.28, -0.12, 0.28], [-0.1, 0.3, -0.46, 0.32]] },
];
function bushNear(seed) {
  const look = BUSHES[(seed - 1) % 2], rand = mulberry32(seed * 15485863), cards = new Cards(), parts = [], [dark, mid, light] = [look.dark, look.mid, look.light].map(C);
  const shade = (y) => { const g = clamp(y * 1.05, 0, 1); return dark.clone().lerp(mid, 0.2 + 0.8 * g).lerp(light, clamp(g * 0.8 - 0.2 + rand() * 0.18, 0, 0.7)); };
  for (const [x, y, z, r] of look.blobs) {
    parts.push(leafy(finish(new THREE.IcosahedronGeometry(r * 0.8, 0).translate(x, y, z), null, (p) => shade(p.y).multiplyScalar(0.8)), rand)); const many = Math.round(r * 52);
    for (let k = 0; k < many; k++) {
      const h = 1 - (1.6 * (k + 0.5)) / many, a = k * 2.4 + rand(), q = Math.sqrt(1 - h * h), out = V(Math.cos(a) * q, h, Math.sin(a) * q), p = out.clone().multiplyScalar(r * (0.8 + rand() * 0.28)).add(V(x, y, z)), w = 0.16 + rand() * 0.06; p.y = Math.max(p.y, w * 0.6);
      const face = out.clone().add(V(rand() - 0.5, rand() - 0.5, rand() - 0.5)).normalize(), s = V(rand() - 0.5, rand() - 0.5, rand() - 0.5).cross(face).normalize(), t = face.clone().cross(s), at = (u, v) => p.clone().addScaledVector(s, u * w).addScaledVector(t, v * w), e = [at(-1, -1), at(1, -1), at(-1, 1), at(1, 1)];
      cards.add(e, e.map((c) => c.clone().sub(V(0, 0.1, 0)).normalize().multiplyScalar(0.7).addScaledVector(out, 0.6).normalize()), BUNCH, e.map((c) => shade(c.y)));
    }
  }
  return join([...parts, cards.geometry]);
}
function bushFar(seed) {
  const look = BUSHES[(seed - 1) % 2], noise = createNoise2D(mulberry32(seed * 15485863)), [dark, mid, light] = [look.dark, look.mid, look.light].map(C);
  return join([plain(finish(new THREE.IcosahedronGeometry(1, 0), (v) => { v.multiplyScalar(1 + noise(v.x * 3, v.z * 3 + v.y * 2) * 0.35); v.set(v.x * 0.8, v.y * 0.55 + 0.42, v.z * 0.75); }, (v, n) => tmp.lerpColors(dark, mid, clamp(n.y * 0.6 + 0.6, 0, 1)).lerp(light, clamp(n.y * 0.7 - 0.1, 0, 0.6)).clone()))]);
}
export const bush = (seed, far) => (far ? bushFar(seed) : bushNear(seed));
export const conifer = (seed, far) => (far ? firFar(seed) : firNear(seed)), broadleaf = (seed, far) => (far ? leafFar(seed) : leafNear(seed));

/** Shade is looked up once per corner instead of several times per pixel: leaves overlap a lot, so that saves much. */
export function cornerShade(material) {
  const before = material.onBeforeCompile, key = material.customProgramCacheKey;
  material.onBeforeCompile = (sh, r) => {
    before.call(material, sh, r);
    sh.vertexShader = `#include <packing>\nvarying float vShade;\n#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0\nuniform sampler2D directionalShadowMap[NUM_DIR_LIGHT_SHADOWS];\n#endif\n` + sh.vertexShader.replace('#include <shadowmap_vertex>', `#include <shadowmap_vertex>
      vShade = 1.0;
      #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
        vec3 sc = vDirectionalShadowCoord[0].xyz / vDirectionalShadowCoord[0].w; vec2 off = 1.0 / directionalLightShadows[0].shadowMapSize;
        if (all(greaterThan(sc, vec3(0.0))) && all(lessThan(sc, vec3(1.0)))) { vShade = 0.0; float z = sc.z + directionalLightShadows[0].shadowBias; for (int i = 0; i < 4; i++) vShade += 0.25 * step(z, unpackRGBAToDepth(texture2D(directionalShadowMap[0], sc.xy + off * 1.5 * vec2(float(i / 2) * 2.0 - 1.0, float(i % 2) * 2.0 - 1.0)))); }
      #endif`);
    sh.fragmentShader = '#undef USE_SHADOWMAP\nvarying float vShade;\n' + sh.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;') // both sides of a leaf are lit alike
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= vShade;'));
  };
  material.customProgramCacheKey = () => `${key.call(material)}|corner`; return material;
}
