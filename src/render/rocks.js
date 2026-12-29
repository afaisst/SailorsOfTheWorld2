// Boulders at the foot of the cliffs (only decoration) and the rocks in the sea (map.rock), with white water around them.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32, createNoise2D } from '../core/noise.js';
import { noiseTexture } from './shared.js';
import { windUniforms } from './wind.js';
import { STONE, STONE_VARS, STONE_WET, STONE_RELIEF } from './stone.js';
import { fogUniforms, FOG_GLSL } from './fog.js';

const GAP = 0.026, CLOSE = 3.2; // distance of boulders; how near the camera must be for full detail (3.2 is also in rockMaterial)
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * A rock 1 high and about 1 in radius at the foot: rings of points up the side and then in over the top. Broken planes give the outline, beds of rock stick out by different amounts, and clefts run down the side.
 * around, up, over: how many points; the finest detail is in the surface (rockMaterial). Attribute rough: x = how open to the light, y = grass.
 */
function model(seed, { around, up, over, down = 1, taper, beds, tall }) { // down: rings under water, where the foot spreads
  const rand = mulberry32(seed * 977 + 5), n2 = createNoise2D(mulberry32(seed * 131 + 7)), pos = [], rough = [], index = [], TAU = Math.PI * 2, lean = [(rand() - 0.5) * 0.45, (rand() - 0.5) * 0.45], tilt = [(rand() - 0.5) * 0.24, (rand() - 0.5) * 0.24];
  const sides = 5 + (rand() * 3 | 0), planes = [...Array(sides)].map((_, k) => [(k + rand() * 0.6) / sides * TAU, 0.8 + rand() * 0.26, (rand() - 0.5) * 0.24]), clefts = [...Array(tall ? 5 : 3)].map(() => [rand() * TAU, 0.05 + rand() * 0.07, 0.1 + rand() * 0.16, rand() * 9]), edges = [0]; // edges: where one bed ends and the next begins
  while (edges.at(-1) < 1) edges.push(edges.at(-1) + (0.5 + rand()) / beds); const out = edges.map(() => (rand() - 0.5) * (tall ? 0.17 : 0.13));
  const outline = (a, y) => { let r = 1.25; for (const [b, d, s] of planes) { const c = Math.cos(a - b); if (c > 0.25) r = Math.min(r, (d + s * y) / c); } return r; };
  const point = (a, y) => { // → distance from the axis, how deep in a gap
    const w = y + n2(Math.cos(a) * 1.3 + 7, Math.sin(a) * 1.3) * 0.035; let k = 0; while (k < edges.length - 2 && edges[k + 1] < w) k++;
    const f = (w - edges[k]) / (edges[k + 1] - edges[k]), gap = Math.max(0, 1 - Math.min(Math.abs(f), Math.abs(1 - f)) * 7), t = smooth(0.88, 1, f); let r = outline(a, y) + out[k] * (1 - t) + out[k + 1] * t - gap * 0.06, deep = gap * 0.5;
    for (const [b, wide, d, s] of clefts) { const x = Math.abs(((a - b - n2(y * 2.2, s) * 0.35 + 9 * Math.PI) % TAU) - Math.PI), q = Math.max(0, 1 - x / wide) * smooth(-0.35, 0.25, n2(y * 1.7 + s, 3)); r -= q * d; deep += q * 0.75; }
    r += n2(Math.cos(a) * 3.1 + y * 2.3, Math.sin(a) * 3.1 - y * 3.7) * 0.09 + n2(Math.cos(a) * 7 + y * 11, Math.sin(a) * 7 - y * 13) * 0.06;
    return [r * (tall ? 1 - taper * y : Math.sqrt(Math.max(0, 1 - (y * taper) ** 2))), Math.min(1, deep)];
  };
  const put = (a, r, y, deep, grass) => { const x = Math.cos(a) * r, z = Math.sin(a) * r; pos.push(x + lean[0] * y * y, y <= 0 ? y : y * (1 + x * tilt[0] + z * tilt[1]), z + lean[1] * y * y); rough.push(1 - 0.6 * deep, grass); };
  const DEEP = tall ? 0.4 : 1.5; up += down - 1;
  for (let j = 0; j <= up; j++) { const y = j >= down ? (j - down) / (up - down) : -(down > 1 ? DEEP : 0.25) * (1 - j / down), s = -Math.min(0, y) / DEEP; for (let k = 0; k < around; k++) { const a = (k + (j % 2) * 0.5) / around * TAU, [r, deep] = point(a, Math.max(0, y)); put(a, r * (1 + s * (0.9 + n2(Math.cos(a) * 2 + 5, Math.sin(a) * 2 + s * 2) * 0.7)) + n2(Math.cos(a) * 4 + s * 5, Math.sin(a) * 4) * 0.12 * s, y, deep, -s); } } // grass below 0: how far down under water
  for (let j = 1; j < over; j++) for (let k = 0; k < around; k++) { const q = 1 - j / over, a = (k + ((up + j) % 2) * 0.5) / around * TAU, r = point(a, 1)[0] * q, bump = n2(Math.cos(a) * r * 3 + 3, Math.sin(a) * r * 3) * 0.5 + 0.5; put(a, r, 1 + (tall ? 0.012 + 0.03 * bump : 0.1 * bump) * smooth(0, 0.5, 1 - q) + (tall ? 0 : 0.07 * (1 - q * q)), 0, tall ? smooth(0.0, 0.35, 1 - q) : 0); }
  const rows = up + over, last = rows * around; put(0, 0, tall ? 1.03 : 1.12, 0, tall ? 1 : 0);
  for (let j = 0; j < rows - 1; j++) for (let k = 0; k < around; k++) { const n = (k + 1) % around, a = j * around, b = a + around; if (j % 2) index.push(a + k, b + k, b + n, a + k, b + n, a + n); else index.push(a + k, b + k, a + n, a + n, b + k, b + n); }
  for (let k = 0; k < around; k++) index.push(last - around + k, last, last - around + (k + 1) % around);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('rough', new THREE.Float32BufferAttribute(rough, 2)); g.setIndex(index); g.computeVertexNormals(); return g;
}
/** A boulder: a ball cut by planes, so that it is angular with worn edges. */
function boulder(seed, detail = 2) {
  const g = mergeVertices(new THREE.IcosahedronGeometry(1, detail).deleteAttribute('uv').deleteAttribute('normal')), p = g.attributes.position, rand = mulberry32(seed * 53 + 3), n2 = createNoise2D(mulberry32(seed + 40)), v = new THREE.Vector3(), cuts = [...Array(9)].map(() => [new THREE.Vector3(rand() - 0.5, rand() - 0.4, rand() - 0.5).normalize(), 0.55 + rand() * 0.26]);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); let r = 1.02; for (const [d, w] of cuts) { const c = v.dot(d); if (c > 0.3) r = Math.min(r, w / c); } r += n2(v.x * 2.6 + v.y * 1.7, v.z * 2.6 - v.y * 2.1) * 0.07; p.setXYZ(i, v.x * r, v.y * r, v.z * r); }
  g.setAttribute('rough', new THREE.Float32BufferAttribute([...Array(p.count)].flatMap(() => [1, 0]), 2)); g.computeVertexNormals(); return g;
}
/** Stone as in the cliffs: beds, clefts, grain, and dark and wet where the sea reaches. All of it is in the surface. */
export function rockMaterial(under = false) { // under: the part below the calm sea, seen faintly through it. It is drawn on the surface, where the line of sight enters the water, so ships and land hide it as usual.
  const mat = new THREE.MeshLambertMaterial(under ? { transparent: true } : {});
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNoise: { value: noiseTexture() }, uTime: windUniforms.uTime });
    sh.vertexShader = 'attribute vec2 rough; varying vec2 vRough; varying vec3 vP, vN;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vRough = rough; vP = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz; vN = normalize(mat3(instanceMatrix) * (normal / vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz))));`);
    if (under) sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec3 uw = vP; if (uw.y < 0.0) { float dip = -uw.y; uw.xz += vec2(sin(uTime * 1.3 + uw.z * 45.0 + dip * 40.0), cos(uTime * 1.1 + uw.x * 45.0 + dip * 40.0)) * min(dip, 0.05) * 0.06; uw.y *= 0.75; uw = mix(cameraPosition, uw, (cameraPosition.y - 0.0018) / (cameraPosition.y - uw.y)); } // water bends the light: everything looks less deep
      mvPosition = viewMatrix * vec4(uw, 1.0); gl_Position = projectionMatrix * mvPosition;`).replace('attribute vec2 rough;', 'uniform float uTime; attribute vec2 rough;');
    sh.fragmentShader = 'varying vec2 vRough; varying vec3 vP, vN; uniform sampler2D uNoise; uniform float uTime;\n' + sh.fragmentShader.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      vec3 rn = normalize(vN), sp = vP; float open = vRough.x; ${STONE_VARS}${STONE}
      ${under ? 'if (vP.y > 0.0) discard; diffuseColor.a = 0.72 * exp(vP.y * 14.0) * (1.0 - smoothstep(0.25, 0.95, -vRough.y)) * (1.0 - smoothstep(0.75, 1.0, distance(cameraPosition, vP) / 3.2)); stone = mix(vec3(0.02, 0.09, 0.1), stone * vec3(0.55, 0.68, 0.66), exp(vP.y * 18.0));' : ''}
      ${STONE_WET(under ? '1.0' : 'vP.y')}
      float grass = vRough.y * smoothstep(0.55, 0.85, rn.y + (rB.r - 0.5) * 0.5); stone = mix(stone, mix(vec3(0.055, 0.1, 0.02), vec3(0.15, 0.17, 0.05), rB.g) * (0.7 + 0.6 * rD.r), grass);
      diffuseColor.rgb *= stone;`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
      normal = normalize(normal - (viewMatrix * vec4(${STONE_RELIEF}, 0.0)).xyz);`)
      .replace('#include <opaque_fragment>', /* glsl */ `vec3 ry = normalize(vViewPosition); outgoingLight += vec3(0.3, 0.36, 0.4) * wet * (pow(1.0 - max(dot(normal, ry), 0.0), 3.0) * 0.35 + 0.08 * smoothstep(0.55, 0.75, rD.r)); // wet stone shines a little
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => (under ? 'rockunder' : 'rock'); return mat;
}

export function createRocks(map, R) {
  const group = new THREE.Group(), rand = mulberry32(map.seed * 61 + 23), { grid } = map, o = new THREE.Object3D(), sets = [], tint = new THREE.Color();
  const stone = rockMaterial(), below = rockMaterial(true);
  let veiled = null; const eye = new THREE.Vector3(1e6, 0, 0), add = (geo, mat, list, shadow, near) => { if (!list.length) return geo.dispose(); const mesh = new THREE.InstancedMesh(geo, mat, list.length); mesh.castShadow = shadow; mesh.receiveShadow = true; group.add(mesh); const s = { mesh, list, near }; sets.push(s); fill({ mesh, list }, null); mesh.computeBoundingSphere(); fill(s, null); };
  const pair = (fine, coarse, list, shadow) => { add(fine, stone, list, shadow, true); if (list.length) { add(fine.clone(), below, list, false, true); sets.at(-1).mesh.renderOrder = 1.5; } add(coarse, stone, list, shadow, false); }; // the fine one is only for rocks close to the camera
  const fill = ({ mesh, list, near }, hidden) => { let n = 0; for (const p of list) { if ((near !== undefined && near !== !!p.near) || hidden?.(p.x, p.z)) continue; mesh.setMatrixAt(n, p.m); if (p.c) mesh.setColorAt(n, p.c); n++; } mesh.count = n; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; };
  const put = (list, x, y, z, w, h, c = null) => { o.position.set(x, y, z); o.rotation.set(0, rand() * 6.28, 0); o.scale.set(w, h, w * (0.8 + rand() * 0.4)); o.updateMatrix(); list.push({ m: o.matrix.clone(), c, x, z }); };

  // boulders: a strip along the waterline, dense at the wall, thinning out into the water. One mesh per island, so that those out of sight cost nothing
  if (R.cliff) {
    const strips = new Map(), many = Math.floor((R.n - 1) * R.step / GAP), at = (a, x, z) => a[Math.min(R.n - 1, Math.round((z - R.z0) / R.step)) * R.n + Math.min(R.n - 1, Math.round((x - R.x0) / R.step))];
    for (let j = 0; j < many; j++) for (let i = 0; i < many; i++) {
      const x0 = R.x0 + (i + 0.5) * GAP, z0 = R.z0 + (j + 0.5) * GAP; if (at(R.cliff, x0, z0) < 0.35) continue; const x = x0 + (rand() - 0.5) * GAP, z = z0 + (rand() - 0.5) * GAP, s = R.shoreAt(x, z); if (s > -0.035 || s < -0.17) continue;
      const patch = 0.5 + 0.5 * Math.sin(x * 9.1 + Math.sin(z * 7.3) * 2) * Math.sin(z * 8.3 + 1.7), out = (s + 0.17) / 0.135; if (rand() > (0.25 + 0.75 * patch) * out * out * 1.3) continue;
      const w = (0.007 + rand() ** 3 * 0.026) * (0.7 + 0.5 * out), l = 0.7 + rand() * 0.5; let near = 0, low = Infinity; for (const I of map.islands) { const d = (I.x - x) ** 2 + (I.z - z) ** 2; if (d < low) { low = d; near = I.id; } }
      if (!strips.has(near)) strips.set(near, [[], []]); put(strips.get(near)[rand() * 2 | 0], x, Math.max(0, Math.min(0.05, R.heightAt(x, z))) + w * 0.1, z, w, w * (0.6 + rand() * 0.4), new THREE.Color().setScalar(l * (out < 0.5 ? 0.8 : 1)));
    }
    for (const both of strips.values()) both.forEach((list, k) => pair(boulder(k + 1), boulder(k + 1, 0), list, false));
  }
  // rocks in the sea
  const kinds = [...Array(6)].map(() => []), small = [[], [], []], foam = [];
  if (map.rock) for (let i = 0; i < grid.count; i++) if (map.rock[i]) {
    const tall = map.rock[i] === 2, w = tall ? 0.042 + rand() * 0.012 : 0.034 + rand() * 0.024, h = tall ? 0.19 + rand() * 0.13 : 0.03 + rand() * 0.045, x = grid.centerX(i) + (rand() - 0.5) * 0.03, z = grid.centerZ(i) + (rand() - 0.5) * 0.03, l = 0.88 + rand() * 0.24;
    put(kinds[(tall ? 3 : 0) + (rand() * 3 | 0)], x, 0, z, w, h, tint.setScalar(l).clone()); put(foam, x, 0.003, z, w * 2.7, 1);
    for (let k = 0, n = 2 + rand() * 3 | 0; k < n; k++) { const a = rand() * 6.28, d = w * (0.9 + rand() * 0.6), q = w * (0.2 + rand() * 0.25); put(small[rand() * 3 | 0], x + Math.cos(a) * d, 0, z + Math.sin(a) * d, q, q * 0.8, tint.setScalar(l * 0.9).clone()); }
  }
  kinds.forEach((list, k) => { const form = k < 3 ? { taper: 0.86, beds: 5, tall: false } : { taper: 0.42, beds: 13, tall: true }; pair(model(k + 1, { ...form, around: 44, up: k < 3 ? 22 : 72, over: 6, down: 7 }), model(k + 1, { ...form, around: 14, up: k < 3 ? 7 : 26, over: 3 }), list, true); });
  small.forEach((list, k) => pair(boulder(k + 5), boulder(k + 5, 0), list, true));
  const wash = new THREE.MeshLambertMaterial({ color: '#edf5f5', transparent: true, depthWrite: false });
  wash.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, fogUniforms, { uTime: windUniforms.uTime, uNoise: { value: noiseTexture() } });
    sh.vertexShader = 'varying vec2 vQ, vW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ = position.xz; vW = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xz;');
    sh.fragmentShader = `varying vec2 vQ, vW; uniform float uTime; uniform sampler2D uNoise;\n${FOG_GLSL}` + sh.fragmentShader.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
      float n = texture2D(uNoise, vW * 1.9 + uTime * 0.01).r, m = texture2D(uNoise, vW * 3.1 - uTime * 0.013).g, r = length(vQ) + (n - 0.5) * 0.5, swell = 0.5 + 0.5 * sin(uTime * 0.9 + vW.x * 5.0 + vW.y * 4.0);
      diffuseColor.a = max((1.0 - smoothstep(0.34, 0.42 + 0.08 * swell, r)) * (0.45 + 0.55 * smoothstep(0.4, 0.55, m)), (1.0 - smoothstep(0.45, 0.95, r)) * smoothstep(0.5, 0.62, m)) * 0.8 * (1.0 - smoothstep(0.08, 0.3, cloudAt(vW)));
      if (diffuseColor.a < 0.01) discard;`);
  };
  wash.customProgramCacheKey = () => 'rockwash';
  add(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), wash, foam, false); for (const s of sets) if (s.list === foam) s.mesh.renderOrder = 2; // after the sea
  return {
    group, get count() { return sets.reduce((s, q) => s + q.list.length, 0); },
    /** Leave out what lies where nobody has been: hidden(x, z). */
    hide(hidden) { veiled = hidden; for (const s of sets) fill(s, hidden); },
    /** Full detail for the rocks close to the camera; call it every frame, it only works after the camera has moved a bit. */
    look(camera) {
      if (camera.position.distanceToSquared(eye) < 0.04) return; eye.copy(camera.position);
      for (const s of sets) if (s.near && s.mesh.material === stone) { let changed = false; for (const p of s.list) { const near = (p.x - eye.x) ** 2 + eye.y ** 2 + (p.z - eye.z) ** 2 < CLOSE * CLOSE; if (near !== !!p.near) { p.near = near; changed = true; } } if (changed) for (const q of sets) if (q.list === s.list) fill(q, veiled); }
    },
    dispose() { for (const { mesh } of sets) { mesh.geometry.dispose(); mesh.dispose(); } stone.dispose(); below.dispose(); wash.dispose(); },
  };
}
